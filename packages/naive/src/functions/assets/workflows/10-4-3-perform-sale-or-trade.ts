// assets/10-4-3-perform-sale-or-trade as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 10-4-3-perform-sale-or-trade.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "10-4-3-perform-sale-or-trade",
  function: "assets",
  process: "10.4.3",
  title: "Perform sale or trade",
  goal: "Each item sold or traded went at a price the founder agreed, after its data was destroyed, and its record is closed with the method, the proceeds and where the receipt and wipe evidence are kept.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["assets/intake"] },
  reads: ["venture", "assets/register", "assets/leases", "finance/spend", "decisions"],
  steps: [
    code("value-the-item", { do: "Find what the item is actually selling for second-hand from public listings and trade-in programmes, each with its source and the date read, and say what condition, accessories and age those prices assume against what the venture holds.", skill: "manage-asset-end-of-life" }),
    person("prepare-the-sale", { do: "Prepare the sale for the founder (the price to ask, where to list it, what to say about its condition and what is included, the wipe to do first, and the trade-in alternative with its figure) and leave the listing, the buyer and the agreed price to the founder.", skill: "manage-asset-end-of-life", raises: ["ownership-or-control", "irreversible-data-change"] }),
    generate("close-the-record", { do: "Once the item has gone, close its record with the disposal date, the method sold or traded, the proceeds, whether it was wiped, and where the buyer's receipt and the wipe evidence are kept, and tell finance which spend or income line the proceeds belong to.", skill: "manage-asset-end-of-life", writes: ["assets/register/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Attach the valuation and the closed record to the decision that approved the sale, and raise to the founder any item worth more than the records assumed or any that cannot be sold because of what it holds.", writes: ["decisions/*"], raises: ["ownership-or-control"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "wiped-before-sold", kind: "review", check: "Was every item sold or traded in this run wiped first where it held data, sold at a price the founder agreed, and closed on the register with its proceeds and its evidence?", reviewer: "finance-lead" },
  ],
});
