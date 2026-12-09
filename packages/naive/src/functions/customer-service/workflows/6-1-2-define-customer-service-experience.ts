// customer-service/6-1-2-define-customer-service-experience as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-1-2-define-customer-service-experience.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-1-2-define-customer-service-experience",
  function: "customer-service",
  process: "6.1.2",
  title: "Define customer service experience",
  goal: "The support policy describes what a customer meets at each stage of a contact, from the first reply to the close, in the venture's own voice and with the timings the founder approved.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "customers", "marketing/voice", "marketing/brand", "foundation/icp"],
  steps: [
    generate("map-the-stages", { do: "Walk the last ten closed cases from first contact to close and write what the customer actually met at each stage, the first reply, the updates, the resolution and the close, with how long each took.", skill: "develop-customer-service-strategy" }),
    generate("find-the-breaks", { do: "Name the stages where the customer had to ask again, waited with no word, or was passed between channels, citing the cases that show each break and how often it happened.", skill: "develop-customer-service-strategy" }),
    judge("find-the-breaks-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("align-the-voice", { do: "Read the voice and brand records and write how a reply should sound at each stage, including the line that always leaves the customer a way to reach a person.", skill: "develop-customer-service-strategy" }),
    generate("draft-the-experience", { do: "Draft the experience into the support policy stage by stage, what the customer is told and by when, and raise it for the founder, because every stage of it is a promise.", skill: "develop-customer-service-strategy", writes: ["support/policy"], raises: ["public-commitment"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the decision each break bears on, add the cases there as evidence, and recommend to the growth lead which stage to fix first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "experience-written", kind: "review", check: "Does the policy say what the customer is told at each stage and by when, and does every stage named as broken cite the cases behind it?", reviewer: "growth-lead" },
  ],
});
