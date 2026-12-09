// it/8-2-1-define-business-technology-and-governance-strategy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-2-1-define-business-technology-and-governance-strategy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "8-2-1-define-business-technology-and-governance-strategy",
  function: "it",
  process: "8.2.1",
  title: "Define business technology and governance strategy",
  goal: "The venture has written, in one page the founder has approved, which technologies it builds on and why, which it watches, and the principles that settle a technology question without a new decision each time.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "foundation/telos", "foundation/goals", "foundation/constraints", "it/connections", "markets", "industries", "knowledge/knowledge-sources", "decisions/*"],
  steps: [
    code("build-and-maintain-it-strategic-intelligence", { do: "Gather from public sources what matters to the venture's own stack (the runtimes, languages and services it depends on): release and deprecation notices, licence changes, pricing changes and ownership changes, each cited with the page and the date you read it.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.1.1" }),
    generate("monitor-and-map-current-and-emerging-technologies", { do: "Map each dependency the venture already has against what it would be replaced by, and mark each one adopt, hold, watch or leave with the evidence, keeping anything unproven out of the adopt column.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.1.2" }),
    consider(generate("define-and-communicate-digital-transformation-strategy", { do: "Draft on the handoff what the venture will change about how its work is recorded over the next year, which activities would become visible to the system and which would stay invisible, and hand it to the founder for approval before it is used as a plan.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.1.3" }), { why: "A plan to change how the work is recorded is worth writing once the venture has more than a couple of systems.", when: "The business is past Validation, or more than three outside systems hold its records." }),
    generate("develop-it-strategic-alignment", { do: "For each live goal, name the technology choice it depends on and say whether the present stack serves it, works against it or has nothing to do with it, so a choice with no goal behind it is visible.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.1.4" }),
    person("articulate-it-alignment-principles", { do: "Offer the founder three to six candidate principles in plain sentences (for example own the record of the work, prefer one system that is owned to two that are rented, no shared credentials) with what each one would forbid, and let the founder state the venture's own; a principle is a value and only the founder sets it.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.1.5", ask: true, writes: ["decisions/*"], raises: ["set-priorities"] }),
    judge("maintain-it-strategic-alignment", { do: "Check every live connection against the principles the founder stated and list each one that breaks a principle with what it would take to bring it into line, changing nothing yourself beyond narrowing access.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check every live connection against the principles the founder stated and list each one that breaks a principle with what it would take to bring it into line, changing nothing yourself beyond narrowing access." }], detector: "step-criteria" }, skill: "develop-and-manage-it-business-strategy", activity: "8.2.1.6", writes: ["it/connections/[id]"], raises: ["security-tightening"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-it-business-strategy", writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Record the principles and the adopt, hold, watch and leave calls as evidence on the decisions they settle, and raise for the founder any change that would cost money, accept new terms or widen access.", skill: "develop-and-manage-it-business-strategy", writes: ["decisions/*"], raises: ["spend-money", "legal-or-terms", "security-loosening", "new-dependency-free"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "principles-are-the-founders", kind: "review", check: "Did the founder state the alignment principles, and does every technology marked adopt cite a source and a live goal it serves?", reviewer: "product-lead" },
  ],
});
