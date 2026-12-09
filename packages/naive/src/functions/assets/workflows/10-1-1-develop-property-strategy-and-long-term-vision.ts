// assets/10-1-1-develop-property-strategy-and-long-term-vision as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 10-1-1-develop-property-strategy-and-long-term-vision.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "10-1-1-develop-property-strategy-and-long-term-vision",
  function: "assets",
  process: "10.1.1",
  title: "Develop property strategy and long term vision",
  goal: "The venture has one written position on where it works for the next twelve months, with the build, buy or lease question put to the founder as a decision carrying the total cost of each option.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["assets/intake"] },
  reads: ["venture", "people", "people/team-plan", "assets/leases", "assets/register", "finance/budget", "finance/spend", "foundation/telos", "foundation/goals", "decisions"],
  steps: [
    generate("confirm-alignment", { do: "Read the venture's goals, telos and team plan and write what they require of a place of work (how many people, in which cities, what the work needs on site, by when), and name every place requirement no live goal supports, as evidence on the handoff.", skill: "plan-and-acquire-assets", activity: "10.1.1.1" }),
    code("appraise-external-environment", { do: "Collect current asking rents, coworking day and desk rates and the terms usually offered in the places the team actually works, from public listings only, each with its source and the date it was read, and put the range and what moved it on the handoff.", skill: "plan-and-acquire-assets", activity: "10.1.1.2" }),
    person("build-buy-or-lease", { do: "Put staying remote with a stipend, coworking, a short lease and buying side by side over the same period with rent, deposit, fit-out, insurance, utilities and the cost to exit each, say how many months of runway each one uses, recommend one and raise the choice to the founder, who decides.", skill: "plan-and-acquire-assets", activity: "10.1.1.3", raises: ["spend-money", "legal-or-terms"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the position and the costed options to the open decision they answer, and recommend to the finance lead which property question to settle first and which to leave until the venture knows its headcount.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "options-costed-to-exit", kind: "review", check: "Does the position name the place requirements the venture's live goals imply, and does every build, buy or lease option carry its total cost over the same period including the cost to exit?", reviewer: "finance-lead" },
  ],
});
