// marketing-and-sales/3-4-5-establish-customer-management-measures as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-4-5-establish-customer-management-measures.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What moved from prose into code: whether a measure
// can be counted today is a question about the records, so the first step reads them and answers it. The four
// measures it answers for are the four the step's own sentence names, and the step says "such as", so an agent may
// still add one. Choosing which measures to keep, and the number at which a person is told, stay judgment and a
// person's, so those steps keep their engines.

import { Effect } from "effect";
import { customers, opportunities, supportCases } from "../workflow-records.ts";
import { code, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";

/** One measure the step names, whether the records can count it today, and what it rests on. */
type Measure = { readonly name: string; readonly countable: boolean; readonly why: string };

/**
 * What the records can and cannot count about a customer today, for the four measures the step names.
 *
 * A measure counts only where the records that hold it name the customer: an opportunity and a support case each
 * carry a `customer` field, and the customer master record itself carries id, name, summary and party alone
 * (data-master.schema.json), which is why time as a customer cannot be counted whatever a business writes beside
 * those fields.
 */
export const whatTheRecordsCanCount = Effect.fn("whatTheRecordsCanCount")(function* (ctx: StepContext) {
  const all = yield* customers(ctx.dir);
  if (!all.length) return { ok: false, why: "the business holds no customer record, so there is nothing to count about a customer" };
  const named = new Set(all.map((c) => c.id));
  const sales = (yield* opportunities(ctx.dir)).filter((o) => o.customer != null && named.has(o.customer));
  const won = sales.filter((o) => o.pipeline_stage === "won" && o.value);
  const cases = (yield* supportCases(ctx.dir)).filter((c) => c.customer != null && named.has(c.customer));
  const live = cases.filter((c) => c.status === "new" || c.status === "open" || c.status === "waiting-on-customer");
  const contacted = new Set([...sales.map((o) => o.customer), ...cases.map((c) => c.customer)]);
  const measures: Measure[] = [
    {
      name: "revenue",
      countable: won.length > 0,
      why: won.length
        ? `${won.length} won opportunit${won.length === 1 ? "y names" : "ies name"} a customer and a value, so revenue counts from them`
        : "no won opportunity names both a customer and a value, so there is nothing to count revenue from",
    },
    {
      name: "time as a customer",
      countable: false,
      why: "the customer master record holds id, name, summary and party, and no date the relationship began, so this needs a date on the customer record",
    },
    {
      name: "open cases",
      countable: cases.length > 0,
      why: cases.length
        ? `${cases.length} support case${cases.length === 1 ? "" : "s"} name a customer, ${live.length} of them still open`
        : "no support case names a customer, so there is nothing to count",
    },
    {
      name: "last contact",
      countable: contacted.size > 0,
      why: contacted.size
        ? `${contacted.size} of ${all.length} customers are named by an opportunity or a case, so the latest of those dates is the last contact; the rest have none`
        : "no opportunity and no case names a customer, so no customer has a dated contact",
    },
  ];
  const can = measures.filter((m) => m.countable);
  const cannot = measures.filter((m) => !m.countable);
  const say = (m: Measure) => `${m.name} (${m.why})`;
  return {
    ok: true,
    why: `of the four measures this step names, over ${all.length} customers, the records can count ${can.length}: ${can.map(say).join("; ") || "none"}. They cannot count ${cannot.length}: ${cannot.map(say).join("; ") || "none"}`,
  };
});

export default workflow({
  id: "3-4-5-establish-customer-management-measures",
  function: "marketing-and-sales",
  process: "3.4.5",
  title: "Establish customer management measures",
  goal: "How the venture judges its customer relationships is written down: which measures it keeps per customer, how each is counted, how often, and the number at which a person is told to act.",
  measures: ["revenue", "usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "customers", "sales/opportunities", "support/cases", "product", "money", "validation/product-market-fit", "foundation/icp", "decisions/*"],
  steps: [
    code("list-what-the-records-can-count", { do: "List what the venture can honestly count about a customer today from its records, such as revenue, time as a customer, open cases and last contact, and list what it cannot count and what would be needed.", skill: "develop-sales-strategy" }, whatTheRecordsCanCount),
    generate("define-the-measures", { do: "Write the few measures the venture will keep per customer, how each is counted from which records and how often it is refreshed, and leave out any measure nothing would be done about.", skill: "develop-sales-strategy" }),
    person("set-the-thresholds", { do: "Ask the founder the number at which each measure should bring a customer to their attention and what they would do then, and record the threshold with the action beside it.", skill: "develop-sales-strategy", ask: true }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-sales-strategy", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Put the measures and thresholds to the founder as one decision, and tell the growth lead which customers already sit past a threshold.", skill: "develop-sales-strategy", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "measures-have-thresholds-and-actions", kind: "review", check: "Does every customer measure say how it is counted, how often, and the number at which a person is told, with what they would do about it?", reviewer: "growth-lead" },
  ],
});
