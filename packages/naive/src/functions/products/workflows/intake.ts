// products/intake as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// intake.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// The one step to consider carries a test, because its `when` names the phase and the product cards. This workflow
// has no code step: every step of it asks the founder or writes a record.

import { Effect } from "effect";
import { consider, generate, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { atLeast, liveNamed, liveProducts, phaseOf } from "../workflow-rules.ts";

/** The test of "the business is in Validation or later, or users already use a product". */
export const validationOrAProductInUse = Effect.fn("validationOrAProductInUse")(function* (ctx: StepContext) {
  const phase = yield* phaseOf(ctx.dir);
  const standing = phase === null ? "the business records no phase" : `the business is in ${phase}`;
  if (atLeast(phase, "validation")) return { holds: true, why: `${standing}, which is validation or later` };
  const live = yield* liveProducts(ctx.dir);
  if (live.products.length || live.capabilities.length) return { holds: true, why: `${standing}, and the business records ${liveNamed(live)}` };
  return { holds: false, why: `${standing}, which is before validation, and no product card and no capability is live, so nobody hits a defect yet` };
});

export default workflow({
  id: "intake",
  function: "products",
  title: "Learn the venture's products",
  goal: "Every product the venture has is a product card with its customer and the job it does, and the product being built now names the evidence, or the lack of it, for each of the four risks.",
  measures: ["learning", "usage_or_adoption"],
  trigger: { kind: "intake" },
  requires: { records: ["foundation/problem", "foundation/icp", "foundation/goals"], meetings: ["strategy/intake"] },
  reads: ["venture", "foundation/telos", "foundation/icp", "foundation/core", "product", "product/bugs", "validation/solution", "validation/product-market-fit", "validation/interviews"],
  steps: [
    generate("read-what-exists", { do: "Read the product cards, bugs, interviews and validation records, and list what is missing, most needed first." }),
    person("ask-products", { do: "Ask the founder what each product is, who it is for, the job it does and its status, and write or correct one product card per product.", ask: true, writes: ["product/[id]"] }),
    person("ask-risks", { do: "For the product being built now, ask what evidence exists for each of the four risks (value, usability, feasibility, viability) and note each one with no evidence on its product card.", skill: "four-risks-review", ask: true, writes: ["product/[id]"] }),
    consider(person("ask-bugs", { do: "Ask which known defects users hit today, and write one bug record per defect with its priority.", ask: true, writes: ["product/bugs/[id]"] }), { why: "Known defects shape what to fix first once people use the product.", when: "The business is in Validation or later, or users already use a product." }, validationOrAProductInUse),
    generate("summarize", { do: "Tell the founder in one message which products exist, which risks lack evidence, the open P0 and P1 bugs, and what to build or test next, raising the order of work to the product lead.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "risks-named", kind: "review", check: "Does the product being built now name evidence, or the lack of it, for each of the four risks?", reviewer: "product-lead" },
  ],
});
