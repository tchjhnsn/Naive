// Evals for the framework's connectors (EE-037, EE-041). The framework ships one connector, the
// file system, which works offline and names no vendor; a connector that reaches a vendor belongs
// to the app that hosts Naive, which registers it (registerConnector) and runs the same suite on it.
//
//   contract   the shared suite (suite.ts) on the filesystem connector, in a plain folder and in
//              a git repository, plus the venture-folder rules and the lock file a write with
//              base or append holds
//   register   an app's connector, registered by absolute path, is in the registry and connects
//
// The router, catalog, source-of-truth matrix and attribute evals run routes through the router,
// so they are in packages/naive/src/interfaces/tests/connectors-router-test.ts (router inversion, step 4).
//
// The eval is one Effect run once, at the module's command line (EE-125): its folders and fixtures go through
// VentureFs, `git` through the process service, and every line through the suite's harness. It tests the
// connector the contract describes, so it connects with the plain `connect` of filesystem.ts and index.ts and
// calls their Promise methods, which is what an app's connector gives too.
//
//   node packages/naive/src/store/connectors/eval.ts

import { utimesSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { contract, FIXTURE, harness, OUTSIDE, promised, type Made, type Make } from "./suite.ts";
import { connect as fsConnect } from "./filesystem.ts";
import { connectEffect, registerConnectorEffect, registryEffect } from "./index.ts";
import { type NaiveError } from "../../core/effect/errors.ts";
import { VentureFs } from "../../core/effect/fs.ts";
import { runProcess } from "../../core/effect/process.ts";
import { runMain } from "../../core/effect/run.ts";

/** One run of git in a fixture folder. The eval reads nothing from it but a commit hash. */
const git = (d: string, ...args: string[]) => runProcess({ feature: "the connectors eval's git fixture", command: "git", args: ["-C", d, ...args] });

const evals = Effect.fnUntraced(function* (): Effect.fn.Return<never, NaiveError, "naive/VentureFs" | "naive/NaiveProcess"> {
  const fs = yield* VentureFs;
  const h = yield* harness("connectors");
  const { expect, write, temp, finish } = h;

  // The filesystem connector, in a plain folder.
  const fsMake = (inGit: boolean): Make => Effect.fnUntraced(function* ({ writes = "direct" } = {}): Effect.fn.Return<Made, NaiveError, "naive/VentureFs" | "naive/NaiveProcess"> {
    const d = yield* temp("fs-");
    yield* write(join(d, "kb"), FIXTURE);
    yield* write(d, OUTSIDE);
    if (inGit) {
      yield* git(d, "init", "-q");
      yield* git(d, "add", ".");
      yield* git(d, "-c", "user.name=eval", "-c", "user.email=eval@example.com", "commit", "-qm", "fixture");
    }
    return { c: fsConnect({ id: "folder", root: join(d, "kb"), writes }), dir: d };
  });
  yield* contract(h, "filesystem (plain folder)", fsMake(false));
  yield* contract(h, "filesystem (git repository)", fsMake(true));
  {
    const fresh = yield* fsMake(true)();
    const r = yield* promised(() => fresh.c.read("notes/beta.md"));
    const head = (yield* git(String(fresh.dir), "rev-parse", "HEAD")).stdout.trim();
    yield* expect("filesystem (git repository): a committed, unchanged item gives the commit that last touched it", r?.commit === head);
    yield* promised(() => fresh.c.write("notes/beta.md", "changed\n"));
    yield* expect("filesystem (git repository): a changed item gives no commit, since no commit holds that version", !(yield* promised(() => fresh.c.read("notes/beta.md")))?.commit);
  }
  {
    const d = yield* temp("venture-");
    yield* write(d, { "venture.json": "{}", "purpose/telos.json": "{}", "_drafts/x.draft": "{}", "studio/venture.json": "{}", "studio/purpose/telos.json": "{}" });
    const v = fsConnect({ root: d, venture: true });
    yield* expect("filesystem (venture folder): listing stops at a nested venture and skips private _ folders", JSON.stringify((yield* promised(() => v.list())).map((x) => x.path)) === JSON.stringify(["purpose/telos.json", "venture.json"]));
  }

  {
    // Compare on write in a folder: the lock file a base or append write holds.
    const d = yield* temp("lock-");
    yield* write(d, { "log.jsonl": "a\n" });
    const c = fsConnect({ root: d });
    const lock = join(d, ".log.jsonl.lock");
    yield* fs.writeText(lock, "");
    // VentureFs has no utimes, and ageing a lock is the only thing in Naive that needs one: a lock a dead
    // process left is told from a live one by its mtime, so the eval sets it back by a minute here.
    const old = new Date(Date.now() - 60_000);
    yield* Effect.sync(() => utimesSync(lock, old, old));
    const base = yield* promised(() => c.version("log.jsonl"));
    const w = yield* promised(() => c.write("log.jsonl", "b\n", { append: true, base }));
    yield* expect("filesystem (compare on write): a lock left by a process that died is removed and the write lands", w.version === (yield* promised(() => c.version("log.jsonl"))) && !(yield* fs.exists(lock)));
    yield* fs.writeText(lock, "");
    yield* expect("filesystem (compare on write): a write with base waits on a live lock and then gives up", yield* h.throws(() => c.write("log.jsonl", "c\n", { append: true, base: w.version }), /locked by another writer/));
    yield* expect("filesystem (compare on write): a write without base or append does not take the lock", (yield* promised(() => c.write("other.md", "x\n"))).version !== null);
    yield* fs.remove(lock);
    yield* promised(() => c.write("log.jsonl", "c\n", { append: true, base: w.version }));
    yield* expect("filesystem (compare on write): no lock file is left behind, and list never shows one", !(yield* fs.list(d)).some((f) => f.endsWith(".lock")) && !(yield* promised(() => c.list())).some((x) => x.path.endsWith(".lock")));
  }

  {
    // An app registers its own connector; here a stand-in that wraps the filesystem connector.
    const d = yield* temp("app-");
    const mod = join(d, "stand-in.mjs");
    yield* fs.writeText(mod, `export { connect } from ${JSON.stringify(new URL("./filesystem.ts", import.meta.url).pathname)};\n`);
    const relative = yield* Effect.result(registerConnectorEffect("app-store", { module: "stand-in.mjs", writes: ["direct"] }));
    yield* expect("register: a relative module path is refused", relative._tag === "Failure");
    yield* registerConnectorEffect("app-store", { module: mod, writes: ["direct"], options: ["root"] });
    const reg = yield* registryEffect();
    yield* expect("register: the app's connector is in the registry beside the framework's", reg.has("app-store") && reg.has("filesystem"));
    yield* write(join(d, "kb"), FIXTURE);
    const c = yield* connectEffect({ id: "app", connector: "app-store", root: join(d, "kb") }, d);
    yield* expect("register: a source on the app's connector connects and lists", (yield* promised(() => c.list())).length > 0);
  }

  return yield* finish();
});

if (import.meta.url === `file://${process.argv[1]}`) {
  await runMain(evals());
}
