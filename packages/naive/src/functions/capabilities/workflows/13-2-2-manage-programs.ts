// capabilities/13-2-2-manage-programs as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-2-2-manage-programs.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-2-2-manage-programs",
  function: "capabilities",
  process: "13.2.2",
  title: "Manage programs",
  goal: "The group of projects that share one outcome is run as one thing: its shape and its stages are written, each project's dependence on the others is named, and the program's progress against its outcome is reported from the handoffs.",
  measures: ["flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["operations/handoff", "foundation/goals", "capabilities/processes", "evidence", "people/team-plan"],
  steps: [
    consider(generate("establish-program-structure", { do: "Write, as a process record, which projects belong to this program, the outcome they share, the order they must run in and the stage at which each hands something to the next.", skill: "manage-portfolio-program-and-project", activity: "13.2.2.1", writes: ["capabilities/processes/[id]"] }), { why: "Several projects aimed at one outcome need their order and their handovers written down, or each waits on the others.", when: "Three or more pieces of work in flight depend on each other to reach one outcome." }),
    consider(person("manage-program-stakeholders-and-partners", { do: "List everyone outside the venture whose work the program depends on, with what each must deliver and by when, draft the message to each, and leave every send and every conversation to the founder.", skill: "manage-portfolio-program-and-project", activity: "13.2.2.2", ask: true, writes: ["operations/handoff/[id]"] }), { why: "A program that waits on someone outside the venture needs that dependence written down before it slips.", when: "The program depends on a supplier, a partner or a contractor." }),
    generate("manage-program-execution", { do: "Keep the program's handoffs current: move each project to its next stage only when that stage's done criteria pass, and record where a project is waiting on another.", skill: "manage-portfolio-program-and-project", activity: "13.2.2.3", writes: ["operations/handoff/[id]"] }),
    generate("review-and-report-program-performance", { do: "Report the program against the outcome it was started for: what has been proved, what is still assumed, the dates that have moved and by how much, each cited to a handoff or an evidence record.", skill: "manage-portfolio-program-and-project", activity: "13.2.2.4", writes: ["operations/handoff/[id]"], raises: ["domain-fact"] }),
    judge("review-and-report-program-performance-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise to the strategy lead whether the program still serves its goal, and name the one project inside it to work next.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "outcome-not-activity", kind: "review", check: "Does the program report say what has been proved toward the shared outcome, rather than listing work performed, with each claim cited to a handoff or evidence record?", reviewer: "strategy-lead" },
  ],
});
