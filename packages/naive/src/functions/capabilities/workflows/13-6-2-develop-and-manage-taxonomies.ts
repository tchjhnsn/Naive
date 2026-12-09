// capabilities/13-6-2-develop-and-manage-taxonomies as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-6-2-develop-and-manage-taxonomies.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-6-2-develop-and-manage-taxonomies",
  function: "capabilities",
  process: "13.6.2",
  title: "Develop and manage taxonomies",
  goal: "The venture has one set of names for its content: the kinds it keeps, the words it uses for them taken from the glossary, and a file naming and tagging rule that lets any piece be found by someone who did not write it.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["marketing/content", "marketing/sitemap", "glossary/terms", "knowledge/catalog", "capabilities/processes"],
  steps: [
    generate("determine-content-requirements", { do: "Write down what has to be true of a piece of content before it can be kept, which fields it must carry and which questions someone must be able to answer about it later, from the kinds the strategy named.", skill: "manage-content", activity: "13.6.2.1", writes: ["capabilities/processes/[id]"] }),
    judge("define-content-taxonomies", { do: "Group the venture's content into a short list of kinds whose names come from the glossary, with one sentence each saying what belongs and what does not, and merge any two kinds nobody can tell apart.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Group the venture's content into a short list of kinds whose names come from the glossary, with one sentence each saying what belongs and what does not, and merge any two kinds nobody can tell apart." }], detector: "step-criteria" }, skill: "manage-content", activity: "13.6.2.2", writes: ["capabilities/processes/[id]"] }),
    generate("define-naming-and-tagging-standards", { do: "Write the file naming rule and the tags each kind must carry, enough that a piece can be found by its subject, its kind and its date, and check it by finding three existing pieces by name alone.", skill: "findability", activity: "13.6.2.3", writes: ["capabilities/processes/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Record the taxonomy on the handoff as evidence, and raise any rename that would change a term already in the glossary or a path already published.", writes: ["decisions/*"], raises: ["implementation-detail", "irreversible-data-change"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "findable-by-name", kind: "review", check: "Were three existing pieces of content found using the naming and tagging rule alone, by someone who did not write them?", reviewer: "strategy-lead" },
  ],
});
