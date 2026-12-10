// Turns a branch's edits of the old combined ledgers into one file per item.
//
//   node scripts/split-ledgers.ts [--root <dir>] [--base <git ref>] [--base-file <path>]
//
// docs/debt/not-built.json, when the working tree still has it, is the branch's ledger. --base is a git ref whose
// copy of that file is the ledger the branch started from (the merge base with main, while main still had the
// file). The script writes an item file for each entry the branch added or changed, deletes the item file for
// each entry the branch removed, and deletes the combined file. An item that landed on main after the branch
// forked is not in the base, so it is left where it is.
//
// With no item files yet, the base entries are written first, and the branch's edits are applied on top. That is
// how a branch that still has only the combined file becomes the split layout, and how this repository was split.
// When item files are already there, the base is not written again. An entry main removed, whose file is gone and
// which the branch did not change, stays gone. An item file the branch ledger does not hold stays.
//
// docs/decisions/decisions.json, when it is still there, is deleted. An entry it holds that has no
// docs/decisions/<id>.json yet is written. An entry whose file already exists is left as that file, which is the
// source. The composed log is formatDecisionLog.
//
//   node scripts/split-ledgers.ts --root <worktree> --base <merge-base>

import { Effect } from "effect";
import { join } from "node:path";
import { CannotRun, type NaiveError } from "../packages/naive/src/core/effect/errors.ts";
import { readJson, VentureFs } from "../packages/naive/src/core/effect/fs.ts";
import { NaiveProcess } from "../packages/naive/src/core/effect/process.ts";
import { describe, runMain } from "../packages/naive/src/core/effect/run.ts";
import { COMBINED_LEDGER, entryId, formatEntry, ledgerBytes, ledgerDelta, sameEntries, SAYS, type Entry, type Ledger } from "../packages/naive/src/checks/check-not-built.ts";
import { COMBINED_LOG, formatDecisionLog, type DecisionEntry } from "../packages/naive/src/engine/decision-log.ts";

const args = process.argv.slice(2);
const value = (flag: string): string | undefined => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
const root = value("--root") ?? new URL("..", import.meta.url).pathname;
const baseRef = value("--base");
const baseFile = value("--base-file");

const isEntry = (v: unknown): v is Entry => {
  if (v === null || typeof v !== "object") return false;
  const e = v as Record<string, unknown>;
  return typeof e.file === "string" && typeof e.anchor === "string" && typeof e.owner === "string" && typeof e.text === "string";
};

const asLedger = (v: unknown): Ledger | undefined => {
  if (v === null || typeof v !== "object" || !("items" in v) || !Array.isArray((v as { items: unknown }).items)) return undefined;
  const items = (v as { items: unknown[] }).items;
  if (!items.every(isEntry)) return undefined;
  const says = "says" in v && typeof (v as { says: unknown }).says === "string" ? (v as { says: string }).says : SAYS;
  return { says, items: items as Entry[] };
};

const show = Effect.fnUntraced(function* (ref: string) {
  const proc = yield* NaiveProcess;
  const ran = yield* proc.run({ feature: "split-ledgers", command: "git", args: ["show", `${ref}:${COMBINED_LEDGER}`], cwd: root });
  if (ran.status !== 0) return yield* new CannotRun({ message: `git show ${ref}:${COMBINED_LEDGER} failed: ${ran.stderr.trim()}` });
  return ran.stdout;
});

const program: Effect.Effect<void, NaiveError, "naive/VentureFs" | "naive/NaiveProcess"> = Effect.gen(function* () {
  const fs = yield* VentureFs;
  const branchPath = join(root, COMBINED_LEDGER);
  const hasBranch = yield* fs.exists(branchPath);
  if (hasBranch) {
    const branchRaw = yield* readJson(branchPath).pipe(Effect.mapError((e) => new CannotRun({ message: `${COMBINED_LEDGER}: ${describe(e)}`, cause: e })));
    const branch = asLedger(branchRaw);
    if (branch === undefined) return yield* new CannotRun({ message: `${COMBINED_LEDGER} has no items` });
    const branchText = yield* fs.readText(branchPath).pipe(Effect.mapError((e) => new CannotRun({ message: describe(e), cause: e })));
    let baseText: string | undefined;
    if (baseFile !== undefined) baseText = yield* fs.readText(baseFile).pipe(Effect.mapError((e) => new CannotRun({ message: describe(e), cause: e })));
    else if (baseRef !== undefined) baseText = yield* show(baseRef);
    const base = baseText === undefined ? { says: branch.says, items: [] as Entry[] } : asLedger(JSON.parse(baseText) as unknown);
    if (base === undefined) return yield* new CannotRun({ message: "the base ledger has no items" });
    const dir = join(root, "docs/debt/not-built");
    const present = (yield* fs.list(dir)).filter((name) => name.endsWith(".json"));
    let seeded = 0;
    // The base is written only for the first split. Seeding a file main already deleted would put that entry back.
    if (present.length === 0) {
      for (const entry of base.items) {
        yield* fs.writeText(join(dir, `${entryId(entry)}.json`), formatEntry(entry));
        seeded++;
      }
    }
    const delta = ledgerDelta(base.items, branch.items);
    for (const entry of delta.write) yield* fs.writeText(join(dir, `${entryId(entry)}.json`), formatEntry(entry));
    for (const entry of delta.remove) yield* fs.remove(join(dir, `${entryId(entry)}.json`));
    const names = (yield* fs.list(dir)).filter((name) => name.endsWith(".json"));
    if (present.length === 0) {
      const back: Entry[] = [];
      for (const name of names) {
        const row = yield* readJson(join(dir, name)).pipe(Effect.mapError((e) => new CannotRun({ message: describe(e), cause: e })));
        if (!isEntry(row)) return yield* new CannotRun({ message: `docs/debt/not-built/${name} is not one entry` });
        back.push(row);
      }
      if (!sameEntries(back, branch.items)) return yield* new CannotRun({ message: "the item files do not compose to the branch ledger" });
      const bytesMatch = ledgerBytes(branch) === branchText;
      yield* fs.remove(branchPath);
      console.log(`not-built: seeded ${seeded}, wrote ${delta.write.length}, removed ${delta.remove.length}, ${back.length} items compose to the branch ledger${bytesMatch ? ", and the composed bytes match the old file" : ""}`);
    } else {
      for (const entry of delta.write) {
        const name = `${entryId(entry)}.json`;
        const row = yield* readJson(join(dir, name)).pipe(Effect.mapError((e) => new CannotRun({ message: describe(e), cause: e })));
        if (!isEntry(row) || !sameEntries([row], [entry])) return yield* new CannotRun({ message: `docs/debt/not-built/${name} is not the branch entry` });
      }
      for (const entry of delta.remove) {
        if (yield* fs.exists(join(dir, `${entryId(entry)}.json`))) return yield* new CannotRun({ message: `${entry.file} was removed by the branch and its file is still there` });
      }
      const branchNames = new Set(branch.items.map((entry) => `${entryId(entry)}.json`));
      const left = names.filter((name) => !branchNames.has(name)).length;
      yield* fs.remove(branchPath);
      console.log(`not-built: wrote ${delta.write.length}, removed ${delta.remove.length}, left ${left} items main holds that the branch ledger does not`);
    }
  }

  const combined = join(root, COMBINED_LOG);
  if (yield* fs.exists(combined)) {
    const raw = yield* readJson(combined).pipe(Effect.mapError((e) => new CannotRun({ message: `${COMBINED_LOG}: ${describe(e)}`, cause: e })));
    if (raw === null || typeof raw !== "object" || !("decisions" in raw) || !Array.isArray((raw as { decisions: unknown }).decisions)) {
      return yield* new CannotRun({ message: `${COMBINED_LOG} has no decisions` });
    }
    const decisions = (raw as { decisions: unknown[] }).decisions;
    let wrote = 0;
    for (const row of decisions) {
      if (row === null || typeof row !== "object" || typeof (row as DecisionEntry).id !== "string") continue;
      const id = (row as DecisionEntry).id as string;
      const path = join(root, "docs/decisions", `${id}.json`);
      if (yield* fs.exists(path)) continue;
      yield* fs.writeText(path, `${JSON.stringify(row, null, 2)}\n`);
      wrote++;
    }
    const envelope = yield* readJson(join(root, "docs/decisions/log.json")).pipe(Effect.orElseSucceed(() => ({ log: (raw as { log?: string }).log, prefix: (raw as { prefix?: string }).prefix })));
    const fromFile = formatDecisionLog((envelope ?? {}) as DecisionEntry, decisions.filter((row): row is DecisionEntry => row !== null && typeof row === "object"));
    const held = yield* fs.readText(combined).pipe(Effect.mapError((e) => new CannotRun({ message: describe(e), cause: e })));
    yield* fs.remove(combined);
    console.log(`decisions: wrote ${wrote} missing files, removed ${COMBINED_LOG}${fromFile === held ? ", and the composed bytes match the old file" : ""}`);
  }
  if (!hasBranch && !(yield* fs.exists(combined))) console.log("nothing to split");
});

if (import.meta.url === `file://${process.argv[1]}`) await runMain(program);
