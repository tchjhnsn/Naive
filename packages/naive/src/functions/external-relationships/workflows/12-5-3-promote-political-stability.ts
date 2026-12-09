// external-relationships/12-5-3-promote-political-stability as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 12-5-3-promote-political-stability.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "12-5-3-promote-political-stability",
  function: "external-relationships",
  process: "12.5.3",
  title: "Promote political stability",
  goal: "Each place the venture depends on is named with what would stop working there, what the public assessments say about it with the date read, and whether the venture says anything publicly about a political question there is the founder's decision on the record.",
  measures: ["compliance_met", "learning"],
  trigger: { kind: "request" },
  requires: { meetings: ["external-relationships/intake"] },
  reads: ["venture", "markets", "customers", "people/team", "supply-chain/suppliers", "legal/risks", "legal/obligations", "governance/publication-policy", "decisions/*"],
  steps: [
    generate("name-where-the-venture-depends-on-stability", { do: "List each country, state or city the venture depends on for customers, people, money, suppliers or hosting, and for each say what would stop working if the rules, the courts or the currency there changed.", skill: "manage-public-relations-program", writes: ["operations/handoff/[id]"] }),
    consider(generate("read-the-public-assessments", { do: "For each place read the official operating and travel guidance and the published risk assessments, write what they say with the source and the date you read it, and add no prediction of your own.", skill: "manage-public-relations-program", writes: ["operations/handoff/[id]"] }), { why: "A venture that depends on one place is the last to learn that the rules there changed.", when: "The venture depends on a place outside the one it is registered in." }),
    consider(generate("propose-what-the-venture-says-and-does-not-say", { do: "Propose whether the venture takes a public position on a political question in any of those places, with what each option costs it in customers, people and attention, and leave the choice to the founder and the saying of it to a person.", skill: "manage-public-relations-program", writes: ["decisions/*"], raises: ["public-commitment"] }), { why: "A position taken in passing is read as the venture's position everywhere it operates.", when: "A political question in one of those places reaches the venture's customers, its people or its ability to operate." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-public-relations-program", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each dependency on a place bears on and add it there as evidence, and propose to the strategy lead which dependency to reduce first.", skill: "manage-public-relations-program", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "places-and-sources", kind: "review", check: "Does every place the venture depends on name what would stop working there, and does every assessment cite its source and the date it was read?", reviewer: "strategy-lead" },
  ],
});
