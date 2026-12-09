// capabilities/13-6-7-control-delivered-content as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-6-7-control-delivered-content.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-6-7-control-delivered-content",
  function: "capabilities",
  process: "13.6.7",
  title: "Control delivered content",
  goal: "Live content is read against what is now true: each piece is kept, corrected, archived or proposed for deletion, nothing out of date is left where a customer can read it, and no deletion happens without the founder.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["marketing/content", "marketing/sitemap", "governance/publications", "legal/obligations", "capabilities/processes", "product"],
  steps: [
    generate("evaluate-content", { do: "Read each live piece against the records it cites and say whether it is still true, out of date or wrong, and open a handoff to correct every piece that a customer could act on wrongly today.", skill: "manage-content", activity: "13.6.7.1", writes: ["operations/handoff/[id]"] }),
    judge("evaluate-content-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    person("archive-content", { do: "For a piece that is no longer current but must be kept, move it out of the live place and leave a note of where it went and why, keeping it readable for as long as its retention period says.", skill: "manage-content", activity: "13.6.7.2", writes: ["operations/handoff/[id]"], raises: ["irreversible-data-change"] }),
    consider(person("delete-content", { do: "Prepare the list of pieces whose retention period has passed and that nothing cites, with what each deletion would remove and what cites it, and put it to the founder, since deleting cannot be undone.", skill: "manage-content", activity: "13.6.7.3", ask: true, raises: ["irreversible-data-change"] }), { why: "Deleting is the one content action that cannot be undone, so it waits until keeping the piece is itself a problem.", when: "A retention period has passed, or an obligation requires the piece to be removed." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Raise to the founder each archive or deletion with what it removes and what cites it, and to the strategy lead which out-of-date piece to correct first.", writes: ["decisions/*"], raises: ["irreversible-data-change", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "nothing-misleading-left-live", kind: "review", check: "Is every live piece either confirmed true against the records it cites or carried by an open handoff to correct it, with no deletion made without the founder?", reviewer: "strategy-lead" },
  ],
});
