// customer-service/6-4-6-manage-recall-termination as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-4-6-manage-recall-termination.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-4-6-manage-recall-termination",
  function: "customer-service",
  process: "6.4.6",
  title: "Manage recall termination",
  goal: "The recall is closed with its exit test answered by the founder, its cases resolved or their remainder named, and the change that would prevent a repeat proposed.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/cases", "support/policy", "customers", "legal/obligations", "product", "product/bugs"],
  steps: [
    person("test-the-exit", { do: "Lay out the exit test the recall was started with, how the counts stand against it and anything an obligation still requires, and ask the founder and counsel whether the recall may end.", skill: "manage-product-recalls-and-regulatory-audits", ask: true, raises: ["legal-or-terms"] }),
    generate("close-the-cases", { do: "Resolve every case the recall opened with its outcome, leave open the ones where a customer is still owed something, and record the recall's end date and its final counts.", skill: "manage-product-recalls-and-regulatory-audits", writes: ["support/cases/[id]"], raises: ["domain-fact"] }),
    generate("carry-the-lesson", { do: "Propose the one product, process or policy change that would stop this recall happening again, with the cases that justify it, and draft the policy part of it for the founder.", skill: "manage-product-recalls-and-regulatory-audits", writes: ["support/policy"], raises: ["set-priorities"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record the end of the recall with the founder's answer to the exit test, name the decision the proposed change bears on, and leave the final counts as evidence on the handoff.", writes: ["decisions/*"], raises: ["domain-fact"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "recall-closed", kind: "review", check: "Has the founder answered the exit test, is every recall case resolved or its remainder named, and is a preventing change proposed?", reviewer: "growth-lead" },
  ],
});
