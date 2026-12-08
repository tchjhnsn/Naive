// customer-service/6-4-5-monitor-and-audit-recall-effectiveness as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-4-5-monitor-and-audit-recall-effectiveness.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-4-5-monitor-and-audit-recall-effectiveness",
  function: "customer-service",
  process: "6.4.5",
  title: "Monitor and audit recall effectiveness",
  goal: "How many affected customers were reached, how many acted and how many units are still out there is counted from the records each week the recall runs, and every unreached customer is named.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["customers", "support/cases", "support/policy", "product", "operations/handoff"],
  steps: [
    code("count-reach", { do: "Count, against the list of affected customers, how many were messaged, how many replied and how many have done what the recall asked, with the date of each count.", skill: "manage-product-recalls-and-regulatory-audits" }),
    generate("find-the-unreached", { do: "Name every affected customer who has not replied or acted, draft a second message for the founder on another channel where the records allow one, and say which holders cannot be reached at all.", skill: "manage-product-recalls-and-regulatory-audits", raises: ["public-commitment"] }),
    generate("report-the-numbers", { do: "Hand the week's numbers, reached, acted, outstanding and unreachable, to the founder and risk and compliance on the handoff, each count citing the cases and customer records behind it.", skill: "manage-product-recalls-and-regulatory-audits", writes: ["operations/handoff/[id]"] }),
    judge("report-the-numbers-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the decision the week's reach bears on, add the counts there as evidence, and recommend to the growth lead whether to widen the recall, change the message or keep going.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "reach-counted", kind: "review", check: "Does each week of the recall have counts of reached, acted and outstanding customers that cite their records, and is every unreached customer named?", reviewer: "growth-lead" },
  ],
});
