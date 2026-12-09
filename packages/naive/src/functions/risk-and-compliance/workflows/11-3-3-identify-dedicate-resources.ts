// risk-and-compliance/11-3-3-identify-dedicate-resources as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 11-3-3-identify-dedicate-resources.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "11-3-3-identify-dedicate-resources",
  function: "risk-and-compliance",
  process: "11.3.3",
  title: "Identify/dedicate resources",
  goal: "Every step of the remediation plan has the hours, money and outside help it needs named, the founder has chosen what to spend and what to drop to make room, and each owner has a handoff.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["risk-and-compliance/intake"] },
  reads: ["operations/handoff", "legal/risks", "legal/obligations", "finance/budget", "finance/spend", "purpose/money/summary", "people/team"],
  steps: [
    generate("list-what-the-plan-needs", { do: "For each step of the plan say what it needs, whose hours, how much money, which tool and which outside help, and read the budget and the spend register for what the venture already has against each.", skill: "manage-remediation-efforts" }),
    generate("propose-the-allocation", { do: "Propose who does what and what it costs, naming the work that would be dropped to make room and what dropping it delays, and bring it to the founder as one decision rather than as several small asks.", skill: "manage-remediation-efforts", raises: ["spend-money", "set-priorities"] }),
    person("record-the-commitment", { do: "Once the founder has chosen, write the owner and the date onto each plan step, open one handoff per owner saying what they must produce, and add to the obligations register any dated duty the choice created.", skill: "manage-remediation-efforts", ask: true, writes: ["operations/handoff/[id]", "legal/obligations/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add the allocation the founder chose to the decision the plan opened, and raise to the finance lead any step still without the hours or the money it needs.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-step-resourced", kind: "review", check: "Does every step of the plan have an owner, a date and the money or hours it needs, and did the founder decide what was dropped to make room?", reviewer: "finance-lead" },
  ],
});
