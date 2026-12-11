#!/usr/bin/env node
// The baseline and the gap end to end (EE-267, EE-269, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md sections 3
// and 5) on a venture made with init-venture, in Discovery: five accepted parts of the business target read against
// their baselines (a market cell with an evidence item is met, an industry cell with a value and no evidence is open
// unknown, a linked goal a person set met is met, an ICP field a person wrote that differs is open differs, and a Lean
// Canvas box with no record is open unknown); only the two whose slots read a record type the Discovery gate names
// block; naive target gap --propose files one decision each with change-the-thing and change-the-target, drafted by
// strategy-agent, and a rerun files nothing; an agent cannot decide; change-the-target with no reason leaves the gap
// open and with a reason clears the block, and merging it changes the part; change-the-thing holds the block until
// the evidence matches; and the foundation/target/gap route returns the same report. That a blocking gap refuses the
// phase change is packages/naive/src/interfaces/tests/gap-phase-test.ts.
//
//   node packages/naive/src/interfaces/tests/gap-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { approve, merge, reopen } from "../../engine/decisions.ts";
import { call } from "../../router/router.ts";
import { writeRecord } from "../../store/record-write.ts";
import type { GapReport, PartGap } from "../../engine/gap.ts";
import type { DecisionRecord, TargetArchitecture } from "../../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
const src = new URL("../../", import.meta.url).pathname;
const NAIVE = join(src, "interfaces/cli/naive.ts");
const ws = mkdtempSync(join(tmpdir(), "gap-"));
const dir = join(ws, "v");

const env = (agent?: string): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env };
  for (const k of ["MENTURA_ACTOR", "MENTURA_ACTOR_ID", "MENTURA_MODEL", "MENTURA_PERSON"]) Reflect.deleteProperty(e, k);
  return agent ? { ...e, MENTURA_ACTOR_ID: agent } : e;
};
const naive = (args: string[], agent?: string) => { const r = spawnSync(process.execPath, [NAIVE, ...args], { cwd: dir, encoding: "utf8", env: env(agent) }); return { status: r.status, out: r.stdout + r.stderr }; };
const put = (rel: string, value: unknown) => { mkdirSync(join(dir, rel, ".."), { recursive: true }); writeFileSync(join(dir, rel), JSON.stringify(value, null, 2)); };
const read = <T>(rel: string): T => JSON.parse(readFileSync(join(dir, rel), "utf8")) as T;
const gap = (extra: string[] = []): GapReport => { const r = naive(["target", "gap", "--json", ...extra]); return JSON.parse(r.out.slice(r.out.indexOf("{"))) as GapReport; };
const partOf = (r: GapReport, id: string): PartGap | undefined => r.targets[0]?.parts.find((p) => p.part === id);
const person = { kind: "person", id: "Torian", via: "cli" };
const evidence = (id: string) => ({ id, kind: "behavior", summary: "Twelve deals closed at this size", source: { path: "notes/deals.md" }, audience: "target", collected: "2026-11-20" });

try {
  const init = spawnSync(process.execPath, [join(src, "engine/init-venture.ts"), dir, "v"], { encoding: "utf8", env: env() });
  expect("init-venture makes the venture, in Discovery", init.status === 0 && read<{ phase: string }>("venture.json").phase === "discovery", init.stderr);
  put("people/people.json", { venture: "v", mode: "solo", people: [{ id: "founder", name: "Torian", role: "founder" }] });

  // The baselines: a market cell with an evidence item, an industry cell with a value and none, a goal a person set met,
  // and an ICP profile a person wrote whose customer type is not the target's.
  const market = read<{ cells: Record<string, unknown> }>("markets/primary.json");
  market.cells.deal_size_usd = { status: "known", value: 500, evidence: [evidence("deals")] };
  put("markets/primary.json", market);
  const industry = read<{ cells: Record<string, unknown> }>("industries/primary.json");
  industry.cells.regulation = { status: "estimated", value: "light" };
  put("industries/primary.json", industry);
  put("foundation/goals/first-ten.json", { id: "first-ten", statement: "Ten makers pay for it", kind: "venture", status: "met", status_by: "Torian", status_at: "2026-11-28T00:00:00Z", result: { note: "Ten paid by 2026-11-28" } });
  writeRecord(dir, "foundation/icp/teams.json", { id: "teams", who: "Small founding teams", customer_type: "consumer" }, { route: "foundation/icp/teams", agent: person });

  // The target: five parts an agent proposes and a person accepts.
  const parts = [
    { id: "deal-size", slot: { anatomy: "market", cell: "deal_size_usd" }, value: "500" },
    { id: "regulation", slot: { anatomy: "industry", cell: "regulation" }, value: "Light." },
    { id: "first-ten", slot: { record: "foundation/goals/first-ten" } },
    { id: "buyer-type", slot: { anatomy: "customer", cell: "customer_type" }, value: "business" },
    { id: "problem", slot: { anatomy: "identity", cell: "problem" }, value: "Founders lose track of their decisions" },
  ];
  for (const p of parts) {
    const f = join(ws, `${p.id}.json`);
    writeFileSync(f, JSON.stringify({ ...p, origin: { kind: "original" } }));
    const proposed = naive(["target", "propose", "--part", f], "strategy-agent");
    const accepted = naive(["target", "accept", p.id, "--by", "Torian"]);
    if (proposed.status !== 0 || accepted.status !== 0) expect(`part ${p.id} is proposed and accepted`, false, { proposed, accepted });
  }
  expect("the five parts are accepted by the person", read<TargetArchitecture>("foundation/target/business.json").parts.filter((p) => p.accepted_by === "Torian").length === 5);

  // The report.
  const r1 = gap();
  const [deal, reg, goal, buyer, problem] = parts.map((p) => partOf(r1, p.id));
  expect("the report names the phase and the record types its gate reads", r1.phase === "discovery" && r1.gate.reads.includes("icp") && r1.gate.reads.includes("validation-problem"), r1.gate);
  expect("a market cell with an evidence item that equals the target is met, citing the evidence", deal?.reading === "matches" && deal.state === "met" && deal.baseline === "500" && /evidence deals/.test(deal.evidence.join(" ")) && !deal.gated, deal);
  expect("an industry cell with a value and no evidence item is open (unknown), and says why", reg?.reading === "unknown" && reg.state === "open" && /no evidence/.test(reg.why) && !reg.blocking, reg);
  expect("a linked goal a person set met is met", goal?.reading === "matches" && goal.target === "met" && goal.baseline === "met", goal);
  expect("an ICP field a person wrote that differs is open (differs), cites the person's provenance line, and blocks the Discovery gate", buyer?.reading === "differs" && buyer.baseline === "consumer" && /written by Torian/.test(buyer.evidence.join(" ")) && buyer.gated && buyer.blocking, buyer);
  expect("a Lean Canvas box with no record is open (unknown) and blocks, since the gate reads validation-problem", problem?.reading === "unknown" && problem.reads.includes("validation-problem") && problem.blocking, problem);
  expect("gaps on parts the gate does not read are reported only", !deal?.blocking && !reg?.blocking && !goal?.blocking && r1.counts.blocking === 2, r1.counts);
  expect("the counts add up: 2 met, 1 differs, 2 unknown", r1.counts.met === 2 && r1.counts.differs === 1 && r1.counts.unknown === 2, r1.counts);

  // An agent's write of a value with no evidence does not count, and a person's does.
  writeRecord(dir, "foundation/icp/teams.json", { id: "teams", who: "Small founding teams", customer_type: "consumer" }, { route: "foundation/icp/teams", agent: { kind: "agent", id: "strategy-agent", via: "cli" } });
  expect("the same ICP field last written by an agent counts as unknown", partOf(gap(), "buyer-type")?.reading === "unknown");
  writeRecord(dir, "foundation/icp/teams.json", { id: "teams", who: "Small founding teams", customer_type: "consumer" }, { route: "foundation/icp/teams", agent: person });

  // --propose files one decision per blocking gap, and a rerun files nothing.
  const proposed = gap(["--propose"]);
  expect("--propose files gap-business-buyer-type and gap-business-problem, and nothing for the parts that do not block",
    proposed.proposed.filter((x) => x.filed).map((x) => x.decision).sort().join(",") === "gap-business-buyer-type,gap-business-problem", proposed.proposed);
  const dBuyer = read<DecisionRecord>("foundation/target/decisions/gap-business-buyer-type.decision.json");
  const dProblem = read<DecisionRecord>("foundation/target/decisions/gap-business-problem.decision.json");
  const ids = (d: DecisionRecord) => (d.candidates ?? []).map((c) => c.id).join(",");
  expect("each decision is open, drafted by strategy-agent, with change-the-thing and change-the-target",
    dBuyer.status === "open" && dBuyer.provenance?.drafted_by?.id === "strategy-agent" && ids(dBuyer) === "change-the-thing,change-the-target" && ids(dProblem) === "change-the-thing,change-the-target"
    && (dBuyer.candidates ?? []).every((c) => c.proposed_by?.id === "strategy-agent"), dBuyer);
  const patch = (dBuyer.candidates ?? []).find((c) => c.id === "change-the-target")?.patch?.[0];
  expect("change-the-target patches the part to the evidenced baseline when it differs, and is a label when the baseline is unknown",
    patch?.field === "parts" && (patch.value as { value: string }[])[0]?.value === "consumer" && !(dProblem.candidates ?? []).find((c) => c.id === "change-the-target")?.patch, patch);
  const before = readFileSync(join(dir, "foundation/target/decisions/gap-business-buyer-type.decision.json"), "utf8");
  const rerun = gap(["--propose"]);
  expect("a rerun files nothing and leaves each decision as it is", rerun.proposed.every((x) => !x.filed) && rerun.proposed.length === 2
    && readFileSync(join(dir, "foundation/target/decisions/gap-business-buyer-type.decision.json"), "utf8") === before, rerun.proposed);
  expect("while the decision is open the gap stays open and blocking", partOf(rerun, "buyer-type")?.state === "open" && partOf(rerun, "buyer-type")?.decision?.status === "open");

  // Only a person decides.
  const byAgent = approve(dir, "gap-business-buyer-type", { by: "strategy-agent", answer: "change-the-target" });
  expect("an agent cannot decide a gap", !byAgent.ok, byAgent);

  // change-the-target needs the person's reason.
  const noReason = approve(dir, "gap-business-buyer-type", { by: "Torian", answer: "change-the-target" });
  const r2 = gap();
  expect("change-the-target decided with no reason leaves the gap open and blocking", noReason.ok && partOf(r2, "buyer-type")?.state === "open" && partOf(r2, "buyer-type")?.blocking === true, { noReason, p: partOf(r2, "buyer-type") });
  const reopened = reopen(dir, "gap-business-buyer-type", { by: "Torian", why: "give the reason" });
  const withReason = approve(dir, "gap-business-buyer-type", { by: "Torian", answer: "change-the-target", reasons: [{ kind: "for", claim: "Consumers buy it; teams did not" }] });
  const r3 = gap();
  expect("change-the-target decided with a reason clears the block: target_changed", reopened.ok && withReason.ok && partOf(r3, "buyer-type")?.state === "target_changed" && partOf(r3, "buyer-type")?.blocking === false, { reopened, withReason, p: partOf(r3, "buyer-type") });
  const merged = merge(dir, "gap-business-buyer-type", { by: "Torian" });
  const after = read<TargetArchitecture>("foundation/target/business.json").parts.find((p) => p.id === "buyer-type");
  expect("merging change-the-target changes the part, accepted by the person who merges", merged.ok && after?.value === "consumer" && after.accepted_by === "Torian", { merged, after });
  expect("the changed part now matches its baseline and stays target_changed", partOf(gap(), "buyer-type")?.reading === "matches" && partOf(gap(), "buyer-type")?.state === "target_changed");

  // change-the-thing holds the block until the evidence matches.
  const thing = approve(dir, "gap-business-problem", { by: "Torian", answer: "change-the-thing" });
  const r4 = gap();
  expect("change-the-thing decided: changing_thing, still blocking while the baseline is unknown", thing.ok && partOf(r4, "problem")?.state === "changing_thing" && partOf(r4, "problem")?.blocking === true, partOf(r4, "problem"));
  writeRecord(dir, "foundation/problem.json", { venture: "v", statement: "Founders cannot find last week's notes.", segment: "Small founding teams", evidence: [evidence("interviews")] }, { route: "foundation/problem", agent: { kind: "agent", id: "strategy-agent", via: "cli" } });
  const twice = partOf(gap(), "problem");
  expect("evidence that differs again under the same change-the-thing stays changing_thing and counts both readings",
    twice?.reading === "differs" && twice.state === "changing_thing" && twice.differed === 2 && twice.blocking === true, twice);
  writeRecord(dir, "foundation/problem.json", { venture: "v", statement: "Founders lose track of their decisions.", segment: "Small founding teams", evidence: [evidence("interviews")] }, { route: "foundation/problem", agent: { kind: "agent", id: "strategy-agent", via: "cli" } });
  const r5 = gap();
  expect("once a record cites evidence that matches, the gap is met and the block clears", partOf(r5, "problem")?.reading === "matches" && partOf(r5, "problem")?.state === "met" && !partOf(r5, "problem")?.blocking && r5.counts.blocking === 0, partOf(r5, "problem"));

  // The words and the route.
  const text = naive(["target", "gap"]);
  expect("naive target gap prints each part and that none blocks the gate now", text.status === 0 && /met\s+deal-size/.test(text.out) && /open \(unknown\)\s+regulation/.test(text.out) && /0 block the Problem-solution fit gate\./.test(text.out), text.out);
  const routed = await call({ venture: "v", workspace: ws, route: "foundation/target/gap", action: "run" });
  const body = (routed as { ok: boolean; result?: GapReport }).result;
  expect("the foundation/target/gap route returns the same report", routed.ok && body?.counts.blocking === 0 && body.targets[0]?.parts.length === 5, routed);

  // The telos: this venture has no telos.json, so the telos is its goal of kind venture, and a part linking it reads that goal's status.
  const end = join(ws, "end.json");
  writeFileSync(end, JSON.stringify({ id: "end", slot: { record: "foundation/telos" }, origin: { kind: "original" } }));
  const endProposed = naive(["target", "propose", "--part", end], "strategy-agent");
  const endAccepted = naive(["target", "accept", "end", "--by", "Torian"]);
  const telosMet = partOf(gap(), "end");
  expect("a part linking the telos is accepted with no telos.json, and reads the venture goal a person set met",
    endProposed.status === 0 && endAccepted.status === 0 && telosMet?.reading === "matches" && telosMet.baseline === "met" && telosMet.evidence.join(" ") === "foundation/goals/first-ten.json", { endProposed, endAccepted, telosMet });
  put("foundation/goals/first-ten.json", { id: "first-ten", statement: "Ten makers pay for it", kind: "venture", status: "missed", status_by: "Torian", status_at: "2026-11-29T00:00:00Z", result: { note: "Four paid" } });
  expect("the same part differs once a person settles the venture goal missed", partOf(gap(), "end")?.reading === "differs");
} finally {
  rmSync(ws, { recursive: true, force: true });
}
if (failed) { console.error(`\n${failed} failing`); process.exit(1); }
console.log("\nall passing");
