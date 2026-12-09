// customer-service/6-2-2-manage-customer-service-problems-requests-and as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-2-2-manage-customer-service-problems-requests-and.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-2-2-manage-customer-service-problems-requests-and",
  function: "customer-service",
  process: "6.2.2",
  title: "Manage customer service problems, requests, and inquiries",
  goal: "Every contact the venture received is a case with a kind and a reason, its answer found or its fix handed on, and its reply sent or waiting on the founder inside the policy's first response target.",
  measures: ["usage_or_adoption", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "customers", "product", "product/bugs", "it/connections", "marketing/content"],
  steps: [
    generate("receive-contacts", { do: "Write one case per contact that arrived on any open channel, with the channel, the time it arrived, the helpdesk id and a one-sentence summary of what the customer needs, and no names, addresses or payment details.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.2.1", writes: ["support/cases/[id]"] }),
    generate("analyze-contacts", { do: "Set each case's kind and reason from the policy's list, link the earlier case when the same customer wrote about the same issue inside seven days, and name the open bug or published article that already covers it.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.2.2", writes: ["support/cases/[id]"], raises: ["domain-fact"] }),
    judge("resolve-contacts", { do: "Find the answer in the records and the published help, record on the case what resolves it, and when only a change resolves it open a handoff to the function that owns the change with the case as evidence.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Find the answer in the records and the published help, record on the case what resolves it, and when only a change resolves it open a handoff to the function that owns the change with the case as evidence." }], detector: "step-criteria" }, skill: "plan-and-manage-customer-service-contacts", activity: "6.2.2.3", writes: ["support/cases/[id]", "operations/handoff/[id]"] }),
    generate("respond-to-contacts", { do: "Draft the reply so it answers both the question asked and the next one the customer would ask, raise it for the founder to send, and record the first response time on the case once it has gone.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.2.4", writes: ["support/cases/[id]"], raises: ["public-commitment"] }),
    consider(generate("capture-opportunity", { do: "Note on a resolved case when a satisfied customer asked for something a larger plan or another offer already covers, quoting their own words, and never inside a complaint or a failure.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.2.5", writes: ["support/cases/[id]"] }), { why: "A customer who asks for more while they are happy is the cheapest sale the venture will get.", when: "A case closed well and the customer named a need an existing offer covers." }),
    consider(judge("capture-opportunity-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }), { why: "A customer who asks for more while they are happy is the cheapest sale the venture will get.", when: "A case closed well and the customer named a need an existing offer covers." }),
    consider(generate("deliver-opportunity", { do: "Open a handoff to marketing and sales carrying the customer record, the case and the customer's own words, and link it from the case so the same interest is not passed on twice.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.2.6", writes: ["operations/handoff/[id]", "support/cases/[id]"], raises: ["defer-or-route"] }), { why: "An interest noted on a case and never passed on is a sale the venture loses quietly.", when: "A case carries a noted opportunity." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Report the period's contacts by reason with the cases behind each count, name the open decision the counts bear on, and recommend to the growth lead which reason to remove next.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "contacts-answered", kind: "review", check: "Does every contact received have a case with a kind, a reason, and either a recorded first response or an open escalation, inside the policy's target?", reviewer: "growth-lead" },
  ],
});
