// marketing-and-sales/3-2-1-define-offering-and-customer-value-proposition as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-2-1-define-offering-and-customer-value-proposition.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-2-1-define-offering-and-customer-value-proposition",
  function: "marketing-and-sales",
  process: "3.2.1",
  title: "Define offering and customer value proposition",
  goal: "The venture's offering, its positioning and its value proposition for each target segment are message records the founder approved, each citing the records its claims rest on, and the wording buyers repeated back is the one in use.",
  measures: ["revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "foundation/core", "foundation/icp", "foundation/problem", "product", "purpose/competitor", "markets", "marketing/message", "marketing/brand", "validation/interviews", "governance/publication-policy", "decisions/*"],
  steps: [
    generate("define-offering-and-positioning", { do: "Draft the positioning element as one record: what the venture is, whom it is for, what it replaces and why that matters, every clause citing the product, problem, ICP or competitor record it rests on, and leave any clause no record supports out rather than filling it.", skill: "develop-marketing-strategy", activity: "3.2.1.1", writes: ["marketing/message/[id]"], raises: ["public-commitment"] }),
    judge("define-offering-and-positioning-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("develop-value-proposition", { do: "Draft one value proposition record per target segment, plus the tagline and headline candidates that agree with the positioning, each naming the gain it promises and citing the record that shows the venture delivers it.", skill: "develop-marketing-strategy", activity: "3.2.1.2", writes: ["marketing/message/[id]"], raises: ["public-commitment"] }),
    judge("develop-value-proposition-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("validate-value-proposition", { do: "Prepare two or three wordings per element with the question that tells them apart, hand them to the founder to put to buyers in the segment, and record on the handoff which wording each buyer repeated back unprompted and which they could not explain.", skill: "develop-marketing-strategy", activity: "3.2.1.3", writes: ["operations/handoff/[id]"], raises: ["public-commitment"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-marketing-strategy", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Bring the founder each element in turn as a decision with the wordings, the buyers' answers and the records cited, and write the one they choose; raise to the growth lead which segment's words to test next.", skill: "develop-marketing-strategy", writes: ["decisions/*"], raises: ["public-commitment", "set-priorities"] }),
    judge("feed-decisions-write-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-claim-cited", kind: "review", check: "Does every message record written here cite the record each claim rests on, and did the founder approve the wording before it left the venture?", reviewer: "growth-lead" },
  ],
});
