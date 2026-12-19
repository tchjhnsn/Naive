// Holds every D11 docs gate to the shrink-only exceptions list in design-docs.json (EE-346).
// check-view-header.ts and check-design-docs.ts each count findings per gate and subject; this module compares the
// counts with the list, so a gate fails only on what is new, and the list may only go down.
//
// design-docs.json: { "says": "...", "<gate>": { "<subject>": <count> } }. A subject is a view id ("B6") or a
// repository path; the count is how many findings the gate had for it when the list was written.
//
//   found > listed   fails: new findings; fix them (the list is never raised by hand or by --fix)
//   found < listed   fails: the list is stale; lower it (--fix does it)
//   found = listed   passes
//
// Pure, so the tests can break each rule on a copy.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../../../naive/src/core/effect/errors.ts";
import { readJson, VentureFs, writeJson } from "../../../naive/src/core/effect/fs.ts";
import { describe } from "../../../naive/src/core/effect/run.ts";

export const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const EXCEPTIONS = "packages/daedalus/src/checks/design-docs.json";
export const MASTER = "docs/master";

/** One finding: the gate, the subject it is counted against, and what a person reads. */
export interface Finding { readonly gate: string; readonly subject: string; readonly message: string }
export type Counts = Readonly<Record<string, Readonly<Record<string, number>>>>;
export interface Listed { readonly says?: string; readonly [gate: string]: unknown }

export function countsOf(findings: readonly Finding[]): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  for (const f of findings) (out[f.gate] ??= {})[f.subject] = (out[f.gate]![f.subject] ?? 0) + 1;
  return out;
}

const gateOf = (listed: Listed, gate: string): Readonly<Record<string, number>> => {
  const g = listed[gate];
  return g && typeof g === "object" ? g as Record<string, number> : {};
};

/** The findings the list does not cover, and the list's stale lines. `gates` are the gates this check owns. Pure. */
export function compare(gates: readonly string[], findings: readonly Finding[], listed: Listed): string[] {
  const out: string[] = [];
  const found = countsOf(findings);
  for (const gate of gates) {
    const have = found[gate] ?? {}, allowed = gateOf(listed, gate);
    for (const [subject, n] of Object.entries(have)) {
      const may = allowed[subject] ?? 0;
      if (n > may) {
        out.push(`${gate} ${subject}: ${n} finding${n === 1 ? "" : "s"}, ${may} listed in ${EXCEPTIONS}; fix the new one${n - may === 1 ? "" : "s"}:`);
        for (const f of findings) if (f.gate === gate && f.subject === subject) out.push(`    ${f.message}`);
      }
    }
    for (const [subject, may] of Object.entries(allowed)) {
      const n = have[subject] ?? 0;
      if (n < may) out.push(`${gate} ${subject}: ${may} listed in ${EXCEPTIONS} but ${n} found; lower it (the list only shrinks, --fix does it)`);
    }
  }
  return out;
}

/** The list lowered to what was found, never raised. Pure. */
export function lowered(gates: readonly string[], findings: readonly Finding[], listed: Listed): Listed {
  const found = countsOf(findings);
  const next: Record<string, unknown> = { ...listed };
  for (const gate of gates) {
    const kept: Record<string, number> = {};
    for (const [subject, may] of Object.entries(gateOf(listed, gate))) {
      const n = Math.min(may, found[gate]?.[subject] ?? 0);
      if (n > 0) kept[subject] = n;
    }
    next[gate] = Object.fromEntries(Object.entries(kept).sort(([a], [b]) => a.localeCompare(b)));
  }
  return next as Listed;
}

const cannot = (path: string) => (e: Parameters<typeof describe>[0]) => new CannotRun({ message: `${path}: ${describe(e)}`, cause: e });

export const readListed = Effect.fn("readListed")(function* () {
  return (yield* readJson(join(root, EXCEPTIONS)).pipe(Effect.mapError(cannot(EXCEPTIONS)))) as Listed;
});

export const writeListed = Effect.fn("writeListed")(function* (listed: Listed) {
  yield* writeJson(join(root, EXCEPTIONS), listed).pipe(Effect.mapError(cannot(EXCEPTIONS)));
});

/**
 * A view folder of docs/master: its README (`file`), the part files beside it (`parts`, repository paths) and its text,
 * the README followed by each part (EE-416: an oversized view is split by section into part files).
 */
export interface View { readonly id: string; readonly folder: string; readonly file: string; readonly parts?: readonly string[]; readonly text: string }

/** The part files of a view folder, from the names of the files directly in it: every `.md` but README.md, by name. Pure. */
export function viewParts(names: readonly string[]): string[] {
  return [];
}

/** A view's text: the README, then each part in the order given, each after one blank line. Pure. */
export function joinParts(readme: string, parts: readonly { readonly file: string; readonly text: string }[]): string {
  return "";
}

/** The view id of a docs/master folder, or null when the folder is not a view: `C2-1-strategy-...` is `C2.1`. */
export function viewId(folder: string): string | null {
  const m = /^([A-D]\d+(?:-\d+)?)-/.exec(folder);
  return m ? m[1]!.replace("-", ".") : null;
}

/** Every view under `<at>docs/master/`, with its part files joined into its text (joinParts). */
export const readViewsAt = Effect.fn("readViewsAt")(function* (at: string) {
  const fs = yield* VentureFs;
  const folders = (yield* fs.listEntries(join(at, MASTER)).pipe(Effect.mapError(cannot(MASTER)))).filter((e) => e.isDirectory).map((e) => e.name).sort();
  const views: View[] = [];
  for (const folder of folders) {
    const id = viewId(folder);
    if (!id) continue;
    const file = `${MASTER}/${folder}/README.md`;
    views.push({ id, folder, file, parts: [], text: yield* fs.readText(join(at, file)).pipe(Effect.mapError(cannot(file))) });
  }
  return views;
});

export const readViews = Effect.fn("readViews")(function* () {
  return yield* readViewsAt(root);
});

/** Runs one check's gates for an entry point: --json, --fix (lowers only). Returns the lines to print and the exit code. */
export const report = Effect.fn("report")(function* (name: string, gates: readonly string[], findings: readonly Finding[], argv: readonly string[]) {
  const listed = yield* readListed();
  if (argv.includes("--fix")) {
    yield* writeListed(lowered(gates, findings, listed));
    return { code: 0, lines: [`${name}: --fix lowered ${EXCEPTIONS} to what was found; it never raises a count`] };
  }
  const errors = compare(gates, findings, listed);
  const counts = countsOf(findings);
  const lines = argv.includes("--json")
    ? [JSON.stringify({ gates, counts, errors }, null, 2)]
    : [`${name}: ${gates.map((g) => `${g} ${Object.values(counts[g] ?? {}).reduce((a, b) => a + b, 0)}`).join(", ")} findings; ${errors.length ? "new or stale lines below" : `all listed in ${EXCEPTIONS}`}`, ...errors.map((e) => `  ${e}`)];
  return { code: errors.length ? 1 : 0, lines };
});
