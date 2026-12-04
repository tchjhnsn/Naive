// Breaks check-audience on copies of the audience catalog (EE-303).
//
//   node packages/naive/src/checks/check-audience-test.ts
//
// Each case copies the catalog and the files it is held to into a small EE_ROOT, breaks one rule, and expects
// the check to name it. The generator case drafts the shipped catalog and expects it to pass its schema.

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { draft } from "../engine/generators/audiences.ts";
import type { AudienceCatalog } from "../records/types/records.d.ts";
import { CATALOG, DATA_MODEL, DEPARTMENTS, DOCUMENTS, ENUM_SCHEMA, LAYERS } from "./check-audience.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
const CHECK = join(repo, "packages/naive/src/checks/check-audience.ts");
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "check-audience-test-"));
const run = (args: string[] = [], env: Record<string, string> = {}) => {
  const r = spawnSync(process.execPath, [CHECK, ...args], { encoding: "utf8", env: { ...process.env, ...env } });
  return { status: r.status, out: r.stdout + r.stderr };
};
const original = JSON.parse(readFileSync(join(repo, CATALOG), "utf8")) as AudienceCatalog;

/** A small copy of the repository: the catalogs, the enum, the departments, the record schemas, and every layer's references. */
function copyRoot(root: string) {
  const schemas = readdirSync(join(repo, "packages/naive/src/records")).filter((f) => f.endsWith(".schema.json")).map((f) => `packages/naive/src/records/${f}`);
  for (const f of [CATALOG, ENUM_SCHEMA, DEPARTMENTS, DOCUMENTS, DATA_MODEL, ...schemas]) {
    mkdirSync(dirname(join(root, f)), { recursive: true });
    cpSync(join(repo, f), join(root, f));
  }
  for (const layer of readdirSync(join(repo, LAYERS))) {
    const rel = `${LAYERS}/${layer}/references/references.json`;
    if (!existsSync(join(repo, rel))) continue;
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    cpSync(join(repo, rel), join(root, rel));
  }
}

let n = 0;
type EnumSchema = { enum: string[] };
/** A copy of the repository's files with the catalog and the enum changed, run through the check. */
function broken(change: (_cat: AudienceCatalog, _enumSchema: EnumSchema) => void) {
  const root = join(tmp, `c-${++n}`);
  copyRoot(root);
  const cat = structuredClone(original);
  const enumSchema = JSON.parse(readFileSync(join(root, ENUM_SCHEMA), "utf8")) as EnumSchema;
  change(cat, enumSchema);
  writeFileSync(join(root, CATALOG), JSON.stringify(cat, null, 2) + "\n");
  writeFileSync(join(root, ENUM_SCHEMA), JSON.stringify(enumSchema, null, 2) + "\n");
  return run([], { EE_ROOT: root });
}
const fails = (name: string, change: (_cat: AudienceCatalog, _enumSchema: EnumSchema) => void, says: RegExp) => {
  const r = broken(change);
  t(name, r.status === 1 && says.test(r.out), r);
};
const audience = (cat: AudienceCatalog, id: string) => {
  const a = cat.audiences.find((x) => x.id === id);
  if (!a) throw new Error(`no audience ${id}`);
  return a;
};

const ok = run();
t("the repository's catalog passes", ok.status === 0 && /13 audiences/.test(ok.out), ok);

const drafted = draft(original);
t("the generator drafts the shipped catalog and names its file", drafted.ok === true && drafted.file === CATALOG && drafted.draft?.audiences.length === 13, drafted.errors);
t("the generator refuses a catalog with no audiences", draft({}).ok === false);

fails("a catalog that misses a required field", (cat) => { delete (audience(cat, "founder") as { needs?: string }).needs; }, /needs/);
fails("a catalog id the enum file does not list", (_cat, enumSchema) => { enumSchema.enum = enumSchema.enum.filter((id) => id !== "public"); }, /audience public is in the catalog and not in the audience enum/);
fails("an enum value the catalog does not list", (cat) => { cat.audiences = cat.audiences.filter((a) => a.id !== "public"); }, /audience public is in the audience enum and not in the catalog/);
fails("an audience listed twice", (cat) => { cat.audiences.push(structuredClone(audience(cat, "founder"))); }, /audience founder is listed twice/);
fails("a function that is not a department", (cat) => { audience(cat, "employee").function = "payroll"; }, /function payroll is not a departments\.json id/);
fails("a source that is not a reference id", (cat) => { audience(cat, "founder").sources = ["not-a-reference"]; }, /source not-a-reference is not a reference id/);

const VENTURE_SCHEMA = "packages/naive/src/records/venture.schema.json";
const PROBLEM_SCHEMA = "packages/naive/src/records/validation-problem.schema.json";
/** A copy with one record schema changed, run through the check. */
function marked(schemaRel: string, change: (_schema: { properties: Record<string, Record<string, unknown>> }) => void) {
  const root = join(tmp, `p-${++n}`);
  copyRoot(root);
  const schema = JSON.parse(readFileSync(join(root, schemaRel), "utf8")) as { properties: Record<string, Record<string, unknown>> };
  change(schema);
  writeFileSync(join(root, schemaRel), JSON.stringify(schema) + "\n");
  return run([], { EE_ROOT: root });
}
{
  const r = marked(VENTURE_SCHEMA, (s) => { s.properties.private = { const: true }; });
  t("a kind written outside the team may not read a private record", r.status === 1 && /kind site-copy/.test(r.out) && /marked private/.test(r.out) && !/kind software-requirements-spec/.test(r.out), r);
}
{
  const r = marked(VENTURE_SCHEMA, (s) => { s.properties.sensitive = { const: true }; });
  t("a kind written outside the team may not read a sensitive record", r.status === 1 && /kind site-copy/.test(r.out) && /marked sensitive/.test(r.out) && !/kind software-requirements-spec/.test(r.out), r);
}
{
  const r = marked(PROBLEM_SCHEMA, (s) => { s.properties.statement.private = true; });
  t("a kind written outside the team may not read a private field", r.status === 1 && /kind one-pager/.test(r.out) && /statement/.test(r.out) && /marked private/.test(r.out) && !/kind software-requirements-spec/.test(r.out), r);
}
{
  const r = marked(PROBLEM_SCHEMA, (s) => { s.properties.private_fields = { const: ["statement"] }; });
  t("a field named in private_fields is private", r.status === 1 && /kind one-pager/.test(r.out) && /reads statement, which is marked private/.test(r.out), r);
}

function venture(files: Record<string, unknown>, extra: (_dir: string) => void = () => {}) {
  const dir = join(tmp, `v-${++n}`);
  mkdirSync(join(dir, "artifacts"), { recursive: true });
  writeFileSync(join(dir, "venture.json"), "{}\n");
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, "artifacts", name), JSON.stringify(body) + "\n");
  extra(dir);
  return dir;
}
{
  const r = run([venture({ "note.json": { id: "note", document_kind: "one-pager", audience: ["public"] } })]);
  t("an artifact audience outside its kind is named", r.status === 1 && /audience public is outside one-pager/.test(r.out), r);
}
{
  const r = run([venture({ "note.json": { id: "note", audience: ["public"] } })]);
  t("an artifact with no document kind is not held to a kind", r.status === 1 && /written for public/.test(r.out) && !/outside/.test(r.out), r);
}
{
  const bare = venture({ "page.json": { id: "page", document_kind: "site-copy", audience: ["public"] } });
  const r = run([bare]);
  t("an artifact for the public needs a publication policy and approval", r.status === 1 && /governance\/publication-policy\.json is missing/.test(r.out) && /approved_by is missing/.test(r.out), r);
  const ready = venture({ "page.json": { id: "page", document_kind: "site-copy", audience: ["public"], approved_by: "Ada" } }, (dir) => {
    mkdirSync(join(dir, "governance"), { recursive: true });
    writeFileSync(join(dir, "governance/publication-policy.json"), "{}\n");
  });
  const okPublic = run([ready]);
  t("an artifact for the public with a policy and approval passes", okPublic.status === 0, okPublic);
}

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
