// assets/10-4-10-perform-abandonment as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 10-4-10-perform-abandonment.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "10-4-10-perform-abandonment",
  function: "assets",
  process: "10.4.10",
  title: "Perform abandonment",
  goal: "A site the venture is leaving is cleared and made safe, restored to exactly what the lease or the regulator requires, monitored for as long as required, and handed over with the landlord's or new operator's written acceptance.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["assets/intake"] },
  reads: ["venture", "assets/leases", "assets/register", "finance/spend", "finance/budget", "legal/risks", "people", "decisions"],
  steps: [
    generate("demolish-and-secure", { do: "Read the lease and list exactly what must be removed or made safe before the venture leaves (fit-out, fixtures, cabling, signage, anything the lease says must go), who is qualified to do each piece and what it costs, and bring the cost to the founder before any of it starts.", skill: "manage-asset-end-of-life", activity: "10.4.10.1", raises: ["spend-money"] }),
    generate("restore-site", { do: "Work from the lease's restoration clause rather than the landlord's wish list: list what must be put back and in what condition, have it done, and record what was done with dated photographs, the contractor's sign-off and the final meter readings.", skill: "manage-asset-end-of-life", activity: "10.4.10.2" }),
    consider(generate("monitor-site-as-regulators-require", { do: "Where a regulator or the lease requires the site to be watched after the venture leaves, record what must be monitored, how often, by whom and until when, and keep each check with its date and result.", skill: "manage-asset-end-of-life", activity: "10.4.10.3" }), { why: "An obligation that outlives the lease is the one a venture forgets and is then billed for.", when: "A regulator, a permit or the lease requires monitoring or reporting after the venture has left the site." }),
    person("prepare-handover", { do: "Assemble the handover for the landlord or new operator (keys, badges and codes, drawings, manuals, certificates, final meter readings and an inventory of what stays and what goes), update each listed item's record, and get written acceptance before the deposit is asked for.", skill: "manage-asset-end-of-life", activity: "10.4.10.4", writes: ["assets/register/[id]", "assets/leases/[id]"], raises: ["legal-or-terms"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Attach the restoration evidence, the written acceptance and the final cost against the deposit to the decision that ends the lease, and raise to the founder every obligation that continues after the venture has gone.", writes: ["decisions/*"], raises: ["legal-or-terms"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "restored-to-the-clause", kind: "review", check: "Was the site restored to what the lease's clause requires and no more, is the work evidenced with dates and sign-off, and is the landlord's or new operator's acceptance in writing before the deposit was claimed?", reviewer: "finance-lead" },
  ],
});
