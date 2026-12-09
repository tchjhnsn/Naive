// assets/10-1-2-plan-facility as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 10-1-2-plan-facility.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "10-1-2-plan-facility",
  function: "assets",
  process: "10.1.2",
  title: "Plan facility",
  goal: "Every candidate space is costed against written requirements, the founder has chosen one or chosen to stay as things are, and any terms offered are abstracted into a lease record with status proposed.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["assets/intake"] },
  reads: ["venture", "people", "people/team-plan", "assets/leases", "assets/register", "finance/budget", "finance/spend", "legal/risks", "decisions"],
  steps: [
    generate("design-facility", { do: "Write what the space must have for the work the venture actually does over the next twelve months (desks, power, storage or bench, a room that can take a call, access hours, internet, delivery and parking) and mark each item needed or wanted, so a space can be judged against it rather than on how it feels.", skill: "plan-and-acquire-assets", activity: "10.1.2.1" }),
    generate("analyze-budget", { do: "Price each candidate space over the same period against the budget's rent and facilities lines, with deposit, fit-out, insurance, utilities, moving and the cost to exit, and say how many months of runway each one uses and what it would displace.", skill: "plan-and-acquire-assets", activity: "10.1.2.2" }),
    person("select-property", { do: "Put the shortlisted spaces side by side on cost, term, exit and fit against the written requirements, name what each one gives up, recommend one and raise the choice to the founder, who selects the property.", skill: "plan-and-acquire-assets", activity: "10.1.2.3", raises: ["spend-money"] }),
    person("negotiate-terms-for-facility", { do: "Prepare the founder for the conversation with the landlord or operator (the terms to ask for, such as a shorter term, a break clause, no personal guarantee and a rent-free fit-out period, the walk-away point and the questions to ask), abstract whatever is offered into a lease record with status proposed, and leave the talking and the signing to the founder.", skill: "plan-and-acquire-assets", activity: "10.1.2.4", writes: ["assets/leases/[id]"], raises: ["legal-or-terms"] }),
    consider(code("manage-construction-or-modification", { do: "Track any fit-out or modification the chosen space needs against its scope, cost and dates, record what was done and what it cost on the handoff, and raise every extra cost to the founder before it is committed.", skill: "plan-and-acquire-assets", activity: "10.1.2.5", raises: ["spend-money"] }), { why: "A space usually needs work before the team can use it, and that work is where a space plan goes over budget.", when: "The chosen space needs fit-out, wiring, furniture or a modification before the team can work in it." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the shortlist, the costing and the offered terms to the decision the founder must make, and tell the finance lead what signing each option would commit the venture to and for how long.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "terms-abstracted-before-signing", kind: "review", check: "Is every space on the shortlist costed over the same period including the cost to exit, and is every set of offered terms a lease record with status proposed, its notice days and any personal guarantee named, before the founder is asked to sign?", reviewer: "finance-lead" },
  ],
});
