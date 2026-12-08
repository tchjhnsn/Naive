// customer-service/6-5-3-measure-customer-satisfaction-with-products-and as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-5-3-measure-customer-satisfaction-with-products-and.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// One step to consider carries a test: whether the venture answers customers on more than one channel is read from
// the support policy and the cases. Every other step goes to its engine as it did before, because its sentence
// asks for judgment or names something no record holds.

import { Effect } from "effect";
import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";
import type { StepContext } from "../../../engine/workflow-module.ts";
import { casesOf, policyOf } from "../workflow-rules.ts";

/**
 * Whether the venture answers customers on more than one channel: the policy names more than one, or cases have
 * come in on more than one. It says no only when both sources are read and neither shows a second channel.
 */
export const moreThanOneChannel = Effect.fn("moreThanOneChannel")(function* (ctx: StepContext) {
  const policy = yield* policyOf(ctx.dir);
  const named = new Set((policy?.channels ?? []).map((c) => c.channel));
  const used = new Set((yield* casesOf(ctx.dir)).map((c) => c.channel).filter((c) => c !== undefined));
  const all = new Set([...named, ...used]);
  if (all.size > 1) return { holds: true, why: `Customers are answered on ${[...all].toSorted().join(", ")}.` };
  if (all.size === 1) return { holds: false, why: `Every channel named or used is ${[...all][0]}, so no case crossed channels.` };
  return { holds: true, why: "No support policy and no case name a channel, so whether cases cross channels is unknown." };
});

export default workflow({
  id: "6-5-3-measure-customer-satisfaction-with-products-and",
  function: "customer-service",
  process: "6.5.3",
  title: "Measure customer satisfaction with products and services",
  goal: "What customers say about the product and the service after buying is gathered in one place, counted with a quote behind each finding, and handed to the function that can act on it.",
  measures: ["usage_or_adoption", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/cases", "customers", "validation/feedback", "validation/interviews", "product", "product/bugs", "marketing/content", "deals"],
  steps: [
    generate("gather-post-sale-feedback", { do: "Collect what customers have already said about the product and the service, from the cases, the feedback and interview records and public reviews, and draft one question for the founder to send to the customers who have said nothing.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.3.1", raises: ["public-commitment"] }),
    consider(generate("ask-ad-effectiveness", { do: "Draft one question asking where the customer first heard of the venture and what they expected, for the founder to add to a closing reply, and pass the answers to marketing and sales.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.3.2", raises: ["public-commitment"] }), { why: "Where a customer first heard of the venture is cheap to ask while helping them and expensive to learn later.", when: "The venture is running a campaign or paying for reach." }),
    consider(generate("ask-cross-channel", { do: "Draft one question to the customers whose case crossed channels, asking what they had to repeat, and record their answers against those cases.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.3.3", writes: ["support/cases/[id]"], raises: ["public-commitment"] }), { why: "A customer handed from chat to email to a call usually repeats themselves, and only they can say what was lost.", when: "The venture answers customers on more than one channel." }, moreThanOneChannel),
    generate("analyze-satisfaction", { do: "Read the gathered answers alongside the cases and name what customers say is missing, broken or not worth the price, with a count and one quote behind each, keeping what one customer said apart from what many did.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.3.4", raises: ["set-priorities"] }),
    judge("analyze-satisfaction-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("feed-the-teams", { do: "Open one handoff per receiving function, products, marketing and sales, and service delivery, each carrying only the findings that function can act on, with the counts and the quotes.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.3.5", writes: ["operations/handoff/[id]"], raises: ["defer-or-route"] }),
    judge("feed-the-teams-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each finding confirms or changes and add it there as evidence, and recommend to the growth lead which finding to act on first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "satisfaction-gathered", kind: "review", check: "Is every finding about the product or the service backed by a count and a customer's own words, and has each one gone to the function that can act on it?", reviewer: "growth-lead" },
  ],
});
