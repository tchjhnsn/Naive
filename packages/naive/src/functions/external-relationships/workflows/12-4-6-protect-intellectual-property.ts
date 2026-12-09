// external-relationships/12-4-6-protect-intellectual-property as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 12-4-6-protect-intellectual-property.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "12-4-6-protect-intellectual-property",
  function: "external-relationships",
  process: "12.4.6",
  title: "Protect intellectual property",
  goal: "Every asset the venture relies on is listed with who owns it on paper, whether it is registered, its next renewal date and what the venture may and may not do with it, and every missing assignment is named by what it would cost.",
  measures: ["compliance_met", "learning"],
  trigger: { kind: "request" },
  requires: { meetings: ["external-relationships/intake"] },
  reads: ["venture", "marketing/brand", "product", "product/capabilities", "governance/ownership", "governance/founder-agreement", "people/founders", "people/team", "legal/obligations", "deals", "decisions/*"],
  steps: [
    code("manage-copyrights-patents-and-trademarks", { do: "List every asset worth protecting, the venture's name and marks from the brand record, the product's code and written work, any invention, and for each say whether it is registered, in which places, who holds it on paper and its next renewal or filing date.", skill: "manage-legal-and-ethical-issues", activity: "12.4.6.1", writes: ["operations/handoff/[id]"] }),
    generate("maintain-intellectual-property-rights-and-restrictions", { do: "For each asset write what the venture may and may not do with it, the licence of everything it ships that it did not write, the assignment from each founder and contractor, and anything it cannot use publicly, and name every missing assignment by what it would cost.", skill: "manage-legal-and-ethical-issues", activity: "12.4.6.2", writes: ["operations/handoff/[id]"] }),
    consider(person("administer-licensing-terms", { do: "For every licence the venture grants or takes, record the scope, the field of use, the term, the fee and how it ends, and name each one that renews or lapses in the next ninety days, leaving any agreement to those terms to the founder.", skill: "manage-legal-and-ethical-issues", activity: "12.4.6.3", writes: ["operations/handoff/[id]"], raises: ["legal-or-terms"] }), { why: "A licence that renews on its own is the one nobody reads again.", when: "The venture grants or takes at least one licence." }),
    consider(generate("administer-options", { do: "For each option an intellectual property or licensing agreement carries, record who holds it, what it covers, the window in which it can be exercised and the date it lapses, and name the ones lapsing in the next ninety days.", skill: "manage-legal-and-ethical-issues", activity: "12.4.6.4", writes: ["operations/handoff/[id]"] }), { why: "An option nobody tracks is exercised against the venture or quietly lost.", when: "An agreement the venture has signed carries an option, a right of first refusal or a renewal right." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each gap in ownership bears on and add it there as evidence, and propose to the strategy lead which asset to register or assign first, worst loss first.", skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "ownership-on-paper", kind: "review", check: "Does every asset the venture relies on name who owns it on paper and what the venture may not do with it, and is every missing assignment named?", reviewer: "strategy-lead" },
  ],
});
