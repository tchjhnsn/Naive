// customer-service/6-2-4-process-returns as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-2-4-process-returns.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// What moved from prose into code: whether the founder has authorized a return or a refund is read from the
// records that hold an authorization, a case carrying a refund (whose `decision` names the spend-money decision a
// person made) and a decided decision of the business. The test says not needed only when the business holds
// neither, because nothing else records an authorization.
//
// Whether a customer has asked for a return has no source: no case field records the asking, so
// `authorize-return` keeps its person and carries no test.

import { Effect } from "effect";
import { casesOf, recordsIn } from "../workflow-rules.ts";
import { consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import type { DecisionRecord } from "../../../records/types/records.d.ts";

/** Whether a person has authorized a return or a refund: a case carries one, or a decision of the business is decided. */
export const refundAuthorized = Effect.fn("refundAuthorized")(function* (ctx: StepContext) {
  const refunded = (yield* casesOf(ctx.dir)).filter((c) => c.refund);
  if (refunded.length) return { holds: true, why: `${refunded.length} case${refunded.length === 1 ? "" : "s"} already record a refund a person approved: ${refunded.map((c) => c.id).join(", ")}` };
  const decided = (yield* recordsIn<DecisionRecord>(ctx.dir, "decisions", ".decision.json")).map((d) => d.record).filter((d) => d.status === "decided" && d.decided_by);
  if (!decided.length) return { holds: false, why: "no case records a refund and the business has decided no decision, so nobody has authorized a return or a refund" };
  return { holds: true, why: `no case records a refund yet, and the business holds ${decided.length} decided decision${decided.length === 1 ? "" : "s"} (${decided.map((d) => d.id).join(", ")}); read whether one of them authorizes a return` };
});

export default workflow({
  id: "6-2-4-process-returns",
  function: "customer-service",
  process: "6.2.4",
  title: "Process returns",
  goal: "Each return or refund request has its policy rule, its amount and its window in front of the founder, and every authorized return is recorded with the reason the customer gave.",
  measures: ["revenue", "usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "customers", "deals", "money", "finance/spend", "product"],
  steps: [
    consider(person("authorize-return", { do: "Prepare the authorization for the founder: what was bought and when, whether it falls inside the policy's window, the amount at stake, what the refund rule says and a recommendation, and leave the authorizing to the founder.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.4.1", raises: ["spend-money", "legal-or-terms"] }), { why: "Only the founder may give money back, and the reason has to survive the conversation.", when: "A customer has asked to return something or to be refunded." }),
    consider(generate("process-return", { do: "Once the founder has authorized it, record on the case the amount, the decision it follows and the reason the customer gave in their own words, and count that reason with the others.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.4.2", writes: ["support/cases/[id]"] }), { why: "A return with no reason recorded teaches the venture nothing about why people leave.", when: "The founder has authorized a return or a refund." }, refundAuthorized),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Report which reasons returns are coming for, with counts and the cases behind them, name the decision they bear on, and recommend to the growth lead whether to change the product, the refund rule or the way the offer is described.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "returns-recorded", kind: "review", check: "Does every authorized return name the founder's decision, the amount and the customer's own reason on its case?", reviewer: "growth-lead" },
  ],
});
