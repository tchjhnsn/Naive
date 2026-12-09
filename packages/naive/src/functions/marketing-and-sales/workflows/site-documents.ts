// marketing-and-sales/site-documents as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// site-documents.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "site-documents",
  function: "marketing-and-sales",
  title: "Read the settled site copy as one document before anyone builds a page",
  goal: "The copy records the site-copy workflow settled are gathered into one document a person has read and approved, before any page is built and before the site goes live.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  reads: ["marketing/sitemap", "marketing/message/*", "purpose/foundation", "foundation/icp", "foundation/problem", "governance/publication-policy", "identity/lean-canvas"],
  steps: [
    generate("reading-copy", { do: "This workflow runs after site-copy, which settles the copy records element by element; those records are what it reads. Follow the writing-documents skill and render the site-copy document kind, the catalog's name for the site's words as one reading copy (naive render site-copy), then read it for holes: a fact with no record is a record to write, never a sentence to invent." }),
    generate("fill-the-holes", { do: "For each hole the reading copy shows, hand the record it names to the function that owns it (the problem and the customer profiles are strategy's, and the promise and what the venture will not claim sit in venture.json, which no route writes, so raise those for the founder) or raise the question, then render again once that record is live, so the copy is a view of records and not a draft of its own.", writes: ["operations/handoff/[id]", "decisions/*"], raises: ["defer-or-route"] }),
    generate("hand-it-over", { do: "Give the printed reading copy to the person who decides and say plainly that nothing above this rung is built until they have approved it." }),
    consider(generate("interactive", { do: "Once a person has approved the reading copy, build the one interactive page from it, changing no fact, with the harness skill the adapter names for html." }), { why: "A question about how a reader moves through the page can only be answered by clicking it.", when: "A person approved the reading copy and the open question is layout or interaction, not what the words say." }),
    consider(generate("publish", { do: "Once a person has approved the page, publish it through the publishing gate (naive publish), which is a one-way door in public and the founder's to approve.", raises: ["public-commitment"] }), { why: "Published words cannot be unpublished, so the live site is the last rung and never the first.", when: "A person approved the interactive page and the venture's publication policy names the channel." }),
  ],
  done_criteria: [
    { id: "documents-climb-in-order", kind: "conformance", check: "node packages/naive/src/checks/check-documents.ts \"$NAIVE_VENTURE\"" },
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-claim-cited", kind: "review", check: "Does every sentence in the reading copy trace to a record it cites, with no fact the records do not hold?", reviewer: "growth-lead" },
  ],
});
