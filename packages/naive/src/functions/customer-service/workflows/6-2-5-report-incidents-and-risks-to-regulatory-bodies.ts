// customer-service/6-2-5-report-incidents-and-risks-to-regulatory-bodies as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-2-5-report-incidents-and-risks-to-regulatory-bodies.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-2-5-report-incidents-and-risks-to-regulatory-bodies",
  function: "customer-service",
  process: "6.2.5",
  title: "Report incidents and risks to regulatory bodies",
  goal: "Whether anything in the venture's contacts must be reported to a regulator is answered in writing against the obligations, and any report that is owed is drafted with its facts and held for the founder and counsel.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["legal/obligations", "legal/risks", "support/cases", "support/policy", "customers", "product/bugs"],
  steps: [
    generate("check-the-duties", { do: "Read the obligation and risk records and say plainly which of them would require reporting an incident, to which body and inside how many days, or that none of them does.", skill: "plan-and-manage-customer-service-contacts" }),
    consider(generate("find-reportable-contacts", { do: "Read the period's cases against those duties and list every contact that may be reportable, a breach of personal data, a safety risk or a regulated claim, with the case and the date the venture first knew.", skill: "plan-and-manage-customer-service-contacts" }), { why: "A reporting clock usually starts when the venture first knew, not when it noticed.", when: "An obligation or risk record names a reporting duty." }),
    consider(person("draft-the-report", { do: "Draft the report the duty asks for, with the timeline from the cases, the number of customers affected and no personal detail the duty does not require, and hand it to the founder and counsel to file; never file it.", skill: "plan-and-manage-customer-service-contacts", raises: ["legal-or-terms"] }), { why: "A regulator reads a filing as the venture's own words, so only the founder and counsel may send one.", when: "A contact was found that one of the duties may cover." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record the verdict, reportable or not, with the duty it was read against and the cases behind it, and name the decision it bears on.", writes: ["decisions/*"], raises: ["domain-fact"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "reportable-answered", kind: "review", check: "Is there a written verdict naming the duty each contact was read against, and is any report that is owed drafted and held for the founder and counsel rather than sent?", reviewer: "growth-lead" },
  ],
});
