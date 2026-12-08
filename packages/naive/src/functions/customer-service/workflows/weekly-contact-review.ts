// customer-service/weekly-contact-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// weekly-contact-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// What moved from prose into code: the week's counts are arithmetic over the cases, the customer records and the
// policy's own first response targets. The week is the time since this workflow last finished a run, and the seven
// days before now when it has not finished one; seven days is the only number here, and the step's own sentence
// states it.
//
// The other steps keep their engines: closing a stale case, sending the handoff and proposing the removal each end
// in a record, and a body writes none.

import { Effect } from "effect";
import { casesOf, counted, hoursBetween, policyOf, recordsIn, sinceLastRun, tally, targetFor } from "../workflow-rules.ts";
import { now } from "../../../platform/clock.ts";
import { code, generate, workflow, type StepContext } from "../../../engine/workflow-module.ts";

/** The week's cases per customer by reason, how many were answered inside the policy's target, and the repeat contacts inside seven days. */
export const measureContacts = Effect.fn("measureContacts")(function* (ctx: StepContext) {
  const since = yield* sinceLastRun(ctx);
  const from = since ?? new Date(now().getTime() - 7 * 24 * 3_600_000).toISOString();
  const week = since ? `since the last finished run on ${since.slice(0, 10)}` : `over the seven days from ${from.slice(0, 10)}, because this workflow has not finished a run before`;
  const all = yield* casesOf(ctx.dir);
  const cases = all.filter((c) => c.opened > from);
  if (!cases.length) return { ok: true, why: `no case was opened ${week}, so there is nothing to count` };
  const customers = (yield* recordsIn(ctx.dir, "customers")).length;
  const policy = yield* policyOf(ctx.dir);
  const answered = cases.filter((c) => c.first_response);
  const targeted = answered.filter((c) => typeof targetFor(policy, c.channel)?.first_response_hours === "number");
  const inside = targeted.filter((c) => (hoursBetween(c.opened, c.first_response) ?? Number.POSITIVE_INFINITY) <= (targetFor(policy, c.channel)?.first_response_hours ?? 0)).length;
  const opened = new Map(all.map((c) => [c.id, c.opened]));
  const repeats = cases.filter((c) => {
    const apart = c.repeat_of ? hoursBetween(opened.get(c.repeat_of), c.opened) : null;
    return apart !== null && apart <= 7 * 24;
  });
  return {
    ok: true,
    why: `${cases.length} cases ${week}, by reason ${counted(tally(cases, (c) => c.reason ?? "no reason recorded"))}; `
      + (customers ? `${(cases.length / customers).toFixed(2)} per customer over ${customers} customer records, since the customer record holds no active flag` : "the business holds no customer record, so no rate per customer is counted")
      + `; ${inside} of the ${targeted.length} answered cases on a channel the policy sets a target for were answered inside it`
      + `${answered.length - targeted.length ? `, ${answered.length - targeted.length} answered on a channel it sets none for` : ""}`
      + `${cases.length - answered.length ? `, ${cases.length - answered.length} with no first reply` : ""}; `
      + (repeats.length ? `${repeats.length} repeat contacts inside seven days: ${repeats.map((c) => `${c.id} after ${c.repeat_of}`).join(", ")}` : "no case repeats an earlier one inside seven days"),
  };
});

export default workflow({
  id: "weekly-contact-review",
  function: "customer-service",
  title: "Review contact reasons and response times each week",
  goal: "The week's contact reasons, response times and repeat contacts are counted from the cases, and the top reason has a proposal open or decided.",
  measures: ["usage_or_adoption", "revenue"],
  trigger: { kind: "schedule", cadence: "weekly" },
  reads: ["support/policy", "support/cases", "customers", "product/bugs"],
  steps: [
    generate("close-stale", { do: "Close cases resolved more than seven days ago with no reply from the customer, and reopen any the customer wrote about again.", writes: ["support/cases/[id]"] }),
    code("measure", { do: "Count this week's cases per active customer by reason, the share answered within target, and repeat contacts within seven days.", skill: "support-triage" }, measureContacts),
    code("send-to-product", { do: "Send products the top contact reasons with counts and the cases behind them, as a handoff.", writes: ["operations/handoff/[id]"], raises: ["defer-or-route"] }),
    generate("propose-removal", { do: "For the top contact reason by volume, propose to the growth lead whether to remove it with a product or policy fix, answer it with published help, or keep handling it.", raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "top-reason-decided", kind: "review", check: "Does the top contact reason this week have a proposal open or decided, and does every count cite the cases it came from?", reviewer: "growth-lead" },
  ],
});
