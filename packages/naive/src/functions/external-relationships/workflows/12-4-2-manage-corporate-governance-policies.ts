// external-relationships/12-4-2-manage-corporate-governance-policies as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 12-4-2-manage-corporate-governance-policies.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "12-4-2-manage-corporate-governance-policies",
  function: "external-relationships",
  process: "12.4.2",
  title: "Manage corporate governance policies",
  goal: "Every governance record the venture holds is listed with what it settles, every place two of them disagree is named by what breaks if nobody fixes it, and each conflict has a proposed change waiting on the founder.",
  measures: ["compliance_met", "learning"],
  trigger: { kind: "request" },
  requires: { meetings: ["external-relationships/intake"] },
  reads: ["governance/decision-rights", "governance/delegation", "governance/board", "governance/founder-agreement", "governance/ownership", "governance/internal-terms", "governance/exit", "people/founders", "decisions/*"],
  steps: [
    generate("read-the-governance-records", { do: "Read the decision rights, the delegation, the board record, the founder agreement, the cap table and the exit record and list what each one settles and every policy they name but do not contain.", skill: "manage-legal-and-ethical-issues" }),
    generate("find-where-they-disagree", { do: "Name every place two of them disagree, a class delegated to a role the board reserves, a signing right nobody holds, a vesting term the founder agreement and the cap table state differently, and order them by what breaks if nobody fixes them.", skill: "manage-legal-and-ethical-issues", writes: ["operations/handoff/[id]"] }),
    person("propose-the-smallest-change", { do: "For each conflict propose the smallest change that settles it, in the words the record would carry, as a decision for the founder, and edit no governance record yourself.", skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"], raises: ["strategy-or-constitution", "ownership-or-control"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each conflict blocks and add it there as evidence, and propose to the strategy lead which governance gap to close first, the one holding up work.", skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "conflicts-named-and-answered", kind: "review", check: "Is every conflict between two governance records named with what breaks if nobody fixes it, and does each one carry a proposed change the founder can decide?", reviewer: "strategy-lead" },
  ],
});
