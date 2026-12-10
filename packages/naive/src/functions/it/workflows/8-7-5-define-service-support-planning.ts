// it/8-7-5-define-service-support-planning as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-7-5-define-service-support-planning.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// Two steps to consider carry a test: whether any case could have run long since the last run, and whether the
// business pays anyone or depends on an outside system, are read from the cases, the spend register and the
// connections. The code step keeps its agent, because its sentence records on a handoff and a body writes no record.

import { Effect } from "effect";
import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";
import type { StepContext } from "../../../engine/workflow-module.ts";
import { activeSpend, casesOf, liveConnections, sinceLastRun } from "../workflow-rules.ts";

/**
 * Whether at least one case has taken longer than its rating allows since the last run. What a rating allows is in
 * no record, so this reads only the half that is: a case the business took in or settled since the last run. With
 * none, no case can have taken too long; with one, how long it was allowed is for the step's engine to say.
 */
export const anyCaseSinceLastRun = Effect.fn("anyCaseSinceLastRun")(function* (ctx: StepContext) {
  const since = yield* sinceLastRun(ctx);
  const all = yield* casesOf(ctx.dir);
  const touched = since ? all.filter((c) => c.opened > since || (c.resolved ?? "") > since) : all;
  if (!touched.length) {
    return { holds: false, why: since ? `No case was opened or resolved since the last finished run on ${since.slice(0, 10)}, so none can have taken too long.` : "The business records no case, so none can have taken too long." };
  }
  return { holds: true, why: `${touched.length} case${touched.length === 1 ? " was" : "s were"} opened or resolved ${since ? `since the last finished run on ${since.slice(0, 10)}` : "and this process has not finished a run before"}; what each one's rating allows is in no record, so read them.` };
});

/** Whether the business pays an outside provider or depends on one, which is a spend line or a connection. */
export const paysOrDependsOnAProvider = Effect.fn("paysOrDependsOnAProvider")(function* (ctx: StepContext) {
  const spend = yield* activeSpend(ctx.dir);
  const live = yield* liveConnections(ctx.dir);
  if (!spend.length && !live.length) return { holds: false, why: "The business records no spend line it has not cancelled and no connection, so it pays no outside provider and depends on none." };
  return { holds: true, why: `${spend.length} spend line${spend.length === 1 ? "" : "s"} and ${live.length} connection${live.length === 1 ? "" : "s"}; which of them is support is in no record, so read them.` };
});


export default workflow({
  id: "8-7-5-define-service-support-planning",
  function: "it",
  process: "8.7.5",
  title: "Define service support planning",
  goal: "Support is planned against what actually arrives: the demand is counted, the hours and skills needed are named, the answers are written down once, escalation is defined, and the performance of the whole is measured.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["support/cases", "support/policy", "product/bugs", "it/connections", "people/team-plan", "people/team", "supply-chain/suppliers", "capabilities/postmortems", "decisions/*"],
  steps: [
    code("demand-patterns", { do: "Count the support requests of the last period by kind, by hour and by what caused them, and name the three causes behind the largest share, since those are the ones worth fixing rather than staffing.", skill: "create-and-manage-support-services-solutions", activity: "8.7.5.1", writes: ["operations/handoff/[id]"] }),
    generate("resource-levels", { do: "From that count, say how many hours of a person's time and which agent roles support needs each week, what each is responsible for, and which skill the venture does not have.", skill: "create-and-manage-support-services-solutions", activity: "8.7.5.2", writes: ["operations/handoff/[id]"] }),
    generate("knowledge-repository", { do: "Write one short answer for each request the venture has now seen twice, with the symptom, the cause and the steps, keep it next to the support tool where whoever answers will find it, and delete the answers that no longer hold.", skill: "create-and-manage-support-services-solutions", activity: "8.7.5.3", writes: ["operations/handoff/[id]"] }),
    consider(generate("support-learning", { do: "After each closed case that took longer than its rating allows, write what the venture learned and which written answer, check or product fix it changes, and feed the change back into the repository.", skill: "create-and-manage-support-services-solutions", activity: "8.7.5.4", writes: ["operations/handoff/[id]"] }), { why: "Support that learns nothing answers the same question forever.", when: "At least one case has taken longer than its rating allows since the last run." }, anyCaseSinceLastRun),
    generate("communicate-needs", { do: "Tell the founder in one message what support will take next period, the hours, the gaps and the fixes that would remove the most requests, and say plainly what will not be answered if it stays as it is.", skill: "create-and-manage-support-services-solutions", activity: "8.7.5.5", writes: ["operations/handoff/[id]"] }),
    generate("escalation-mechanisms", { do: "Write when a request leaves whoever is holding it and goes up: the ratings, the time limits, who it goes to, how they are reached outside hours, and what the asker is told as it moves.", skill: "create-and-manage-support-services-solutions", activity: "8.7.5.6", writes: ["operations/handoff/[id]"] }),
    generate("manage-support-resources", { do: "Keep the support rota and the access it needs current: who is on, which agent role covers which channel, what each may do without asking, and revoke the access of anyone no longer on it.", skill: "create-and-manage-support-services-solutions", activity: "8.7.5.7", writes: ["it/connections/[id]"], raises: ["security-tightening"] }),
    consider(person("external-providers", { do: "Prepare what the founder needs for each outside provider the venture depends on for support, the response time its terms promise, the way to raise a ticket, the account and the renewal date, and leave every conversation and every commitment with the provider to the founder.", skill: "create-and-manage-support-services-solutions", activity: "8.7.5.8", writes: ["it/connections/[id]"], raises: ["legal-or-terms"] }), { why: "A promise from a provider only matters when the venture knows how to invoke it and who may speak to them.", when: "The venture pays an outside provider for support or depends on one to keep a service running." }, paysOrDependsOnAProvider),
    generate("triage-incidents", { do: "Write and keep current the rule for sorting an incoming incident: how its rating is read from what it stops and how many it affects, which first step each rating takes, and when it becomes an outage the founder is woken for.", skill: "create-and-manage-support-services-solutions", activity: "8.7.5.9", writes: ["operations/handoff/[id]"] }),
    generate("monitor-support-performance", { do: "Report, for the period, how long first answers took against the promise, how many cases were reopened, how many went up an escalation, and what the askers said, and name the one number to improve next.", skill: "create-and-manage-support-services-solutions", activity: "8.7.5.10", writes: ["operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add the demand count and the performance figures as evidence to the decision they bear on, and raise to the product lead whether to fix the cause, write the answer down or buy the hours.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "planned-against-real-demand", kind: "review", check: "Is the support plan built on a count of what actually arrived rather than a guess, does every request seen twice have a written answer, and does escalation name who is reached, how and within what time?", reviewer: "product-lead" },
  ],
});
