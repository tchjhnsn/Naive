// Tests check-statements (EE-299). The pure rules run on the shipped catalog with one rule broken on a copy each
// time, the shipped catalog and document catalog pass through the command, and the schema refuses a line with no
// label and a role outside the XBRL label roles.
//
//   node packages/naive/src/checks/check-statements-test.ts

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateValue } from "../records/validate.ts";
import { catalogProblems, documentProblems } from "./check-statements.ts";
import { CONCEPTS } from "./check-financial-facts.ts";
import { CATALOG as DOCUMENTS } from "./check-documents.ts";
import { STATEMENTS } from "../engine/statements.ts";
import type { ConceptCatalog, DocumentCatalog, StatementCatalog } from "../records/types/records.d.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
const CHECK = join(repo, "packages/naive/src/checks/check-statements.ts");
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const json = <T>(file: string): T => JSON.parse(readFileSync(join(repo, file), "utf8")) as T;

const catalog = json<StatementCatalog>(STATEMENTS);
const concepts = json<ConceptCatalog>(CONCEPTS);
const documents = json<DocumentCatalog>(DOCUMENTS);
const refs = new Set(catalog.statements.flatMap((s) => s.sources));

t("the shipped catalog holds together", catalogProblems(catalog, concepts, refs).length === 0, catalogProblems(catalog, concepts, refs));
t("the document catalog names only statements this catalog has", documentProblems(documents, catalog).length === 0, documentProblems(documents, catalog));
t("the four statements of a full set are shipped (ASC 205-10-45-1A)",
  ["balance-sheet", "income-statement", "cash-flow-statement", "statement-of-changes-in-equity"].every((id) => catalog.statements.some((s) => s.id === id)));
t("the balance sheet is an instant and the other three a duration",
  catalog.statements.every((s) => (s.id === "balance-sheet") === (s.period_type === "instant")));
t("every statement names its IFRS equivalent", catalog.statements.every((s) => typeof s.ifrs_name === "string" && s.ifrs_name.length > 0));
t("no line is computed: a total is a concept like any other",
  catalog.statements.every((s) => s.lines.every((l) => l.role !== "total" || typeof l.concept === "string")));

const broken = (change: (_c: StatementCatalog) => void): string => {
  const c = structuredClone(catalog);
  change(c);
  return catalogProblems(c, concepts, refs).join("\n");
};
const fails = (name: string, change: (_c: StatementCatalog) => void, says: RegExp) => { const out = broken(change); t(name, says.test(out), out); };

fails("a statement listed twice", (c) => { c.statements.push(c.statements[0]); }, /statement balance-sheet is listed twice/);
fails("a source no layer holds", (c) => { c.statements[0].sources.push("made-up"); }, /names source made-up, which is not a reference id/);
fails("a line listed twice", (c) => { c.statements[0].lines.push(c.statements[0].lines[2]); }, /lists line cash twice/);
fails("a concept the catalog lacks", (c) => { c.statements[0].lines[2].concept = "us-gaap:NotAConcept"; }, /which the concept catalog .* does not have/);
fails("an instant concept on a duration statement", (c) => {
  const s = c.statements.find((x) => x.id === "income-statement") as StatementCatalog["statements"][number];
  s.lines[0].concept = "us-gaap:Assets";
}, /which is instant, and the statement is duration/);
fails("a duration concept on an instant statement", (c) => { c.statements[0].lines[2].concept = "us-gaap:Revenues"; }, /which is duration, and the statement is instant/);
fails("a period-start line whose concept is a duration", (c) => {
  const s = c.statements.find((x) => x.id === "statement-of-changes-in-equity") as StatementCatalog["statements"][number];
  s.lines[0].concept = "us-gaap:Revenues";
}, /a period-start line reads an instant at one end of the period/);
fails("one concept read twice in one role", (c) => {
  const s = c.statements.find((x) => x.id === "income-statement") as StatementCatalog["statements"][number];
  s.lines.push({ id: "again", label: "Revenues again", level: 0, concept: "us-gaap:Revenues", role: "total" });
}, /reports us-gaap:Revenues as total twice/);
t("one concept read in two roles is fine, which is how an opening and a closing balance share one concept",
  broken((c) => {
    const s = c.statements.find((x) => x.id === "cash-flow-statement") as StatementCatalog["statements"][number];
    s.lines = s.lines.filter((l) => l.id !== "cash-at-end");
  }) === "");
fails("a heading that carries a label role", (c) => { c.statements[0].lines[0].role = "total"; }, /is a heading and carries the role total/);
fails("a statement that is every line a heading", (c) => {
  const s = c.statements.find((x) => x.id === "statement-of-changes-in-equity") as StatementCatalog["statements"][number];
  for (const l of s.lines) l.concept = null;
}, /is every line a heading, so it reports nothing/);

const docFails = (name: string, change: (_d: DocumentCatalog) => void, says: RegExp) => {
  const d = structuredClone(documents);
  change(d);
  const out = documentProblems(d, catalog).join("\n");
  t(name, says.test(out), out);
};
docFails("a document section naming a statement the catalog lacks", (d) => {
  const k = d.kinds.find((x) => x.id === "balance-sheet") as DocumentCatalog["kinds"][number];
  (k.sections as { statement?: string }[])[0].statement = "trial-balance";
}, /lays out the trial-balance statement, which .* does not have/);

// The schema.
const schemaFails = (name: string, change: (_c: StatementCatalog) => void) => {
  const c = structuredClone(catalog);
  change(c);
  t(name, validateValue("statement-catalog.schema.json", c).status !== 0);
};
schemaFails("a line with no label", (c) => { delete (c.statements[0].lines[0] as { label?: string }).label; });
schemaFails("a role outside the XBRL label roles", (c) => { (c.statements[0].lines[2] as { role?: string }).role = "subtotal"; });
schemaFails("a concept that is not a QName", (c) => { (c.statements[0].lines[2] as { concept?: string }).concept = "Assets"; });
schemaFails("a statement with no lines", (c) => { c.statements[0].lines = []; });

// The command on the repository as it stands.
const run = spawnSync(process.execPath, [CHECK, "--json"], { cwd: repo, encoding: "utf8" });
const out = JSON.parse(run.stdout) as { ok: boolean; statements: number; lines: number; errors: string[] };
t("the command passes on the repository", run.status === 0 && out.ok, out.errors);
t("it counts every statement and every line", out.statements === catalog.statements.length && out.lines === catalog.statements.reduce((n, s) => n + s.lines.length, 0));

console.log(failed ? `\n${failed} failed` : "\nall passed");
if (failed) process.exitCode = 1;
