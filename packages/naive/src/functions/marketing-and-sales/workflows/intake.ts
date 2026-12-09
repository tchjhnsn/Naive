// marketing-and-sales/intake as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// intake.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "intake",
  function: "marketing-and-sales",
  title: "Learn who the venture sells to and where each sale stands",
  goal: "Every buyer and customer the founder named is a record with a stage, a source and a next step, and the channels to test first are proposed to the growth lead.",
  measures: ["revenue"],
  trigger: { kind: "intake" },
  requires: { records: ["foundation/icp", "product"] },
  reads: ["venture", "foundation/telos", "foundation/icp", "customers", "sales/opportunities", "marketing/brand", "governance/publication-policy"],
  steps: [
    generate("read-what-exists", { do: "Read the customer profiles, customers, opportunities, brand and publication policy, and list what is missing, most needed first." }),
    consider(person("ask-customers", { do: "Ask the founder who pays or uses the venture today, and write one customer record for each.", ask: true, writes: ["customers/[id]"] }), { why: "A record per customer lets every function read who pays or uses the venture.", when: "A named customer or user already exists." }),
    consider(person("ask-pipeline", { do: "Ask who is talking to the venture about buying, how each one arrived and what is known about their buyer, pain and decision, and write one opportunity for each.", skill: "pipeline-review", activity: "3.5.1.2", ask: true, writes: ["sales/opportunities/[id]"] }), { why: "Buyers in conversation are the first sales evidence.", when: "The business is in Validation or later, or someone is already talking to the venture about buying." }),
    consider(person("ask-brand", { do: "Ask for the venture's name as customers see it, its voice rules and its colors, and draft the brand record for the founder to accept.", ask: true, writes: ["marketing/brand"], raises: ["public-commitment"] }), { why: "One brand record keeps every page and message consistent once the venture shows itself in public.", when: "The business is in Validation or later, or the venture is about to publish under its name." }),
    generate("summarize", { do: "Tell the founder how many customers and open opportunities there are, which have no reply or no next step, and which channel most opportunities came from, each count citing the records; propose to the growth lead which channels to test first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
    judge("summarize-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "pipeline-complete", kind: "review", check: "Does every buyer the founder named have an opportunity with a stage, a source and a next step, and does every count in the summary cite its records?", reviewer: "growth-lead" },
  ],
});
