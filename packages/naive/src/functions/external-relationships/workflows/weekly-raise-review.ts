// external-relationships/weekly-raise-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// weekly-raise-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "weekly-raise-review",
  function: "external-relationships",
  title: "Review an open raise each week",
  goal: "Every meeting on the open raise has a follow-up that is done or has a future due date, every status change rests on evidence, and a passed stop date is open as a decision.",
  measures: ["learning"],
  trigger: { kind: "schedule", cadence: "weekly" },
  reads: ["investor-relations/raises", "investors", "purpose/money/summary"],
  steps: [
    generate("check-open", { do: "Stop here unless a raise is open." }),
    code("chase-follow-ups", { do: "List overdue follow-ups and targets with no touch in two weeks, and change their status only on evidence.", skill: "fundraise", writes: ["investor-relations/raises/[id]"] }),
    generate("propose-next", { do: "Propose the next investors to approach in order, raising it to the strategy lead.", writes: ["decisions/*"], raises: ["set-priorities"] }),
    generate("stop-date", { do: "When the stop date has passed, propose closing or abandoning the raise as a decision for the founder.", raises: ["strategy-or-constitution"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "follow-ups-current", kind: "review", check: "Does every meeting have a follow-up that is done or has a future due date, and is the stop date respected?", reviewer: "strategy-lead" },
  ],
});
