// capabilities/13-8-3-develop-and-manage-hypotheses as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-8-3-develop-and-manage-hypotheses.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-8-3-develop-and-manage-hypotheses",
  function: "capabilities",
  process: "13.8.3",
  title: "Develop and manage hypotheses",
  goal: "Each hypothesis behind the analysis is written so it can fail: what is claimed, the measure and the line that would settle it, what would show it wrong, and which are already registered as the venture's bets rather than restated here.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["foundation/bets", "foundation/pre-registration", "operations/handoff", "evidence", "validation/interviews"],
  steps: [
    generate("read-the-registered-claims", { do: "Read the venture's registered bets and pre-registrations first, and say which of them this analysis would test, so the claim is not reworded here into something easier to pass.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    generate("write-the-hypotheses", { do: "Write each remaining hypothesis as one claim with the measure, the population and the line that would settle it, and the observation that would show it wrong.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    generate("fix-them-before-looking", { do: "Fix the hypotheses and their lines on the handoff before any data is read, and when a later run changes one, append the change with its reason rather than overwriting it.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Hand the claims that belong in the venture's bet register to the strategy function as a handoff, and raise anything the analysis would settle that a decision in force already assumes.", writes: ["decisions/*"], raises: ["contradicts-ledger"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "falsifiable-and-fixed-first", kind: "review", check: "Does every hypothesis name the measure, the line and what would show it wrong, and were they all written down before any data was read?", reviewer: "strategy-lead" },
  ],
});
