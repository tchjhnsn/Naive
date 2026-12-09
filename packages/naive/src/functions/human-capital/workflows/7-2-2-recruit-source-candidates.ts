// human-capital/7-2-2-recruit-source-candidates as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-2-2-recruit-source-candidates.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-2-2-recruit-source-candidates",
  function: "human-capital",
  process: "7.2.2",
  title: "Recruit/Source candidates",
  goal: "Each approved requisition has a named pool of candidates with where each one came from and the public source for every claim about them, and nobody outside the venture has been contacted except by the founder.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/team-plan", "people/founders", "finance/budget", "purpose/money/summary", "marketing/brand", "operations/handoff", "decisions/*"],
  steps: [
    generate("determine-methods-and-channels", { do: "For each open requisition, list the places this kind of person is actually found, with what each costs in money and in the founder's hours and how long it takes to produce a candidate, and recommend at most three.", skill: "recruit-source-and-select-employees", activity: "7.2.2.1" }),
    consider(generate("perform-recruiting-activities", { do: "Prepare what the founder needs to go where candidates are: the short description of the role, the three questions to ask, who to look for and the follow-up note, and leave every conversation and every message to the founder.", skill: "recruit-source-and-select-employees", activity: "7.2.2.2" }), { why: "Events and outreach cost the founder's hours, which are the venture's scarcest input.", when: "A requisition is approved and the chosen channels include an event or direct outreach." }),
    code("maintain-candidate-pool", { do: "Keep one list per requisition of the people who could do the work, each with where they were found, what they have done, the public source and date for every claim, and nothing the person did not themselves publish or send.", skill: "recruit-source-and-select-employees", activity: "7.2.2.3" }),
    consider(person("manage-recruitment-vendors", { do: "Compare agencies or recruiters on fee, replacement terms, who owns the candidate relationship and what they would do that the venture cannot, and hand the founder the comparison, who signs and pays.", skill: "recruit-source-and-select-employees", activity: "7.2.2.4", raises: ["spend-money", "legal-or-terms"] }), { why: "An agency fee is often a fifth of first-year pay, which is usually more than an early venture can spend.", when: "The founder asks, or a requisition has produced no candidate through free channels by its target date." }),
    consider(person("manage-referral-programs", { do: "Draft the ask the founders can send their own networks, naming the role and what a good fit looks like, with the terms and cost of any referral reward, for the founder to decide and to send.", skill: "recruit-source-and-select-employees", activity: "7.2.2.5", raises: ["spend-money"] }), { why: "A founder's network is the cheapest channel, and a reward turns it into a commitment to pay.", when: "A requisition is approved and the founder is willing to ask their network." }),
    generate("manage-recruitment-channels", { do: "Record for each channel how many candidates it produced, how many reached an interview and what it cost, and recommend dropping every channel that produced none.", skill: "recruit-source-and-select-employees", activity: "7.2.2.6" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "recruit-source-and-select-employees", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the pool and the channel counts to the requisition's decision, open a decision where a channel needs money or a vendor, and tell the strategy lead which channel to put the next hour into.", skill: "recruit-source-and-select-employees", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "pool-sourced-and-cited", kind: "review", check: "Does every candidate in the pool name where they came from, and does every claim about a candidate cite a public source or something the candidate sent?", reviewer: "strategy-lead" },
  ],
});
