// marketing-and-sales/3-3-9-manage-product-marketing-material as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-3-9-manage-product-marketing-material.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-3-9-manage-product-marketing-material",
  function: "marketing-and-sales",
  process: "3.3.9",
  title: "Manage product marketing material",
  goal: "Every image and every line of copy the venture's public pages use is accounted for: where it came from, whether it is licensed, whether it shows or says what is true today, and whether a person approved it.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "product", "marketing/sitemap", "marketing/message", "marketing/content", "marketing/brand", "marketing/publish-terms", "public/assets", "public/assets/facts", "governance/publication-policy", "decisions/*"],
  steps: [
    judge("manage-product-images", { do: "List every image the planned pages use with where it came from, the licence it carries and whether it shows the product as it is today, record each image against the sitemap section that uses it, and name every image with no licence or no record of its origin so it can be removed.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "List every image the planned pages use with where it came from, the licence it carries and whether it shows the product as it is today, record each image against the sitemap section that uses it, and name every image with no licence or no record of its origin so it can be removed." }], detector: "step-criteria" }, skill: "develop-and-manage-marketing-plans", activity: "3.3.9.1" }),
    generate("manage-product-copy", { do: "Run the copy gap report, list element by element which record holds the words and which record upstream of it is missing, held or undecided, draft the missing elements as message records citing their sources, and bring each to the founder to choose.", skill: "develop-and-manage-marketing-plans", activity: "3.3.9.2", writes: ["marketing/message/[id]"], raises: ["public-commitment"] }),
    judge("manage-product-copy-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-marketing-plans", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Put each unapproved element and each unlicensed image to the founder as a decision with what the page would say or show without it, and tell the growth lead how many elements are still waiting.", skill: "develop-and-manage-marketing-plans", writes: ["decisions/*"], raises: ["public-commitment", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "material-accounted-for", kind: "review", check: "Does every image on a planned page have a recorded origin and licence, and does every line of copy have a message record a person approved?", reviewer: "growth-lead" },
  ],
});
