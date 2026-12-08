// risk-and-compliance/weekly-compliance-check as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// weekly-compliance-check.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What has moved from prose into code since: finding
// which obligations are due is arithmetic over the register, the alert date being twice an obligation's preparation
// days before its due date, which the obligation record's own `prep_days` carries. Naive ships no threshold here:
// every number the rule uses is the obligation's own.
//
// `record-met` stays with its engine. Its sentence marks an obligation met and rolls a recurring one forward, which
// is a write to legal/obligations/[id], and a code body writes nothing: a body settles its step as nothing to
// record, so giving it one would drop the write. It needs a code step that can write through the router (not built).

import { Effect } from "effect";
import { now } from "../../../platform/clock.ts";
import { code, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { recordsUnder } from "../../../engine/workflow-facts.ts";
import type { Obligation } from "../../../records/types/records.d.ts";

/** How a miss ranks: not curable first, then a late fee, then curable, then an obligation that does not say. */
const CURE_RANK: Record<string, number> = { "not-curable": 0, "late-fee": 1, curable: 2 };
const rank = (o: Obligation): number => CURE_RANK[o.cure ?? ""] ?? 3;

/** The day the calendar raises an obligation: twice its preparation days before it is due. Pure. */
export const alertDate = (o: Obligation): string =>
  new Date(Date.parse(`${o.due_date}T00:00:00Z`) - 2 * o.prep_days * 86400000).toISOString().slice(0, 10);

/** Every upcoming obligation whose alert date has passed, the ones that cannot be cured first, then by due date. */
export const findDue = Effect.fn("findDue")(function* (ctx: StepContext) {
  const today = now().toISOString().slice(0, 10);
  const all = (yield* recordsUnder<Obligation>(ctx.dir, "legal/obligations")).map((o) => o.record);
  const due = all.filter((o) => o.status === "upcoming" && alertDate(o) <= today)
    .toSorted((a, b) => rank(a) - rank(b) || a.due_date.localeCompare(b.due_date) || a.id.localeCompare(b.id));
  if (!due.length) return { ok: true, why: `none of the ${all.length} obligations in the register is past its alert date on ${today}` };
  const named = due.map((o) => `${o.id} (${o.cure ?? "no cure recorded"}, due ${o.due_date}, raised ${alertDate(o)}, owner ${o.owner})`).join("; ");
  return { ok: true, why: `${due.length} of ${all.length} obligations are past their alert date on ${today}, most urgent first: ${named}` };
});

export default workflow({
  id: "weekly-compliance-check",
  function: "risk-and-compliance",
  title: "Check the compliance calendar each week",
  goal: "Every obligation past its alert date is either met with its evidence or open as a decision for the founder, and every new grant or lease has the duties it creates recorded.",
  measures: ["compliance_met"],
  trigger: { kind: "schedule", cadence: "weekly" },
  reads: ["legal/obligations", "governance/ownership", "assets/leases", "evidence"],
  steps: [
    code("find-due", { do: "List every upcoming obligation whose alert date (twice its preparation days before the due date) has passed, most urgent first, not curable before late fee before curable.", skill: "compliance-calendar" }, findDue),
    person("prepare", { do: "For each one due, prepare what the owner needs to file, sign or pay (the form, the figures and the fee) and bring it to the founder as a decision.", skill: "compliance-calendar", raises: ["legal-or-terms", "spend-money"] }),
    code("record-met", { do: "Mark each obligation met only with its evidence (a filing receipt or proof of mailing), and roll a recurring one forward to its next due date.", writes: ["legal/obligations/[id]"] }),
    judge("catch-new", { do: "Judge each new ownership grant and new lease for the duties it creates, leaving every due date to code.", judge: { questions: "packages/naive/src/engine/compliance-duties.questions.json", detector: "compliance-duties" } }),
    person("catch-new-write", { do: "Check new ownership grants and new leases for duties they create (an 83(b) within 30 days of a grant, a lease's notice date) and add each as an obligation.", writes: ["legal/obligations/[id]"], raises: ["ownership-or-control"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "nothing-due-silent", kind: "review", check: "Is every obligation past its alert date either met with evidence or open as a decision for the founder?", reviewer: "finance-lead" },
  ],
});
