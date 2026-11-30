// Breaks check-experiments on copies. Each case copies the experiment catalog, the phase modules, the site's
// marketing matrix, the data model, pre-registration.schema.json and the references files into a small EE_ROOT,
// breaks one rule, and expects the check to name it. The repository passes.
//
//   node packages/naive/src/checks/check-experiments-test.ts

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { ExperimentCatalog } from "../records/types/records.d.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
const CHECK = join(repo, "packages/naive/src/checks/check-experiments.ts");
const CATALOG = "packages/naive/src/functions/strategy/experiments.json";
const MATRIX = "packages/naive/src/functions/marketing-and-sales/marketing/site/matrix.json";
const DATA_MODEL = "packages/naive/src/records/data-model.json";
const PRE_REGISTRATION = "packages/naive/src/records/pre-registration.schema.json";
const PHASES = "packages/naive/src/phases";
const LAYERS = "packages/naive/src/records/layers";
const REFERENCES = readdirSync(join(repo, LAYERS)).map((l) => `${LAYERS}/${l}/references/references.json`).filter((f) => existsSync(join(repo, f)));
const PHASE_FILES = readdirSync(join(repo, PHASES)).map((p) => `${PHASES}/${p}/phase.json`).filter((f) => existsSync(join(repo, f)));
const COPIED = [CATALOG, MATRIX, DATA_MODEL, PRE_REGISTRATION, ...PHASE_FILES, ...REFERENCES];
type Experiment = ExperimentCatalog["experiments"][number];

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "check-experiments-test-"));
const run = (env: Record<string, string> = {}) => {
  const r = spawnSync(process.execPath, [CHECK], { encoding: "utf8", env: { ...process.env, ...env } });
  return { status: r.status, out: r.stdout + r.stderr };
};
const original = JSON.parse(readFileSync(join(repo, CATALOG), "utf8")) as ExperimentCatalog;

let n = 0;
/** A copy of the repository's files with the catalog changed, run through the check. */
function broken(change: (_c: ExperimentCatalog) => void) {
  const root = join(tmp, `r-${++n}`);
  for (const f of COPIED) { mkdirSync(dirname(join(root, f)), { recursive: true }); cpSync(join(repo, f), join(root, f)); }
  const c = structuredClone(original); change(c);
  writeFileSync(join(root, CATALOG), JSON.stringify(c, null, 2) + "\n");
  return run({ EE_ROOT: root });
}
const experiment = (c: ExperimentCatalog, id: string): Experiment => {
  const e = c.experiments.find((x) => x.id === id);
  if (!e) throw new Error(`no experiment ${id} in the catalog`);
  return e;
};
const fails = (name: string, change: (_c: ExperimentCatalog) => void, says: RegExp) => {
  const r = broken(change);
  t(name, r.status === 1 && says.test(r.out), r);
};

const clean = run();
t("the repository's catalog passes and reports what is still unconfirmed",
  clean.status === 0 && /of the book's 44 experiments/.test(clean.out) && /titles still to confirm/.test(clean.out), clean);
t("the copy passes unchanged", broken(() => {}).status === 0);

// The design names these for Discovery D4 and Validation V2a (docs/design/PHASES_SUBPHASES_AND_PLAYBOOKS_2026-11-30.md).
const NAMED = ["customer-interview", "search-trend-analysis", "explainer-video", "simple-landing-page", "paper-prototype", "boomerang", "discussion-forum",
  "pre-sale", "mock-sale", "letter-of-intent", "crowdfunding", "concierge", "wizard-of-oz", "single-feature-product", "demo-with-feedback", "paid-pilot", "price-landing-page"];
const missing = NAMED.filter((id) => !original.experiments.some((e) => e.id === id));
t("the catalog holds every experiment the design names for D4 and V2a", missing.length === 0, missing);
t("every title is still marked unconfirmed, since nobody has read the book", original.experiments.every((e) => !e.title_confirmed && e.scores_estimated));

fails("an unknown field fails the schema", (c) => { Object.assign(experiment(c, "boomerang"), { text: "x" }); }, /additional|text/i);
fails("a source that is not a reference id", (c) => { c.source = "no-such-book"; }, /source no-such-book is not a reference id/);
fails("an experiment id listed twice", (c) => { c.experiments.push(structuredClone(experiment(c, "concierge"))); }, /experiment concierge is listed twice/);
fails("a theme listed twice", (c) => { c.themes.push(structuredClone(c.themes[0])); }, /theme desirability is listed twice/);
fails("a scale whose range does not ascend", (c) => { c.scales[0].range = [5, 1]; }, /scale cost has range \[5, 1\], whose lowest score is not below its highest/);
fails("more experiments than the book has", (c) => { c.book_experiments = 3; }, /more than the 3 the book has/);
fails("a theme no experiment tests", (c) => { c.themes.push({ id: "legality", means: "May we sell it?" }); }, /theme legality is listed but no experiment tests it/);
fails("an experiment in a phase that is not a phase module", (c) => { experiment(c, "concierge").phase = "retention"; }, /experiment concierge is in phase retention, which is not a phase module/);
fails("an experiment testing a theme the catalog does not list", (c) => { experiment(c, "concierge").themes = ["legality"]; }, /experiment concierge tests legality, which is not a theme the catalog lists/);
fails("a score outside its scale's range", (c) => { experiment(c, "boomerang").cost = 9; }, /experiment boomerang scores 9 for cost, outside the scale's range \[1, 5\]/);
fails("a page kind the site does not have", (c) => { experiment(c, "pre-sale").page_kind = "waitlist"; }, /experiment pre-sale needs a waitlist page, which is not a page kind the site has/);
fails("a page on an experiment that is not public", (c) => { experiment(c, "pre-sale").public = false; }, /experiment pre-sale needs a pricing page but is not public/);
fails("a record type the data model lacks", (c) => { experiment(c, "concierge").writes = ["pre-registration", "waitlist-entry"]; }, /experiment concierge writes waitlist-entry, which is not a record type/);
fails("an experiment that does not write its pre-registration", (c) => { experiment(c, "concierge").writes = ["validation-feedback"]; }, /experiment concierge does not write pre-registration/);
fails("a confirmed title with no locator", (c) => { experiment(c, "concierge").title_confirmed = true; }, /experiment concierge has a confirmed title but names no locator/);
fails("scores called confirmed while the title is not", (c) => { experiment(c, "concierge").scores_estimated = false; }, /experiment concierge calls its scores confirmed while its title is not/);
fails("an example threshold whose operator a pre-registration cannot carry", (c) => { experiment(c, "concierge").pre_registration.measures[0].example_threshold.operator = "~="; }, /compares with "~=", which is not an operator .*pre-registration\.schema\.json allows/);
fails("an on_pass action a pre-registration cannot carry", (c) => { experiment(c, "concierge").pre_registration.on_pass.action = "sprint"; }, /on_pass takes action "sprint", which is not an action .*pre-registration\.schema\.json allows/);
fails("a measure id listed twice in one template", (c) => { const t = experiment(c, "concierge").pre_registration; t.measures.push(structuredClone(t.measures[0])); }, /pre_registration measure repeat-requests is listed twice/);
fails("an assumption id listed twice in one template", (c) => { const t = experiment(c, "concierge").pre_registration; t.assumptions.push(structuredClone(t.assumptions[0])); }, /pre_registration assumption outcome-is-the-point is listed twice/);

rmSync(tmp, { recursive: true, force: true });
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("check-experiments: all cases pass");
