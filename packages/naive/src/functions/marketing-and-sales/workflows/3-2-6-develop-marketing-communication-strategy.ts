// marketing-and-sales/3-2-6-develop-marketing-communication-strategy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-2-6-develop-marketing-communication-strategy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-2-6-develop-marketing-communication-strategy",
  function: "marketing-and-sales",
  process: "3.2.6",
  title: "Develop marketing communication strategy",
  goal: "The venture has one written communication plan: what it says, to whom, where and when, which media it uses, and the rules every outgoing message must meet before a person sends it.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "foundation/icp", "marketing/brand", "marketing/voice", "marketing/message", "marketing/publish-terms", "marketing/sitemap", "governance/publication-policy", "governance/internal-terms", "customers", "sales/opportunities", "operations/time-box", "people/team-plan", "legal/obligations", "decisions/*"],
  steps: [
    generate("develop-customer-communication-calendar", { do: "Draft a dated calendar for the next quarter of what goes to customers and to leads, with the channel, the audience and the records whose words it would use, and propose to the founder which entries should become campaigns as time boxes.", skill: "develop-marketing-strategy", activity: "3.2.6.1", writes: ["operations/handoff/[id]"], raises: ["set-priorities"] }),
    consider(generate("define-public-relations-strategy", { do: "Write what the venture would say publicly, who may say it, which outlets or communities are worth approaching and what must never be said before it is true, and list the facts a story would need with the record holding each.", skill: "develop-marketing-strategy", activity: "3.2.6.2", writes: ["operations/handoff/[id]"] }), { why: "A story told before the venture can stand behind it is a public commitment nobody can take back.", when: "The venture has something newsworthy, such as a launch, a funding round or a result it can prove." }),
    generate("define-direct-marketing-strategy", { do: "Write how the venture reaches a named person directly, which message goes to which segment, where the list came from and what consent it carries, how often anyone may be contacted, and how they stop being contacted.", skill: "develop-marketing-strategy", activity: "3.2.6.3", writes: ["operations/handoff/[id]"] }),
    consider(generate("define-internal-marketing-communication-strategy", { do: "Write how the people and agents inside the venture learn what is being said outside it: which record is the source of the current words, who is told when they change, and where to look before answering a buyer.", skill: "develop-marketing-strategy", activity: "3.2.6.4", writes: ["operations/handoff/[id]"] }), { why: "Two people answering a buyer differently costs more trust than saying nothing.", when: "Someone other than the founder speaks to buyers or writes public words." }),
    generate("identify-new-media-for-marketing-communication", { do: "List the media and places the venture's segment already pays attention to that it does not use yet, with the evidence that the segment is there and what it would cost to show up.", skill: "develop-marketing-strategy", activity: "3.2.6.5", writes: ["operations/handoff/[id]"] }),
    generate("define-new-media-communication-strategy", { do: "For the one or two new media worth trying, write what the venture would publish there, how often, who writes it, which records the words come from and the number that would show it is worth continuing.", skill: "develop-marketing-strategy", activity: "3.2.6.6", writes: ["operations/handoff/[id]"] }),
    consider(generate("define-point-of-sale-communication-strategy", { do: "Write what the buyer reads at the moment of paying, the price and what is included, the terms, the refund rule and the proof that reassures them, and name the record holding each sentence.", skill: "develop-marketing-strategy", activity: "3.2.6.7", writes: ["operations/handoff/[id]"] }), { why: "The words at the checkout decide whether a buyer who already wants the thing finishes paying.", when: "The venture takes money at a checkout page or a physical outlet." }),
    generate("define-communication-guidelines-and-mechanisms", { do: "Write the rules every outgoing message must meet, the voice rules it follows, the claims it may make and the citation each needs, who approves what, and add to the publish terms every name the lint must flag in public copy.", skill: "develop-marketing-strategy", activity: "3.2.6.8", raises: ["public-commitment"] }),
    judge("define-communication-guidelines-and-mechanisms-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-marketing-strategy", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Put the calendar, the direct marketing rules and the communication guidelines to the founder as decisions, and tell the growth lead which audience is not being spoken to at all.", skill: "develop-marketing-strategy", writes: ["decisions/*"], raises: ["public-commitment", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "communication-rules-written", kind: "review", check: "Does the plan say for every audience what is said, where, how often and who approves it, and do the publish terms now hold every name that must not appear in public copy?", reviewer: "growth-lead" },
  ],
});
