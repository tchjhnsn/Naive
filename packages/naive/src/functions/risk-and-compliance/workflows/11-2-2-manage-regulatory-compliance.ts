// risk-and-compliance/11-2-2-manage-regulatory-compliance as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 11-2-2-manage-regulatory-compliance.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "11-2-2-manage-regulatory-compliance",
  function: "risk-and-compliance",
  process: "11.2.2",
  title: "Manage regulatory compliance",
  goal: "Every rule that applies to the venture is on the register with a citation to the rule itself, its current position is known shortfall by shortfall, and each shortfall is closed with evidence or open as a decision for the founder.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["risk-and-compliance/intake"] },
  reads: ["legal/obligations", "legal/risks", "governance/ownership", "governance/publication-policy", "it/connections", "people/team", "customers", "knowledge/knowledge-sources", "evidence"],
  steps: [
    generate("regulatory-procedures", { do: "For each rule already on the register, write the few steps the venture follows to meet it, who does each, with what form and what evidence, and attach the steps to the obligation they serve rather than to a document of their own.", skill: "manage-compliance", activity: "11.2.2.1", writes: ["legal/obligations/[id]"] }),
    person("identify-applicable-requirements", { do: "From the venture's legal form, where it is registered, whether it collects personal data, employs anyone, has taken money and whether it works in a licensed field, list every rule that applies with a citation to the rule itself, ask the founder only what no record answers, and write one obligation per dated duty.", skill: "manage-compliance", activity: "11.2.2.2", ask: true, writes: ["legal/obligations/[id]"] }),
    generate("monitor-the-regulatory-environment", { do: "Read the regulator's own site and its rule-change notices for every rule on the register, record each change with the date you read it, and raise the changes that move a due date, raise a fee or add a duty.", skill: "manage-compliance", activity: "11.2.2.3", writes: ["legal/obligations/[id]"], raises: ["domain-fact"] }),
    code("assess-compliance-position", { do: "Compare each applicable rule with what the venture actually does today and write the shortfalls as one ranked list, each with the duty, what is missing, the deadline and what being late would cost, the ones that cannot be cured first.", skill: "manage-compliance", activity: "11.2.2.4", writes: ["operations/handoff/[id]"] }),
    person("implement-stronger-controls", { do: "Close the shortfalls you may close yourself, such as adding the duty with its dates, open a handoff to the IT agent for every shortfall whose answer is an access control to tighten, naming the control and the duty it serves, and prepare every one that needs a signature, a fee or a published notice as a decision carrying the form, the figures and your recommendation.", skill: "manage-compliance", activity: "11.2.2.5", writes: ["legal/obligations/[id]", "operations/handoff/[id]"], raises: ["legal-or-terms", "spend-money"] }),
    code("monitor-and-test-controls", { do: "Test the controls that carry a duty by actually trying them, confirming two-factor sign-in is on, that a departed contractor's access is gone and that the notice a rule requires is where it should be, and record the result and date of each test as evidence on the handoff.", skill: "manage-compliance", activity: "11.2.2.6", writes: ["operations/handoff/[id]"] }),
    code("compliance-scorecard", { do: "Count for the period the duties met on time, the duties met late and the duties open past their alert date, and give the founder and the finance lead those three figures with the obligation records behind each.", skill: "manage-compliance", activity: "11.2.2.7", writes: ["operations/handoff/[id]"] }),
    consider(person("compliance-reports", { do: "Draft the report a rule requires on the form that rule names, with every figure cited to the record it came from, and hand it to the founder to file, because you file nothing.", skill: "manage-compliance", activity: "11.2.2.8", raises: ["legal-or-terms"] }), { why: "Only a venture a rule actually obliges to report owes a report, and a report drafted for nobody is wasted work.", when: "A live obligation requires a report or a return." }),
    consider(person("regulator-relationships", { do: "Prepare the founder for contact with a regulator: who they are, what they asked, the record that answers it and a draft answer in the founder's own words, and leave every call, letter and filing to the founder.", skill: "manage-compliance", activity: "11.2.2.9", ask: true, raises: ["public-commitment"] }), { why: "A regulator is a relationship, and only the founder speaks to one.", when: "A regulator has contacted the venture, or a licence it holds requires contact." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add each shortfall to the decision it bears on with the deadline and the cost of being late, and raise to the finance lead which shortfalls to close first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "shortfalls-closed-or-open", kind: "review", check: "Does every rule on the register cite the rule itself, and is every shortfall this run found either closed with evidence or open as a decision for the founder?", reviewer: "finance-lead" },
  ],
});
