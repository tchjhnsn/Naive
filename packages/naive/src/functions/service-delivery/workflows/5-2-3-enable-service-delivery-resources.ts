// service-delivery/5-2-3-enable-service-delivery-resources as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 5-2-3-enable-service-delivery-resources.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "5-2-3-enable-service-delivery-resources",
  function: "service-delivery",
  process: "5.2.3",
  title: "Enable service delivery resources",
  goal: "Whoever delivers can run a live offer's procedure without the founder beside them: the plan says who must learn what, the materials sit beside the runbook, and nobody works a client's deliverable before passing the test for its skills.",
  measures: ["flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["service-delivery/intake"] },
  reads: ["service-delivery/offers", "service-delivery/engagements", "operations/handoff", "people/team", "people/team-plan", "capabilities/processes", "decisions/*"],
  steps: [
    generate("training-plan", { do: "Write, for each live offer, who must be able to run its procedure (the founder, a named agent, a named supplier), what each of them must be able to do unaided, and in what order it is learned, on the handoff.", skill: "manage-service-delivery-resources", activity: "5.2.3.1", writes: ["operations/handoff/[id]"] }),
    generate("training-materials", { do: "Turn each offer's procedure into what someone can learn from (the runbook with its checks, one worked example from a closed engagement with the client's identifying details removed, and the list of mistakes already made) and point the offer's runbook at it.", skill: "manage-service-delivery-resources", activity: "5.2.3.2", writes: ["service-delivery/offers/[id]"] }),
    consider(generate("training-schedule", { do: "Put each performer's learning into dated slots that collide with no committed deliverable, and open one handoff per session with what it must leave the person able to do.", skill: "manage-service-delivery-resources", activity: "5.2.3.3", writes: ["operations/handoff/[id]"] }), { why: "Dates stop learning from being pushed behind client work for ever.", when: "Someone other than the founder is to work a client's deliverable." }),
    consider(person("operations-training", { do: "Prepare the session on how the work runs (opening an engagement, recording status and evidence, raising a change request, who may speak to the client) with its exercises, and leave giving the session to the founder.", skill: "manage-service-delivery-resources", activity: "5.2.3.4", ask: true }), { why: "Teaching a person is the founder's, and the agent can only prepare what is taught.", when: "A new performer is to work a client's deliverable." }),
    consider(generate("technical-training", { do: "Prepare the session on the craft of one offer, with its tools, its data and two exercises taken from a closed engagement whose answer is already known, and leave giving it to the founder or to the agent that holds the skill.", skill: "manage-service-delivery-resources", activity: "5.2.3.5" }), { why: "The craft of an offer is the part a runbook cannot carry on its own.", when: "A new performer is to work a deliverable of an offer they have not delivered before." }),
    consider(generate("skill-testing", { do: "Set the test for each skill as a task from a closed engagement judged by its own acceptance test, record who attempted it, the result and the date on the handoff, and name who may not yet take a client's deliverable.", skill: "manage-service-delivery-resources", activity: "5.2.3.6", writes: ["operations/handoff/[id]"] }), { why: "A test on work whose answer is known is how the venture finds out before a client does.", when: "Someone other than the founder is to work a client's deliverable." }),
    consider(generate("training-effectiveness", { do: "After the next delivery by a trained performer, compare its rework, hours and on-time result with earlier deliveries of the same offer and say plainly whether the training changed anything.", skill: "manage-service-delivery-resources", activity: "5.2.3.7", writes: ["operations/handoff/[id]"] }), { why: "Training that changes no delivery figure is cost without a result.", when: "A trained performer has delivered at least one deliverable of the offer they were trained on." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add what the plan and the tests showed to the decisions they bear on, and recommend to the product lead which skill to build, buy or stop offering.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "nobody-untested-on-client-work", kind: "review", check: "Does every live offer have materials someone could learn it from, and has every performer other than the founder passed the test for the skills their assigned deliverables need?", reviewer: "product-lead" },
  ],
});
