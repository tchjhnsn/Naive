// Breaks check-napcs on copies (EE-293). Each reference case copies napcs.json and the references files into a small
// EE_ROOT, breaks one rule, and expects the check to name it. Each classification case writes a small venture with a
// product card and a service offer and runs the check on it. The repository passes, and so do the example ventures.
//
//   node packages/naive/src/checks/check-napcs-test.ts

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Napcs } from "../records/types/records.d.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
const CHECK = join(repo, "packages/naive/src/checks/check-napcs.ts");
const NAPCS = "packages/naive/src/functions/napcs.json";
const LAYERS = "packages/naive/src/records/layers";
const REFERENCES = readdirSync(join(repo, LAYERS)).map((l) => `${LAYERS}/${l}/references/references.json`).filter((f) => existsSync(join(repo, f)));
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "check-napcs-test-"));
const run = (env: Record<string, string> = {}, args: string[] = []) => {
  const r = spawnSync(process.execPath, [CHECK, ...args], { encoding: "utf8", env: { ...process.env, ...env } });
  return { status: r.status, out: r.stdout + r.stderr };
};
const original = JSON.parse(readFileSync(join(repo, NAPCS), "utf8")) as Napcs;

let n = 0;
/** A copy of the repository's files with napcs.json changed, run through the check. */
function broken(change: (_n: Napcs) => void) {
  const root = join(tmp, `r-${++n}`);
  for (const f of REFERENCES) { mkdirSync(dirname(join(root, f)), { recursive: true }); cpSync(join(repo, f), join(root, f)); }
  const copy = structuredClone(original); change(copy);
  mkdirSync(dirname(join(root, NAPCS)), { recursive: true });
  writeFileSync(join(root, NAPCS), JSON.stringify(copy, null, 2) + "\n");
  return run({ EE_ROOT: root });
}
const code = (x: Napcs, c: string) => {
  const e = x.codes.find((y) => y.code === c);
  if (!e) throw new Error(`no code ${c} in napcs.json`);
  return e;
};
const fails = (name: string, change: (_n: Napcs) => void, says: RegExp) => {
  const r = broken(change);
  t(name, r.status === 1 && says.test(r.out), r);
};

const clean = run();
t("the repository's NAPCS passes", clean.status === 0 && /NAPCS 2022: 1072 trilateral products/.test(clean.out), clean);

fails("an unknown field fails the schema", (x) => { Object.assign(code(x, "51301010102"), { definition: "x" }); }, /additional|definition/i);
fails("a title with a space at its end fails the schema", (x) => { code(x, "51301010102").title += " "; }, /title: .*does not match/);
fails("a code of four digits fails the schema", (x) => { code(x, "51301010102").code = "5130"; }, /code: .*does not match/);
fails("a source that is not a reference id", (x) => { x.source = "made-up-source"; }, /source made-up-source is not a reference id/);
fails("a code listed twice", (x) => { x.codes.push({ ...code(x, "51301010102"), title: "Another title" }); }, /code 51301010102 is listed twice/);
fails("a level that does not agree with the code", (x) => { code(x, "51301010102").level = 5; }, /51301010102 is level 5, but its code is level 6/);
fails("a code at a level the file does not list", (x) => { x.codes.push({ code: "513010101", title: "A subgroup", level: 5 }); }, /513010101 is level 5, which levels does not list/);
fails("a code whose parent is missing when the parent's level is held", (x) => { x.levels = [5, 6]; x.codes.push({ code: "513010101", title: "A subgroup", level: 5 }); }, /51101010101 has no parent: 511010101 is not in the file/);
t("napcs.json that cannot be read exits 2", (() => { const root = join(tmp, "missing"); mkdirSync(root); return run({ EE_ROOT: root }).status === 2; })());

/** A small venture with one product card and one service offer, each with the classification given. */
function venture(product: unknown, offer: unknown) {
  const dir = join(tmp, `v-${++n}`);
  mkdirSync(join(dir, "products"), { recursive: true });
  mkdirSync(join(dir, "service-delivery/offers"), { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "small", name: "Small" }));
  writeFileSync(join(dir, "products/app.json"), JSON.stringify({ id: "app", name: "App", ...(product ? { classification: product } : {}) }));
  writeFileSync(join(dir, "service-delivery/offers/setup.json"), JSON.stringify({ id: "setup", name: "Setup", ...(offer ? { classification: offer } : {}) }));
  return run({}, [dir]);
}
const software = { system: "napcs", code: "51301010102", label: "Published applications software" };
const none = venture(null, null);
t("a venture that classifies nothing passes", none.status === 0 && /ok {2}0 classifications in 1 venture/.test(none.out), none);
const good = venture(software, { system: "napcs", code: "47104010401" });
t("a product card and a service offer with codes the reference holds pass", good.status === 0 && /ok {2}2 classifications in 1 venture/.test(good.out), good);
const unknown = venture({ system: "napcs", code: "99999999999" }, null);
t("a product card whose code the reference lacks fails, naming the file", unknown.status === 1 && /products\/app\.json: classification code 99999999999 is not in NAPCS 2022/.test(unknown.out), unknown);
const offer = venture(null, { system: "napcs", code: "513010101" });
t("a service offer whose code is a level the reference does not hold fails", offer.status === 1 && /service-delivery\/offers\/setup\.json: classification code 513010101 is not in NAPCS 2022/.test(offer.out), offer);
const label = venture({ ...software, label: "Apps" }, null);
t("a label that is not the code's title warns and passes", label.status === 0 && /warning: .*label "Apps" is not the title of 51301010102, "Published applications software"/.test(label.out), label);
const examples = run({}, [join(repo, "packages/naive/src/records/examples")]);
t("the example ventures' classifications are all in the reference", examples.status === 0 && /ok {2}3 classifications/.test(examples.out), examples);

type Report = { ok: boolean; levels: Record<string, number>; classifications: { code: string }[] };
const parse = (out: string): Report | null => { try { return JSON.parse(out) as Report; } catch { return null; } };
const j = parse(run({}, [join(repo, "packages/naive/src/records/examples"), "--json"]).out);
t("--json counts the trilateral products and lists the classifications", j?.ok === true && j.levels["trilateral product"] === 1072 && j.classifications.length === 3, j);

rmSync(tmp, { recursive: true, force: true });
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("check-napcs: every rule fails on a copy that breaks it, and a classification the reference lacks fails");
