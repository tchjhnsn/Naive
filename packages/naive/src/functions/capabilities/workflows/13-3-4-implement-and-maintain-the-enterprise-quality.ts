// capabilities/13-3-4-implement-and-maintain-the-enterprise-quality as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-3-4-implement-and-maintain-the-enterprise-quality.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What has moved from prose into code since: how many
// active processes carry a check is a rule over the process catalog, because a step says whether it is a control
// point.

import { Effect } from "effect";
import { consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { recordsUnder } from "../../../engine/workflow-facts.ts";
import type { Process } from "../../../records/types/records.d.ts";

/** More than three active processes carry a step that checks or approves before work goes on. */
export const processesWithChecks = Effect.fn("processesWithChecks")(function* (ctx: StepContext) {
  const checked = (yield* recordsUnder<Process>(ctx.dir, "capabilities/processes"))
    .map(({ record }) => record)
    .filter((p) => p.status === "active" && (p.steps ?? []).some((s) => s.control_point));
  if (checked.length > 3) return { holds: true, why: `${checked.length} active processes carry a check: ${checked.map((p) => p.id).join(", ")}` };
  return { holds: false, why: `${checked.length} active process${checked.length === 1 ? "" : "es"} carry a check, which is not more than three` };
});

export default workflow({
  id: "13-3-4-implement-and-maintain-the-enterprise-quality",
  function: "capabilities",
  process: "13.3.4",
  title: "Implement and maintain the enterprise quality management system (EQMS)",
  goal: "The venture has one written account of how it keeps its work good: what quality means here, which processes carry the checks, the procedures and measures behind them, and a reading of how well the system is working.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["capabilities/processes", "capabilities/postmortems", "foundation/telos", "legal/obligations", "operations/handoff", "evidence"],
  steps: [
    person("define-the-quality-strategy", { do: "Write what quality means for this venture in a sentence the founder would say out loud, which failures it will never accept and which it will tolerate for now, and bring it to the founder, since it is a statement of what the venture values.", skill: "manage-enterprise-quality", activity: "13.3.4.1", ask: true, writes: ["capabilities/processes/[id]"] }),
    consider(generate("plan-and-deploy-eqms-scope", { do: "Say which processes the quality system covers now and which are left out on purpose, set a target for each covered process and the date it is read, and write the order in which the uncovered ones are brought in.", skill: "manage-enterprise-quality", activity: "13.3.4.2", writes: ["capabilities/processes/[id]"] }), { why: "A quality system that claims to cover everything on day one covers nothing, so the scope is written down and widened on purpose.", when: "The venture has more than three active processes with checks in them." }, processesWithChecks),
    judge("identify-core-eqms-processes-controls-and-metrics", { do: "List the processes whose failure would be felt by a customer, the control point in each that catches it, and the one measure per process that says whether the control is working, and name any process on that list with no control at all.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "List the processes whose failure would be felt by a customer, the control point in each that catches it, and the one measure per process that says whether the control is working, and name any process on that list with no control at all." }], detector: "step-criteria" }, skill: "manage-enterprise-quality", activity: "13.3.4.3", writes: ["capabilities/processes/[id]"] }),
    generate("document-eqms-policies-and-measures", { do: "Write the procedures behind those controls as steps on the process records, with the standard each one follows where a standard applies, and record for each measure how it is computed and from which records.", skill: "manage-enterprise-quality", activity: "13.3.4.4", writes: ["capabilities/processes/[id]"] }),
    generate("assess-the-eqms-performance", { do: "Read the system rather than a process: count the failures that reached a customer since the last reading, how many were caught by a control first, and how many postmortem actions are open past their due date.", skill: "manage-enterprise-quality", activity: "13.3.4.5", writes: ["operations/handoff/[id]"], raises: ["domain-fact"] }),
    consider(generate("create-environment-for-eqms-improvement", { do: "Write how what one process learns reaches the others, where a proven check is copied to a process that lacks it, and what the founder says about quality where customers can hear it, and leave every public statement and every reward to the founder.", skill: "manage-enterprise-quality", activity: "13.3.4.6", writes: ["capabilities/processes/[id]"] }), { why: "A small team learns from its failures in one place and repeats them in another unless the lesson is carried across.", when: "Two processes have failed in the same way, or the venture has more than one person doing the work." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise to the strategy lead which uncontrolled process to bring into the quality system next, with what its failure has already cost.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "scope-honest", kind: "review", check: "Does the account say plainly which processes the quality system does not cover, and does every covered process name one control point and one measure?", reviewer: "strategy-lead" },
  ],
});
