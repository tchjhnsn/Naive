// it/8-7-4-develop-and-manage-infrastructure-resource as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-7-4-develop-and-manage-infrastructure-resource.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "8-7-4-develop-and-manage-infrastructure-resource",
  function: "it",
  process: "8.7.4",
  title: "Develop and manage infrastructure resource planning",
  goal: "The venture knows what it runs on, how much headroom each part has, what would have to change if use doubled, and what its licences and seats will cost over the next year.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "foundation/goals", "product", "it/connections", "assets/register", "finance/spend", "finance/budget", "people/team-plan", "decisions/*"],
  steps: [
    generate("delivery-strategy", { do: "Write in a paragraph how the venture intends to run its systems over the next year, hosted and managed, self-run, or a mix, and the reason it is the right shape for a venture of this size and stage.", skill: "create-and-manage-support-services-solutions", activity: "8.7.4.1", writes: ["operations/handoff/[id]"] }),
    generate("infrastructure-objectives", { do: "Read the venture's goals and write what the infrastructure has to be able to do for them: the load it must take, how much downtime is tolerable, how fast a recovery has to be, and where data must sit.", skill: "create-and-manage-support-services-solutions", activity: "8.7.4.2", writes: ["operations/handoff/[id]"] }),
    generate("current-capabilities", { do: "List what the venture runs on today, the hosts, databases, queues, storage and the plan each is on, with its present use against its limit, and record the headroom and the limit on each connection.", skill: "create-and-manage-support-services-solutions", activity: "8.7.4.3", writes: ["it/connections/[id]"] }),
    person("plan-infrastructure-change", { do: "Say for each part what would have to change if use doubled or the venture signed its largest plausible customer, what it would cost and how long it would take, and bring each change that costs money or accepts new terms to the founder.", skill: "create-and-manage-support-services-solutions", activity: "8.7.4.4", writes: ["operations/handoff/[id]"], raises: ["spend-money", "legal-or-terms"] }),
    code("licence-volumes", { do: "Count the seats and licences the venture holds against the people and agent roles that actually use them, project what the next year costs at the venture's expected size, and propose dropping the seats nobody opened.", skill: "create-and-manage-support-services-solutions", activity: "8.7.4.5", writes: ["operations/handoff/[id]"], raises: ["cancel-or-downgrade", "spend-money"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add the headroom figures and the projected cost as evidence to the decision they bear on, and raise to the product lead which limit the venture will hit first and what to do about it.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "headroom-known", kind: "review", check: "Does every part the venture runs on name its present use against its limit, is the limit the venture will hit first named with its date, and is every seat nobody used open as a decision for the founder?", reviewer: "product-lead" },
  ],
});
