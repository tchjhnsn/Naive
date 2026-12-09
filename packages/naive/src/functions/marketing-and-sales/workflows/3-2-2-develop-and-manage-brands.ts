// marketing-and-sales/3-2-2-develop-and-manage-brands as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-2-2-develop-and-manage-brands.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-2-2-develop-and-manage-brands",
  function: "marketing-and-sales",
  process: "3.2.2",
  title: "Develop and manage brands",
  goal: "The brand record holds the name, voice rules, colors and marks the founder approved, the design system says why each choice was made, and every place the brand already appears in public is measured against them.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "foundation/core", "foundation/icp", "markets", "marketing/brand", "marketing/brand-lint", "marketing/design-system", "marketing/message", "marketing/sitemap", "operations/site-presence", "governance/publication-policy", "purpose/competitor", "decisions/*"],
  steps: [
    consider(generate("conduct-brand-level-social-sentiment-analysis", { do: "Read the public mentions, reviews and posts that name the venture, count them by whether they are favourable, unfavourable or neither, quote the two that matter most, and record each with its link and the date you read it; never reply to any of them.", skill: "develop-marketing-strategy", activity: "3.2.2.1", writes: ["operations/handoff/[id]"] }), { why: "What the public already says about the name is the only brand evidence the venture did not write itself.", when: "The venture's name appears in public and at least one mention or review exists." }),
    consider(judge("conduct-brand-level-social-sentiment-analysis-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }), { why: "What the public already says about the name is the only brand evidence the venture did not write itself.", when: "The venture's name appears in public and at least one mention or review exists." }),
    generate("develop-marketing-strategy-for-new-and-existing-brands", { do: "Write in the design system which audiences the brand must speak to now, what each one must understand first, and which choices of color, type, shape and voice follow from the strategic foundation, giving the record behind each choice.", skill: "develop-marketing-strategy", activity: "3.2.2.2" }),
    generate("define-brand-equity-position", { do: "Draft the brand record's name as customers see it, the one sentence saying what the brand should stand for, and the voice rules that keep every message in that sentence, and hand it to the founder to accept.", skill: "develop-marketing-strategy", activity: "3.2.2.3", writes: ["marketing/brand"], raises: ["public-commitment"] }),
    generate("assess-brand-performance-management", { do: "Run the brand lint and read the site presence score, list every published page or message that departs from the brand's voice rules, colors or marks with the page it sits on, and report to the growth lead which departure to fix first.", skill: "develop-marketing-strategy", activity: "3.2.2.4", writes: ["operations/handoff/[id]"], raises: ["set-priorities"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-marketing-strategy", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Bring each brand change to the founder as one decision with what it changes, where it already appears and what it would cost to change everywhere, and add every mention and departure as evidence on the decision it bears on.", skill: "develop-marketing-strategy", writes: ["decisions/*"], raises: ["public-commitment"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "brand-approved-and-checked", kind: "review", check: "Did the founder accept every brand value written here, and does each design system choice name the record it follows from?", reviewer: "growth-lead" },
  ],
});
