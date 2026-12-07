// Tests workflows written as TypeScript modules (packages/naive/src/engine/workflow-module.ts): the builders make the
// definition the JSON is generated from, the shipped JSON is the module's to the byte, a module is found beside its
// JSON, and the rules the runner asks first (`ruledStep`) settle a step by the strategy competitor review's own code
// bodies and tests, each run on an in-memory business (MemoryFs), so no step here reads the disk.
//
//   node packages/naive/src/engine/workflow-module-test.ts

import { readFileSync } from "node:fs";
import { Effect } from "effect";
import { MemoryFs, NodeFs } from "../core/effect/fs.ts";
import competitorReview, { checkSources, nameTheDecision, newSignals, winLoss, anyClosedWithReason } from "../functions/strategy/workflows/competitor-review.ts";
import { code, consider, definitionText, generate, modulePath, moduleOf, person, ruledStep, workflow, type StepContext } from "./workflow-module.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
const on = <A>(files: Record<string, unknown>, e: Effect.Effect<A, unknown, "naive/VentureFs">): A =>
  Effect.runSync(e.pipe(Effect.provide(MemoryFs(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]))))));
const ctx = (step: string, run = "r2"): StepContext => ({ dir: "/v", workflow: "strategy/competitor-review", run, step });
const today = new Date().toISOString().slice(0, 10);

// ---- The builders.
const holds = () => Effect.succeed({ ok: true, why: "the rule holds for this business" });
const m = workflow({
  id: "w", function: "strategy", title: "T", goal: "G", measures: ["learning"], trigger: { kind: "request" }, done_criteria: [],
  steps: [
    code("c", { writes: ["decisions/*"], do: "Check a rule." }, holds),
    consider(generate("g", { do: "Write words.", skill: "s" }), { why: "Because.", when: "Something holds." }, () => Effect.succeed({ holds: false, why: "nothing holds" })),
    person("p", { do: "Sign up." }),
  ],
});
expect("each builder names its engine and keeps the fields in the order the shipped JSON keeps them",
  JSON.stringify(m.definition.steps.map((s) => [s.id, s.engine, Object.keys(s)])) === JSON.stringify([["c", "code", ["id", "do", "writes", "engine"]], ["g", "generate", ["id", "do", "skill", "engine", "consider"]], ["p", "person", ["id", "do", "engine"]]]), m.definition.steps);
expect("a body and a test are kept by step id, apart from the definition", m.bodies.has("c") && m.tests.has("g") && !m.bodies.has("p") && m.definition.steps.every((s) => !("body" in s) && !("test" in s)), [...m.bodies.keys(), ...m.tests.keys()]);
expect("a step to consider keeps its why and its when, and leaves out a when it was not given",
  JSON.stringify(m.definition.steps[1].consider) === JSON.stringify({ why: "Because.", when: "Something holds." }) && !("when" in (consider(person("x", { do: "d" }), { why: "w" }).definition.consider ?? {})));

// ---- The shipped JSON is generated from the module.
const shipped = readFileSync(new URL("../functions/strategy/workflows/competitor-review.json", import.meta.url), "utf8");
expect("competitor-review.json is the module's definition to the byte", definitionText(competitorReview) === shipped);
expect("the module is found beside its JSON and loads", modulePath("strategy", "competitor-review").endsWith("strategy/workflows/competitor-review.ts")
  && (await Effect.runPromise(moduleOf("strategy", "competitor-review").pipe(Effect.provide(NodeFs))))?.definition.id === "competitor-review");
expect("a workflow with no module is JSON alone", (await Effect.runPromise(moduleOf("strategy", "intake").pipe(Effect.provide(NodeFs)))) === null);

// ---- ruledStep.
const ruled = (step: string, files: Record<string, unknown> = {}) => on(files, ruledStep(competitorReview, ctx(step), `run:r2/${step}`));
expect("a step the module holds no rule for is left to its engine", ruled("identify-competitors") === null && ruled("feed-decisions") === null);
const nd = ruled("name-the-decision");
expect("a code body that holds settles the step as nothing to record, by rule, with what it found",
  nd?.status === "nothing-to-record" && nd.engine?.by === "rule" && nd.engine.declared === "code" && !nd.failed && /no open decision/.test(nd.why ?? ""), nd);
const bad = ruled("check-sources", { "/v/competitors/acme.json": { id: "acme", name: "Acme", basis: "public-source", sources: [] } });
expect("a code body that does not hold fails the step, which stops the run", bad?.status === "skipped" && bad.failed === bad.why && /acme rests on public sources and cites none/.test(bad?.why ?? ""), bad);
const nn = ruled("predict-next-move");
expect("a test that does not hold makes a step to consider not needed, by rule, with why", nn?.status === "not-needed" && nn.engine?.by === "rule" && /no competitor has a signal/.test(nn.why ?? ""), nn);

// ---- The competitor review's rules.
const decision = (id: string, record: string, status = "open") => ({ id, question: `About ${record}?`, status, decides: { record }, due: "2026-12-31T00:00:00Z" });
const named = on({ "/v/decisions/a.decision.json": decision("a", "competitor"), "/v/decisions/b.decision.json": decision("b", "pricing-page"), "/v/decisions/c.decision.json": decision("c", "bet", "decided") }, nameTheDecision(ctx("name-the-decision")));
expect("name-the-decision names only the open decisions a competitor bears on, with each one's due date", named.ok && /serves 1 open decision: a \(due 2026-12-31\)/.test(named.why), named);
const future = on({ "/v/competitors/acme.json": { id: "acme", name: "Acme", basis: "public-source", sources: [{ url: "https://acme.example", read: "2999-01-01" }] } }, checkSources(ctx("check-sources")));
expect("check-sources refuses a source dated after today", !future.ok && /read on 2999-01-01, after today/.test(future.why), future);
const fine = on({ "/v/competitors/acme.json": { id: "acme", name: "Acme", basis: "public-source", sources: [{ url: "https://acme.example", read: today }] }, "/v/competitors/diy.json": { id: "diy", name: "Doing it by hand", kind: "alternative", basis: "interview" } }, checkSources(ctx("check-sources")));
expect("check-sources passes dated public sources and an alternative from an interview", fine.ok && /all 2 competitor records/.test(fine.why), fine);
const runs = [{ workflow: "strategy/competitor-review", run: "r1", outcome: "done", at: "2026-11-15T00:00:00Z" }].map((r) => JSON.stringify(r)).join("\n");
const sig = (last: string) => ({ "/v/.naive/workflow-runs.jsonl": runs, "/v/competitors/acme/signals.json": { last_seen: last } });
const seen = on(sig("2026-11-20"), newSignals(ctx("predict-next-move")));
const stale = on(sig("2026-11-10"), newSignals(ctx("predict-next-move")));
expect("predict-next-move's test holds for a signal seen since the last finished review and not for an older one",
  seen.holds && /since 2026-11-15: acme/.test(seen.why) && !stale.holds && /since the last finished review on 2026-11-15/.test(stale.why), [seen, stale]);
const opp = (id: string, stage: string, competitor: string, category: string) => ({ id, pipeline_stage: stage, outcome: { competitor, category } });
const sales = { "/v/sales/opportunities/a.json": opp("a", "lost", "big-app", "price"), "/v/sales/opportunities/b.json": opp("b", "won", "big-app", "fit"), "/v/sales/opportunities/c.json": { id: "c", pipeline_stage: "lead" } };
const wl = on(sales, winLoss(ctx("win-loss")));
expect("win-loss counts won and lost sales by competitor and by reason, leaving out an open one",
  on(sales, anyClosedWithReason(ctx("win-loss"))).holds && /1 won and 1 lost with a reason; by competitor: big-app 2; by reason: price 1, fit 1/.test(wl.why), wl);
expect("win-loss's test does not hold with no closed sale", !on({}, anyClosedWithReason(ctx("win-loss"))).holds);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passing");
