// assets/10-4-5-dismantle-assets as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 10-4-5-dismantle-assets.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "10-4-5-dismantle-assets",
  function: "assets",
  process: "10.4.5",
  title: "Dismantle assets",
  goal: "An item broken down rather than sold whole has its hazardous pieces removed first, its usable parts recorded with where they are kept, and its own record closed so the register no longer shows a whole machine.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["assets/intake"] },
  reads: ["venture", "assets/register", "finance/spend", "legal/risks", "decisions"],
  steps: [
    consider(generate("plan-the-dismantling", { do: "Say why the item is being broken down rather than sold or recycled whole, what must come out first and in what order (battery, drive, refrigerant, fuel, capacitors), who is qualified to remove each, and what tools and protection the work needs.", skill: "manage-asset-end-of-life" }), { why: "Taking the wrong part out first is how a dismantling job becomes a fire, a spill or a data loss.", when: "The venture is breaking down physical equipment for parts instead of selling or recycling it whole." }),
    consider(generate("separate-and-record-the-parts", { do: "Record which parts are kept for reuse, which go to recycling and which are waste, with where each kept part is stored, and register any kept part that is itself worth tracking (a drive, a battery pack, a tool head) as its own item.", skill: "manage-asset-end-of-life", writes: ["assets/register/[id]"] }), { why: "Parts that are not recorded when they come out are parts the venture buys again six months later.", when: "The dismantled item yields parts worth keeping or parts that must be disposed of separately." }),
    person("close-the-parent-record", { do: "Close the dismantled item's record with the disposal date, the method, whether its data-holding parts were wiped or destroyed, and a note naming the parts kept from it, so the register shows parts rather than a machine.", skill: "manage-asset-end-of-life", writes: ["assets/register/[id]"], raises: ["irreversible-data-change"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Attach what the dismantling recovered and what it cost to the decision that approved it, and raise to the founder any part that needs a licensed handler before it can leave.", writes: ["decisions/*"], raises: ["legal-or-terms"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "parent-closed-and-parts-named", kind: "review", check: "Is every dismantled item's record closed with its disposal and the parts kept from it named, and was each part that holds data or is hazardous handled before anything else came out?", reviewer: "finance-lead" },
  ],
});
