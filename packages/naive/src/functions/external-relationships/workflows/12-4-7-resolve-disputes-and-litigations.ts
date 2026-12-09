// external-relationships/12-4-7-resolve-disputes-and-litigations as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 12-4-7-resolve-disputes-and-litigations.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "12-4-7-resolve-disputes-and-litigations",
  function: "external-relationships",
  process: "12.4.7",
  title: "Resolve disputes and litigations",
  goal: "The dispute has a dated timeline built from the records alone with its gaps marked, everything it reaches is held rather than deleted, what each side wants is written with the least the venture would accept, and the options are costed in money and in the founder's weeks.",
  measures: ["compliance_met", "learning"],
  trigger: { kind: "request" },
  requires: { meetings: ["external-relationships/intake"] },
  reads: ["legal/risks", "legal/obligations", "deals", "service-delivery/engagements", "support/cases", "customers", "evidence", "operations/handoff", "decisions/*"],
  steps: [
    generate("build-the-timeline", { do: "Build the dated timeline from the records alone, every document, message, record and payment that bears on the dispute with where each one sits, and mark plainly what the records do not show.", skill: "manage-legal-and-ethical-issues", writes: ["operations/handoff/[id]"] }),
    code("hold-the-record", { do: "List every record, log and file the dispute reaches and say which must be kept and from what date, and put the hold on the handoff so nothing is deleted or archived while the dispute is open.", skill: "manage-legal-and-ethical-issues", writes: ["operations/handoff/[id]"] }),
    person("name-what-each-side-wants", { do: "Write what the other side asks for and what the venture wants, with the least the venture would accept, and ask the founder for the parts only they know, what was said and promised outside the records.", skill: "manage-legal-and-ethical-issues", ask: true, writes: ["operations/handoff/[id]"] }),
    person("cost-the-options", { do: "Set out settle, defend and do nothing with what each costs in money and in the founder's weeks and what would have to be true for each to be right, and leave the choice and anything filed to the founder and counsel.", skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"], raises: ["legal-or-terms", "spend-money"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision the dispute blocks and add the timeline and the costed options there as evidence, and propose to the strategy lead what the venture should stop doing while it is open.", skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "timeline-and-options", kind: "review", check: "Is the timeline built from records alone with its gaps marked, and does every option name what it costs in money and in the founder's weeks?", reviewer: "strategy-lead" },
  ],
});
