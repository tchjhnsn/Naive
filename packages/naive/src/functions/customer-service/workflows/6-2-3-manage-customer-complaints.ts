// customer-service/6-2-3-manage-customer-complaints as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-2-3-manage-customer-complaints.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// What moved from prose into code: counting the complaints by their recorded cause, the days each took from
// complaint to redress, and naming every cause behind more than one complaint, is arithmetic over the cases. How
// many customers accepted the redress has no source, because the support case holds no field for it, so the body
// says so rather than count something else.
//
// The other steps keep their engines: writing a complaint, routing it, costing the redress and replying each end
// in a record, and a body writes none.

import { Effect } from "effect";
import { casesOf, counted, hoursBetween, tally } from "../workflow-rules.ts";
import { code, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";

/** The complaints by cause, the days each took to redress, and every cause behind more than one of them. */
export const analyzeComplaints = Effect.fn("analyzeComplaints")(function* (ctx: StepContext) {
  const complaints = (yield* casesOf(ctx.dir)).filter((c) => c.kind === "complaint");
  if (!complaints.length) return { ok: true, why: "the business records no case of kind complaint, so there is nothing to count" };
  const causes = tally(complaints, (c) => c.root_cause ?? "cause not recorded");
  const days = complaints.map((c) => ({ id: c.id, days: hoursBetween(c.opened, c.resolved) })).filter((d): d is { id: string; days: number } => d.days !== null);
  const unresolved = complaints.length - days.length;
  const again = causes.filter(([cause, n]) => n > 1 && cause !== "cause not recorded").map(([cause, n]) => `${cause} (${n})`);
  return {
    ok: true,
    why: `${complaints.length} complaints, by cause ${counted(causes)}; days from complaint to redress `
      + (days.length ? days.map((d) => `${d.id} ${(d.days / 24).toFixed(1)}`).join(", ") : "none, no complaint is resolved yet")
      + `${unresolved ? `, ${unresolved} not resolved yet` : ""}; `
      + (again.length ? `causes behind more than one complaint: ${again.join(", ")}` : "no cause produced more than one complaint")
      + "; how many customers accepted the redress has no source, because the support case records no acceptance",
  };
});

export default workflow({
  id: "6-2-3-manage-customer-complaints",
  function: "customer-service",
  process: "6.2.3",
  title: "Manage customer complaints",
  goal: "Every complaint is a case that has been acknowledged, routed to whoever owns its cause, costed as redress options for the founder, answered, and counted by cause.",
  measures: ["usage_or_adoption", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "customers", "product/bugs", "legal/risks", "legal/obligations", "finance/spend"],
  steps: [
    generate("receive-complaints", { do: "Write each complaint as a case of kind complaint with what happened, what the customer says it cost them and what they are asking for, and draft a short acknowledgement naming when they will hear back.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.3.1", writes: ["support/cases/[id]"], raises: ["public-commitment"] }),
    person("route-complaints", { do: "Check the complaint against the policy's escalation list, take anything carrying a legal threat, a chargeback or a risk to a person straight to the founder with the facts, and open a handoff to the function that owns the cause.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.3.2", writes: ["operations/handoff/[id]"], raises: ["legal-or-terms", "defer-or-route"] }),
    generate("resolve-complaints", { do: "Assemble what the records say happened, with dates, and put the redress options in front of the founder: what each costs, what the refund rule allows, and what was given in the nearest earlier complaint.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.3.3", raises: ["spend-money"] }),
    generate("respond-to-complaints", { do: "Draft the reply from the facts and the redress the founder chose, with no admission of fault the records do not support and no selling, and record the outcome on the case once the founder has sent it.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.3.4", writes: ["support/cases/[id]"], raises: ["public-commitment"] }),
    code("analyze-complaints", { do: "Count the complaints by cause, the days from complaint to redress and how many customers accepted the redress, and name every cause that produced more than one complaint.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.3.5" }, analyzeComplaints),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the decision each recurring cause bears on, add the complaint counts there as evidence, and recommend to the growth lead which cause to remove first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "complaints-closed", kind: "review", check: "Does every complaint case carry an acknowledgement, the founder's redress decision and a sent reply, and are the causes counted?", reviewer: "growth-lead" },
  ],
});
