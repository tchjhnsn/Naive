// capabilities/13-6-5-develop-and-manage-content as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-6-5-develop-and-manage-content.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-6-5-develop-and-manage-content",
  function: "capabilities",
  process: "13.6.5",
  title: "Develop and manage content",
  goal: "Each piece of content in hand is ready for a person to approve: its kind and owner are set, every claim cites the record it comes from, the venture's words are used, and it is readable at the length its reader will give it.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["marketing/content", "marketing/message", "marketing/sitemap", "marketing/voice", "glossary/terms", "raw/sources", "capabilities/processes", "product"],
  steps: [
    generate("identify-new-and-existing-content", { do: "List what the venture already has that covers the subject and what is genuinely missing, so an existing piece is updated rather than a second one written that will contradict it.", skill: "manage-content", activity: "13.6.5.1", writes: ["operations/handoff/[id]"] }),
    generate("identify-content-control-requirements", { do: "For the piece in hand, name the approval it needs before it leaves the venture, whether it makes a public commitment, and the claims in it that must cite a record, from the governance model.", skill: "manage-content", activity: "13.6.5.2", writes: ["operations/handoff/[id]"] }),
    judge("identify-content-control-requirements-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("prepare-created-content", { do: "Draft what the venture is writing itself, taking every fact from a record and citing it, and leaving a hole where no record answers rather than filling it from memory.", skill: "manage-content", activity: "13.6.5.3", writes: ["operations/handoff/[id]"] }),
    judge("prepare-created-content-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    person("prepare-acquired-content", { do: "For anything taken from outside, record where it came from, its licence or permission, and the date it was read, and drop anything whose licence or permission cannot be shown.", skill: "manage-content", activity: "13.6.5.4", writes: ["operations/handoff/[id]"], raises: ["legal-or-terms"] }),
    generate("refine-content", { do: "Cut the draft to what the reader needs, check every claim against the record it cites, and remove any sentence that rests on nothing.", skill: "manage-content", activity: "13.6.5.5", writes: ["operations/handoff/[id]"] }),
    judge("refine-content-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    consider(generate("enhance-and-adapt-content", { do: "Make the versions the other places need from the one approved source, a short version and a long one, keeping the claims identical, and never let a shorter version say more than the longer one.", skill: "manage-content", activity: "13.6.5.6" }), { why: "One subject spread across several hand-written versions drifts until they contradict each other.", when: "The same subject must appear in more than one place." }),
    judge("perform-content-branding", { do: "Check the piece against the venture's voice and words as its records define them, and list each line that departs from them for the owner rather than rewriting the voice.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check the piece against the venture's voice and words as its records define them, and list each line that departs from them for the owner rather than rewriting the voice." }], detector: "step-criteria" }, skill: "manage-content", activity: "13.6.5.7", writes: ["operations/handoff/[id]"] }),
    generate("execute-technical-edits", { do: "Fix spelling, links, names, numbers and formatting, check that every link resolves and every number matches its record, and list what was changed.", skill: "manage-content", activity: "13.6.5.8", writes: ["operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Hand the piece to the founder for approval with its citations and its open holes listed, and raise anything in it that would commit the venture in public.", writes: ["decisions/*"], raises: ["legal-or-terms"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-claim-cited", kind: "review", check: "Does every claim in the piece cite the record it came from, with each unanswered question left as a visible hole rather than filled in?", reviewer: "strategy-lead" },
  ],
});
