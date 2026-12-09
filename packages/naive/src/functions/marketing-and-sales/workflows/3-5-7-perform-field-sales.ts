// marketing-and-sales/3-5-7-perform-field-sales as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-5-7-perform-field-sales.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-5-7-perform-field-sales",
  function: "marketing-and-sales",
  process: "3.5.7",
  title: "Perform field sales",
  goal: "Every visit a person makes to a buyer is prepared from the records and written back into the opportunity the same day, with what the buyer did and the next step.",
  measures: ["revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "sales/opportunities", "customers", "purpose/account", "foundation/icp", "product", "markets", "purpose/competitor", "governance/publication-policy", "decisions/*"],
  steps: [
    generate("plan-the-visits", { do: "Propose which buyers are worth visiting in the period and in what order, from the open opportunities, the key accounts and where they are, with the reason each visit is worth the travel.", skill: "develop-and-manage-sales-plans", raises: ["set-priorities"] }),
    generate("prepare-each-visit", { do: "For each planned visit assemble the brief, the buyer's record, what is known and unknown of their buyer and pain, the questions to ask, what to leave behind from the approved material and the next step to propose.", skill: "develop-and-manage-sales-plans" }),
    person("record-what-happened", { do: "Ask the person what the buyer actually said and did, write it on the opportunity with the commitment made, the stage it now supports and a dated next step, and route to the owning function anything the buyer asked for.", skill: "develop-and-manage-sales-plans", ask: true, writes: ["sales/opportunities/[id]", "operations/handoff/[id]"], raises: ["domain-fact", "defer-or-route"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-sales-plans", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add what the visits showed to the decision or goal it bears on, and tell the growth lead whether visiting buyers earns its time against the other channels.", skill: "develop-and-manage-sales-plans", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "visits-written-back", kind: "review", check: "Does every visit made since the last run have the buyer's own words, the commitment made and a dated next step on its opportunity record?", reviewer: "growth-lead" },
  ],
});
