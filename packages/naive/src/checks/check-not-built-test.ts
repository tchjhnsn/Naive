// Breaks each rule of check-not-built.ts on copies, holds the reading of a doc to what it claims, and runs the
// check on the repository.
//
//   node packages/naive/src/checks/check-not-built-test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect } from "effect";
import { MemoryFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import {
  anchorOf, checkNotBuilt, entryId, formatEntry, foundItems, inScope, itemsIn, LEDGER, ledgerBytes, livingDocs,
  notBuiltErrors, OWNERS, ownerIds, readLedger, report, sameEntries, shrunk, formatLedger, withoutCode, type Item, type Ledger,
} from "./check-not-built.ts";

const run = <A, E>(effect: Effect.Effect<A, E, "naive/VentureFs">, files: Record<string, string> = {}) =>
  Effect.runPromise(Effect.provide(effect, MemoryFs(files)));

const item = (text: string, over: Partial<Item> = {}): Item =>
  ({ file: "a/README.md", line: 1, kind: "says", anchor: anchorOf(text), text, ...over });

const owners = ["V1", "F-sync"];

test("a sentence that says a thing is not built is an item, and a heading is not", () => {
  const read = itemsIn("a/README.md", ["# Not built", "", "The lock is not built.", "It is built."].join("\n"));
  assert.deepEqual(read.problems, []);
  assert.deepEqual(read.items.map((i) => [i.line, i.kind, i.text]), [[3, "says", "The lock is not built."]]);
});

test("a bullet under a Not built heading is an item until the next heading", () => {
  const read = itemsIn("a/README.md", [
    "## Not built", "", "- A route that serves it.", "- A command that drafts one.", "",
    "## Rules", "", "- Never read a .env file.",
  ].join("\n"));
  assert.deepEqual(read.items.map((i) => [i.kind, i.text]), [
    ["under-heading", "- A route that serves it."],
    ["under-heading", "- A command that drafts one."],
  ]);
});

test("the phrase in a code span or inside a fenced block is not an item", () => {
  const read = itemsIn("a/README.md", [
    "A part whose text starts with `not built` is listed apart.",
    "```mermaid",
    "EL -->|follows| P[\"practice, not built\"]",
    "```",
    "Nothing after the block is hidden.",
  ].join("\n"));
  assert.deepEqual(read.items, []);
  assert.deepEqual(read.problems, []);
  assert.equal(withoutCode("holds `not built` here").includes("not built"), false);
});

test("a doc whose fence never closes is a finding, because it hides the lines after it", () => {
  const read = itemsIn("a/README.md", ["```mermaid", "A --> B", "", "## Not built", "", "- A route that serves it."].join("\n"));
  assert.deepEqual(read.items, []);
  assert.equal(read.problems.length, 1);
  assert.match(read.problems[0], /a\/README\.md:1: a fenced block is never closed/);
});

test("one line in two files is two items, and the anchor is the hash of the trimmed text", () => {
  assert.equal(anchorOf("  The lock is not built.  "), anchorOf("The lock is not built."));
  assert.equal(anchorOf("The lock is not built.").length, 16);
  assert.notEqual(anchorOf("The lock is not built."), anchorOf("The lock is not built"));
});

test("scope: the living docs, less the vendored reference, the archive and the dotted folders", () => {
  for (const file of ["AGENTS.md", "README.md", "packages/naive/src/engine/README.md", "agents/chief-of-staff/SKILL.md"]) assert.ok(inScope(file), file);
  for (const file of [
    "docs/design/VENTURE_IN_A_BOX_2026-12-03.md", "docs/readme-template.md", "repos/effect/README.md",
    "docs/archive/roles-2026-11/README.md", ".claude/skills/ship-loop/SKILL.md", "node_modules/x/README.md",
    "site/node_modules/y/README.md", "packages/naive/src/engine/notes.md",
  ]) assert.ok(!inScope(file), file);
});

test("the walk reads the living docs and nothing else, and reads every item in them", async () => {
  const files = {
    "/r/AGENTS.md": "The lock is not built.\n",
    "/r/packages/a/README.md": "## Not built\n\n- A route that serves it.\n",
    "/r/packages/a/notes.md": "This is not built.\n",
    "/r/repos/effect/README.md": "This is not built.\n",
    "/r/docs/archive/old/README.md": "This is not built.\n",
    "/r/.claude/skills/x/SKILL.md": "This is not built.\n",
    "/r/node_modules/x/README.md": "This is not built.\n",
  };
  assert.deepEqual(await run(livingDocs("/r"), files), ["AGENTS.md", "packages/a/README.md"]);
  const found = await run(foundItems("/r"), files);
  assert.deepEqual(found.items.map((i) => `${i.file}:${i.line}`), ["AGENTS.md:1", "packages/a/README.md:3"]);
  assert.deepEqual(found.problems, []);
});

const ledger = (items: Item[], owner = "V1"): Ledger =>
  ({ items: items.map((i) => ({ file: i.file, anchor: i.anchor, owner, text: i.text })) });

test("a line the ledger holds passes, and one it does not fails, naming the owners doc", () => {
  const a = item("The lock is not built.");
  assert.deepEqual(notBuiltErrors([a], [], ledger([a]), owners), []);
  const out = notBuiltErrors([a, item("The timer is not built.", { line: 7 })], [], ledger([a]), owners);
  assert.equal(out.length, 1);
  assert.match(out[0], /a\/README\.md:7: "The timer is not built\." is not in docs\/debt\/not-built; add it with the workstream that builds it \(docs\/debt\/README\.md lists them\)/);
});

test("an entry whose line is gone fails, so the ledger only shrinks", () => {
  const out = notBuiltErrors([], [], ledger([item("The lock is not built.")]), owners);
  assert.equal(out.length, 1);
  assert.match(out[0], /no line says "The lock is not built\." any more; drop its entry from docs\/debt\/not-built \(--fix does it\)/);
});

test("an entry whose anchor is not the hash of its text fails", () => {
  const a = item("The lock is not built.");
  const bad: Ledger = { items: [{ file: a.file, anchor: "0000000000000000", owner: "V1", text: a.text }] };
  const out = notBuiltErrors([a], [], bad, owners);
  assert.equal(out.length, 1, out.join("\n"));
  assert.match(out[0], /the anchor of "The lock is not built\." is \w{16} and docs\/debt\/not-built says 0000000000000000; the anchor is the hash of the text/);
});

test("an owner the owners doc does not list fails, and names the ones it lists", () => {
  const a = item("The lock is not built.");
  const out = notBuiltErrors([a], [], ledger([a], "F-nobody"), owners);
  assert.equal(out.length, 1);
  assert.match(out[0], /names the owner F-nobody, which docs\/debt\/README\.md does not list \(V1, F-sync\)/);
});

test("one line entered twice fails, and a doc problem is a finding of its own", () => {
  const a = item("The lock is not built.");
  const twice: Ledger = { items: [...ledger([a]).items, ...ledger([a]).items] };
  assert.match(notBuiltErrors([a], [], twice, owners).join("\n"), /is in docs\/debt\/not-built twice/);
  assert.deepEqual(notBuiltErrors([a], ["a/README.md:1: a fenced block is never closed, so every line after it is hidden from this check; close it"], ledger([a]), owners), [
    "a/README.md:1: a fenced block is never closed, so every line after it is hidden from this check; close it",
  ]);
});

test("shrunk() drops an entry whose line is gone and adds nothing", () => {
  const a = item("The lock is not built.");
  const b = item("The timer is not built.", { line: 7 });
  const next = shrunk([a], { items: [...ledger([a]).items, ...ledger([b]).items] });
  assert.deepEqual(next.items.map((e) => e.text), ["The lock is not built."]);
  assert.deepEqual(shrunk([a, b], ledger([a])).items.map((e) => e.text), ["The lock is not built."]);
  assert.match(notBuiltErrors([a, b], [], next, owners).join("\n"), /The timer is not built\." is not in/);
});

test("the ledger file is one entry per line, sorted by file then text, and reads back as itself", () => {
  const text = formatLedger({ says: "why", items: [
    { file: "b.md", anchor: "1", owner: "V1", text: "b" },
    { file: "a.md", anchor: "3", owner: "F-sync", text: "z" },
    { file: "a.md", anchor: "2", owner: "V1", text: "a" },
  ] });
  assert.equal(text.split("\n")[1], '  "says": "why",');
  assert.deepEqual((JSON.parse(text) as Ledger).items.map((e) => `${e.file} ${e.text}`), ["a.md a", "a.md z", "b.md b"]);
});

test("the owner ids are the backticked first cell of each row of the owners table", () => {
  const text = [
    "| Owner | What it is |", "|---|---|",
    "| `V1` | the record transitions block |",
    "| `F-sync` | offline sync |",
    "| not an id | a row with no id |",
    "A sentence naming `V1` outside a table.",
  ].join("\n");
  assert.deepEqual(ownerIds(text), ["V1", "F-sync"]);
});

test("the report counts the items per owner and names the files holding the most", () => {
  const a = item("The lock is not built.");
  const b = item("The timer is not built.", { file: "b/README.md" });
  const lines = report([a, b], { items: [...ledger([a]).items, ...ledger([b], "F-sync").items] }).join("\n");
  assert.match(lines, /2 items in 2 living docs, 2 in docs\/debt\/not-built/);
  assert.match(lines, /1 {2}F-sync/);
  assert.match(lines, /1 {2}V1/);
});

test("a ledger that is not a directory of entries, and an owners doc with no row, cannot run", async () => {
  const good = "| Owner | What it is |\n|---|---|\n| `V1` | a workstream |\n";
  const missing = await Effect.runPromise(Effect.exit(Effect.provide(checkNotBuilt("/r"), MemoryFs({ [`/r/${OWNERS}`]: good }))));
  assert.equal(missing._tag, "Failure");
  const bad = await Effect.runPromise(Effect.exit(Effect.provide(checkNotBuilt("/r"), MemoryFs({
    [`/r/${LEDGER}/bad.json`]: "[]\n",
    [`/r/${OWNERS}`]: good,
  }))));
  assert.equal(bad._tag, "Failure");
  const noOwner = await Effect.runPromise(Effect.exit(Effect.provide(checkNotBuilt("/r"), MemoryFs({
    [`/r/${LEDGER}/x.json`]: formatEntry({ file: "a/README.md", anchor: "x", owner: "V1", text: "The lock is not built." }),
    [`/r/${OWNERS}`]: "no table here",
  }))));
  assert.equal(noOwner._tag, "Failure");
});

test("splitting a ledger and reading it back keeps every entry, and the bytes match the old file", async () => {
  const items = [
    { file: "b/README.md", anchor: anchorOf("The timer is not built."), owner: "F-sync", text: "The timer is not built." },
    { file: "a/README.md", anchor: anchorOf("The lock is not built."), owner: "V1", text: "A word with «» in it is not built." },
  ];
  const source = { says: "why this ledger exists", items };
  const bytes = ledgerBytes(source);
  assert.equal(ledgerBytes(JSON.parse(bytes) as Ledger), bytes);
  const files: Record<string, string> = {};
  for (const e of items) files[`/r/${LEDGER}/${entryId(e)}.json`] = formatEntry(e);
  const read = await run(readLedger("/r"), files);
  assert.equal(sameEntries(read.items, items), true);
  assert.equal(ledgerBytes({ says: source.says, items: (JSON.parse(bytes) as Ledger).items }), bytes);
});

test("the repository passes as it is, and every owner the ledger names is a row of the owners doc", async () => {
  const root = new URL("../../../..", import.meta.url).pathname;
  const r = await runMain(checkNotBuilt(root));
  assert.ok(r, "the check ran");
  assert.deepEqual(r.errors, []);
  assert.ok(r.items.length > 100, `${r.items.length} items`);
  assert.equal(r.items.length, r.ledger.items.length);
  for (const e of r.ledger.items) assert.ok(r.owners.includes(e.owner), e.owner);
});
