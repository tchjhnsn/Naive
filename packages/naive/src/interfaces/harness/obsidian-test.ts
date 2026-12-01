// Tests the Obsidian mirror (packages/naive/src/interfaces/harness/obsidian.ts) on the coaching example: one note per
// record in its function's and record type's folder, named by its name, with wikilinks to the records it names and
// no JSON in its body, a Bases file per record type and saved view, the nearest Bases layout for each saved view, an
// index note per function, and a rerun that replaces only a folder it wrote.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { baseForView, bullets, DOCUMENT_CLASS, filterLines, mirrorVenture, MARKER, plural, readRecords, SNIPPET, tableFor, writeMirror, writeSnippet } from "./obsidian.ts";
import type { SavedView } from "../../records/types/records.d.ts";

const root = new URL("../../../../..", import.meta.url).pathname;
const venture = join(root, "packages/naive/src/records/examples/coaching/ventures/steadfast");
let failed = 0;
const expect = (name: string, ok: boolean): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  if (!ok) failed++;
};

const records = readRecords(venture);
const { id, files } = mirrorVenture(venture);
const notes = [...files.keys()].filter((p) => p.endsWith(".md") && p !== "Home.md");
const indexes = notes.filter((p) => /^\d\d ([^/]+)\/\1\.md$/.test(p));
const documents = notes.filter((p) => (files.get(p) ?? "").includes("<!-- naive:document "));
expect("one note per typed JSON record, one per document, and an index note per function folder", notes.length - indexes.length - documents.length === records.length && records.length > 150 && indexes.length >= 10);
expect("no note for a private folder, a draft or the provenance log", ![...files.keys()].some((p) => /(_private|_drafts|\.naive)\/|provenance/.test(p)));
expect("no JSON in any note", ![...files.entries()].some(([p, t]) => p.endsWith(".md") && t.includes("```json")));

const client = files.get("03 Marketing and sales/Records/Customers/Priya S.md") ?? "";
expect("a note sits in its function's folder and its record type's, named by its name", client.length > 0);
expect("a note carries its record type, its source and a tag", client.includes(`naive_type: "customer"`) && client.includes(`naive_source: "customers/c-001.json"`) && client.includes(`"naive/customer"`));
expect("a field that names another record becomes a wikilink to its note, shown by its name", client.includes(`offer: "[[05 Service delivery/Records/Service offers/Founding Cohort|Founding Cohort]]"`) && client.includes(`icp: "[[01 Strategy/Records/Ideal customer profiles/Busy parents|Busy parents]]"`));
expect("a note's title is the record's name, with its summary under it", client.includes("\n# Priya S.\n\nFounding cohort client"));
expect("a plain value stays a value", client.includes(`status: "active"`));

const opp = files.get("03 Marketing and sales/Records/Opportunities/Twelve-Week Reset for a parent from Instagram.md") ?? "";
expect("a nested object goes in the body as labelled lines under its field in words", opp.includes("## Value\n\n- **Amount:** 499"));
expect("records of the business's three-or-more types that share a first word share a folder", files.has("01 Strategy/Records/Validation/Problems/Problem.md") || [...files.keys()].some((p) => p.startsWith("01 Strategy/Records/Validation/Problems/")));
expect("a record type with no function goes under 00 Business in its layer", [...files.keys()].some((p) => p.startsWith("00 Business/Governance/Decision records/")));
expect("a list of flat objects is a table", tableFor([{ a: 1, b: "x" }, { a: 2, b: "y|z" }]) === "| A | B |\n| --- | --- |\n| 1 | x |\n| 2 | y\\|z |");
expect("a list of objects is bullets under each one's name", bullets([{ id: "x", statement: "S", parent: "y" }]).join("\n") === "- **S**\n  - **Id:** x\n  - **Parent:** y");
expect("a folder's plural reads as English", plural("Customer") === "Customers" && plural("Opportunity") === "Opportunities" && plural("Exit criteria") === "Exit criteria" && plural("Process") === "Processes");

const bases = [...files.keys()].filter((p) => p.endsWith(".base") && !p.startsWith("Views/"));
expect("a Bases table for every record type, inside its own folder", bases.length === new Set(records.map((r) => r.type)).size && bases.every((p) => p.endsWith(`/${p.split("/").at(-2)}.base`)));
expect("a function's index note embeds its tables", (files.get("03 Marketing and sales/Marketing and sales.md") ?? "").includes("![[03 Marketing and sales/Records/Customers/Customers.base]]"));

const pipeline = files.get("Views/Sales pipeline.base") ?? "";
expect("a board is a table grouped by its field", pipeline.includes("type: table") && pipeline.includes("property: note.pipeline_stage") && pipeline.includes("no board layout"));
expect("a saved view keeps its record type and sort", pipeline.includes(`note.naive_type == \\"opportunity\\"`) && pipeline.includes("direction: DESC"));
expect("a gallery is cards", (files.get("Views/Goals.base") ?? "").includes("type: cards"));
expect("a calendar is sorted by its date", (files.get("Views/Meetings.base") ?? "").includes("property: note.opened_at"));
expect("a filter becomes a Bases expression", (files.get("Views/Decisions waiting on Maya.base") ?? "").includes(`note.status == \\"open\\"`));
expect("in becomes an or of equalities", filterLines({ field: "status", op: "in", value: "live|building" }, "").join("\n") === `- or:\n    - "note.status == \\"live\\""\n    - "note.status == \\"building\\""`);
const timeline: SavedView = { id: "t", title: "T", record: "goal", scope: "personal", owner: "p", layout: "timeline", fields: ["statement"], start_field: "due", end_field: "status_at" };
expect("a timeline is sorted by its start", baseForView(timeline).includes("property: note.due"));

// Documents first (EE-282): a function's folder opens with its documents, rendered from the same records.
const plan = files.get("01 Strategy/Business plan.md") ?? "";
expect("a function's folder opens with its documents, and its records sit one level down in Records",
  plan.length > 0 && documents.every((p) => /^\d\d [^/]+\/[^/]+\.md$/.test(p)) && notes.every((p) => documents.includes(p) || indexes.includes(p) || p.startsWith("00 Business/") || /^\d\d [^/]+\/Records\//.test(p)));
expect("a document note carries the document class, its kind in a hidden comment and its title block",
  plan.startsWith("---\ncssclasses:\n  - naive-document\n---\n\n<!-- naive:document business-plan -->\n# Business plan\n\n**Steadfast Coaching** · "));
expect("a document note wraps each section for the read-back and cites in footnotes", plan.includes("<!-- naive:section problem -->\n## Market analysis: the problem") && /\n\[\^\d+\]: Source: `foundation\/problem\.json`/.test(plan));
expect("a table row links to its record's note", plan.includes("| [[01 Strategy/Records/Ideal customer profiles/"));
expect("only the functions the business lists get documents, and none of the kinds Naive's own roles make",
  !documents.some((p) => /Docs page|Release note|Changelog entry/.test(p)) && documents.length >= 20);
const strategyIndex = files.get("01 Strategy/Strategy.md") ?? "";
expect("a function's index note lists its documents before its records", strategyIndex.indexOf("## Documents") >= 0 && strategyIndex.indexOf("## Documents") < strategyIndex.indexOf("## Records") && strategyIndex.includes("[[01 Strategy/Business plan|Business plan]]"));

const home = files.get("Home.md") ?? "";
expect("the home note names the business, its promise and embeds every saved view", home.startsWith("# Steadfast Coaching") && home.includes("> We help busy parents") && home.includes("![[Views/Sales pipeline.base]]") && home.includes("[[03 Marketing and sales/Marketing and sales|03 Marketing and sales]]"));
expect("the mirror is the same on a second read", JSON.stringify([...mirrorVenture(venture).files]) === JSON.stringify([...files]));

const out = mkdtempSync(join(tmpdir(), "naive-obsidian-"));
try {
  const folder = writeMirror(out, id, files);
  expect("the mirror is written under the business's id with its marker", folder === join(out, "steadfast") && existsSync(join(folder, MARKER)) && existsSync(join(folder, "03 Marketing and sales/Records/Customers/Priya S.md")));
  writeFileSync(join(folder, "stale.md"), "left from an earlier run");
  writeMirror(out, id, files);
  expect("a rerun replaces the folder it wrote", !existsSync(join(folder, "stale.md")) && readFileSync(join(folder, "03 Marketing and sales/Records/Customers/Priya S.md"), "utf8") === client);
  mkdirSync(join(out, "mine"));
  writeFileSync(join(out, "mine", "note.md"), "a person's own note");
  let refused = false;
  try { writeMirror(out, "mine", files); } catch { refused = true; }
  expect("a folder a person made is refused and left as it was", refused && readdirSync(join(out, "mine")).join() === "note.md");
  const cli = spawnSync(process.execPath, [join(root, "packages/naive/src/interfaces/cli/naive.ts"), "obsidian", venture, "--out", join(out, "cli"), "--json"], { encoding: "utf8" });
  const report = cli.status === 0 ? JSON.parse(cli.stdout) as { notes: number; bases: number } : null;
  expect("naive obsidian writes the mirror and reports it", !!report && report.notes === notes.length + 1 && existsSync(join(out, "cli/steadfast/Home.md")));
  // The stylesheet goes into the vault that holds the mirror, and never over a person's file of that name.
  mkdirSync(join(out, "vault/.obsidian"), { recursive: true });
  const snippet = writeSnippet(join(out, "vault/Businesses"));
  expect("the document stylesheet goes into the vault's snippets", snippet === join(out, "vault/.obsidian", SNIPPET) && readFileSync(snippet, "utf8").includes(`.${DOCUMENT_CLASS} `));
  expect("a folder in no vault gets no stylesheet", writeSnippet(join(out, "loose")) === null);
  writeFileSync(join(out, "vault/.obsidian", SNIPPET), "/* mine */");
  expect("a person's stylesheet of that name is left alone", writeSnippet(join(out, "vault/Businesses")) === null && readFileSync(join(out, "vault/.obsidian", SNIPPET), "utf8") === "/* mine */");
} finally {
  rmSync(out, { recursive: true, force: true });
}

if (failed) {
  console.log(`${failed} test(s) failed`);
  process.exit(1);
}
