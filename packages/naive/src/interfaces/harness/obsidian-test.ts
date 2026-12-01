// Tests the Obsidian mirror (packages/naive/src/interfaces/harness/obsidian.ts) on the coaching example: one note per
// record with wikilinks to the records it names, a Bases file per record type and saved view, the nearest Bases
// layout for each saved view, and a rerun that replaces only a folder it wrote.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { baseForView, filterLines, mirrorVenture, MARKER, readRecords, writeMirror } from "./obsidian.ts";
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
expect("one note per typed JSON record", notes.length === records.length && records.length > 150);
expect("no note for a private folder, a draft or the provenance log", ![...files.keys()].some((p) => /^(_private|_drafts|\.naive)\/|provenance/.test(p)));

const client = files.get("customers/c-001.md") ?? "";
expect("a note carries its record type, its source and a tag", client.includes(`naive_type: "customer"`) && client.includes(`naive_source: "customers/c-001.json"`) && client.includes(`"naive/customer"`));
expect("a field that names another record becomes a wikilink to its note", client.includes(`offer: "[[service-delivery/offers/founder-cohort|founder-cohort]]"`) && client.includes(`icp: "[[foundation/icp/busy-parents|busy-parents]]"`));
expect("a note's title is the record's name", client.includes("\n# Priya S.\n"));
expect("a plain value stays a value", client.includes(`status: "active"`));

const opp = [...files.entries()].find(([p]) => p.startsWith("sales/opportunities/"))?.[1] ?? "";
expect("a nested object goes in the body as JSON", opp.includes("## value\n\n```json"));

for (const type of new Set(records.map((r) => r.type))) {
  if (!files.has(`_views/${type}.base`)) expect(`a table for ${type}`, false);
}
expect("a Bases table for every record type", true);

const pipeline = files.get("_views/sales-pipeline.base") ?? "";
expect("a board is a table grouped by its field", pipeline.includes("type: table") && pipeline.includes("property: note.pipeline_stage") && pipeline.includes("no board layout"));
expect("a saved view keeps its record type and sort", pipeline.includes(`note.naive_type == \\"opportunity\\"`) && pipeline.includes("direction: DESC"));
expect("a gallery is cards", (files.get("_views/goals.base") ?? "").includes("type: cards"));
expect("a calendar is sorted by its date", (files.get("_views/meetings.base") ?? "").includes("property: note.opened_at"));
expect("a filter becomes a Bases expression", (files.get("_views/open-decisions.base") ?? "").includes(`note.status == \\"open\\"`));
expect("in becomes an or of equalities", filterLines({ field: "status", op: "in", value: "live|building" }, "").join("\n") === `- or:\n    - "note.status == \\"live\\""\n    - "note.status == \\"building\\""`);
const timeline: SavedView = { id: "t", title: "T", record: "goal", scope: "personal", owner: "p", layout: "timeline", fields: ["statement"], start_field: "due", end_field: "status_at" };
expect("a timeline is sorted by its start", baseForView(timeline).includes("property: note.due"));

const home = files.get("Home.md") ?? "";
expect("the home note names the business, its promise and embeds every saved view", home.startsWith("# Steadfast Coaching") && home.includes("> We help busy parents") && home.includes("![[_views/sales-pipeline.base]]"));
expect("the mirror is the same on a second read", JSON.stringify([...mirrorVenture(venture).files]) === JSON.stringify([...files]));

const out = mkdtempSync(join(tmpdir(), "naive-obsidian-"));
try {
  const folder = writeMirror(out, id, files);
  expect("the mirror is written under the business's id with its marker", folder === join(out, "steadfast") && existsSync(join(folder, MARKER)) && existsSync(join(folder, "customers/c-001.md")));
  writeFileSync(join(folder, "stale.md"), "left from an earlier run");
  writeMirror(out, id, files);
  expect("a rerun replaces the folder it wrote", !existsSync(join(folder, "stale.md")) && readFileSync(join(folder, "customers/c-001.md"), "utf8") === client);
  mkdirSync(join(out, "mine"));
  writeFileSync(join(out, "mine", "note.md"), "a person's own note");
  let refused = false;
  try { writeMirror(out, "mine", files); } catch { refused = true; }
  expect("a folder a person made is refused and left as it was", refused && readdirSync(join(out, "mine")).join() === "note.md");
  const cli = spawnSync(process.execPath, [join(root, "packages/naive/src/interfaces/cli/naive.ts"), "obsidian", venture, "--out", join(out, "cli"), "--json"], { encoding: "utf8" });
  const report = cli.status === 0 ? JSON.parse(cli.stdout) as { notes: number; bases: number } : null;
  expect("naive obsidian writes the mirror and reports it", !!report && report.notes === notes.length + 1 && existsSync(join(out, "cli/steadfast/Home.md")));
} finally {
  rmSync(out, { recursive: true, force: true });
}

if (failed) {
  console.log(`${failed} test(s) failed`);
  process.exit(1);
}
