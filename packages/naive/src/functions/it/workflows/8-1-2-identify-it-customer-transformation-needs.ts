// it/8-1-2-identify-it-customer-transformation-needs as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-1-2-identify-it-customer-transformation-needs.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// One step to consider carries a test: whether the business is past Validation, or pays for more than three
// outside systems, is read from venture.json and the spend register. Every other step goes to its engine as it did
// before, because its sentence asks for judgment.

import { Effect } from "effect";
import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";
import type { StepContext } from "../../../engine/workflow-module.ts";
import { activeSpend, atPhaseOrLater } from "../workflow-rules.ts";

/**
 * Whether the business is past Validation, or pays for more than three outside systems. It cannot pay for more
 * outside systems than it has vendors on the spend register, so three or fewer vendors is certainly three or fewer
 * systems. A phase that cannot be read is unknown, so the step holds.
 */
export const pastValidationOrFourPaidSystems = Effect.fn("pastValidationOrFourPaidSystems")(function* (ctx: StepContext) {
  const past = yield* atPhaseOrLater(ctx.dir, "beachhead");
  if (past === null) return { holds: true, why: "The business names no phase a module knows, so how far it stands is unknown." };
  if (past) return { holds: true, why: "The business is past Validation." };
  const vendors = [...new Set((yield* activeSpend(ctx.dir)).map((s) => s.vendor))].toSorted();
  return vendors.length > 3
    ? { holds: true, why: `The business pays ${vendors.length} vendors: ${vendors.join(", ")}.` }
    : { holds: false, why: `The business is in Validation or earlier and pays ${vendors.length} vendor${vendors.length === 1 ? "" : "s"}, so it pays for no more than three outside systems.` };
});


export default workflow({
  id: "8-1-2-identify-it-customer-transformation-needs",
  function: "it",
  process: "8.1.2",
  title: "Identify IT customer transformation needs",
  goal: "Each live goal and requirement that needs an outside system is matched to the capability it needs, every system the venture has today is mapped against those capabilities, and each capability nothing covers is on the handoff with the decision it raises.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "foundation/goals", "foundation/requirements", "foundation/telos", "product", "product/capabilities", "it/connections", "finance/spend", "decisions/*"],
  steps: [
    generate("understand-business-requirements-for-it-capabilities", { do: "Read the live goals, the requirements that derive from them and the product capabilities, and write on the handoff one line per requirement naming the capability cluster it needs (identity and secrets, records, money, and the rest of the cluster catalog) and what would be impossible without it.", skill: "develop-and-manage-it-customer-relationships", activity: "8.1.2.1" }),
    generate("understand-it-landscape", { do: "List every system the venture connects today with its capability cluster, what it is authoritative for, who holds access and what it costs in the spend register, and mark on each connection which needed capability it covers.", skill: "develop-and-manage-it-customer-relationships", activity: "8.1.2.2", writes: ["it/connections/[id]"] }),
    consider(generate("develop-it-visioning", { do: "Draft on the handoff, in one page, the shape the venture's systems should have a year out: which clusters it owns in its own code and records, which it rents, which it does without, and what evidence would change that.", skill: "develop-and-manage-it-customer-relationships", activity: "8.1.2.3" }), { why: "A year-out shape stops the venture renting a cluster it is about to own, and renting three tools where one would do.", when: "The business is past Validation or pays for more than three outside systems." }, pastValidationOrFourPaidSystems),
    generate("outline-it-service-expectations", { do: "For each connection, write what the venture expects of it (when it must be reachable, how long a restore of its records may take, what happens while it is down) and mark every expectation an assumption until the provider's own published terms say it, naming the page and the date you read it.", skill: "develop-and-manage-it-customer-relationships", activity: "8.1.2.4", writes: ["it/connections/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-it-customer-relationships", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "For each capability nothing covers, open or update the decision that would close it with the options, what each would cost and your recommendation, and propose the order of the gaps to the product lead.", skill: "develop-and-manage-it-customer-relationships", writes: ["decisions/*"], raises: ["set-priorities", "new-dependency-free", "spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "gaps-traced", kind: "review", check: "Does every capability a live requirement needs name either the connection that covers it or the open decision that would close the gap, and is every service expectation either cited to the provider's own terms or marked an assumption?", reviewer: "product-lead" },
  ],
});
