// finance/9-10-4-report-results as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-10-4-report-results.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-10-4-report-results",
  function: "finance",
  process: "9.10.4",
  title: "Report results",
  goal: "The venture's results are reported in one currency with the rate used stated on each line, the effect of rate movement shown separately from the trading result, and each entity's own figures visible beside the total.",
  measures: ["cost_or_time_saved", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["money", "money/[id]", "finance/spend", "finance/budget", "purpose/money/summary", "governance/ownership", "venture", "investor-relations/updates"],
  steps: [
    consider(generate("translate-the-figures", { do: "Translate each figure into the currency the books are kept in using the rate the policy names for that purpose, and state the rate used next to each line.", skill: "manage-international-funds-consolidation" }), { why: "A translated figure with no rate beside it cannot be reconciled by anyone later.", when: "The venture keeps records or entities in more than one currency." }),
    consider(generate("separate-the-currency-effect", { do: "Show how much of the change since last period came from trading and how much came from the rates moving, so the two are never read as one number.", skill: "manage-international-funds-consolidation" }), { why: "A result that improved only because a rate moved is not a result the venture produced.", when: "The venture reports in a currency other than one it earns or spends in." }),
    consider(generate("report-the-combined-result", { do: "Report the combined result with each entity's and each currency's own figures beside it, and put the cash position in the reporting currency into the money summary. Set source to records and as_of to the time you write it, and leave synced_at out, since it is only for a summary that came from a sync.", skill: "manage-international-funds-consolidation", writes: ["purpose/money/summary"] }), { why: "An owner needs both the whole picture and each entity's own figures.", when: "The venture reports results across more than one currency or entity." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise any translation the policy does not cover as a decision for the founder, and record on the handoff that this process does not apply when the venture reports in one currency from one entity.", writes: ["decisions/*"], raises: ["domain-fact", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "currency-effect-separated", kind: "review", check: "Does every translated line state the rate used, and is the effect of rate movement shown separately from the trading result?", reviewer: "finance-lead" },
  ],
});
