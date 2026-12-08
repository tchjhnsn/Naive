// it/8-4-2-define-and-maintain-business-information as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-4-2-define-and-maintain-business-information.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// One step to consider carries a test: whether this process has run before, or a connection could have been added
// or removed since, is read from the run log and the connections. Every other step goes to its engine as it did
// before.

import { Effect } from "effect";
import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";
import type { StepContext } from "../../../engine/workflow-module.ts";
import { connectionsOf, sinceLastRun } from "../workflow-rules.ts";

/**
 * Whether this process has run before, or a connection was added or removed since the last run. A run that finished
 * settles the first half on its own. With no run before there is no last run to measure the second half against, so
 * it says no only when the business records no connection either, when neither half can be true.
 */
export const ranBeforeOrAnyConnection = Effect.fn("ranBeforeOrAnyConnection")(function* (ctx: StepContext) {
  const since = yield* sinceLastRun(ctx);
  if (since) return { holds: true, why: `This process last finished a run on ${since.slice(0, 10)}, so it has run before.` };
  const connections = yield* connectionsOf(ctx.dir);
  return connections.length
    ? { holds: true, why: `This process has not finished a run before, and the business records ${connections.length} connection${connections.length === 1 ? "" : "s"}, so what it holds is unknown.` }
    : { holds: false, why: "This process has not finished a run before and the business records no connection, so there is no architecture to maintain." };
});


export default workflow({
  id: "8-4-2-define-and-maintain-business-information",
  function: "it",
  process: "8.4.2",
  title: "Define and maintain business information architecture",
  goal: "The venture knows which records it keeps, which fields of each one it actually fills, which outside source is authoritative for each field, and which role the founder has named as owner.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "it/connections", "knowledge/knowledge-sources", "knowledge/where-used", "operations/element-owners", "people/team-plan", "decisions/*"],
  steps: [
    generate("information-requirements", { do: "List the kinds of information the venture has to hold to run (customers, money, interviews, the product's own data, credentials), and for each one name the route or the outside system it sits in today and the questions from the information strategy that it answers.", skill: "manage-information", activity: "8.4.2.1", writes: ["operations/handoff/[id]"] }),
    generate("data-models", { do: "Read the route table and, for each record type the venture writes, list the fields it fills, the fields it leaves empty and any fact it keeps outside a record in a note or a spreadsheet, so a field nobody fills is dropped from the venture's templates and a fact with no field is named as a gap.", skill: "manage-information", activity: "8.4.2.2", writes: ["operations/handoff/[id]"] }),
    generate("external-sources", { do: "For each outside system or feed the venture reads, record on its connection what it is authoritative for, which fields it supplies, how it is reached, how often it changes and what breaks when it is unreachable, reading the source map first so two systems are not left authoritative for the same field.", skill: "manage-information", activity: "8.4.2.3", writes: ["it/connections/[id]"] }),
    person("data-ownership", { do: "Record on each connection which person and which agent role holds it today, and propose to the founder one owner per kind of record, since the owner list is written outside this function's reach and only the founder assigns it.", skill: "manage-information", activity: "8.4.2.4", writes: ["it/connections/[id]"], raises: ["domain-fact"] }),
    consider(generate("maintain-architecture", { do: "Compare the list of records, fields and authoritative sources with the last run, and write what changed, what a new system displaced and which connection is now stale.", skill: "manage-information", activity: "8.4.2.5", writes: ["operations/handoff/[id]"] }), { why: "An information architecture written once and never compared drifts from the systems the venture actually uses.", when: "This process has run before, or a connection was added or removed since the last run." }, ranBeforeOrAnyConnection),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each gap bears on and add it there as evidence, and raise to the product lead the order in which the missing records and duplicated sources should be fixed.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "one-authority-per-field", kind: "review", check: "Does every kind of information the venture holds name exactly one authoritative source and one proposed owner, and is every fact kept outside a record named as a gap?", reviewer: "product-lead" },
  ],
});
