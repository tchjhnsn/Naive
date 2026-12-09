// marketing-and-sales/3-4-1-develop-sales-forecast as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-4-1-develop-sales-forecast.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What moved from prose into code: listing the
// opportunities with their value, stage, source and dates is a query, and saying which periods the records cover
// is arithmetic over those dates. The step also says to name the gaps rather than fill them, and the largest gap
// is a rule of the records themselves: an opportunity keeps `created`, `first_response` and `expected_close` and
// no history of the stages it moved through, so "the dates it moved" is a gap in every business, not in this one.
// Every other step reads the list and judges it, so each one keeps its engine.

import { Effect } from "effect";
import { closed, opportunities } from "../workflow-records.ts";
import { code, generate, judge, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import type { Opportunity } from "../../../records/types/records.d.ts";

/** The month an opportunity belongs to, by the day it was created. */
const month = (o: Opportunity): string => o.created.slice(0, 7);

/** One opportunity on one line: its stage, value, source and the dates the records actually hold. */
const line = (o: Opportunity): string => {
  const at = [`created ${o.created.slice(0, 10)}`];
  if (o.first_response) at.push(`first answered ${o.first_response.slice(0, 10)}`);
  if (o.expected_close) at.push(`expected to close ${o.expected_close}`);
  const value = o.value ? `${o.value.amount} ${o.value.currency} ${o.value.cadence}` : "no value recorded";
  return `${o.id} ${o.pipeline_stage}, ${value}, ${o.source ?? "no source"}${o.channel ? ` through ${o.channel}` : ""}, ${at.join(", ")}`;
};

/** Every month from `first` to `last` inclusive, as `YYYY-MM`. Pure. */
const monthsFrom = (first: string, last: string): string[] => {
  const out: string[] = [];
  let [year, m] = first.split("-").map(Number);
  for (let key = first; key <= last; key = `${year}-${String(m).padStart(2, "0")}`) {
    out.push(key);
    if (m === 12) [year, m] = [year + 1, 1];
    else m += 1;
  }
  return out;
};

/** Every closed and open opportunity, the months the records cover, and the gaps in them. */
export const orderInformation = Effect.fn("orderInformation")(function* (ctx: StepContext) {
  const all = yield* opportunities(ctx.dir);
  if (!all.length) return { ok: false, why: "the business holds no opportunity, so there is no order history to forecast from" };
  const done = all.filter(closed);
  const months = [...new Set(all.map(month))].toSorted();
  const first = months[0] ?? "";
  const last = months.at(-1) ?? "";
  const empty = monthsFrom(first, last).filter((key) => !months.includes(key));
  const valueless = all.filter((o) => !o.value);
  const gaps = [
    "an opportunity keeps no history of the stages it moved through, so the only dates are created, first answered and expected to close",
    ...(empty.length ? [`${empty.length} month${empty.length === 1 ? "" : "s"} between ${first} and ${last} produced no opportunity: ${empty.join(", ")}`] : []),
    ...(valueless.length ? [`${valueless.length} opportunit${valueless.length === 1 ? "y records" : "ies record"} no value`] : []),
  ];
  return {
    ok: true,
    why: `${all.length} opportunities, ${done.length} closed and ${all.length - done.length} open, over ${months.length} month${months.length === 1 ? "" : "s"} from ${first} to ${last}: ${all.map(line).join("; ")}. Gaps: ${gaps.join("; ")}`,
  };
});

export default workflow({
  id: "3-4-1-develop-sales-forecast",
  function: "marketing-and-sales",
  process: "3.4.1",
  title: "Develop sales forecast",
  goal: "The venture has one forecast for the period, built from its own closed and open opportunities, with the assumption behind each number, the promotions and events it accounts for, and what would make it wrong.",
  measures: ["revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "sales/opportunities", "customers", "money", "product", "markets", "foundation/goals", "operations/time-box", "finance/budget", "decisions/*"],
  steps: [
    code("gather-current-and-historic-order-information", { do: "List every closed and open opportunity with its value, its stage, its source and the dates it moved, say which periods the records actually cover, and name the gaps rather than filling them.", skill: "develop-sales-strategy", activity: "3.4.1.1" }, orderInformation),
    generate("analyze-sales-trends-and-patterns", { do: "From that list work out how many opportunities each period produced, how many closed won, the average value and the days from first contact to close, and say which of these is steady enough to forecast from.", skill: "develop-sales-strategy", activity: "3.4.1.2" }),
    generate("generate-sales-forecast", { do: "Forecast the period from the open pipeline weighted by stage and from the historic close rate separately, show both numbers and the arithmetic, name the assumption each rests on, and give the range rather than a single figure when the records are thin.", skill: "develop-sales-strategy", activity: "3.4.1.3" }),
    generate("analyze-historical-and-planned-promotions-and-events", { do: "List the promotions and events that ran in the periods counted and the ones planned for the period forecast, say what each did to the numbers before, and adjust the forecast only where a past result supports it.", skill: "develop-sales-strategy", activity: "3.4.1.4" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-sales-strategy", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the forecast to the goal and the open decisions it bears on, say plainly which number is a count and which is an assumption, and tell the growth lead what would have to be true for the forecast to hold.", skill: "develop-sales-strategy", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "forecast-traceable-to-records", kind: "review", check: "Does the forecast show both the pipeline and the historic close-rate arithmetic with the opportunities counted, and does every adjustment for a promotion cite a past result?", reviewer: "growth-lead" },
  ],
});
