// finance/9-8-3-report-on-internal-controls-compliance as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-8-3-report-on-internal-controls-compliance.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-8-3-report-on-internal-controls-compliance",
  function: "finance",
  process: "9.8.3",
  title: "Report on internal controls compliance",
  goal: "Everyone entitled to know how the venture controls its money has a dated report drawn from the period's tests, nothing claims a control the tests do not support, and the founder sent every report that leaves the venture.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["governance/board", "governance/ownership", "governance/publication-policy", "investors", "investor-relations/updates", "legal/obligations", "purpose/money/summary", "finance/spend", "money", "decisions/*"],
  steps: [
    consider(generate("report-to-auditors", { do: "Assemble what the external auditor or accountant asks for, the control descriptions, the period's tests and the evidence behind each, list what cannot be produced, and hand it to the founder to send.", skill: "manage-internal-controls", activity: "9.8.3.1" }), { why: "An auditor asks for the evidence behind a control, not the description of it.", when: "An external auditor or accountant is examining the venture's books." }),
    consider(person("report-to-regulators-and-holders", { do: "Assemble each report a regulator, shareholder or lender is entitled to in the form it asks for, mark every unaudited figure as unaudited, and hand it to the founder, who sends and signs it.", skill: "manage-internal-controls", activity: "9.8.3.2", ask: true }), { why: "A report to a regulator or a shareholder is a statement the venture is held to.", when: "The venture has outside shareholders, a lender or a regulator entitled to a report." }),
    consider(generate("report-to-third-parties", { do: "Answer a third party's question about the venture's controls from what the records actually show, say plainly what is not in place, and hand the answer to the founder to send; never claim a control the tests do not support.", skill: "manage-internal-controls", activity: "9.8.3.3" }), { why: "A customer or insurer asking how the venture handles money is asking a question the venture can be held to later.", when: "A customer, partner or insurer has asked how the venture controls its money." }),
    generate("report-to-management", { do: "Write the one-page control report for the founder and the finance lead: which controls ran, which failed, what each failure let through, what is being fixed and the date each test was done.", skill: "manage-internal-controls", activity: "9.8.3.4" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Raise anything a report cannot support as a decision for the founder before it is sent, and tell the finance lead which recipient is owed something the venture cannot yet produce.", writes: ["decisions/*"], raises: ["set-priorities", "legal-or-terms"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "no-control-overstated", kind: "review", check: "Does every report cite the period's tests, mark unaudited figures as unaudited, and avoid claiming a control the tests do not support?", reviewer: "finance-lead" },
  ],
});
