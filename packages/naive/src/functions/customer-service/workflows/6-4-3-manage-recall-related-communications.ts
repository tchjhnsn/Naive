// customer-service/6-4-3-manage-recall-related-communications as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-4-3-manage-recall-related-communications.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-4-3-manage-recall-related-communications",
  function: "customer-service",
  process: "6.4.3",
  title: "Manage recall related communications",
  goal: "Every message the recall needs is drafted and either sent by the founder or recorded as held, and every customer reply is a case linked to the recall.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "customers", "marketing/message", "marketing/content", "governance/publication-policy"],
  steps: [
    generate("list-audiences", { do: "List who must hear about the recall, the affected customers, everyone else, the site and each channel the venture answers, what each needs to know and when, reading the publication policy for who may publish.", skill: "manage-product-recalls-and-regulatory-audits" }),
    generate("draft-the-messages", { do: "Draft each message, what is wrong, what the customer should do now, what the venture will do and by when, in plain words with no blame and no selling, and hand them to the founder to send or hold.", skill: "manage-product-recalls-and-regulatory-audits", raises: ["public-commitment"] }),
    generate("track-replies", { do: "Write a case for every reply the recall brings, tagged with the recall as its reason, and report how many replied, what they asked and which question the messages failed to answer.", skill: "manage-product-recalls-and-regulatory-audits", writes: ["support/cases/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name what the replies change in the next message and open that change as a decision for the founder, leaving which message went to whom and when as evidence on the handoff.", writes: ["decisions/*"], raises: ["public-commitment"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "messages-accounted", kind: "review", check: "Does every audience have a drafted message the founder has sent or held, and is every reply a case linked to the recall?", reviewer: "growth-lead" },
  ],
});
