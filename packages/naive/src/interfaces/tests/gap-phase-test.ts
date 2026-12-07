#!/usr/bin/env node
// Gated gaps block the phase change (EE-269, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md section 5, build
// plan item 6), end to end on a venture made with init-venture, in Discovery, whose gate is otherwise passed: with no
// target, and with a part nobody accepted, nothing is held; an accepted part whose slot the Discovery gate does not
// read (an industry cell) never blocks; an accepted part on the ICP, which the gate reads, whose baseline differs
// refuses naive phase validation, naming the part, that no decision is filed yet with naive target gap --propose, and
// then the filed decision gap-business-buyer-type; the phase gate's report and the system/phase-gate route list it; a
// person's --override passes and the phase change keeps the reason; and once a person decides change-the-target with
// a reason, the move passes with no override.
//
//   node packages/naive/src/interfaces/tests/gap-phase-test.ts

import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { approve } from "../../engine/decisions.ts";
import { lifecycle as lifecycleEffect } from "../../engine/lifecycle.ts";
import { runSync } from "../../core/effect/run.ts";
import { phaseGate } from "../../engine/phase-gate.ts";
import { call } from "../../router/router.ts";
import { writeRecord } from "../../store/record-write.ts";
// lifecycle is an Effect; the test is its entry point and runs it.
const lifecycle = (d: string) => runSync(lifecycleEffect(d));

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
const src = new URL("../../", import.meta.url).pathname;
const NAIVE = join(src, "interfaces/cli/naive.ts");
const ws = mkdtempSync(join(tmpdir(), "gap-phase-"));
const ws2 = mkdtempSync(join(tmpdir(), "gap-phase-override-"));
const dir = join(ws, "v");
const copy = join(ws2, "v");

// The process is the author (EE-193, packages/naive/src/terms/authorship.ts), so a phase change needs
// MENTURA_ACTOR=person: --by alone is a claim the command makes, not the process acting.
const env = (agent?: string, person = false): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env };
  for (const k of ["MENTURA_ACTOR", "MENTURA_ACTOR_ID", "MENTURA_MODEL", "MENTURA_PERSON"]) Reflect.deleteProperty(e, k);
  if (person) return { ...e, MENTURA_ACTOR: "person" };
  return agent ? { ...e, MENTURA_ACTOR_ID: agent } : e;
};
const naive = (args: string[], { agent, person, cwd = dir }: { agent?: string; person?: boolean; cwd?: string } = {}) => { const r = spawnSync(process.execPath, [NAIVE, ...args], { cwd, encoding: "utf8", env: env(agent, person) }); return { status: r.status, out: r.stdout + r.stderr }; };
const phaseOf = (d: string): string => (JSON.parse(readFileSync(join(d, "venture.json"), "utf8")) as { phase: string }).phase;
const person = { kind: "person", id: "Torian", via: "cli" };
const gapLines = (d: string): string[] => lifecycle(d).blocking.filter((b) => b.startsWith("gap: "));
const part = (id: string, slot: unknown, value: string, accept: boolean) => {
  const f = join(ws, `${id}.json`);
  writeFileSync(f, JSON.stringify({ id, slot, value, origin: { kind: "original" } }));
  const proposed = naive(["target", "propose", "--part", f], { agent: "strategy-agent" });
  const accepted = accept ? naive(["target", "accept", id, "--by", "Torian"]) : { status: 0, out: "" };
  if (proposed.status !== 0 || accepted.status !== 0) expect(`part ${id} is proposed${accept ? " and accepted" : ""}`, false, { proposed, accepted });
};

/** EE-270: a business started with no type lists strategy and products, and leaving a phase needs each listed
 *  function's intake proved by a verified run or a closed meeting (EE-227). The maker start loosens the prerequisite
 *  lock (EE-274), not that proof. This test is about gaps holding the phase, so its business lists no functions, as
 *  every business started with no type did before EE-270, and only the gaps can hold it. */
const listsNoFunctions = (venture: string): void => {
  const file = join(venture, "venture.json");
  const v = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  Reflect.deleteProperty(v, "departments");
  writeFileSync(file, JSON.stringify(v, null, 2) + "\n");
};
try {
  const init = spawnSync(process.execPath, [join(src, "engine/init-venture.ts"), dir, "v"], { encoding: "utf8", env: env() });
  expect("init-venture makes the venture, in Discovery", init.status === 0 && phaseOf(dir) === "discovery", init.stderr);
  listsNoFunctions(dir);
  writeFileSync(join(dir, "people/people.json"), JSON.stringify({ venture: "v", mode: "solo", people: [{ id: "founder", name: "Torian", role: "founder" }] }));

  // Everything else the Discovery gate asks, written by a person through provenance: a met exit criterion, the problem,
  // the ICP (whose customer type is consumer) and an interview.
  const at = "2026-11-29T00:00:00.000Z";
  writeRecord(dir, "foundation/exit-criteria/discovery.json", { phase: "discovery", criteria: [{ id: "problem-real", statement: "Five people describe the problem unprompted", met: { by: "Torian", at, evidence: "validation/interviews/p-01.json" } }] }, { route: "foundation/exit-criteria/discovery", agent: person });
  writeRecord(dir, "foundation/problem.json", { venture: "v", statement: "Founders lose track of their decisions.", segment: "Small founding teams", evidence: [{ id: "interviews", kind: "behavior", summary: "Five of five keep decisions in chat", source: { path: "validation/interviews/p-01.json" }, audience: "target", collected: "2026-11-20" }] }, { route: "foundation/problem", agent: person });
  writeRecord(dir, "foundation/icp/teams.json", { id: "teams", who: "Small founding teams", customer_type: "consumer" }, { route: "foundation/icp/teams", agent: person });
  writeRecord(dir, "validation/interviews/p-01.json", { id: "p-01", person: "p-01", icp: "teams", consent: { given: true, at, method: "written" }, transcript: { source: "raw/sources/p-01" }, bottlenecks: ["decisions get lost in chat"] }, { route: "validation/interviews/p-01", agent: person });
  const l0 = lifecycle(dir);
  expect("with no target the Discovery gate is passed: no gap holds the venture", l0.ready && l0.phase_gate.gaps.length === 0, l0.blocking);

  // A part nobody accepted is not the maker's target yet, so it never holds the phase, even on a slot the gate reads.
  part("buyer-type", { anatomy: "customer", cell: "customer_type" }, "business", false);
  expect("a gated part nobody accepted holds nothing", lifecycle(dir).ready && gapLines(dir).length === 0, lifecycle(dir).blocking);

  // An accepted part whose slot the gate does not read is reported by naive target gap and never blocks.
  part("regulation", { anatomy: "industry", cell: "regulation" }, "Light.", true);
  const gapText = naive(["target", "gap"]);
  expect("an ungated open gap is reported by naive target gap", /open \(unknown\)\s+regulation/.test(gapText.out) && /0 block the Problem-solution fit gate\./.test(gapText.out), gapText.out);
  expect("an ungated open gap never blocks the phase change", lifecycle(dir).ready && gapLines(dir).length === 0, lifecycle(dir).blocking);

  // The person accepts the gated part: the ICP says consumer, the target says business.
  const accepted = naive(["target", "accept", "buyer-type", "--by", "Torian"]);
  expect("the person accepts the gated part", accepted.status === 0, accepted.out);
  const l1 = lifecycle(dir);
  expect("the gated open gap joins the blocking list, naming the part, that no decision is filed yet and naive target gap --propose",
    !l1.ready && gapLines(dir).length === 1 && /^gap: part buyer-type of foundation\/target\/business\.json is open \(the baseline differs\) and the Problem-solution fit gate reads icp: no decision is filed yet: naive target gap --propose files gap-business-buyer-type/.test(gapLines(dir)[0]), l1.blocking);
  expect("it is the only thing that blocks", l1.blocking.length === 1, l1.blocking);
  const refused = naive(["phase", "validation", "--by", "Torian"], { person: true });
  expect("naive phase validation refuses and says why", refused.status === 1 && /gate is not passed: gap: part buyer-type/.test(refused.out) && /--override/.test(refused.out) && phaseOf(dir) === "discovery", refused.out);

  // The phase gate's report and its route list the gap; the gate strength items are unchanged by it.
  const g = phaseGate(dir);
  expect("phase-gate's report lists the blocking gap with its decision and what clears it",
    g.gaps.length === 1 && g.gaps[0].part === "buyer-type" && g.gaps[0].decision === "gap-business-buyer-type" && g.gaps[0].status === null && g.gaps[0].gated.join() === "icp" && /naive target gap --propose/.test(g.gaps[0].clears), g.gaps);
  const gateCli = spawnSync(process.execPath, [join(src, "engine/phase-gate.ts"), dir], { encoding: "utf8", env: env() });
  expect("phase-gate's text names the gap that refuses the phase change", gateCli.status === 0 && /Gaps that refuse the phase change until each clears or a person overrides: 1\./.test(gateCli.stdout) && /part buyer-type/.test(gateCli.stdout), gateCli.stdout + gateCli.stderr);
  const routed = await call({ venture: "v", workspace: ws, route: "system/phase-gate", action: "run" });
  expect("the system/phase-gate route returns the gap", routed.ok && JSON.stringify(routed).includes("gap-business-buyer-type"), routed);

  // Filing the decision: the blocking entry now names it as open.
  const proposed = naive(["target", "gap", "--propose"]);
  expect("naive target gap --propose files gap-business-buyer-type and says it blocks until it clears", proposed.status === 0 && /filed gap-business-buyer-type/.test(proposed.out) && /naive phase refuses to move on/.test(proposed.out), proposed.out);
  expect("the blocking entry names the open decision and how a person decides it",
    gapLines(dir).length === 1 && /gap-business-buyer-type is open: a person decides it \(mentura decide gap-business-buyer-type --by <person> --answer change-the-target/.test(gapLines(dir)[0]), gapLines(dir));
  const stillRefused = naive(["phase", "validation", "--by", "Torian"], { person: true });
  expect("while the decision is open the move is still refused", stillRefused.status === 1 && phaseOf(dir) === "discovery", stillRefused.out);

  // A person's override passes, on a copy, and the phase change keeps the reason as it does for proof.
  cpSync(ws, ws2, { recursive: true });
  const over = naive(["phase", "validation", "--by", "Torian", "--override", "the ICP is being redone this week"], { person: true, cwd: copy });
  expect("a person's --override passes the gated gap", over.status === 0 && phaseOf(copy) === "validation", over.out);
  expect("the phase change keeps the override and its reason in provenance", /gate overridden: the ICP is being redone this week/.test(readFileSync(join(copy, "provenance.jsonl"), "utf8")));

  // An agent cannot decide; a person deciding change-the-target with a reason clears the block, and the move passes.
  expect("an agent cannot decide the gap", !approve(dir, "gap-business-buyer-type", { by: "strategy-agent", answer: "change-the-target" }).ok);
  const decided = approve(dir, "gap-business-buyer-type", { by: "Torian", answer: "change-the-target", reasons: [{ kind: "for", claim: "Consumers buy it; teams did not" }] });
  expect("a person decides change-the-target with a reason, and no gap blocks", decided.ok && gapLines(dir).length === 0 && lifecycle(dir).ready, { decided, blocking: lifecycle(dir).blocking });
  const moved = naive(["phase", "validation", "--by", "Torian"], { person: true });
  expect("naive phase validation then passes with no override, the ungated gap still open", moved.status === 0 && phaseOf(dir) === "validation" && !/gate overridden/.test(readFileSync(join(dir, "provenance.jsonl"), "utf8")), moved.out);
} finally {
  rmSync(ws, { recursive: true, force: true });
  rmSync(ws2, { recursive: true, force: true });
}
if (failed) { console.error(`\n${failed} failing`); process.exit(1); }
console.log("\nall passing");
