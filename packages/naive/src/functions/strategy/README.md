# strategy

Up: [functions](../README.md)

## What this is

The strategy function (APQC 1.0, Develop Vision and Strategy). Its governance side is strategic decisions and the link to the telos; its operations side is planning cadence, market research. This module holds the skills, templates and frameworks Naive ships for it (EE-118 step 7). A function exists even when it ships nothing yet (EE-115), so the folder is here either way.

## Element anatomy (EE-302)

Category 1.0 and its four process groups each have one element-anatomy record under [anatomy/](./anatomy/). The record type is shared by every function, so the data model function is null and each file names `strategy`. The route table builds a route only for a venture record, so this method record has no venture route, the same as anatomy-parts: the file path is the home. An agent drafted them (`drafted_by`), and the git commit is the provenance. A part with text is built. A missing part is not built. The other twelve functions are not filled.

```mermaid
flowchart TD
  rec["element-anatomy: one file per hierarchy id"] --> purpose["purpose"]
  rec --> outcome["outcome"]
  rec --> practices["practices"]
  rec --> service["service offered"]
  rec --> links["external links"]
  rec --> skills["skill facts no other record holds"]
  rec --> controls["control facts no other record holds"]
  purpose --> built["text that validates: built"]
  missing["a missing part"] --> absent["not built"]
```

## Where things are

| Path | Holds |
|---|---|
| [function.json](./function.json) | The manifest: purpose, intake, measures, capability clusters |
| [agent.md](./agent.md) | The strategy agent's instructions |
| [decisions.json](./decisions.json) | The decision matrix |
| [workflows/bet-review.json](./workflows/bet-review.json) | Workflow: register a bet, look for evidence against it, and bring the founder the resolution (EE-221). It waits on a `foundation/pre-registration` record (EE-217), because the plan that tests a bet comes before the search. Its steps read the register, write each claim in the fixed form for its kind through the `bet-writing` skill, draft or name the pre-registration that tests it, run the registered method with queries aimed at evidence against, attack the premises with `naive lint premises` and a rival beside each bet (and the agent that ran the search does not run that step), bring the founder the registered claim unchanged with the evidence for and against, and, once bets have resolved, score the odds, which is the step to consider. Only the founder registers, puts odds on or resolves a bet |
| [workflows/competitor-review.json](./workflows/competitor-review.json) | Workflow: review competitors and the customer's alternatives. It waits on a live problem record and ICP (EE-217). Its steps name APQC activities 1.1.1.1, 1.1.1.2 and 1.1.1.3, and four are steps to consider (EE-181) |
| [workflows/intake.json](./workflows/intake.json) | Workflow: learn the venture's strategy. It is the root of the shipped prerequisite chain and waits on nothing (EE-217), so the first lock can always be opened. Its second step drafts a pre-registration (`foundation/pre-registration/[id]`), before the mission and the vision (EE-220); its telos step drafts the venture goal telos (`foundation/goals/[id]`), which starts in Discovery; the limits step is one to consider from Validation (check-functions.ts). |
| [workflows/run-experiment.json](./workflows/run-experiment.json) | Workflow: run one experiment of [experiments.json](./experiments.json) end to end, from its registered plan to the founder's verdict. It runs once per experiment (`subject`, `naive workflow run strategy/run-experiment --for <experiment>`), so Discovery D4 and Validation V2a run several at once, each with its own plan, its own run and its own verdict. Its steps read the catalog entry, draft the plan the experiment is a template for with `naive prereg draft`, have the founder set every line and date and register it, hand a public experiment's page to `marketing-and-sales/site-copy` (the step to consider; the site capabilities `site-build` and `site-publish` are the ones a checkpoint unlocks, and the registry that refuses a site write at the router is a later change, so the founder's approval of the words is the gate today), run the registered method and append any departure as a deviation, write what the run produced as records, hand off the record types another function owns, record each measure with `naive prereg result`, and bring the founder the verdict, which raises `continue-or-stop` and is theirs alone. The skill is [skills/run-experiment](./skills/run-experiment) |
| [workflows/second-door.json](./workflows/second-door.json) | Workflow: the second door (EE-271), for a maker who has already made something. It runs on request. Its first step is the maker's: asked what they had in mind before anything that exists is read, in their own words. Then the agent drafts target parts from that answer and files each as a candidate with `naive target propose`, the maker accepts the ones that say what they meant with `naive target accept`, the baseline is read with `naive target gap --json`, and the gap is shown and filed with `naive target gap --propose`. No step writes a foundation record (the drafting step writes only `decisions/*`), so it requires no pre-registration (EE-220); `node packages/naive/src/checks/second-door-test.ts` checks that a version whose drafting step wrote the target would have to |
| [workflows/strategy-review.json](./workflows/strategy-review.json) | Workflow: review the strategy against the evidence. It waits on the strategy foundation (problem, ICP, goals) and on a meeting that walked `strategy/intake` and closed with its goal reached (EE-217) |
| [features/decisions.feature](./features/decisions.feature) | Gherkin behaviors (EE-050) |
| [features/decisions.steps.ts](./features/decisions.steps.ts) | Step definitions for the behaviors beside it |
| [features/strategic-foundation.feature](./features/strategic-foundation.feature) | Gherkin behaviors (EE-050) |
| [features/strategic-foundation.steps.ts](./features/strategic-foundation.steps.ts) | Step definitions for the behaviors beside it |
| [frameworks/business-discovery-framework-amendments-2026-05-20.md](./frameworks/business-discovery-framework-amendments-2026-05-20.md) | Discovery Framework Amendments: 2026-05-20 |
| [frameworks/business-discovery-framework.html](./frameworks/business-discovery-framework.html) | A rendered document |
| [frameworks/business-discovery-framework.md](./frameworks/business-discovery-framework.md) | Business Discovery Framework |
| [frameworks/founder-profile](./frameworks/founder-profile) | A folder |
| [frameworks/idea-map](./frameworks/idea-map) | From an idea dump to next steps: how Naive parses the dump (Jev), structures it as an idea graph, routes each idea to its destination in the framework, and shows the dest |
| [frameworks/onboarding-handoff-framework.md](./frameworks/onboarding-handoff-framework.md) | Onboarding Handoff Framework |
| [frameworks/post-discovery-deliverable-playbook.md](./frameworks/post-discovery-deliverable-playbook.md) | Post-Discovery Deliverable Playbook |
| [kits/validation](./kits/validation) | The validation kit (EE-026) |
| [playbooks/torians-playbook.json](./playbooks/torians-playbook.json) | A record |
| [skills/ambition-tier](./skills/ambition-tier) | Skill: Run Phase 0Δ: the Project Ambition Gate. |
| [skills/bet-writing](./skills/bet-writing) | Skill: write a founder's strategic claims as bets, the way requirements are written, each with what would show it wrong, the premises under it, the rival it is read against, and the line, the date and the odds the founder set (EE-221). It supplies no number and hands off to the pre-registration skill for the test |
| [skills/board-design](./skills/board-design) | Skill: Help a founder decide whether and when to have a board, formal or advisory; its size and seats (founder, investor, independent, observer); who appoints each seat; which m |
| [skills/business-pillar](./skills/business-pillar) | Skill: Provide Business pillar context: teams, roles, Tier 1 deliverables (business model, pricing, ops runbooks, metrics framework, sales collateral, contracts, legal posture) |
| [skills/chief-of-staff](./skills/chief-of-staff) | Skill: Run the founder's single session as Chief of Staff. |
| [skills/cross-pillar-tradeoff](./skills/cross-pillar-tradeoff) | Skill: Surface and frame a cross-pillar tradeoff as a CEO-level (or Chief-of-Staff- surfaced) decision. |
| [skills/competitor-research](./skills/competitor-research) | Skill: research competitors and the customer's alternatives: the questions to ask in order, public sources only, and what is never done (misrepresentation, contact, talk of prices with a competitor). |
| [skills/metrics-review](./skills/metrics-review) | Skill: Run a metrics review against current project / product state: read the metrics framework, evaluate against targets, surface trends, identify outliers, recommend actions. |
| [skills/office-hours-mode](./skills/office-hours-mode) | Skill: Switch AI thought-partnership posture to "office hours mode": sharp critique, evidence-demanding, weakest-claim-first. |
| [skills/strategy-review](./skills/strategy-review) | Skill: Run the fixed-cadence strategy review: test the strategy as diagnosis, guiding policy and coherent actions, check kill criteria and default alive, compare intended with realized strategy, and bring every strategic choice to the founder as a decision |
| [skills/run-experiment](./skills/run-experiment) | Skill: run one experiment of the catalog end to end: which experiment a subphase offers, the plan drafted from its template, the lines and dates the founder sets, the page before a public run, the method run as registered, the records the run produced, each measure read against its registered line, and the founder's verdict |
| [skills/pre-registration](./skills/pre-registration) | Skill: help a founder write down what would have to be true, how it will be looked for, what does not count as evidence, and what the venture does on each answer, before the mission and the vision (EE-220) |
| [skills/telos](./skills/telos) | Skill: Start with the end: help the owner state what the venture is for when it has done its job, how anyone would know (measures), what the owners intend to happen then (hold,  |
| [lean-canvas.json](./lean-canvas.json) | The Lean Canvas (Maurya 2012), the venture's shared kernel (EE-155): nine boxes, each a reference to a record attribute its owning function writes. Strategy owns the canvas and none of the boxes it does not own; `packages/naive/src/engine/lean-canvas.ts` resolves it |
| [anatomy/](./anatomy/) | One element-anatomy record per APQC element (EE-302), for category 1.0 and process groups 1.1, 1.2, 1.3 and 1.4. Each file holds the seven parts that had no home. [`element-anatomy.ts`](../../engine/element-anatomy.ts) reads one and says which parts are built |
| [elements.json](./elements.json) | The strategy function's essential documents and the elements they are made of (EE-283): eight documents (business plan, executive summary, business model canvas, strategic plan, annual plan and OKRs, SWOT, competitive analysis, market analysis) and 29 elements, each with exactly one home, a record type and its fields: `venture.json`, the customer profiles, the problem and the competitors, and the strategy records `mission`, `vision`, `values`, `value-proposition`, `market-analysis`, `business-model`, `swot`, `strategic-initiative` and the goals. `packages/naive/src/checks/check-elements.ts` holds it to the data model. Remapping the catalog's strategy kinds onto it is not built |
| [venture-anatomy.json](./venture-anatomy.json) | The Venture Anatomy Matrix (EE-157), the venture's architecture description after ISO/IEC/IEEE 42010: eleven sub-matrices, each naming its record types, owning function, the Regulation S-K items it covers, the phase it is expected from and how it nests, plus the lean-canvas, business-model-canvas and s1-outline viewpoints. Strategy owns the matrix; `packages/naive/src/engine/venture-anatomy.ts` resolves it |
| [problem-priority.json](./problem-priority.json) | The customer problem tree's priority definition (EE-219): the standards it follows (Torres's opportunity solution tree, the Logical Framework Approach's problem tree, Jobs to be Done), the weights for the three evidence counts, the statuses the ranking covers, the labels primary, secondary and tertiary, and `requires_target`, the record types that wait for a core problem and a target. The weights are unvalidated priors a venture replaces under `problems` in `naive.config.json`; `packages/naive/src/engine/problems.ts` reads it and `packages/naive/src/checks/check-problems.ts` checks it |
| [experiments.json](./experiments.json) | The experiment catalog: the ways a venture tests a business idea. The structure and 44 of the entries are Bland and Osterwalder's *Testing Business Ideas* Experiment Library, with every title, type, score and theme read off its published poster; the 45th, Demo Pitch, a demonstration to a prospect that ends in an explicit ask for a commitment, comes from *The Real Startup Book*, which is also named as a second source on the experiments it shares. Each one carries its type and phase, the themes it tests, cost, setup time, run time and evidence strength from 1 to 5, whether it is public, the site page kind it needs, the record types a run writes, where each book holds it, and a pre-registration template in the shape of EE-220 whose every threshold is an `example_threshold`. Names, links, scores and Naive's own words only: no text from either book. `packages/naive/src/checks/check-experiments.ts` checks it |
| [strategic-foundation.json](./strategic-foundation.json) | A record |
| [templates/research-program.md](./templates/research-program.md) | Template: the function's starter research program (autoresearch). Init and `naive upgrade` copy it to a venture's `programs/strategy.md` once, when the venture lists this function in venture.json departments and has no program; the copy is then the founder's, and only a person writes it |
| [templates/bet.md](./templates/bet.md) | Template: a bet, with every number in it labelled an example, because Naive ships no line, no date and no probability (EE-221) |
| [templates/pre-registration.md](./templates/pre-registration.md) | Template: a pre-registration, with every number in it labelled an example, because Naive ships no threshold and no sample size (EE-220) |
| [templates/telos-based-smart.md](./templates/telos-based-smart.md) | Template: telos, BASED then SMART |

## APQC processes

Every level 3 process of APQC category 1.0, Develop Vision and Strategy, has one workflow here, named by its hierarchy id and naming it in its `process` field, and every level 2 process group has one skill (EE-226). The APQC names are APQC's own. Each workflow's trigger is `request`: it runs when the strategy lead or the founder hands it off, and it waits on a meeting that walked [workflows/intake.json](./workflows/intake.json) and closed with its goal reached, so process work stays locked until the founder has been through the function's intake. A workflow that writes a foundation record also waits on a live `foundation/pre-registration` record (EE-220).

| Process | APQC name | Workflow | Skill |
|---|---|---|---|
| **1.1** | **Define the business concept and long-term vision** | | [skills/define-the-business-concept-and-long-term-vision](./skills/define-the-business-concept-and-long-term-vision) |
| 1.1.1 | Assess the external environment | [workflows/1-1-1-assess-the-external-environment.json](./workflows/1-1-1-assess-the-external-environment.json) | `define-the-business-concept-and-long-term-vision` |
| 1.1.2 | Survey market and determine customer needs and wants | [workflows/1-1-2-survey-market-and-determine-customer-needs-and.json](./workflows/1-1-2-survey-market-and-determine-customer-needs-and.json) | `define-the-business-concept-and-long-term-vision` |
| 1.1.3 | Assess the internal environment | [workflows/1-1-3-assess-the-internal-environment.json](./workflows/1-1-3-assess-the-internal-environment.json) | `define-the-business-concept-and-long-term-vision` |
| 1.1.4 | Establish strategic vision | [workflows/1-1-4-establish-strategic-vision.json](./workflows/1-1-4-establish-strategic-vision.json) | `define-the-business-concept-and-long-term-vision` |
| 1.1.5 | Conduct organization restructuring opportunities | [workflows/1-1-5-conduct-organization-restructuring-opportunities.json](./workflows/1-1-5-conduct-organization-restructuring-opportunities.json) | `define-the-business-concept-and-long-term-vision` |
| **1.2** | **Develop business strategy** | | [skills/develop-business-strategy](./skills/develop-business-strategy) |
| 1.2.1 | Develop overall mission statement | [workflows/1-2-1-develop-overall-mission-statement.json](./workflows/1-2-1-develop-overall-mission-statement.json) | `develop-business-strategy` |
| 1.2.2 | Define and evaluate strategic options to achieve the mission | [workflows/1-2-2-define-and-evaluate-strategic-options-to-achieve.json](./workflows/1-2-2-define-and-evaluate-strategic-options-to-achieve.json) | `develop-business-strategy` |
| 1.2.3 | Set/Develop long-term enterprise strategy | [workflows/1-2-3-set-develop-long-term-enterprise-strategy.json](./workflows/1-2-3-set-develop-long-term-enterprise-strategy.json) | `develop-business-strategy` |
| 1.2.4 | Coordinate and align cross-functional and process strategies | [workflows/1-2-4-coordinate-and-align-cross-functional-and-process.json](./workflows/1-2-4-coordinate-and-align-cross-functional-and-process.json) | `develop-business-strategy` |
| 1.2.5 | Create organizational design | [workflows/1-2-5-create-organizational-design.json](./workflows/1-2-5-create-organizational-design.json) | `develop-business-strategy` |
| 1.2.6 | Develop and set organizational objectives | [workflows/1-2-6-develop-and-set-organizational-objectives.json](./workflows/1-2-6-develop-and-set-organizational-objectives.json) | `develop-business-strategy` |
| 1.2.7 | Formulate business unit strategies | [workflows/1-2-7-formulate-business-unit-strategies.json](./workflows/1-2-7-formulate-business-unit-strategies.json) | `develop-business-strategy` |
| 1.2.8 | Develop customer experience strategy | [workflows/1-2-8-develop-customer-experience-strategy.json](./workflows/1-2-8-develop-customer-experience-strategy.json) | `develop-business-strategy` |
| 1.2.9 | Communicate strategies internally and externally | [workflows/1-2-9-communicate-strategies-internally-and-externally.json](./workflows/1-2-9-communicate-strategies-internally-and-externally.json) | `develop-business-strategy` |
| **1.3** | **Develop and measure strategic initiatives** | | [skills/develop-and-measure-strategic-initiatives](./skills/develop-and-measure-strategic-initiatives) |
| 1.3.1 | Develop strategic initiatives | [workflows/1-3-1-develop-strategic-initiatives.json](./workflows/1-3-1-develop-strategic-initiatives.json) | `develop-and-measure-strategic-initiatives` |
| 1.3.2 | Evaluate strategic initiatives | [workflows/1-3-2-evaluate-strategic-initiatives.json](./workflows/1-3-2-evaluate-strategic-initiatives.json) | `develop-and-measure-strategic-initiatives` |
| 1.3.3 | Select strategic initiatives | [workflows/1-3-3-select-strategic-initiatives.json](./workflows/1-3-3-select-strategic-initiatives.json) | `develop-and-measure-strategic-initiatives` |
| 1.3.4 | Establish high-level measures | [workflows/1-3-4-establish-high-level-measures.json](./workflows/1-3-4-establish-high-level-measures.json) | `develop-and-measure-strategic-initiatives` |
| 1.3.5 | Execute strategic initiatives | [workflows/1-3-5-execute-strategic-initiatives.json](./workflows/1-3-5-execute-strategic-initiatives.json) | `develop-and-measure-strategic-initiatives` |
| 1.3.6 | Review execution of strategic initiatives | [workflows/1-3-6-review-execution-of-strategic-initiatives.json](./workflows/1-3-6-review-execution-of-strategic-initiatives.json) | `develop-and-measure-strategic-initiatives` |
| 1.3.7 | Refine strategic initiatives and project plans as needed | [workflows/1-3-7-refine-strategic-initiatives-and-project-plans-as.json](./workflows/1-3-7-refine-strategic-initiatives-and-project-plans-as.json) | `develop-and-measure-strategic-initiatives` |
| **1.4** | **Develop and maintain business models** | | [skills/develop-and-maintain-business-models](./skills/develop-and-maintain-business-models) |
| 1.4.1 | Develop business models | [workflows/1-4-1-develop-business-models.json](./workflows/1-4-1-develop-business-models.json) | `develop-and-maintain-business-models` |
| 1.4.2 | Maintain business models | [workflows/1-4-2-maintain-business-models.json](./workflows/1-4-2-maintain-business-models.json) | `develop-and-maintain-business-models` |
| 1.4.3 | Establish business model governance | [workflows/1-4-3-establish-business-model-governance.json](./workflows/1-4-3-establish-business-model-governance.json) | `develop-and-maintain-business-models` |

Each workflow names its `goal`, what one run must make true, and the telos measure kinds it moves, which are a subset of this function's in `function.json`; `agent.md` names what the agent works toward, the routes it writes, what to do when it does not know, and when to load each skill in this module (EE-215). `node packages/naive/src/checks/check-functions.ts` fails on any drift between the three.

Each workflow's done criterion `records-valid` runs `node packages/naive/src/platform/check-records.ts "$NAIVE_VENTURE"`: it validates the business's records, the folder the handoff runner names in `NAIVE_VENTURE`, not Naive's own.

## Engines (EE-254)

Every step of these workflows names its `engine`, what decides its output: code, judge, generate or person. Each `feed-decisions` step is a judge match of findings to open decisions followed by `feed-decisions-write`, which writes them up; a step whose words cite records is followed by a judge step that checks the citations. The engines were filled by `node scripts/fill-engines.ts` as a first pass for a person to review; the rules, and what `node packages/naive/src/checks/check-functions.ts` refuses, are in [the functions README](../README.md). Since EE-253 a shared judge step names its questions by path: each `feed-decisions` step reads [`feed-decisions.questions.json`](../../engine/feed-decisions.questions.json) under the `feed-decisions` detector, and a citation check, where a workflow has one, reads [`citation-check.questions.json`](../../engine/citation-check.questions.json), so the questions live in one file and `node packages/naive/src/checks/check-judges.ts` checks them.

Since EE-263 `bet-review` screens new evidence with a judge step, `screen-evidence`, for relevance, stance and each exclusion of a registered pre-registration that tests the bet, and `screen-evidence-write` flags it; a person still resolves every bet (EE-221, `packages/naive/src/engine/weekly-judges.ts`).
