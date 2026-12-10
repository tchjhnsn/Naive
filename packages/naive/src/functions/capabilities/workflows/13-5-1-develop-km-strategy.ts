// capabilities/13-5-1-develop-km-strategy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-5-1-develop-km-strategy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What has moved from prose into code since: how many
// functions the venture runs is a rule over venture.json departments.

import { Effect } from "effect";
import { consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { departmentsOf } from "../../../engine/workflow-facts.ts";

/** The venture runs three or more functions, each of which keeps records of its own. */
export const threeOrMoreFunctions = Effect.fn("threeOrMoreFunctions")(function* (ctx: StepContext) {
  const departments = yield* departmentsOf(ctx.dir);
  if (departments.length >= 3) return { holds: true, why: `the venture runs ${departments.length} functions: ${departments.join(", ")}` };
  return { holds: false, why: `the venture runs ${departments.length} function${departments.length === 1 ? "" : "s"}, fewer than three` };
});

export default workflow({
  id: "13-5-1-develop-km-strategy",
  function: "capabilities",
  process: "13.5.1",
  title: "Develop KM strategy",
  goal: "The venture has one written rule for what it keeps, where it keeps it and who keeps it current, tied to the decisions that rule is meant to serve, with the measures that say whether anything can be found when it is needed.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["knowledge/catalog", "knowledge/knowledge-sources", "knowledge/venture-profile", "glossary/terms", "capabilities/processes", "foundation/goals", "operations/research-program"],
  steps: [
    generate("develop-km-governance-model", { do: "Write, as a process record, which kinds of knowledge the venture keeps as records, who may write each kind, who is accountable for its being current, and what happens when a record goes stale.", skill: "develop-and-manage-enterprise-wide-knowledge", activity: "13.5.1.1", writes: ["capabilities/processes/[id]"] }),
    consider(generate("define-core-and-unit-roles", { do: "Say which knowledge is kept once for the whole venture, the glossary, the sources and the decision ledger, and which each function keeps for itself, and name the owner on each side of that line.", skill: "develop-and-manage-enterprise-wide-knowledge", activity: "13.5.1.2", writes: ["capabilities/processes/[id]"] }), { why: "The line between what is kept centrally and what a function keeps only matters once more than one function keeps records.", when: "The venture runs three or more functions with records of their own." }, threeOrMoreFunctions),
    consider(person("develop-km-funding-models", { do: "Cost what keeping knowledge current takes in hours and in tools, bring the founder the smallest version that still answers the venture's questions, and leave any spending to them.", skill: "develop-and-manage-enterprise-wide-knowledge", activity: "13.5.1.3", ask: true }), { why: "Keeping knowledge costs hours, and a plan that ignores the cost is abandoned in the first busy week.", when: "The plan would need a paid tool or more than an hour a week of the founder's time." }),
    generate("identify-links-to-key-initiatives", { do: "Tie each kind of knowledge the venture keeps to the live goal or open decision it serves, and name the kinds that serve none so they can be dropped rather than maintained.", skill: "develop-and-manage-enterprise-wide-knowledge", activity: "13.5.1.4", writes: ["capabilities/processes/[id]"] }),
    generate("develop-core-km-methodologies", { do: "Write the few ways the venture will actually capture what it learns, a record written at the moment of the decision, a postmortem after a failure and a source cited for every default, and put each one inside the process that produces it rather than as a separate chore.", skill: "develop-and-manage-enterprise-wide-knowledge", activity: "13.5.1.5", writes: ["capabilities/processes/[id]"] }),
    judge("develop-core-km-methodologies-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("assess-km-it-needs", { do: "List what the knowledge the venture keeps needs from its tools, somewhere to put a file a record names, search across records, and a way to see what changed, and hand the gaps to the IT function as a handoff rather than choosing a tool here.", skill: "develop-and-manage-enterprise-wide-knowledge", activity: "13.5.1.6", writes: ["operations/handoff/[id]"] }),
    consider(generate("develop-km-training-and-communication", { do: "Write how anyone who joins learns where the venture keeps what it knows, starting from the function READMEs and the glossary, and what is said when a kind of record changes.", skill: "develop-and-manage-enterprise-wide-knowledge", activity: "13.5.1.7" }), { why: "A second person cannot find the venture's knowledge without being told where it is kept.", when: "Someone other than the founder will read or write the venture's records." }),
    consider(generate("develop-km-change-approaches", { do: "Say how a change to how knowledge is kept will be made, one kind of record at a time, with the old place left readable until the new one is filled, so nothing is lost in the move.", skill: "develop-and-manage-enterprise-wide-knowledge", activity: "13.5.1.8" }), { why: "Moving where knowledge lives is the easiest way to lose it, so the move needs a rule before it starts.", when: "The strategy would move or retire a kind of record the venture already keeps." }),
    generate("develop-km-measures", { do: "Name the two or three measures that say whether the knowledge is working, how long it takes to find the answer to a question the venture has answered before, the share of defaults with a cited source, and the number of stale records, and say where each is read.", skill: "develop-and-manage-enterprise-wide-knowledge", activity: "13.5.1.9", writes: ["capabilities/processes/[id]"] }),
    judge("develop-km-measures-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Bring the founder the strategy as one page and raise which kind of knowledge to keep properly first, with what not having it has already cost in repeated work.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "serves-a-decision", kind: "review", check: "Does every kind of knowledge the strategy keeps name the live goal or decision it serves, and is each capture step placed inside a process the venture already runs?", reviewer: "strategy-lead" },
  ],
});
