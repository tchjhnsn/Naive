// assets/10-1-3-provide-workspace-and-facilities as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 10-1-3-provide-workspace-and-facilities.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "10-1-3-provide-workspace-and-facilities",
  function: "assets",
  process: "10.1.3",
  title: "Provide workspace and facilities",
  goal: "Every place and membership the venture uses is a live lease record with its term, rent, notice days and guarantee, the equipment that came with it is registered, and each change to a space is recorded with what it costs per month.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["assets/intake"] },
  reads: ["venture", "people", "assets/leases", "assets/register", "finance/spend", "finance/budget", "decisions"],
  steps: [
    generate("acquire-workspace-and-facilities", { do: "Stand the chosen space or membership up: abstract the signed document into a lease record with its kind, counterparty, start, end, rent, notice days, auto-renewal, break clause and any personal guarantee, citing the clause for each, register the furniture and equipment that came with it above the capitalization threshold, and list what is still missing before the first working day.", skill: "plan-and-acquire-assets", activity: "10.1.3.1", writes: ["assets/leases/[id]", "assets/register/[id]"] }),
    judge("acquire-workspace-and-facilities-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("change-fit-form-function", { do: "Record each change to a space the venture already uses (more desks, a quieter room, a different membership tier, a sublet of part of it) with what it adds or saves each month and what it changes in the lease record, and raise the cost or the downgrade to the founder before it is committed.", skill: "plan-and-acquire-assets", activity: "10.1.3.2", writes: ["assets/leases/[id]"], raises: ["spend-money", "cancel-or-downgrade"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Name every workspace question the records now leave open (an insurance the lease requires and the venture does not hold, a notice date inside 90 days, a space the team has outgrown) and attach each one to the decision it belongs to, handing the insurance gap to risk and compliance as a handoff.", writes: ["decisions/*"], raises: ["legal-or-terms"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-space-is-a-record", kind: "review", check: "Does every place and membership the venture pays for have a live lease record with its notice days, its auto-renewal and whether a founder guarantees it, each cited to a clause of the signed document?", reviewer: "finance-lead" },
  ],
});
