// finance/9-11-1-screen-sanctioned-party-list as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-11-1-screen-sanctioned-party-list.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-11-1-screen-sanctioned-party-list",
  function: "finance",
  process: "9.11.1",
  title: "Screen sanctioned party list",
  goal: "Every customer, supplier, payee and investor has been checked against the official restricted-party lists that apply to the venture, each result records the list, its version and the date, and every possible match was stopped and handed to the founder.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["venture", "customers", "customers/[id]", "deals", "supply-chain/suppliers", "investors", "money", "finance/spend", "legal/obligations", "legal/risks", "people/team"],
  steps: [
    generate("name-the-lists", { do: "Name which official sanctions and restricted-party lists apply to the venture, from the countries it is established in, sells into and pays from, and record where each is published and how often it changes.", skill: "perform-global-trade-services" }),
    code("screen-the-parties", { do: "Check each customer, supplier, payee and investor against those lists, record the list, its version and the date used for each check, and keep the result whether or not anything matched.", skill: "perform-global-trade-services" }),
    consider(person("stop-on-a-match", { do: "Stop the transaction, record exactly what matched and what differs, and hand it to the founder and their counsel; the agent never clears a match and never contacts the party.", skill: "perform-global-trade-services", ask: true, raises: ["legal-or-terms"] }), { why: "Dealing with a restricted party is an offence in its own right, and clearing a match wrongly is worse than stopping a good transaction.", when: "A screening result is a possible match." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Raise every possible match and every party the venture cannot screen as a decision for the founder, and record on the handoff the date the venture was last screened in full.", writes: ["decisions/*"], raises: ["legal-or-terms", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "screening-dated-and-versioned", kind: "review", check: "Does every screening result carry the list, its version and the date of the check, and was every possible match stopped and handed to the founder?", reviewer: "finance-lead" },
  ],
});
