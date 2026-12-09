// it/8-3-1-develop-it-compliance-risk-and-security-strategy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-3-1-develop-it-compliance-risk-and-security-strategy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "8-3-1-develop-it-compliance-risk-and-security-strategy",
  function: "it",
  process: "8.3.1",
  title: "Develop IT compliance, risk, and security strategy",
  goal: "The venture has one written register of its IT risks and the rules it must meet, each with an owner, a tolerance the founder set and a mitigation, and every rule names the evidence that would show it is met.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "it/connections", "legal/obligations", "legal/risks", "governance/delegation", "governance/decision-rights", "operations/element-owners", "people/team-plan", "foundation/constraints", "markets", "industries", "decisions/*"],
  steps: [
    code("determine-and-evaluate-it-regulatory-and-audit-requirements", { do: "List the rules that actually bind this venture's systems, from the obligations record, the markets and industries it operates in and each provider's own terms, and write for each one what it requires of IT and the page and date you read it; name as unknown anything you cannot source and send it to the founder and counsel.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.1.1" }),
    person("understand-business-unit-risk-tolerance", { do: "Ask the founder what the venture can actually live with for each kind of loss (hours without a system, records lost, a customer's data exposed, a credential leaked) and write the answers as numbers rather than as adjectives.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.1.2", ask: true }),
    generate("establish-it-risk-tolerance", { do: "Turn those answers into the lines IT works to (the longest outage accepted per system, the oldest acceptable backup, the accounts that must be on MFA with no exception) and record each line on the connection it governs.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.1.3", writes: ["it/connections/[id]"] }),
    generate("establish-risk-ownership", { do: "Give every risk in the register one owner who can actually act on it, taking the owner from the delegation and the element owners rather than inventing a role, and name each risk whose owner would have to be the founder.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.1.4" }),
    consider(generate("establish-and-maintain-risk-management-roles", { do: "Write who does what in IT risk here (the IT agent identifies, records and narrows; the product lead orders the fixes; the founder accepts a risk or widens access) and say which of these roles nobody holds yet.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.1.5" }), { why: "Separate risk roles only mean something once more than one person or lead is involved.", when: "The venture has more than one person, or a lead other than the founder holds a grant over IT." }),
    generate("establish-compliance-objectives", { do: "For each binding rule, write the one objective that would satisfy it in this venture's size, and the evidence that would show it met (a dated access review, an export of the records, a signed term), so nothing is claimed without evidence.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.1.6" }),
    generate("identify-systems-to-support-compliance", { do: "Say which existing system or record holds each piece of that evidence, and name every objective whose evidence has nowhere to live, without buying anything to fix it.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.1.7", writes: ["it/connections/[id]"] }),
    generate("identify-and-evaluate-it-risk", { do: "Write the register itself: one row per risk with what could happen, how it would happen, which connection and which record it would reach, how likely and how bad, and what evidence the estimate rests on, following ISO 31000's order of identify, analyze and evaluate.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.1.8" }),
    generate("evaluate-it-related-risks-resiliency", { do: "For each risk, say what the venture could still do while it was happening and how long that would last, and mark the risks that would stop the venture completely.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.1.9" }),
    generate("create-it-risk-mitigation-strategies-and-approaches", { do: "For each risk, write the mitigation and whether it avoids, reduces, transfers or accepts the risk, map it to the control it belongs to in a framework the venture has chosen (NIST Cybersecurity Framework or ISO/IEC 27001, whichever the founder picked, and name the choice if neither), and note any system that also controls physical equipment so its risks are not treated as ordinary software risks.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.1.10" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-it-resilience-and-risk", writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Record the register, the tolerances and the mitigations as evidence on the decisions they bear on, and raise for the founder each risk whose only answer is to accept it, to spend money, to accept new terms or to widen access, and for the product lead the order of the fixes.", skill: "develop-and-manage-it-resilience-and-risk", writes: ["decisions/*"], raises: ["set-priorities", "security-tightening", "security-loosening", "spend-money", "legal-or-terms"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "connections-valid", kind: "conformance", check: "node packages/naive/src/checks/check-connections.ts \"$NAIVE_VENTURE\"" },
    { id: "register-owned-and-sourced", kind: "review", check: "Does every risk have one owner who can act on it and a mitigation, did the founder set the tolerance numbers, and does every binding rule cite where it was read and name the evidence that would show it met?", reviewer: "product-lead" },
  ],
});
