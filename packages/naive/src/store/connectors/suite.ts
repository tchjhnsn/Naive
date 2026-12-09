// The connector contract suite (EE-037), shared by every connector's evals: the framework's
// (packages/naive/src/store/connectors/eval.ts) and the platform's (platform/connectors/eval.mjs). A connector
// written anywhere proves itself against this one suite (EE-041).
//
//   const h = yield* harness("name");       temp, expect, throws, gitHash, write, scratch, finish
//   yield* contract(h, "label", make);      make(opts) -> { c, base(path), later(path, branch), pulls() }
//
// The suite is one Effect (EE-125), and the eval that runs it is where it is run: the harness makes its scratch
// folder and writes its fixtures through VentureFs, `git hash-object` goes through the process service, and every
// line it prints is `out` on stdout. Only `finish` leaves Effect, to set the exit status the eval answers with.
//
// A connector's own five methods stay Promises, because that is what the contract says a connector gives,
// whichever module made it (contract.ts). The suite calls each through `promised`, so a connector that rejects
// fails the Effect with a tagged error instead of becoming an unhandled rejection.

import { createHash } from "node:crypto";
import { join } from "node:path";
import { Effect } from "effect";
import { blobSha, conformance, type Connector } from "./contract.ts";
import { CannotRun, type IoError, type NaiveError, type Refused } from "../../core/effect/errors.ts";
import { VentureFs } from "../../core/effect/fs.ts";
import { out } from "../../core/effect/print.ts";
import { runProcess } from "../../core/effect/process.ts";

/** A connector the suite runs: the contract's, with `writes` as the connector gives it (the suite checks it). */
export type SuiteConnector = Omit<Connector, "writes"> & { writes: string };
/**
 * What a connector's make() gives: the connected connector, and for a connector that writes by pull request, where
 * reads come from (base), where a write lands (later) and the pull requests it opened (pulls).
 */
export type Made = {
  c: SuiteConnector;
  base?: (path: string) => string | null;
  later?: (path: string, branch: string) => string | null;
  pulls?: () => { draft?: boolean; [key: string]: unknown }[];
  [key: string]: unknown;
};
/** What the suite needs to run: a file system, and a process for `git hash-object` and a git fixture. */
export type SuiteServices = "naive/VentureFs" | "naive/NaiveProcess";
/** A connector made ready for one run of the suite. It reads and writes files, so it is an Effect. */
export type Make = (opts?: { writes?: string }) => Effect.Effect<Made, NaiveError, SuiteServices>;
/** The harness one eval keeps: its scratch folder, its counters, and what it prints. */
export type Harness = {
  /** The folder every file this run writes sits under. It is removed by `finish`. */
  readonly scratch: string;
  /** A new empty folder under `scratch`, named `<prefix><n>`. */
  readonly temp: (prefix: string) => Effect.Effect<string, IoError, "naive/VentureFs">;
  readonly expect: (n: string, ok: boolean, detail?: string) => Effect.Effect<void>;
  /** Whether `f` failed, and with a message `re` matches. `f` may throw or reject. */
  readonly throws: (f: () => unknown, re?: RegExp) => Effect.Effect<boolean>;
  readonly skip: (why: string) => Effect.Effect<void>;
  /** What `git hash-object --stdin` prints for some content. */
  readonly gitHash: (content: string) => Effect.Effect<string, CannotRun | Refused, "naive/NaiveProcess">;
  readonly write: (root: string, files: Record<string, string>) => Effect.Effect<void, IoError, "naive/VentureFs">;
  /** Removes the scratch folder, prints the count and ends the process with 1 when anything failed. */
  readonly finish: () => Effect.Effect<never, IoError, "naive/VentureFs">;
};

/** A thrown or rejected value's message, as `e.message` reads it. */
const messageOf = (e: unknown): unknown => (typeof e === "object" && e !== null && "message" in e ? e.message : undefined);

/** One of a connector's contract methods, which is a Promise, as an Effect. A rejection becomes a CannotRun. */
export const promised = <A>(f: () => Promise<A>): Effect.Effect<A, CannotRun> => Effect.tryPromise({
  try: f,
  catch: (cause) => new CannotRun({ message: `the connector under test failed: ${cause instanceof Error ? cause.message : String(cause)}`, cause }),
});

/** The harness for one eval: its scratch folder, its counters, and the lines it prints. */
export const harness = Effect.fnUntraced(function* (name: string): Effect.fn.Return<Harness, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const scratch = yield* fs.makeTempDirectory(`mentura-${name}-`);
  let failed = 0, passed = 0, skipped = 0, made = 0;
  return {
    scratch,
    temp: Effect.fnUntraced(function* (prefix: string): Effect.fn.Return<string, IoError, "naive/VentureFs"> {
      const d = join(scratch, `${prefix}${++made}`);
      yield* (yield* VentureFs).makeDirectory(d);
      return d;
    }),
    expect: (n: string, ok: boolean, detail: string = ""): Effect.Effect<void> => Effect.suspend(() => {
      if (ok) passed++; else failed++;
      return out(`${ok ? "ok  " : "FAIL"} ${n}${!ok && detail ? `\n       ${detail}` : ""}`);
    }),
    throws: (f: () => unknown, re?: RegExp): Effect.Effect<boolean> => Effect.map(
      Effect.result(Effect.tryPromise({ try: (): Promise<unknown> => Promise.resolve(f()), catch: (e: unknown) => e })),
      (r) => (r._tag === "Failure" ? (re ? re.test(String(messageOf(r.failure))) : true) : false),
    ),
    skip: (why: string): Effect.Effect<void> => Effect.suspend(() => { skipped++; return out(`skip ${why}`); }),
    gitHash: Effect.fnUntraced(function* (content: string): Effect.fn.Return<string, CannotRun | Refused, "naive/NaiveProcess"> {
      const r = yield* runProcess({ feature: "the connector contract suite's git blob hash", command: "git", args: ["hash-object", "--stdin"], input: content });
      return r.stdout.trim();
    }),
    write: Effect.fnUntraced(function* (root: string, files: Record<string, string>): Effect.fn.Return<void, IoError, "naive/VentureFs"> {
      const fs2 = yield* VentureFs;
      // writeText makes the folders above the file, so a fixture names its path and nothing else.
      for (const [p, c] of Object.entries(files)) yield* fs2.writeText(join(root, p), c);
    }),
    finish: Effect.fnUntraced(function* (): Effect.fn.Return<never, IoError, "naive/VentureFs"> {
      yield* (yield* VentureFs).remove(scratch);
      yield* out(`\n${passed} passed, ${failed} failing${skipped ? `, ${skipped} skipped` : ""}`);
      // The eval's answer is its exit status, and this is the last thing it does.
      return process.exit(failed ? 1 : 0);
    }),
  };
});

// The fixture: three items under the source's root, one outside it that must never show.
export const FIXTURE: Readonly<Record<string, string>> = {
  "notes/alpha.md": "# Alpha\n\nThe kettle pilot ran in October with nine households.\n",
  "notes/beta.md": "# Beta\n\nPricing interviews: most would pay monthly.\n",
  "records/item.json": JSON.stringify({ id: "item", name: "Item one", tags: ["fixture"] }, null, 2) + "\n",
};
export const OUTSIDE: Readonly<Record<string, string>> = { "other/secret.md": "# Outside\n\nkettle text outside the root\n" };
export const UNICODE = "# Café ☕\n\nLine one\nLine two with ünïcode, emoji 🫖 and a tab\tend\n";

// ---- Contract ----------------------------------------------------------------------------------
// make() gives { c, base(path) -> content on the branch or folder reads come from, later(path) ->
// content where a write lands (the folder, or the pull request's branch), pulls() }.
export const contract = Effect.fnUntraced(function* (
  { expect, throws, gitHash }: Pick<Harness, "expect" | "throws" | "gitHash">,
  name: string,
  make: Make,
): Effect.fn.Return<Made, NaiveError, SuiteServices> {
  yield* out(`\n# contract: ${name}`);
  const t = yield* make();
  const { c } = t;
  yield* expect(`${name}: meets the contract (list, read, version, search, write; writes ${c.writes})`, conformance(c).length === 0, conformance(c).join("; "));
  const listed = yield* promised(() => c.list());
  yield* expect(`${name}: list gives every item under the root and nothing outside it, sorted`, JSON.stringify(listed.map((x) => x.path)) === JSON.stringify(Object.keys(FIXTURE).sort()), JSON.stringify(listed.map((x) => x.path)));
  yield* expect(`${name}: list gives each item's version as its git blob SHA-1`, listed.every((x) => x.version === blobSha(FIXTURE[x.path])));
  yield* expect(`${name}: list(prefix) keeps to the prefix`, JSON.stringify((yield* promised(() => c.list("notes"))).map((x) => x.path)) === JSON.stringify(["notes/alpha.md", "notes/beta.md"]));
  const a = yield* promised(() => c.read("notes/alpha.md"));
  yield* expect(`${name}: read gives the exact content`, a?.content === FIXTURE["notes/alpha.md"]);
  const hashed = yield* gitHash(FIXTURE["notes/alpha.md"]);
  yield* expect(`${name}: read's version is what git hash-object prints for the content`, a?.version === hashed, `${a?.version} vs ${hashed}`);
  yield* expect(`${name}: version(path) matches read`, (yield* promised(() => c.version("notes/alpha.md"))) === a?.version);
  yield* expect(`${name}: JSON reads back as the same JSON`, JSON.parse((yield* promised(() => c.read("records/item.json")))?.content ?? "null")?.name === "Item one");
  yield* expect(`${name}: a missing item reads as null, and has no version`, (yield* promised(() => c.read("notes/nope.md"))) === null && (yield* promised(() => c.version("notes/nope.md"))) === null);
  yield* expect(`${name}: a path that leaves the root is refused`, (yield* throws(() => c.read("../other/secret.md"), /not a path inside/)) && (yield* throws(() => c.read("/etc/passwd"), /not a path inside/)) && (yield* throws(() => c.write("a/../../x.md", "x"), /not a path inside/)));
  const hits = yield* promised(() => c.search("kettle pilot"));
  yield* expect(`${name}: search finds the item holding every word, and only inside the root`, JSON.stringify(hits.map((x) => x.path)) === JSON.stringify(["notes/alpha.md"]) && hits[0].version === a?.version, JSON.stringify(hits));
  yield* expect(`${name}: search for words in no item finds nothing`, (yield* promised(() => c.search("zebra quantum"))).length === 0);
  if (c.writes === "direct") {
    const w = yield* promised(() => c.write("notes/gamma.md", UNICODE));
    yield* expect(`${name}: a direct write lands in place and returns the new version`, w.version === blobSha(UNICODE) && (yield* promised(() => c.read("notes/gamma.md")))?.content === UNICODE);
    const w2 = yield* promised(() => c.write("notes/alpha.md", FIXTURE["notes/alpha.md"] + "Added.\n"));
    yield* expect(`${name}: overwriting changes the version`, w2.version !== a?.version && (yield* promised(() => c.version("notes/alpha.md"))) === w2.version);
    yield* expect(`${name}: a written item is listed`, (yield* promised(() => c.list())).some((x) => x.path === "notes/gamma.md"));
    yield* versions({ expect, throws }, name, c);
  } else if (c.writes === "pull-request") {
    const { base, later, pulls } = t;
    if (!base || !later || !pulls) return yield* Effect.fail(new CannotRun({ message: `${name}: a connector that writes by pull request gives base, later and pulls from make()` }));
    const w = yield* promised(() => c.write("notes/gamma.md", UNICODE, { message: "Add gamma" }));
    yield* expect(`${name}: a write opens a draft pull request and returns its link and the new version`, /\/pull\/\d+$/.test(w.pull_request?.url ?? "") && w.version === blobSha(UNICODE) && pulls().at(-1)?.draft === true, JSON.stringify(w));
    yield* expect(`${name}: the branch reads come from is unchanged until the pull request is merged`, (yield* promised(() => c.read("notes/gamma.md"))) === null && base("notes/gamma.md") === null);
    yield* expect(`${name}: the pull request's branch holds the exact content`, later("notes/gamma.md", w.pull_request?.branch ?? "") === UNICODE);
    const w2 = yield* promised(() => c.write("notes/alpha.md", FIXTURE["notes/alpha.md"] + "Added.\n"));
    yield* expect(`${name}: overwriting an existing item opens its own pull request`, w2.pull_request?.branch !== w.pull_request?.branch && !!later("notes/alpha.md", w2.pull_request?.branch ?? "")?.endsWith("Added.\n") && base("notes/alpha.md") === FIXTURE["notes/alpha.md"]);
  }
  const ro = yield* make({ writes: "none" });
  yield* expect(`${name}: a read-only source refuses writes`, yield* throws(() => ro.c.write("notes/x.md", "x"), /read-only/));
  return t;
});

// ---- Compare on write --------------------------------------------------------------------------
// Every connector that writes direct proves `base` and `append` (contract.ts): a stale base is
// refused with the current version, and an append over a log that moved is refused, so a hash
// chain built by appends stays whole. A host relies on these to commit a working copy safely.

/** A line of a hash chain, the way provenance chains its lines: each names the hash of the one before. */
export const chainLine = (prev: string, n: number): string => {
  const body = { n, prev };
  return JSON.stringify({ ...body, hash: createHash("sha256").update(JSON.stringify(body)).digest("hex") }) + "\n";
};
/** Whether a log's lines form one unbroken chain from genesis. */
export const chainIntact = (text: string): boolean => {
  let prev = "genesis";
  for (const l of text.split("\n").filter(Boolean)) {
    const e: { n?: unknown; prev?: unknown; hash?: unknown } = JSON.parse(l);
    if (e.prev !== prev || e.hash !== createHash("sha256").update(JSON.stringify({ n: e.n, prev: e.prev })).digest("hex")) return false;
    prev = String(e.hash);
  }
  return true;
};
const lastHash = (text: string): string => { const line: { hash: string } = JSON.parse(text.trim().split("\n").at(-1) ?? ""); return line.hash; };

export const versions = Effect.fnUntraced(function* ({ expect, throws }: Pick<Harness, "expect" | "throws">, name: string, c: SuiteConnector): Effect.fn.Return<void, NaiveError> {
  /** Whether `f` was refused with a version conflict naming `current` as the version now. */
  const conflict = (f: () => unknown, current: string | null): Effect.Effect<boolean> => Effect.map(
    Effect.result(Effect.tryPromise({ try: (): Promise<unknown> => Promise.resolve(f()), catch: (e: unknown) => e })),
    (r) => (r._tag === "Failure" ? typeof r.failure === "object" && r.failure !== null && "code" in r.failure && r.failure.code === "version-conflict" && "current" in r.failure && r.failure.current === current : false),
  );
  const beta = FIXTURE["notes/beta.md"];
  const v0 = yield* promised(() => c.version("notes/beta.md"));
  const w = yield* promised(() => c.write("notes/beta.md", beta + "One.\n", { base: v0 }));
  yield* expect(`${name}: a write whose base is the current version lands`, w.version === blobSha(beta + "One.\n") && (yield* promised(() => c.read("notes/beta.md")))?.content === beta + "One.\n");
  yield* expect(`${name}: a write whose base is stale is refused with the current version`, yield* conflict(() => c.write("notes/beta.md", beta + "Two.\n", { base: v0 }), w.version));
  yield* expect(`${name}: a refused write leaves the item as it was`, (yield* promised(() => c.version("notes/beta.md"))) === w.version);
  yield* expect(`${name}: base null writes a new item`, (yield* promised(() => c.write("notes/delta.md", "new\n", { base: null }))).version === blobSha("new\n"));
  yield* expect(`${name}: base null over an item that exists is refused with its version`, yield* conflict(() => c.write("notes/delta.md", "other\n", { base: null }), blobSha("new\n")));
  yield* expect(`${name}: a base over an item that is missing is refused with null`, yield* conflict(() => c.write("notes/none.md", "x\n", { base: blobSha("x\n") }), null));
  yield* expect(`${name}: a write without base still replaces the item`, (yield* promised(() => c.write("notes/delta.md", "plain\n"))).version === blobSha("plain\n"));

  // A log built by appends, each from the version the writer last saw.
  const log = "logs/chain.jsonl";
  const l1 = chainLine("genesis", 1);
  const a1 = yield* promised(() => c.write(log, l1, { append: true, base: null }));
  yield* expect(`${name}: an append with base null starts a log`, a1.version === blobSha(l1) && (yield* promised(() => c.read(log)))?.content === l1);
  const l2 = chainLine(lastHash(l1), 2);
  const a2 = yield* promised(() => c.write(log, l2, { append: true, base: a1.version }));
  yield* expect(`${name}: an append adds only the new lines and returns the whole log's version`, (yield* promised(() => c.read(log)))?.content === l1 + l2 && a2.version === blobSha(l1 + l2));
  // A second writer checked out at a1 and chained its line to l1; the log has moved to a2.
  const stale = chainLine(lastHash(l1), 2);
  yield* expect(`${name}: an append over a log that moved is refused with the current version`, yield* conflict(() => c.write(log, stale, { append: true, base: a1.version }), a2.version));
  yield* expect(`${name}: an append with base null over a log that exists is refused`, yield* conflict(() => c.write(log, l1, { append: true, base: null }), a2.version));
  const l3 = chainLine(lastHash(l1 + l2), 3);
  yield* promised(() => c.write(log, l3, { append: true, base: a2.version }));
  const text = (yield* promised(() => c.read(log)))?.content ?? "";
  yield* expect(`${name}: the chain is intact after appends and a refused one`, text === l1 + l2 + l3 && chainIntact(text));
  yield* expect(`${name}: an append that is not whole lines is refused`, (yield* throws(() => c.write(log, "partial", { append: true, base: blobSha(text) }), /whole lines/)) && (yield* promised(() => c.read(log)))?.content === text);
  yield* promised(() => c.write("logs/torn.jsonl", "no newline"));
  yield* expect(`${name}: an append onto a log that ends mid-line is refused`, yield* throws(() => c.write("logs/torn.jsonl", l1, { append: true, base: blobSha("no newline") }), /line boundary/));
});
