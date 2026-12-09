// Tests element state, level and effects over one venture folder made here (EE-190): what belongs to an element,
// each source of evidence (provenance writes and their data category, finished, failed and skipped runs, overdue
// schedules, stale records), propagation from strategy's competitor elements to the pipeline, and naive effects.
import { appendFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { runPromise, runSync } from "../core/effect/run.ts";
import { attachments, effectsGraph, evidenceOf, report, retirementsOf } from "./element-effects.ts";
import type { ElementReport } from "./element-effects.ts";
import { buildGraph, shippedInput, toJson } from "./element-graph.ts";
import { causeKey } from "./element-state.ts";
import type { ElementState } from "./element-state.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 800)}`}`); if (!ok) failed++; };

// The cases below are about the rules, so they run on the hand-written workflows the scenario was built for. The
// process workflows (one per APQC process, EE-226) feed almost every element from many absent ones, which would hide
// each rule under upstream causes; naive effects still reads the whole shipped graph, checked at the end.
const full = runSync(shippedInput());
const g = effectsGraph({ ...full, workflows: full.workflows.filter((w) => !/^\d/.test(w.id)) });
const att = attachments(g);
expect("an activity's workflows and record types are those of the steps that perform it", JSON.stringify(att.get("1.1.1.1")) === JSON.stringify({ workflows: ["strategy/competitor-review"], records: ["competitor"] }) && JSON.stringify(att.get("3.5.1.6")) === JSON.stringify({ workflows: ["marketing-and-sales/weekly-pipeline-review"], records: ["opportunity"] }), [att.get("1.1.1.1"), att.get("3.5.1.6")]);
expect("a function holds all its workflows and every record type they write", att.get("3.0")!.workflows.length === 5 && att.get("3.0")!.workflows.includes("marketing-and-sales/campaign-daily-review") && att.get("1.0")!.records.includes("competitor") && att.get("1.0")!.records.includes("goal") && !att.get("1.0")!.records.includes("telos"), att.get("1.0"));

const keys = (s: ElementState): string[] => (s.tag === "degraded" ? s.causes.map(causeKey) : []);
const dir = mkdtempSync(join(tmpdir(), "naive-effects-"));
const at = (day: number) => new Date(Date.UTC(2026, 5, day)).toISOString();
const by = async (now: string): Promise<Record<string, ElementReport>> => Object.fromEntries(report(g, await runPromise(evidenceOf(dir, now)), now).map((r) => [r.element.id, r]));
const write = (entity: string, route: string, day: number) => { mkdirSync(join(dir, entity, ".."), { recursive: true }); writeFileSync(join(dir, entity), "{}"); appendFileSync(join(dir, "provenance.jsonl"), `${JSON.stringify({ at: at(day), entity, route, activity: "write" })}\n`); };
const ran = (workflow: string, day: number, outcome = "done") => appendFileSync(join(dir, ".naive/workflow-runs.jsonl"), `${JSON.stringify({ workflow, at: at(day), outcome, by: "a" })}\n`);
try {
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", phase: "discovery", departments: ["strategy", "marketing-and-sales"] }));
  mkdirSync(join(dir, ".naive"));
  // The marketing and sales workflows wait on a live ICP (EE-217), and a workflow blocked on its prerequisites is
  // never due, so it could never be overdue either. The record goes in with no provenance line, because this file
  // derives every element's state from the log and an extra write would be extra evidence.
  mkdirSync(join(dir, "foundation/icp"), { recursive: true });
  writeFileSync(join(dir, "foundation/icp/primary.json"), JSON.stringify({ venture: "v", id: "primary", name: "Solo founder" }));
  const empty = await by(at(2));
  expect("with no records every element is absent at level 0", Object.values(empty).every((r) => r.effective.state.tag === "absent" && r.effective.level === 0) && Object.keys(empty).length === 25);

  write("sales/opportunities/o-1.json", "sales/opportunities/o-1", 1);
  appendFileSync(join(dir, "provenance.jsonl"), `${JSON.stringify({ at: at(1), entity: "competitors/draft.json", route: "purpose/competitor/draft", activity: "draft" })}\n`);
  ran("marketing-and-sales/weekly-pipeline-review", 2);
  const one = await by(at(3));
  // Intake waits on a live ICP and a live product (EE-217). With no product it is blocked, and a workflow blocked on
  // its prerequisites degrades the element it works for: the work cannot start.
  expect("a transactional record makes the element that writes it operating, and its blocked intake degrades it", one["3.5.1.2"].effective.own.tag === "degraded" && one["3.5.1.2"].effective.own.was === "operating"
    && keys(one["3.5.1.2"].effective.own).join() === "workflow-blocked:marketing-and-sales/intake" && one["3.5.1.2"].quality.level === 1, one["3.5.1.2"].effective);
  expect("a draft held for a person is not a record written", one["1.1.1.1"].effective.state.tag === "absent");
  expect("the pipeline operates on its own evidence, and is degraded because the competitor elements that feed it are absent", one["3.5.1.6"].effective.own.tag === "operating"
    && ["upstream:1.1.1.1", "upstream:1.1.1.2", "upstream:1.1.1.3"].every((k) => keys(one["3.5.1.6"].effective.state).includes(k)) && one["3.5.1.6"].effective.roots.includes("1.1.1.1"), one["3.5.1.6"].effective);

  // The product goes in like the ICP, with no provenance line, and intake is no longer blocked.
  mkdirSync(join(dir, "product"), { recursive: true });
  writeFileSync(join(dir, "product/naive.json"), JSON.stringify({ venture: "v", id: "naive", name: "Naive" }));
  write("competitors/acme.json", "purpose/competitor/acme", 3);
  for (const d of [3, 4, 5]) ran("strategy/competitor-review", d);
  const two = await by(at(6));
  expect("a master record and three finished runs make identifying competitors operating at level 3", two["1.1.1.1"].effective.own.tag === "operating" && two["1.1.1.1"].quality.level === 3, two["1.1.1.1"].quality);
  expect("once they operate the pipeline is no longer degraded, and its level is capped by the weakest element that feeds it", two["3.5.1.6"].effective.state.tag === "operating" && two["3.5.1.6"].effective.level === 1 && two["3.5.1.6"].why.some((w) => /1 finished run/.test(w)), two["3.5.1.6"]);
  expect("strategy is degraded by the functions the venture does not list, which feed it and are absent", keys(two["1.0"].effective.state).includes("upstream:2.0") && two["1.0"].why.length >= 2);

  const late = await by(at(10));
  expect("a weekly workflow past its cadence degrades its elements as overdue", keys(late["3.5.1.6"].effective.state).includes("run-overdue:marketing-and-sales/weekly-pipeline-review") && late["3.5.1.6"].effective.own.tag === "degraded");

  ran("strategy/competitor-review", 7, "failed");
  const broke = await by(at(8));
  // The competitor review reads the sales opportunities for its win and loss count, so the pipeline feeds it back: its own cause is the failed run alone, and the loop adds the pipeline as an upstream cause.
  expect("a failed run degrades its element, holds it at level 1, and degrades the pipeline it feeds", keys(broke["1.1.1.1"].effective.own).join() === "run-failed:strategy/competitor-review" && keys(broke["1.1.1.1"].effective.state).includes("run-failed:strategy/competitor-review") && broke["1.1.1.1"].quality.level === 1 && keys(broke["3.5.1.6"].effective.state).includes("upstream:1.1.1.1"), broke["1.1.1.1"].effective);
  ran("strategy/competitor-review", 8, "skipped");
  expect("a skipped run settles the failure, as a person decided", (await by(at(8)))["1.1.1.1"].effective.own.tag === "operating");

  const year = await by("2027-09-01T00:00:00.000Z");
  expect("a record freshness finds stale degrades the element that writes it", keys(year["1.1.1.1"].effective.own).includes("stale:competitors/acme.json"), year["1.1.1.1"].effective.own);

  const naive = (...a: string[]) => spawnSync(process.execPath, ["packages/naive/src/interfaces/cli/naive.ts", "effects", "--venture", dir, "--at", at(6), ...a], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const all = naive("--json");
  const parsed = JSON.parse(all.stdout) as { elements: ElementReport[] };
  expect("naive effects --json lists every element with its state, level and why", all.status === 0 && parsed.elements.length === report(effectsGraph(full), await runPromise(evidenceOf(dir, at(6))), at(6)).length && parsed.elements.length > 25 && parsed.elements.every((e) => e.why.length > 0 && typeof e.effective.level === "number"), all.stderr);
  const one11 = naive("1.1.1.1", "--json");
  const w = JSON.parse(one11.stdout) as { what_if: { scenario: string, downstream: { id: string, changed: boolean, then: { state: ElementState, level: number } }[] }[] };
  const pipe = (s: string) => w.what_if.find((x) => x.scenario === s)!.downstream.find((d) => d.id === "3.5.1.6")!;
  expect("naive effects <element> gives the what-if: absent degrades the pipeline, strong changes nothing", one11.status === 0 && pipe("absent").changed && keys(pipe("absent").then.state).includes("upstream:1.1.1.1") && !pipe("strong").changed, one11.stderr);
  expect("the text form prints each element and the what-if", /^1\.0 strategy/.test(naive().stdout) && /If 1\.1\.1\.1 were absent/.test(naive("1.1.1.1").stdout));
  // Roles (EE-234) take no state: a role whose RACI link reaches an element no workflow touches leaves effects as they were.
  const rolesIn = { ...full, workflows: full.workflows.filter((w) => !/^\d/.test(w.id)) };
  const plain = toJson(buildGraph({ ...rolesIn, roles: [] })).nodes.map((n) => n.key);
  const loose = full.elements.find((e) => e.level === 2 && !plain.includes(`element:${e.id}`))!;
  const withRole = { ...rolesIn, roles: [{ id: "tester", name: "Tester", kind: "agent" as const, pcf: [{ id: loose.id, raci: "responsible" as const }], reads: ["competitor"], artifacts: [{ record_type: "opportunity" }] }] };
  const evidence = await runPromise(evidenceOf(dir, at(6)));
  const ids = (rs: ElementReport[]) => JSON.stringify(rs.map((r) => [r.element.id, r.effective]));
  expect("the graph with a role holds the role and the element only its RACI link reaches", toJson(buildGraph(withRole)).nodes.some((n) => n.key === "role:tester") && toJson(buildGraph(withRole)).nodes.some((n) => n.key === `element:${loose.id}`), loose.id);
  expect("effects leave roles out: no role node and no element only a role reaches, and every report as without the role", !toJson(effectsGraph(withRole)).nodes.some((n) => n.kind === "role" || n.key === `element:${loose.id}`)
    && ids(report(effectsGraph(withRole), evidence, at(6))) === ids(report(buildGraph({ ...rolesIn, roles: [] }), evidence, at(6))));
  expect("an unknown element or a stray argument cannot run", naive("99.9").status === 2 && naive("1.0", "extra").status === 2 && naive("--bogus").status === 2);

  // A person's approved retirement retires the element from its effective date; one still submitted retires nothing.
  expect("only an approved or fulfilled retirement counts, from the start of its effective date", JSON.stringify(retirementsOf([
    { path: "a.json", record: { element: "1.1", effective: "2026-06-09", status: "approved", decided_by: "torian" } },
    { path: "b.json", record: { element: "1.2", effective: "2026-06-09", status: "submitted" } },
    { path: "c.json", record: { element: "1.3", effective: "2026-06-09", status: "fulfilled" } },
    { path: "d.json", record: { element: "1.4", effective: "2026-06-09", status: "rejected" } },
  ])) === JSON.stringify([{ element: "1.1", at: "2026-06-09T00:00:00.000Z", by: "torian", path: "a.json" }, { element: "1.3", at: "2026-06-09T00:00:00.000Z", by: "person", path: "c.json" }]));
  mkdirSync(join(dir, "capabilities/element-retirements"), { recursive: true });
  writeFileSync(join(dir, "capabilities/element-retirements/competitors.json"), JSON.stringify({ venture: "v", id: "competitors", element: "1.1.1.1", reason: "A partner tracks competitors for us", effective: "2026-06-09", status: "approved", decided_by: "torian" }));
  writeFileSync(join(dir, "capabilities/element-retirements/pipeline.json"), JSON.stringify({ venture: "v", id: "pipeline", element: "3.5.1.6", reason: "Not yet", effective: "2026-06-09", status: "submitted" }));
  const before = await by(at(8));
  const after = await by(at(10));
  expect("an approved retirement leaves the element as it was before its effective date", before["1.1.1.1"].effective.own.tag !== "retired", before["1.1.1.1"].effective.own);
  expect("from its effective date the element is retired, says who retired it, and degrades the pipeline it feeds", after["1.1.1.1"].effective.own.tag === "retired" && after["1.1.1.1"].why.some((w) => /Retired on 2026-06-09 by torian/.test(w)) && keys(after["3.5.1.6"].effective.state).includes("upstream:1.1.1.1"), after["1.1.1.1"]);
  expect("a retirement still submitted retires nothing", after["3.5.1.6"].effective.own.tag !== "retired", after["3.5.1.6"].effective.own);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("element effects: all passed");
