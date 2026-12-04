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
import { CATALOG, DEPARTMENTS, ENUM_SCHEMA, LAYERS } from "./check-audience.ts";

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

/** A small copy of the repository: the catalog, the enum, the departments, and every layer's references. */
function copyRoot(root: string) {
  for (const f of [CATALOG, ENUM_SCHEMA, DEPARTMENTS]) {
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

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
