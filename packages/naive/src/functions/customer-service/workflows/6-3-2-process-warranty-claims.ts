// customer-service/6-3-2-process-warranty-claims as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-3-2-process-warranty-claims.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// What moved from prose into code: whether the venture records its spending is the spend register itself, so
// `reconcile-disposition` carries a test.
//
// The code steps keep their agents. `validate-claim` and `close-claim` each record their answer on the case, and a
// body writes no record: a write goes through the router like any other step's, and no router entry is open to a
// body.

import { Effect } from "effect";
import { spendOf } from "../workflow-rules.ts";
import { code, consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";

/** Whether the business records its spending, which is whether the spend register holds a line. */
export const recordsItsSpending = Effect.fn("recordsItsSpending")(function* (ctx: StepContext) {
  const spend = yield* spendOf(ctx.dir);
  return spend.length
    ? { holds: true, why: `the spend register holds ${spend.length} line${spend.length === 1 ? "" : "s"}, so the venture records its spending` }
    : { holds: false, why: "the spend register holds no line, so the venture does not record its spending and there is nothing to reconcile against" };
});

export default workflow({
  id: "6-3-2-process-warranty-claims",
  function: "customer-service",
  process: "6.3.2",
  title: "Process warranty claims",
  goal: "Each warranty claim is validated against the published terms, its cause investigated, its approval and any payment authorized by the founder, and the claim closed with its outcome and its cost recorded.",
  measures: ["usage_or_adoption", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "customers", "deals", "product", "product/bugs", "legal/obligations", "supply-chain/suppliers", "finance/spend"],
  steps: [
    generate("receive-claim", { do: "Write the claim as a case of kind request with what failed, when it was bought, how it was used and what the customer asks for, a repair, a replacement or money back.", skill: "service-products-after-sales", activity: "6.3.2.1", writes: ["support/cases/[id]"] }),
    code("validate-claim", { do: "Check the purchase date, the product and version and the published terms, and record on the case whether the claim falls inside the warranty, naming the term and the date that decide it.", skill: "service-products-after-sales", activity: "6.3.2.2", writes: ["support/cases/[id]"], raises: ["domain-fact"] }),
    generate("investigate-issue", { do: "State the fault in one line, draft the steps or the part the customer must send for it to be reproduced, put any site visit or part return to the founder to arrange, and record the cause found and the corrective action recommended, linking the open bug when the fault is in the product.", skill: "service-products-after-sales", activity: "6.3.2.3" }),
    generate("determine-responsible-party", { do: "Say from the evidence whether the fault lies with the venture, with a supplier or with how the product was used, citing the investigation, the supplier record and the bug, and mark it a guess where the evidence does not reach.", skill: "service-products-after-sales", activity: "6.3.2.4", raises: ["domain-fact"] }),
    judge("determine-responsible-party-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    consider(generate("manage-pre-authorizations", { do: "Prepare for the founder the cost of the part, the inspection or the repair the investigation needs before the claim is decided, with the amount, who would be paid and what the claim itself is worth.", skill: "service-products-after-sales", activity: "6.3.2.5", raises: ["spend-money"] }), { why: "A repair or a replacement part often costs money before anyone has approved the claim.", when: "The investigation needs a part, an inspection or a repair that costs money." }),
    person("approve-or-reject", { do: "Put the claim in front of the founder with the coverage verdict, the cause, the responsible party, the cost of each outcome, what was done on the nearest earlier claim and a recommendation, and leave the approval or rejection to the founder.", skill: "service-products-after-sales", activity: "6.3.2.6", raises: ["spend-money", "legal-or-terms"] }),
    generate("notify-originator", { do: "Draft the message telling the customer the decision, the reason in plain words and what happens next and by when, and record on the case when the founder sent it.", skill: "service-products-after-sales", activity: "6.3.2.7", writes: ["support/cases/[id]"], raises: ["public-commitment"] }),
    consider(person("authorize-payment", { do: "Prepare the payment for the founder to authorize: the amount, the payee, the claim it settles and the approval it follows, and leave the paying to the founder.", skill: "service-products-after-sales", activity: "6.3.2.8", raises: ["spend-money"] }), { why: "Money leaves the venture only on the founder's word, and the record must say which decision it followed.", when: "An approved claim is settled with a refund, a credit or a payment to a repairer." }),
    code("close-claim", { do: "Mark the case resolved once the customer confirms the outcome arrived, recording the outcome, the money given and the days from claim to close.", skill: "service-products-after-sales", activity: "6.3.2.9", writes: ["support/cases/[id]"], raises: ["domain-fact"] }),
    consider(judge("reconcile-disposition", { do: "Check each closed claim's recorded outcome against the spend records and the unit or part it concerned, and list every claim where the two disagree.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check each closed claim's recorded outcome against the spend records and the unit or part it concerned, and list every claim where the two disagree." }], detector: "step-criteria" }, skill: "service-products-after-sales", activity: "6.3.2.10" }), { why: "A claim closed as paid with no spend record behind it hides what the warranty actually costs.", when: "The venture records its spending." }, recordsItsSpending),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Report the open and closed claims with their causes and costs, name the decision the top cause bears on, and recommend to the growth lead whether to fix the product, change the terms or keep paying claims.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "claims-decided", kind: "review", check: "Does every claim carry a coverage verdict naming its term, the founder's decision, a sent notice and a recorded outcome on its case?", reviewer: "growth-lead" },
  ],
});
