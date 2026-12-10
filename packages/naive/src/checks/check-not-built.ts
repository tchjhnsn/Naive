// The docs say what is built, so a line that says a thing is `not built` is debt, and every one of them is owned.
// This check reads every living doc, finds each such line, and holds the set to the ledger docs/debt/not-built/,
// one file per line, which names the workstream that builds it. The ledger may only shrink: a line that is gone
// comes out, and a line that is new goes in with its owner, in the change that writes its file.
//
//   node packages/naive/src/checks/check-not-built.ts            check, exit 1 on a finding
//   node packages/naive/src/checks/check-not-built.ts --report   the count per owner, then the files holding the most
//   node packages/naive/src/checks/check-not-built.ts --json     the items, the ledger and the findings as JSON
//   node packages/naive/src/checks/check-not-built.ts --fix      delete the files whose line is gone, and nothing else
//
// The living docs are every README.md, AGENTS.md and SKILL.md in the repository, less the vendored reference
// (repos/), the archive (docs/archive/) and the folders in SKIP_DIR. A folder whose name starts with a dot is left
// out too, so the harness's own skills and any other checkout under .claude/worktrees/ are not read. A dated design
// under docs/design/ is a record of what was true when it was written and not a living doc (Torian, 2026-12-08).
// Those files are not named README.md, AGENTS.md or SKILL.md, so the walk does not read them.
// The index at docs/design/README.md is a living doc and is read like any other README.
//
// What counts as an item, one per line:
//   says            the line says `not built`, outside a fenced block and outside a code span, so a doc that names
//                   the phrase as a phrase writes it in backticks and is not an item.
//   under-heading   the line is a bullet under a heading whose text is `Not built`, which is where a README keeps its
//                   gaps (docs/readme-template.md), and such a bullet rarely repeats the phrase.
// A heading is never an item, and a line inside a fenced block is never one. A living doc whose fences do not close
// is a finding of its own, because an unclosed fence hides every line after it from this check.
//
// The anchor is the first 16 hex of the sha256 of the line as it is written, trimmed. It moves with the line, so an
// edit elsewhere in the file does not touch the ledger, and rewording a line drops its entry and asks for a new one:
// a reworded gap is a new claim.
//
// What it does not prove: that an owner is the right one (the owning thread re-routes what is not its own), that a
// line that says nothing about building is not a gap, and that the thing the line names is really not built.

import { createHash } from "node:crypto";
import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";

/** The ledger: one file per line, under this directory. */
export const LEDGER = "docs/debt/not-built";
/** The combined file this ledger used to be. It is not written. check-ledger-shape.ts fails when it is back. */
export const COMBINED_LEDGER = "docs/debt/not-built.json";
/**
 * The preamble the combined file carried. Kept so a composed view of these entries is that file's content.
 * The items are the ledger. This sentence is not an item.
 */
export const SAYS = "Every line of a living doc that says a thing is not built, with the workstream that builds it, read by packages/naive/src/checks/check-not-built.ts. The docs state only what is decided and built, so each of these lines is debt. It may only shrink: the check fails on a line that is not here and on an entry whose line is gone, which --fix drops. An owner is a workstream of the debt program of 2026-12-08 and is listed in docs/debt/README.md, which also says how an entry leaves. Taken from main a7bc237 on 2026-12-08.";

/** The file name of one entry. The anchor alone collides when two docs share a line, so the path is part of the id. */
export const entryId = (e: { file: string; anchor: string }): string => `${e.anchor}--${e.file.replaceAll("/", "__")}`;

/** One entry as its file: the four fields, in the order the combined file wrote them. */
export function formatEntry(e: Entry): string {
  return `{\n  "file": ${JSON.stringify(e.file)},\n  "anchor": ${JSON.stringify(e.anchor)},\n  "owner": ${JSON.stringify(e.owner)},\n  "text": ${JSON.stringify(e.text)}\n}\n`;
}

/**
 * The bytes the combined file held for these entries, in this order. Pretty JSON, and a character outside ASCII
 * written as `\\uXXXX`, which is how that file was written. Readers do not store this file. The migration proves
 * a composed view against it.
 */
export function ledgerBytes(ledger: Ledger): string {
  const text = JSON.stringify({ says: ledger.says ?? "", items: ledger.items }, null, 2);
  return `${text.replace(/[^\u0000-\u007f]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`)}\n`;
}

const entryKey = (e: Entry): string => `${e.file}\n${e.anchor}`;

/** What a branch changed in the ledger, against the ledger it started from. An item only the base lacks is written. An item only the branch lacks is removed. */
export function ledgerDelta(base: readonly Entry[], branch: readonly Entry[]): { write: Entry[]; remove: Entry[] } {
  const baseMap = new Map(base.map((e) => [entryKey(e), e]));
  const branchMap = new Map(branch.map((e) => [entryKey(e), e]));
  const write = [...branchMap].filter(([k, e]) => {
    const prev = baseMap.get(k);
    return prev === undefined || prev.owner !== e.owner || prev.text !== e.text;
  }).map(([, e]) => e);
  const remove = [...baseMap].filter(([k]) => !branchMap.has(k)).map(([, e]) => e);
  return { write, remove };
}

/** True when the two lists hold the same entries, whatever their order. */
export function sameEntries(a: readonly Entry[], b: readonly Entry[]): boolean {
  const key = (e: Entry) => JSON.stringify([e.file, e.anchor, e.owner, e.text]);
  const left = [...a].map(key).sort();
  const right = [...b].map(key).sort();
  return left.length === right.length && left.every((k, i) => k === right[i]);
}
/** The owners, one line each. Every owner the ledger names is a row of its table. */
export const OWNERS = "docs/debt/README.md";

/** The living docs: the documentation that must be true now. */
const DOC = /(^|\/)(README|AGENTS|SKILL)\.md$/;
/** Folders the walk does not enter, beside every folder whose name starts with a dot. */
const SKIP_DIR = /^(node_modules|dist|repos|\.open-next|coverage)$/;
/** Paths the walk does not read: the archive, which is history and not documentation of what stands. */
const SKIP_PATH = ["docs/archive"];

export type ItemKind = "says" | "under-heading";
export interface Item {
  readonly file: string;
  readonly line: number;
  readonly kind: ItemKind;
  readonly anchor: string;
  readonly text: string;
}
export interface Entry {
  readonly file: string;
  readonly anchor: string;
  readonly owner: string;
  readonly text: string;
}
export interface Ledger {
  readonly says?: string;
  readonly items: readonly Entry[];
}

/** The anchor of a line: the first 16 hex of the sha256 of its trimmed text. */
export const anchorOf = (text: string): string => createHash("sha256").update(text.trim()).digest("hex").slice(0, 16);

/** The line with its code spans taken out, so `not built` in backticks is the phrase named and not a claim. */
export const withoutCode = (line: string): string => line.replace(/(`+)([^`]|[^`][\s\S]*?[^`])?\1/g, " ");

const PHRASE = /not built/i;
const FENCE = /^(```|~~~)/;
const HEADING = /^#{1,6}\s+(.*)$/;
const BULLET = /^([-*+]\s+|\d+\.\s+)/;

/** True when the walk reads this file. */
export const inScope = (file: string): boolean =>
  DOC.test(file) && !SKIP_PATH.some((p) => file === p || file.startsWith(`${p}/`))
  && !file.split("/").slice(0, -1).some((part) => part.startsWith(".") || SKIP_DIR.test(part));

/**
 * The items of one doc and what is wrong with the doc itself. Pure: it reads the text and nothing else.
 * An unclosed fence is a problem, because every line after it would be hidden from the check.
 */
export function itemsIn(file: string, text: string): { items: Item[]; problems: string[] } {
  const items: Item[] = [];
  const problems: string[] = [];
  const lines = text.split("\n");
  let fence: number | null = null;
  let section = false;
  for (let n = 0; n < lines.length; n++) {
    const line = lines[n].trim();
    if (FENCE.test(line)) { fence = fence === null ? n + 1 : null; continue; }
    if (fence !== null) continue;
    const heading = HEADING.exec(line);
    if (heading !== null) { section = /^not built\b/i.test(heading[1].trim().replace(/[:.]+$/, "")); continue; }
    const says = PHRASE.test(withoutCode(line));
    if (says || (section && BULLET.test(line))) {
      items.push({ file, line: n + 1, kind: says ? "says" : "under-heading", anchor: anchorOf(line), text: line });
    }
  }
  if (fence !== null) problems.push(`${file}:${fence}: a fenced block is never closed, so every line after it is hidden from this check; close it`);
  return { items, problems };
}

/** Every living doc, by repository path, sorted. */
export const livingDocs = Effect.fnUntraced(function* (root: string): Effect.fn.Return<string[], never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: string[] = [];
  const todo = [""];
  for (let i = 0; i < todo.length; i++) {
    const dir = todo[i];
    for (const name of yield* fs.list(join(root, dir)).pipe(Effect.orElseSucceed(() => []))) {
      const path = dir === "" ? name : `${dir}/${name}`;
      if (yield* fs.isDirectory(join(root, path))) {
        if (!name.startsWith(".") && !SKIP_DIR.test(name) && !SKIP_PATH.includes(path)) todo.push(path);
      } else if (inScope(path)) out.push(path);
    }
  }
  return out.sort();
});

/** Every item the living docs hold, in file and line order, with what is wrong with the docs themselves. */
export const foundItems = Effect.fnUntraced(function* (root: string): Effect.fn.Return<{ items: Item[]; problems: string[] }, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const items: Item[] = [];
  const problems: string[] = [];
  for (const file of yield* livingDocs(root)) {
    const text = yield* fs.readText(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));
    const read = itemsIn(file, text);
    items.push(...read.items);
    problems.push(...read.problems);
  }
  return { items, problems };
});

/** The owner ids the owners doc lists: the first cell of each row of its table, written in backticks. */
export function ownerIds(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split("\n")) {
    const row = /^\|\s*`([A-Za-z0-9-]+)`\s*\|/.exec(line.trim());
    if (row !== null) out.push(row[1]);
  }
  return out;
}

/** A line is named by its file and the hash of its text, so an entry whose stored anchor is stale still matches its line. */
const key = (e: { file: string; text: string }): string => `${e.file}#${anchorOf(e.text)}`;

/** Every finding, pure, so the test can break each rule on a copy. */
export function notBuiltErrors(found: readonly Item[], problems: readonly string[], ledger: Ledger, owners: readonly string[]): string[] {
  const out: string[] = [...problems];
  const known = new Set(owners);
  const byKey = new Map<string, Item>();
  for (const item of found) if (!byKey.has(key(item))) byKey.set(key(item), item);
  const entries = new Map<string, Entry>();
  for (const entry of ledger.items) {
    if (entries.has(key(entry))) { out.push(`${entry.file}: ${entry.anchor} is in ${LEDGER} twice; one line, one entry`); continue; }
    entries.set(key(entry), entry);
  }
  for (const [k, item] of byKey) {
    if (entries.has(k)) continue;
    out.push(`${item.file}:${item.line}: "${item.text.slice(0, 80)}" is not in ${LEDGER}; add it with the workstream that builds it (${OWNERS} lists them)`);
  }
  for (const [k, entry] of entries) {
    if (!byKey.has(k)) out.push(`${entry.file}: no line says "${entry.text.slice(0, 60)}" any more; drop its entry from ${LEDGER} (--fix does it)`);
    if (anchorOf(entry.text) !== entry.anchor) out.push(`${entry.file}: the anchor of "${entry.text.slice(0, 60)}" is ${anchorOf(entry.text)} and ${LEDGER} says ${entry.anchor}; the anchor is the hash of the text`);
    if (!known.has(entry.owner)) out.push(`${entry.file}: its entry names the owner ${entry.owner}, which ${OWNERS} does not list (${owners.join(", ")})`);
  }
  return out;
}

/** The ledger with the entries whose line is gone taken out. Nothing is added: a new line is owned by hand. */
export function shrunk(found: readonly Item[], ledger: Ledger): Ledger {
  const here = new Set(found.map(key));
  return { ...ledger, items: ledger.items.filter((e) => here.has(key(e))) };
}

/** The ledger as its file: one entry per line, sorted by file and then by the text, so a diff reads as a list. */
export function formatLedger(ledger: Ledger): string {
  const items = [...ledger.items].sort((a, b) => (a.file === b.file ? a.text.localeCompare(b.text) : a.file.localeCompare(b.file)));
  const lines = items.map((e) => `    { "file": ${JSON.stringify(e.file)}, "anchor": ${JSON.stringify(e.anchor)}, "owner": ${JSON.stringify(e.owner)}, "text": ${JSON.stringify(e.text)} }`);
  return `{\n  "says": ${JSON.stringify(ledger.says ?? "")},\n  "items": [\n${lines.join(",\n")}\n  ]\n}\n`;
}

/** The count per owner, highest first, then the files holding the most items. */
export function report(items: readonly Item[], ledger: Ledger, worst = 10): string[] {
  const owners = new Map<string, number>();
  for (const e of ledger.items) owners.set(e.owner, (owners.get(e.owner) ?? 0) + 1);
  const files = new Map<string, number>();
  for (const i of items) files.set(i.file, (files.get(i.file) ?? 0) + 1);
  const lines = [`${items.length} items in ${files.size} living docs, ${ledger.items.length} in ${LEDGER}`, "", `by owner (${owners.size}):`];
  for (const [owner, n] of [...owners].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))) lines.push(`  ${String(n).padStart(4)}  ${owner}`);
  lines.push("", "the files holding the most:");
  for (const [file, n] of [...files].sort((a, b) => b[1] - a[1]).slice(0, worst)) lines.push(`  ${String(n).padStart(4)}  ${file}`);
  return lines;
}

const isEntry = (v: unknown): v is Entry => {
  if (v === null || typeof v !== "object") return false;
  const e = v as Record<string, unknown>;
  return typeof e.file === "string" && typeof e.anchor === "string" && typeof e.owner === "string" && typeof e.text === "string";
};

/** The ledger, composed from one file per line. The order is file then text, which is the order formatLedger writes. */
export const readLedger = Effect.fnUntraced(function* (root: string): Effect.fn.Return<Ledger, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const dir = join(root, LEDGER);
  if (!(yield* fs.isDirectory(dir))) return yield* new CannotRun({ message: `${LEDGER} is not a directory of one file per line` });
  const items: Entry[] = [];
  const listed = yield* fs.list(dir).pipe(Effect.mapError((e) => new CannotRun({ message: `${LEDGER}: ${describe(e)}`, cause: e })));
  for (const name of listed.filter((n) => n.endsWith(".json"))) {
    const path = `${LEDGER}/${name}`;
    const read = yield* readJson(join(root, path)).pipe(Effect.mapError((e) => new CannotRun({ message: `${path}: ${describe(e)}`, cause: e })));
    if (!isEntry(read)) return yield* new CannotRun({ message: `${path} is not one ledger entry` });
    items.push({ file: read.file, anchor: read.anchor, owner: read.owner, text: read.text });
  }
  items.sort((a, b) => (a.file === b.file ? a.text.localeCompare(b.text) : a.file.localeCompare(b.file)));
  return { says: SAYS, items };
});

export const readOwners = Effect.fnUntraced(function* (root: string): Effect.fn.Return<string[], CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const text = yield* fs.readText(join(root, OWNERS)).pipe(Effect.mapError((e) => new CannotRun({ message: `${OWNERS}: ${describe(e)}`, cause: e })));
  const owners = ownerIds(text);
  if (owners.length === 0) return yield* new CannotRun({ message: `${OWNERS} lists no owner; each row's first cell is an owner id in backticks` });
  return owners;
});

export const checkNotBuilt = Effect.fnUntraced(function* (root: string): Effect.fn.Return<{ items: Item[]; ledger: Ledger; owners: string[]; errors: string[] }, CannotRun, "naive/VentureFs"> {
  const ledger = yield* readLedger(root);
  const owners = yield* readOwners(root);
  const { items, problems } = yield* foundItems(root);
  return { items, ledger, owners, errors: notBuiltErrors(items, problems, ledger, owners) };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = new URL("../../../..", import.meta.url).pathname;
  const args = process.argv.slice(2);
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const r = yield* checkNotBuilt(root);
    if (args.includes("--fix")) {
      const next = shrunk(r.items, r.ledger);
      const keep = new Set(next.items.map(entryKey));
      const fs = yield* VentureFs;
      let gone = 0;
      for (const entry of r.ledger.items) {
        if (keep.has(entryKey(entry))) continue;
        yield* fs.remove(join(root, LEDGER, `${entryId(entry)}.json`));
        gone++;
      }
      console.log(`dropped ${gone} entr${gone === 1 ? "y" : "ies"} whose line is gone; ${LEDGER} holds ${next.items.length}. The ledger never grows by itself: a new line is owned by hand.`);
      return;
    }
    if (args.includes("--json")) console.log(JSON.stringify({ items: r.items, ledger: r.ledger.items.length, owners: r.owners, errors: r.errors }, null, 2));
    else if (args.includes("--report")) for (const line of report(r.items, r.ledger)) console.log(line);
    else {
      for (const e of r.errors) console.log(`FAIL  ${e}`);
      if (!r.errors.length) console.log(`pass  every line that says a thing is not built is owned: ${r.items.length} items in the living docs, all ${r.ledger.items.length} of them in ${LEDGER} under ${r.owners.length} owners`);
    }
    if (r.errors.length) process.exitCode = 1;
  });
  await runMain(program);
}
