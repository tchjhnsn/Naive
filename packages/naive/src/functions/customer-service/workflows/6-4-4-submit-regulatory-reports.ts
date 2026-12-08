// customer-service/6-4-4-submit-regulatory-reports as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-4-4-submit-regulatory-reports.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-4-4-submit-regulatory-reports",
  function: "customer-service",
  process: "6.4.4",
  title: "Submit regulatory reports",
  goal: "Which report a regulator is owed, to whom and by when is answered in writing, and any report owed is drafted with its facts and held for the founder and counsel.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["legal/obligations", "legal/risks", "support/cases", "customers", "product", "product/bugs"],
  steps: [
    generate("name-the-duty", { do: "Read the obligation records and say which report this incident or recall owes, to which body, in what form and inside how many days from which date, or that none is owed.", skill: "manage-product-recalls-and-regulatory-audits" }),
    consider(generate("assemble-the-facts", { do: "Assemble what the report asks for from the cases, the bugs and the recall decision, the timeline, the units and customers affected, the hazard and what the venture did, with no personal detail the duty does not require.", skill: "manage-product-recalls-and-regulatory-audits" }), { why: "A report assembled from the records is defensible, and one assembled from memory is not.", when: "An obligation names a report this incident owes." }),
    consider(person("draft-and-hold", { do: "Draft the report in the form the duty asks for and hand it to the founder and counsel to file, naming the deadline and what is still missing; never file it.", skill: "manage-product-recalls-and-regulatory-audits", raises: ["legal-or-terms"] }), { why: "A regulator reads a filing as the venture's own words, so only the founder and counsel may send one.", when: "An obligation names a report this incident owes." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record which duty was read, the verdict on each and the deadline it carries, and name the decision the filing bears on.", writes: ["decisions/*"], raises: ["domain-fact"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "duty-answered", kind: "review", check: "Is there a written answer naming the body, the form and the deadline of every report owed, or saying none is owed, and is any draft held for the founder and counsel rather than filed?", reviewer: "growth-lead" },
  ],
});
