// assets/intake as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// intake.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "intake",
  function: "assets",
  title: "Learn the venture's equipment and space",
  goal: "Every lease and every device that holds data is a record with its dates, its holder and any personal guarantee, and every lease date in the next twelve months is named.",
  measures: ["compliance_met"],
  trigger: { kind: "intake" },
  reads: ["venture", "assets/register", "assets/leases", "finance/spend", "people"],
  steps: [
    generate("read-what-exists", { do: "Read the asset register, the leases, the spend register and the people record, and list what is missing, most needed first: leases and personal guarantees, then devices that hold data, then the rest." }),
    consider(person("ask-space", { do: "Ask the founder where the venture works (home, coworking, an office) and, for every lease or membership, its term, rent, notice days, auto-renewal and any personal guarantee, and abstract each into a lease record.", skill: "lease-review", ask: true, writes: ["assets/leases/[id]"], raises: ["legal-or-terms"] }), { why: "Leases renew and give notice on dates the founder must not miss.", when: "The business is in Scale or later, or the venture has a lease or membership on terms." }),
    consider(person("ask-equipment", { do: "Ask which devices and equipment the venture owns, leases or uses, who holds each, and what it cost; register every item above the capitalization threshold and every device that holds data.", skill: "asset-register", ask: true, writes: ["assets/register/[id]"] }), { why: "Equipment that holds data or cost money must be tracked to disposal.", when: "The business is in Scale or later, or the venture owns or issues equipment." }),
    consider(person("ask-contributed", { do: "Ask whether any founder's own equipment was given to the venture, record it as contributed, and bring the ownership question to the founder.", ask: true, writes: ["assets/register/[id]"], raises: ["ownership-or-control"] }), { why: "Equipment a founder gave the venture is an ownership question.", when: "The business is in Scale or later, or a founder has given the venture equipment." }),
    generate("summarize", { do: "Tell the founder what the register and leases now hold: the item count and total cost, who holds which data device, and every lease date in the next 12 months, each citing its record." }),
    judge("summarize-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-lease-dated", kind: "review", check: "Does every active lease record its end date (or month-to-month), its notice days and whether a founder guarantees it?", reviewer: "finance-lead" },
  ],
});
