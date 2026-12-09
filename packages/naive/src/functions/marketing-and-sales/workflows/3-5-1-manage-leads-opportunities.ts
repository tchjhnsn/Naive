// marketing-and-sales/3-5-1-manage-leads-opportunities as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-5-1-manage-leads-opportunities.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-5-1-manage-leads-opportunities",
  function: "marketing-and-sales",
  process: "3.5.1",
  title: "Manage leads/opportunities",
  goal: "Every lead and open opportunity is a record at the stage its evidence supports, with a source, a next step and, where the deal is worth it, a win plan, and every sales conversation's outcome is written down the day it happens.",
  measures: ["revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "foundation/icp", "foundation/telos", "sales/opportunities", "customers", "purpose/account", "markets", "product", "purpose/competitor", "validation/go-to-market", "governance/publication-policy", "operations/time-box", "decisions/*"],
  steps: [
    generate("identify-potential-customers", { do: "From the ICP profiles and public sources list the organizations or people who match a profile and are reachable now, with the profile each matches and where the venture would find them, and write no contact details into any record.", skill: "develop-and-manage-sales-plans", activity: "3.5.1.1" }),
    code("identify-receive-leads-opportunities", { do: "Collect every new lead that arrived since the last run from the channels the venture uses, write one opportunity record each with its source, channel and the date it arrived, and say which arrived without a reply.", skill: "develop-and-manage-sales-plans", activity: "3.5.1.2", writes: ["sales/opportunities/[id]"] }),
    generate("validate-and-qualify-leads-opportunities", { do: "For each open opportunity fill what is known of the economic buyer, the decision criteria and the pain, move the stage only where those fields support it, and write what is missing as the next thing to find out.", skill: "develop-and-manage-sales-plans", activity: "3.5.1.3", writes: ["sales/opportunities/[id]"], raises: ["domain-fact"] }),
    generate("match-opportunities-to-business-strategy", { do: "Set each opportunity against the ICP profiles and the live goals, link the profile it matches, and name the ones that match none so the growth lead can decide whether they are still worth working.", skill: "develop-and-manage-sales-plans", activity: "3.5.1.4", writes: ["sales/opportunities/[id]"], raises: ["set-priorities"] }),
    consider(generate("develop-opportunity-win-plans", { do: "For each opportunity worth the effort write the plan to win it, who must agree, what each of them needs to see, the objection expected and the dated next step, and keep it on the opportunity record.", skill: "develop-and-manage-sales-plans", activity: "3.5.1.5", writes: ["sales/opportunities/[id]"] }), { why: "A win plan costs more than it returns on a small or self-serve sale.", when: "An opportunity's value or the number of people who must agree makes it worth planning." }),
    judge("manage-opportunity-pipeline", { do: "Check every open opportunity for a next step dated today or later and a stage its evidence supports, move back the ones whose evidence has gone stale, and propose closing the ones with no next step and no reply.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check every open opportunity for a next step dated today or later and a stage its evidence supports, move back the ones whose evidence has gone stale, and propose closing the ones with no next step and no reply." }], detector: "step-criteria" }, skill: "develop-and-manage-sales-plans", activity: "3.5.1.6", writes: ["sales/opportunities/[id]"], raises: ["domain-fact"] }),
    code("determine-sales-resource-allocation", { do: "Count the hours the open pipeline would take against the hours the records show are available, and recommend to the growth lead which opportunities get the time this week and which wait.", skill: "develop-and-manage-sales-plans", activity: "3.5.1.7", raises: ["set-priorities"] }),
    person("manage-customer-sales-calls", { do: "Prepare each call for the founder, the buyer's record, what is known and unknown of their buyer and pain, the questions to ask and the next step to propose, then ask what actually happened and write the outcome, the commitment made and the new next step on the opportunity.", skill: "develop-and-manage-sales-plans", activity: "3.5.1.8", ask: true, writes: ["sales/opportunities/[id]"], raises: ["public-commitment"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-sales-plans", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add every stage change and outcome to the decision or goal it bears on, route what buyers asked for to the function that owns it, and recommend to the growth lead which opportunities to work next.", skill: "develop-and-manage-sales-plans", writes: ["decisions/*", "operations/handoff/[id]"], raises: ["defer-or-route", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "pipeline-true-and-dated", kind: "review", check: "Does every open opportunity carry a source, a stage its qualification fields support and a next step dated today or later, and does every call this run have its outcome written on the record?", reviewer: "growth-lead" },
  ],
});
