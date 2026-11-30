// Breaks check-naics on copies (EE-278). Each case copies naics.json and the references files into a small EE_ROOT,
// breaks one rule, and expects the check to name it. The repository passes, with the three ranged sectors as the
// parents of their subsectors and titles Census repeats between levels.
//
//   node packages/naive/src/checks/check-naics-test.ts

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Naics } from "../records/types/records.d.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
const CHECK = join(repo, "packages/naive/src/checks/check-naics.ts");
const NAICS = "packages/naive/src/functions/naics.json";
const LAYERS = "packages/naive/src/records/layers";
const REFERENCES = readdirSync(join(repo, LAYERS)).map((l) => `${LAYERS}/${l}/references/references.json`).filter((f) => existsSync(join(repo, f)));
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "check-naics-test-"));
const run = (env: Record<string, string> = {}, args: string[] = []) => {
  const r = spawnSync(process.execPath, [CHECK, ...args], { encoding: "utf8", env: { ...process.env, ...env } });
  return { status: r.status, out: r.stdout + r.stderr };
};
const original = JSON.parse(readFileSync(join(repo, NAICS), "utf8")) as Naics;

let n = 0;
/** A copy of the repository's files with naics.json changed, run through the check. */
function broken(change: (_n: Naics) => void, args: string[] = []) {
  const root = join(tmp, `r-${++n}`);
  for (const f of REFERENCES) { mkdirSync(dirname(join(root, f)), { recursive: true }); cpSync(join(repo, f), join(root, f)); }
  const copy = structuredClone(original); change(copy);
  mkdirSync(dirname(join(root, NAICS)), { recursive: true });
  writeFileSync(join(root, NAICS), JSON.stringify(copy, null, 2) + "\n");
  return run({ EE_ROOT: root }, args);
}
const code = (x: Naics, c: string) => {
  const e = x.codes.find((y) => y.code === c);
  if (!e) throw new Error(`no code ${c} in naics.json`);
  return e;
};
const fails = (name: string, change: (_n: Naics) => void, says: RegExp) => {
  const r = broken(change);
  t(name, r.status === 1 && says.test(r.out), r);
};

const clean = run();
t("the repository's NAICS passes", clean.status === 0 && /20 sectors, 96 subsectors, 308 industry groups, 689 NAICS industries, 1012 national industries/.test(clean.out), clean);
t("a title Census repeats at two levels is allowed (11111 and 111110)", clean.status === 0 && code(original, "11111").title === code(original, "111110").title);

fails("an unknown field fails the schema", (x) => { Object.assign(code(x, "111"), { description: "x" }); }, /additional|description/i);
fails("a title with a space at its end fails the schema", (x) => { code(x, "111").title += " "; }, /title: .*does not match/);
fails("a level outside 2 to 6 fails the schema", (x) => { Object.assign(code(x, "111"), { level: 7 }); }, /level: /);
fails("a sector code of three digits fails the schema", (x) => { code(x, "111").level = 2; }, /code: .*does not match/);
fails("a source that is not a reference id", (x) => { x.source = "made-up-source"; }, /source made-up-source is not a reference id/);
fails("a code listed twice", (x) => { x.codes.push({ ...code(x, "111110"), title: "Another title" }); }, /code 111110 is listed twice/);
fails("a level that does not agree with the code", (x) => { code(x, "1111").level = 5; }, /1111 is level 5, but its code is level 4/);
fails("a range given a level other than 2 fails the schema", (x) => { code(x, "31-33").level = 3; }, /code: .*does not match/);
fails("a code whose parent is missing", (x) => { x.codes = x.codes.filter((c) => c.code !== "1113"); }, /11131 has no parent: 1113 is not in the file/);
fails("a subsector whose ranged sector is missing", (x) => { x.codes = x.codes.filter((c) => c.code !== "31-33"); }, /311 has no parent: 31 is not in the file/);
t("naics.json that cannot be read exits 2", (() => { const root = join(tmp, "missing"); mkdirSync(root); return run({ EE_ROOT: root }).status === 2; })());

type Report = { ok: boolean; levels: Record<string, number>; sectors: { code: string; subsectors: number }[] };
const parse = (out: string): Report | null => { try { return JSON.parse(out) as Report; } catch { return null; } };
const j = parse(run({}, ["--json"]).out);
t("--json counts each level and each of the 20 sectors", j?.ok === true && j.levels.sectors === 20 && j.levels["national industries"] === 1012 && j.sectors.length === 20, j?.levels);
t("--json counts Manufacturing's subsectors under the range 31-33", j?.sectors.find((s) => s.code === "31-33")?.subsectors === 21, j?.sectors.find((s) => s.code === "31-33"));

rmSync(tmp, { recursive: true, force: true });
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("check-naics: every rule fails on a copy that breaks it");
