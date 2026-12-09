// risk-and-compliance/intake as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// intake.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "intake",
  function: "risk-and-compliance",
  title: "Learn the venture's legal duties and risks",
  goal: "Every legal duty the venture has is an obligation with an owner and a due date, the ones that cannot be cured if missed first, and the risks that could hurt it most are drafted with owners.",
  measures: ["compliance_met"],
  trigger: { kind: "intake" },
  reads: ["venture", "foundation/constraints", "governance/ownership", "governance/decision-rights", "legal/obligations", "legal/risks", "assets/leases", "it/connections/[id]"],
  steps: [
    generate("read-what-exists", { do: "Read the venture, its constraints, ownership, leases and connections, the obligations register and the risk register, and list what is missing, most needed first: duties that cannot be cured if missed (an 83(b) window), then dated filings, then risks." }),
    consider(person("ask-entity", { do: "Ask the founder the venture's legal form, where it is registered and when, and whether any founder holds stock subject to vesting, and record each duty that follows (franchise tax, annual report, registered agent, 83(b) within 30 days of a grant) as an obligation.", skill: "compliance-calendar", ask: true, writes: ["legal/obligations/[id]"], raises: ["ownership-or-control"] }), { why: "A legal entity brings filing duties with dates.", when: "The business is in Validation or later, or the venture is a registered legal entity." }),
    consider(person("ask-data-and-contracts", { do: "Ask whether the venture collects personal data, raises money, employs anyone or works in a regulated field, and which contracts have notice or renewal dates, and record each duty that follows as an obligation.", skill: "compliance-calendar", ask: true, writes: ["legal/obligations/[id]"], raises: ["legal-or-terms"] }), { why: "Personal data, money raised, employees and regulated work each bring duties.", when: "The business is in Validation or later, or the venture collects personal data, raises money, employs anyone or works in a regulated field." }),
    consider(person("draft-risks", { do: "Draft the five to ten risks that could hurt the venture most, each with a cause, a consequence, likelihood and impact as 90% ranges and a proposed treatment, and ask the founder to name an owner for each.", skill: "risk-register", ask: true, writes: ["legal/risks/[id]"] }), { why: "A short risk register says what could hurt the venture most.", when: "The business is in Beachhead or later, or a risk the founder named could end the venture." }),
    generate("summarize", { do: "Tell the founder the next five deadlines and the top three risks by expected loss, each citing its record, and raise which risks to treat first to the finance lead.", writes: ["decisions/*"], raises: ["set-priorities"] }),
    judge("summarize-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "no-uncurable-gap", kind: "review", check: "Does every duty that cannot be cured if missed (such as an 83(b) election) have an obligation with an owner and a due date, and does every risk have a person owner?", reviewer: "finance-lead" },
  ],
});
