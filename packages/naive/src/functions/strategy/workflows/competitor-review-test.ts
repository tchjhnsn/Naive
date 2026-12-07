// Tests the competitor review written as a TypeScript module (competitor-review.ts beside this file): the shipped JSON is
// the module's to the byte, and the rules the runner asks first (`ruledStep` in packages/naive/src/engine/workflow-module.ts)
// settle a step by the review's own code bodies and tests, each run on an in-memory business (MemoryFs), so no step here
// reads the disk but the shipped JSON.
//
//   node packages/naive/src/functions/strategy/workflows/competitor-review-test.ts

import { readFileSync } from "node:fs";
import { Effect } from "effect";
import { MemoryFs } from "../../../core/effect/fs.ts";
import { definitionText, ruledStep, type StepContext } from "../../../engine/workflow-module.ts";
import competitorReview, { checkSources, nameTheDecision, newSignals, winLoss, anyClosedWithReason } from "./competitor-review.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
const on = <A>(files: Record<string, unknown>, e: Effect.Effect<A, unknown, "naive/VentureFs">): A =>
  Effect.runSync(e.pipe(Effect.provide(MemoryFs(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]))))));
const ctx = (step: string, run = "r2"): StepContext => ({ dir: "/v", workflow: "strategy/competitor-review", run, step });
const today = new Date().toISOString().slice(0, 10);

// ---- The shipped JSON is generated from the module.
const shipped = readFileSync(new URL("./competitor-review.json", import.meta.url), "utf8");
expect("competitor-review.json is the module's definition to the byte", definitionText(competitorReview) === shipped);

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
