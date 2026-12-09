// external-relationships/12-5-1-manage-community-relations as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 12-5-1-manage-community-relations.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "12-5-1-manage-community-relations",
  function: "external-relationships",
  process: "12.5.1",
  title: "Manage community relations",
  goal: "Every community the venture is part of is named with who speaks there for it and what it has already said, what the venture contributes is the founder's choice on the record, and nothing goes out that a person has not approved.",
  measures: ["learning", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["external-relationships/intake"] },
  reads: ["governance/publication-policy", "governance/publications", "marketing/voice", "marketing/message", "customers", "support/cases", "foundation/icp", "foundation/goals", "decisions/*"],
  steps: [
    generate("list-the-communities", { do: "Read the publication policy, the publications record and the support cases and list each community the venture is already in, a forum, a user group, a local or open source community, with who speaks there for it today and what it has already said there.", skill: "manage-public-relations-program", writes: ["operations/handoff/[id]"] }),
    generate("propose-what-the-venture-contributes", { do: "Propose the one or two things the venture would do in a community that it would still do if nobody noticed, answering questions, fixing a bug, publishing data it already holds, with the hours each costs a week, and leave the choice to the founder.", skill: "manage-public-relations-program", writes: ["decisions/*"], raises: ["set-priorities"] }),
    generate("prepare-every-post-for-approval", { do: "Draft each post or answer from approved records and the voice record, with the record behind every claim and nothing about a raise while the venture relies on an exemption that forbids it, and leave the posting to a person.", skill: "manage-public-relations-program", writes: ["operations/handoff/[id]"], raises: ["public-commitment"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-public-relations-program", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each thing learned in a community bears on and add it there as evidence, and propose to the strategy lead which community is worth the founder's hours.", skill: "manage-public-relations-program", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "who-speaks-where", kind: "review", check: "Does every community in the list name who speaks there for the venture, and is every post still a draft or approved by a person?", reviewer: "strategy-lead" },
  ],
});
