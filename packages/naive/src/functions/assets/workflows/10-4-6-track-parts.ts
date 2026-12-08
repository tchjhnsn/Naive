// assets/10-4-6-track-parts as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 10-4-6-track-parts.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "10-4-6-track-parts",
  function: "assets",
  process: "10.4.6",
  title: "Track parts",
  goal: "Every spare and salvaged part the venture holds is listed with what it fits, where it is and what it cost, the list is true after each part is used or bought, and the spares worth holding are in front of the founder.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["assets/intake"] },
  reads: ["venture", "assets/register", "finance/spend", "supply-chain/suppliers", "supply-chain/purchase-orders", "decisions"],
  steps: [
    consider(generate("list-the-parts-held", { do: "List the spares and salvaged parts the venture holds, each with what it fits, its condition, how many there are, where it is kept and what it cost or which dismantled item it came from, and put the list on the handoff as the parts list the next repair reads.", skill: "manage-asset-end-of-life" }), { why: "A repair that buys a part the venture already has in a drawer costs money and days for nothing.", when: "The venture holds physical equipment with spares, consumables or salvaged parts." }),
    consider(generate("keep-the-list-current", { do: "Each time a part is used or bought, update its count and its location on that list, and flag every part that no longer fits anything the venture owns so it can be sold, recycled or given away.", skill: "manage-asset-end-of-life" }), { why: "A parts list nobody updates is worse than none, because a repair plans around a part that is not there.", when: "The venture has used or bought a part since the last run." }),
    generate("recommend-the-spares-to-hold", { do: "Recommend which spares are worth holding, weighing what the item costs the venture in lost days when it fails and how long the part takes to arrive against what holding it ties up, and leave the level to the founder.", skill: "manage-asset-end-of-life", raises: ["set-priorities", "spend-money"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the parts list and the holding recommendation to the decisions they bear on (a spare to buy, a part to let go, a supplier whose lead time makes a spare necessary) and tell the finance lead what the recommendation costs.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "parts-list-matches-reality", kind: "review", check: "Does the parts list name what each part fits, how many there are and where they are kept, and is every part that fits nothing the venture still owns flagged?", reviewer: "finance-lead" },
  ],
});
