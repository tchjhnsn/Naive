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
const TBI = "bland-osterwalder-2019-testing-business-ideas";
const RSB = "kromer-2026-real-startup-book";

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
t("the repository's catalog passes and reports its spread",
  clean.status === 0 && /44 of the 44 in bland-osterwalder/.test(clean.out) && /0 titles unconfirmed/.test(clean.out), clean);
t("the copy passes unchanged", broken(() => {}).status === 0);

// Every title the Experiment Library poster holds, in its order, read off the poster with its type.
const POSTER: [string, string][] = [
  ["customer-interview", "exploration"], ["expert-stakeholder-interviews", "exploration"],
  ["partner-supplier-interviews", "exploration"], ["a-day-in-the-life", "exploration"], ["discovery-survey", "exploration"],
  ["search-trend-analysis", "data-analysis"], ["web-traffic-analysis", "data-analysis"], ["discussion-forums", "data-analysis"],
  ["sales-force-feedback", "data-analysis"], ["customer-support-analysis", "data-analysis"],
  ["online-ad", "interest-discovery"], ["link-tracking", "interest-discovery"], ["404-test", "interest-discovery"],
  ["feature-stub", "interest-discovery"], ["email-campaign", "interest-discovery"],
  ["social-media-campaign", "interest-discovery"], ["referral-program", "interest-discovery"],
  ["3d-print", "discussion-prototypes"], ["paper-prototype", "discussion-prototypes"], ["storyboard", "discussion-prototypes"],
  ["data-sheet", "discussion-prototypes"], ["brochure", "discussion-prototypes"], ["explainer-video", "discussion-prototypes"],
  ["boomerang", "discussion-prototypes"], ["pretend-to-own", "discussion-prototypes"],
  ["product-box", "preference-and-prioritization-discovery"], ["speed-boat", "preference-and-prioritization-discovery"],
  ["card-sorting", "preference-and-prioritization-discovery"], ["buy-a-feature", "preference-and-prioritization-discovery"],
  ["clickable-prototype", "interaction-prototypes"], ["single-feature-mvp", "interaction-prototypes"],
  ["mash-up", "interaction-prototypes"], ["concierge", "interaction-prototypes"], ["life-sized-prototype", "interaction-prototypes"],
  ["simple-landing-page", "call-to-action"], ["crowdfunding", "call-to-action"], ["split-test", "call-to-action"],
  ["presale", "call-to-action"], ["validation-survey", "call-to-action"],
  ["wizard-of-oz", "simulation"], ["mock-sale", "simulation"], ["letter-of-intent", "simulation"],
  ["pop-up-store", "simulation"], ["extreme-programming-spike", "simulation"],
];
const missing = POSTER.filter(([id]) => !original.experiments.some((e) => e.id === id));
t("all 44 of the Experiment Library's experiments are in the catalog", POSTER.length === 44 && missing.length === 0, missing);
t("each is filed under the type the poster files it under",
  POSTER.every(([id, type]) => original.experiments.find((e) => e.id === id)?.type === type),
  POSTER.filter(([id, type]) => original.experiments.find((e) => e.id === id)?.type !== type));
t("each names the poster as a source, with where on it, and so is confirmed and unestimated",
  POSTER.every(([id]) => {
    const e = experiment(original, id);
    const s = e.sources.find((x) => x.ref === TBI);
    return !!s?.locator && e.title_confirmed && !e.scores_estimated;
  }));

// The design names the experiments that fit Discovery D4 and Validation V2a by title and id. Reading
// the ids back out of it rather than copying them here is what keeps the two documents from drifting,
// which is how the design came to name two experiments neither source book holds.
const DESIGN = "docs/design/PHASES_SUBPHASES_AND_PLAYBOOKS_2026-11-30.md";
const design = readFileSync(join(repo, DESIGN), "utf8");
const named = [...design.matchAll(/^Experiments from the catalog[^\n]*$/gm)]
  .flatMap((m) => [...m[0].matchAll(/`([a-z0-9-]+)`/g)].map((x) => x[1]))
  .filter((id) => id !== "packages/naive/src/functions/strategy/experiments.json");
t(`every experiment ${DESIGN} names for D4 and V2a is in the catalog`,
  named.length >= 15 && named.every((id) => original.experiments.some((e) => e.id === id)),
  { named, missing: named.filter((id) => !original.experiments.some((e) => e.id === id)) });

t("the one experiment no book scores keeps its scores marked as estimates",
  original.experiments.filter((e) => !e.sources.some((s) => s.ref === TBI)).every((e) => e.scores_estimated && e.sources.some((s) => s.ref === RSB)));
t("every template carries the criticality and uncertainty a pre-registration assumption requires",
  original.experiments.every((e) => e.pre_registration.assumptions.every((a) => ["high", "medium", "low"].includes(a.criticality) && ["high", "medium", "low"].includes(a.uncertainty))));
t("every source records the name that book gives it and how closely it matches",
  original.experiments.every((e) => e.sources.length > 0 && e.sources.every((s) => s.name.length > 0 && ["same-name", "same-method"].includes(s.match))));

fails("an unknown field fails the schema", (c) => { Object.assign(experiment(c, "boomerang"), { text: "x" }); }, /additional|text/i);
fails("a catalog source that is not a reference id", (c) => { c.source = "no-such-book"; }, /source no-such-book is not a reference id/);
fails("an experiment id listed twice", (c) => { c.experiments.push(structuredClone(experiment(c, "concierge"))); }, /experiment concierge is listed twice/);
fails("a theme listed twice", (c) => { c.themes.push(structuredClone(c.themes[0])); }, /theme desirability is listed twice/);
fails("a type listed twice", (c) => { c.types.push(structuredClone(c.types[0])); }, /type exploration is listed twice/);
fails("a scale whose range does not ascend", (c) => { c.scales[0].range = [5, 1]; }, /scale cost has range \[5, 1\], whose lowest score is not below its highest/);
fails("more experiments from the book than the book has", (c) => { c.book_experiments = 10; }, /44 experiments name bland-osterwalder.*more than the 10 that book has/);
fails("an experiment from another book counted against the book's budget", (c) => {
  experiment(c, "demo-pitch").sources.push({ ref: TBI, name: "Demo Pitch", match: "same-name", locator: "Experiment Library poster, Validation, Simulation" });
}, /45 experiments name bland-osterwalder.*more than the 44/);
fails("a theme no experiment tests", (c) => { c.themes.push({ id: "legality", means: "May we sell it?" }); }, /theme legality is listed but no experiment tests it/);
fails("a type no experiment is filed under", (c) => { c.types.push({ id: "field-trials", phase: "discovery", means: "Trying it outdoors." }); }, /type field-trials is listed but no experiment is filed under it/);
fails("a type in a phase that is not a phase module", (c) => { c.types[0].phase = "retention"; }, /type exploration is in phase retention, which is not a phase module/);
fails("an experiment filed under a type the catalog lacks", (c) => { experiment(c, "concierge").type = "interviews"; }, /experiment concierge is filed under interviews, which is not a type the catalog lists/);
fails("an experiment whose phase is not its type's phase", (c) => { experiment(c, "concierge").phase = "discovery"; }, /experiment concierge is in phase discovery but is filed under interaction-prototypes, which is a validation type/);
fails("an experiment testing a theme the catalog does not list", (c) => { experiment(c, "concierge").themes = ["legality"]; }, /experiment concierge tests legality, which is not a theme the catalog lists/);
fails("a score outside its scale's range", (c) => { experiment(c, "boomerang").cost = 9; }, /experiment boomerang scores 9 for cost, outside the scale's range \[1, 5\]/);
fails("a page kind the site does not have", (c) => { experiment(c, "presale").page_kind = "waitlist"; }, /experiment presale needs a waitlist page, which is not a page kind the site has/);
fails("a page on an experiment that is not public", (c) => { experiment(c, "presale").public = false; }, /experiment presale needs a pricing page but is not public/);
fails("a record type the data model lacks", (c) => { experiment(c, "concierge").writes = ["pre-registration", "waitlist-entry"]; }, /experiment concierge writes waitlist-entry, which is not a record type/);
fails("an experiment that does not write its pre-registration", (c) => { experiment(c, "concierge").writes = ["validation-feedback"]; }, /experiment concierge does not write pre-registration/);
fails("a source that is not a reference id", (c) => { experiment(c, "concierge").sources[0].ref = "no-such-book"; }, /experiment concierge cites no-such-book, which is not a reference id/);
fails("the same source named twice", (c) => { const e = experiment(c, "concierge"); e.sources.push(structuredClone(e.sources[0])); }, /experiment concierge source bland-osterwalder.* is listed twice/);
fails("a confirmed title with no located source", (c) => { for (const s of experiment(c, "concierge").sources) delete s.locator; }, /experiment concierge has a confirmed title but no source says where/);
fails("scores called read-from-the-book with no located source for it", (c) => {
  const e = experiment(c, "concierge");
  e.sources = e.sources.filter((s) => s.ref !== TBI);
}, /experiment concierge says its scores are not estimates, but it has no located bland-osterwalder/);
fails("a measure id listed twice in one template", (c) => { const p = experiment(c, "concierge").pre_registration; p.measures.push(structuredClone(p.measures[0])); }, /pre_registration measure repeat-requests is listed twice/);
fails("an assumption id listed twice in one template", (c) => { const p = experiment(c, "concierge").pre_registration; p.assumptions.push(structuredClone(p.assumptions[0])); }, /pre_registration assumption outcome-is-the-point is listed twice/);
fails("a scale id listed twice", (c) => { c.scales.push(structuredClone(c.scales[0])); }, /scale cost is listed twice/);

// The template is put through pre-registration.schema.json as a registered plan, so every rule that
// record has reaches the catalog, including ones nothing here copies.
fails("an example threshold whose operator a pre-registration cannot carry", (c) => { experiment(c, "concierge").pre_registration.measures[0].example_threshold.operator = "~="; }, /pre_registration is not a .*pre-registration\.schema\.json:.*operator/);
fails("an on_pass action a pre-registration cannot carry", (c) => { experiment(c, "concierge").pre_registration.on_pass.action = "sprint"; }, /pre_registration is not a .*pre-registration\.schema\.json:.*on_pass/);
fails("an on_fail action a pre-registration cannot carry", (c) => { experiment(c, "concierge").pre_registration.on_fail.action = "sprint"; }, /pre_registration is not a .*pre-registration\.schema\.json:.*on_fail/);
fails("an assumption with no criticality, which a pre-registration requires in every status", (c) => {
  for (const a of experiment(c, "concierge").pre_registration.assumptions) delete (a as { criticality?: string }).criticality;
}, /additional|criticality/i);
fails("an assumption whose uncertainty is not one of the record's values", (c) => {
  experiment(c, "concierge").pre_registration.assumptions[0].uncertainty = "enormous" as "high";
}, /enormous|uncertainty/i);

rmSync(tmp, { recursive: true, force: true });
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("check-experiments: all cases pass");
