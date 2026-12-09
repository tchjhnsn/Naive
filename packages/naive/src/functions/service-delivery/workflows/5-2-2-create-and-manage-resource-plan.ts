// service-delivery/5-2-2-create-and-manage-resource-plan as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 5-2-2-create-and-manage-resource-plan.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "5-2-2-create-and-manage-resource-plan",
  function: "service-delivery",
  process: "5.2.2",
  title: "Create and manage resource plan",
  goal: "Every deliverable due in the next eight weeks is assigned to the founder, a named agent or a named supplier with its hours and its week, each week over capacity is named with the deliverable that would slip, and every resource whose loss would stop a delivery has a stated cover.",
  measures: ["flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["service-delivery/intake"] },
  reads: ["service-delivery/engagements", "service-delivery/offers", "operations/handoff", "people/team", "people/team-plan", "supply-chain/suppliers", "finance/budget", "it/connections", "decisions/*"],
  steps: [
    generate("skills-taxonomy", { do: "Write one list of the skills delivery needs, taken from the words the live offers' procedures already use, with what each skill lets the venture deliver, and put it on the handoff for the human capital function, which owns the venture's skills record.", skill: "manage-service-delivery-resources", activity: "5.2.2.1", writes: ["operations/handoff/[id]"] }),
    generate("resource-plan", { do: "Assign every deliverable due in the next eight weeks to the founder, a named agent or a named supplier with the hours it needs and the week it runs, open the handoff that carries it with the acceptance test as its done criteria, and list that handoff id on its engagement.", skill: "manage-service-delivery-resources", activity: "5.2.2.2", writes: ["operations/handoff/[id]", "service-delivery/engagements/[id]"] }),
    generate("match-demand-and-capacity", { do: "Compare the assigned hours per week with the hours each performer has, name every week over capacity with the deliverable that would slip and the client it belongs to, and propose to the product lead which deliverable moves and to when.", skill: "manage-service-delivery-resources", activity: "5.2.2.3", raises: ["set-priorities"] }),
    consider(person("suppliers-and-partners", { do: "Prepare the brief for work a supplier would take (the scope, the acceptance test, the dates, the budget and what they may see of the client's data) and hand it to the founder to approach and agree, then record the agreed supplier and amount against that deliverable in the plan.", skill: "manage-service-delivery-resources", activity: "5.2.2.4", ask: true, writes: ["operations/handoff/[id]"], raises: ["spend-money"] }), { why: "Buying a skill is how a committed deliverable survives a week that is over capacity, and only the founder may agree it.", when: "A week is over capacity and the deliverable at risk cannot be moved." }),
    generate("critical-resources", { do: "Name every person, agent, tool, account or supplier whose loss would stop a committed deliverable, say what covers each one and how long the cover takes to arrange, and list the ones with no cover at all.", skill: "manage-service-delivery-resources", activity: "5.2.2.5", writes: ["operations/handoff/[id]"] }),
    generate("monitor-capacity", { do: "Update the hours committed against the hours available from the handoffs worked since the last run, flag any week where delivery took more than half the founder's working time, and say which deliverable took it.", skill: "manage-service-delivery-resources", activity: "5.2.2.6", writes: ["operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add the capacity gaps and the uncovered critical resources to the decisions they bear on as evidence, and recommend to the product lead the order of work for the next eight weeks.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-deliverable-has-a-performer", kind: "review", check: "Does every deliverable due in the next eight weeks have a named performer, its hours and an open handoff, and is every week over capacity named with the deliverable at risk?", reviewer: "product-lead" },
  ],
});
