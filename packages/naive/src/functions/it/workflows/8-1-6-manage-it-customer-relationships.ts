// it/8-1-6-manage-it-customer-relationships as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-1-6-manage-it-customer-relationships.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "8-1-6-manage-it-customer-relationships",
  function: "it",
  process: "8.1.6",
  title: "Manage IT customer relationships",
  goal: "Every function that depends on IT has a named way to ask for something and to hear back, IT knows what each one is trying to do next, and no requirement sits unanswered or unrecorded.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "operations/handoff", "operations/lead", "foundation/goals", "it/connections", "people/team-plan", "operations/meeting", "decisions/*"],
  steps: [
    person("establish-relationship-management-mechanisms", { do: "Propose to the founder how a function asks IT for something and how it hears back (a handoff to the IT agent, a standing item in the lead's meeting, a decision for anything that widens access or costs money), and let the founder set it; a way of working between people is theirs to establish.", skill: "develop-and-manage-it-customer-relationships", activity: "8.1.6.1", ask: true }),
    generate("understand-it-customer-strategy", { do: "Read each depending function's live goals and its lead plan and write one line per function on what it is trying to do in the next quarter and what that will ask of its systems.", skill: "develop-and-manage-it-customer-relationships", activity: "8.1.6.2" }),
    generate("understand-it-customer-environment", { do: "For each function, list the systems it actually works in, the records it owns and the ones it only reads, and name every place where it works in a system the connection records do not have.", skill: "develop-and-manage-it-customer-relationships", activity: "8.1.6.3", writes: ["it/connections/[id]"] }),
    generate("communicate-it-capabilities", { do: "Tell each function, in one short message, which of its next-quarter needs its present access already covers and which would need a new connection, wider access, a paid plan or new terms, naming the decision each of those would raise.", skill: "develop-and-manage-it-customer-relationships", activity: "8.1.6.4" }),
    generate("manage-it-requirements", { do: "Keep one list on the handoff of every request IT has received with who asked, what for, its state (open, in progress, done, refused with the reason) and the decision it waits on, and close nothing silently.", skill: "develop-and-manage-it-customer-relationships", activity: "8.1.6.5" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-it-customer-relationships", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add each unanswered request and each system the records lack to the decision it bears on as evidence, and propose to the product lead the order in which to answer them.", skill: "develop-and-manage-it-customer-relationships", writes: ["decisions/*"], raises: ["set-priorities", "security-loosening", "domain-fact"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "requests-tracked", kind: "review", check: "Does every request IT has received have a state and either an answer or the decision it waits on, and does every system a function works in have a connection record?", reviewer: "product-lead" },
  ],
});
