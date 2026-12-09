// products/weekly-product-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// weekly-product-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// What moved from prose into code: counting the week's touchpoints is a count of the interview and feedback records
// written since this review last finished. Every other step keeps the engine the JSON declared, because it writes a
// record, which a code body may not do, or it weighs evidence.

import { Effect } from "effect";
import { readRuns } from "../../../engine/due.ts";
import { code, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { recordsIn } from "../workflow-rules.ts";
import type { ValidationFeedback, ValidationInterview } from "../../../records/types/records.d.ts";

/** When this workflow last finished a run, or null. */
const lastFinished = Effect.fnUntraced(function* (ctx: StepContext) {
  const runs = (yield* readRuns(ctx.dir)).filter((r) => r.workflow === ctx.workflow && r.outcome === "done" && r.run !== ctx.run);
  return runs.length ? (runs.map((r) => r.at).toSorted().at(-1) ?? null) : null;
});

/**
 * The week's touchpoints: the interviews and the checkpoint feedback recorded since this review last finished.
 * The window is the last finished run, because that is what makes a week of a weekly review; with no earlier run
 * every touchpoint the business has recorded counts, and the sentence says so. A call nobody wrote down is not
 * counted, because no record type holds one.
 */
export const checkTouchpoints = Effect.fn("checkTouchpoints")(function* (ctx: StepContext) {
  const since = yield* lastFinished(ctx);
  const after = (at: unknown): boolean => typeof at === "string" && (since === null || at >= since.slice(0, at.length));
  const interviews = (yield* recordsIn<ValidationInterview>(ctx.dir, "validation/interviews")).map((r) => r.record).filter((r) => after(r.at));
  const feedback = (yield* recordsIn<ValidationFeedback>(ctx.dir, "validation/feedback")).map((r) => r.record).filter((r) => after(r.at));
  const window = since === null ? "since the business began, because this review has not finished a run before" : `since this review last finished on ${since.slice(0, 10)}`;
  const counted = `${interviews.length} interview${interviews.length === 1 ? "" : "s"} and ${feedback.length} checkpoint session${feedback.length === 1 ? "" : "s"} ${window}`;
  if (!interviews.length && !feedback.length) return { ok: true, why: `flagged: ${counted}, so nobody outside the venture was heard from this week; no record type holds a call, so a call that happened is not counted here` };
  const named = [...interviews.map((r) => `${r.id} (${r.at})`), ...feedback.map((r) => `${r.id} (${r.at.slice(0, 10)})`)].join(", ");
  return { ok: true, why: `${counted}: ${named}; no record type holds a call, so a call that happened is not counted here` };
});

export default workflow({
  id: "weekly-product-review",
  function: "products",
  title: "Review discovery, bugs and the next build each week",
  goal: "Every open bug has a priority, every proposed build cites evidence for all four risks, and next week's product order is proposed with the bug or evidence behind each item.",
  measures: ["usage_or_adoption", "flow_and_lead_time"],
  trigger: { kind: "schedule", cadence: "weekly" },
  requires: { records: ["product"] },
  reads: ["product", "product/capabilities", "product/bugs", "validation/interviews", "validation/feedback", "validation/product-market-fit", "operations/handoff", "foundation/telos"],
  steps: [
    judge("triage-bugs", { do: "Judge each new or untriaged open bug's severity on the bug scale and the capability it breaks, walking the product tree one level at a time.", judge: { questions: "packages/naive/src/engine/bug-triage.questions.json", detector: "bug-triage" } }),
    generate("triage-bugs-write", { do: "Give every new bug a priority from P0 to P3 with its steps to reproduce and the capability it breaks, raise a P0 or P1 the judge was unsure of to the product lead, and list open P0 and P1 bugs.", writes: ["product/bugs/[id]"] }),
    generate("read-feature-reports", { do: "Read the portfolio with naive features, then the report of each feature with an open P0 or P1 bug, new feedback or no goal it serves (naive features report <id>), and carry its goals, RICE, quality, adoption and every hole it names into the proposed order." }),
    code("check-touchpoints", { do: "Count this week's customer interviews, usability sessions and calls, and flag the week if there were none.", skill: "four-risks-review" }, checkTouchpoints),
    generate("check-build-handoffs", { do: "For each handoff proposed as a build, check that all four risks have evidence; one that lacks it goes back as a discovery task.", skill: "four-risks-review" }),
    person("read-fit", { do: "Read retention and the product-market fit survey against the telos, and when the evidence contradicts the current direction, prepare a continue, stop or change decision for the founder with the evidence.", raises: ["continue-or-stop", "change-direction"] }),
    generate("propose-order", { do: "Propose the order of next week's product work to the product lead, with the bug or evidence behind each item.", raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "build-has-evidence", kind: "review", check: "Does every build handoff proposed this week cite evidence for value, usability, feasibility and viability?", reviewer: "product-lead" },
  ],
});
