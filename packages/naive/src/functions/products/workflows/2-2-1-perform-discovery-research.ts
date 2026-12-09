// products/2-2-1-perform-discovery-research as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 2-2-1-perform-discovery-research.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "2-2-1-perform-discovery-research",
  function: "products",
  process: "2.2.1",
  title: "Perform discovery research",
  goal: "The technologies that could change what this product does or what it costs to run are named with their sources and dates, the one or two that would matter most have a recorded trial or the reason none was run, and every concept that depends on a technology has a feasibility verdict with the open question named.",
  measures: ["learning"],
  trigger: { kind: "request" },
  requires: { meetings: ["products/intake"] },
  reads: ["product", "product/capabilities", "foundation/problem", "foundation/icp", "foundation/constraints", "foundation/bets", "purpose/competitor", "purpose/competitor-signals", "it/connections", "knowledge/knowledge-sources", "finance/spend", "decisions"],
  steps: [
    code("identify-new-technologies", { do: "List the technologies, models, interfaces and libraries that could change what this product does, what it costs to run or who could use it, each from a public source with the date it was read, and say for each what it would make possible that is not possible today and what it would make cheaper.", skill: "generate-and-define-new-product-service-ideas", activity: "2.2.1.1", writes: ["operations/handoff/[id]"] }),
    consider(generate("develop-new-technologies", { do: "For the one or two that would matter most, build the smallest thing that shows whether they work for this product's job, and record what the trial did, the input it ran on, what it cost in time and money, what it showed and what it did not settle.", skill: "generate-and-define-new-product-service-ideas", activity: "2.2.1.2", writes: ["operations/handoff/[id]"] }), { why: "A vendor's page says what a technology claims, and a small trial is the only thing that shows whether it works for this product's job.", when: "A concept the founder is weighing depends on a technology the venture has never run." }),
    generate("assess-feasibility", { do: "For each concept that depends on one of these technologies, say whether it can be built with the venture's time, skills, money and the limits in the constraints record, name the one open question that would sink it and the test that would settle it, and record the verdict as the feasibility risk on the product card.", skill: "generate-and-define-new-product-service-ideas", activity: "2.2.1.3", writes: ["product/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach each verdict to the decision it bears on, say plainly which concepts are not feasible today and why, and raise to the product lead which trial to run next and what it would cost.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "feasibility-answered", kind: "review", check: "Does every technology named cite a public source with the date it was read, and does every concept that depends on one carry a feasibility verdict naming the open question and the test that would settle it?", reviewer: "product-lead" },
  ],
});
