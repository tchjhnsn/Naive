# Roles as agents, linked to the PCF

Date: 2026-11-28. Decisions: EE-229 (step 1), EE-230 (step 2), EE-231 (step 3), EE-232 (step 4), EE-233 (step 5), EE-234 (step 6), EE-235 (step 7), EE-236 (step 8), EE-237 (step 9), EE-238 (step 10) and EE-239 to EE-251 (step 11, one per function) are built.

## The ask

Torian decided on 2026-11-28 that every role in Naive and in a business becomes one role module in one role library, callable at any time by a lead agent or a person, and that roles link to the elements of APQC's Process Classification Framework, to the artifacts they produce and to the agents deployed as them. Every decision below is settled. This document describes the whole plan and what step 1 built.

## What Naive held before

Roles lived in three shapes, and no one check read them together.

- Fourteen role templates at `packages/naive/template/governance/roles/<id>.json`, governed by `role-template.schema.json`. Delegation, team plans, lead plans and the routing rule read them.
- An agent capability register (`agent-roles.json`) and a venture role register (`venture-roles.json`), with no schema checking their own fields. Decision rights named owners that only the register held (`domain-lead`, `operations-finance-lead`), so no check knew whether those owners were roles.
- Vault-era Markdown role files (`ceo.md`, `cto.md` and others) that no code read.

About ten modules scanned those folders separately, each with its own rules for what a role was.

## Decisions

- **One role library.** Every role is a role module. Person roles (founder, co-founder, board member, advisor, investor kinds, operator) are modules too, with `kind: "person"`, and are never deployed as agents.
- **Merged roles.** A lead agent or a person may merge roles and deploy one agent as the merged role. A merged role carries the union of its parents' PCF elements and artifacts, and its reach is never wider than the lead's portfolio.
- **Temporary roles.** Lead agents may write venture-local temporary roles and spawn agents as them. A temporary role that keeps being used is proposed as an open decision to become durable and enter the library. Only a person accepts that decision; a lead proposes and never accepts.
- **O*NET finds missing roles.** PCF elements a business runs with no responsible role are matched to O*NET occupations to suggest a role.
- **Digital workers.** A running agent is a digital worker, recorded as a deployment at `operations/workers/<id>.json` (route `operations/workers/[id]`) and listed by `naive workers` (`list`, `count`, `history`). They are never called employees.
- **Naive's own roles.** Product manager, architect, requirements engineer, release manager, technical writer and instruction steward live at `agents/<role>/` in this repository, beside `agents/chief-of-staff/`, in the same shape. Naive's rows are built before business rows.
- **SAD's gates become checks.** SAD's gate questions (0A, 0B, 0C, 1A, 1B) become Naive checks over Naive's own records, ending at a new staffing gate. SAD's documents stay out, and EE-036 stands.
- **Artifact lint.** Protocol rules are always errors. Design rules default to warn, every finding is logged, and each design rule is off, warn or error under `artifact_lint.rules` in `naive.config.json`.

## The shape

```mermaid
flowchart LR
  subgraph Library["Role library: packages/naive/src/roles/&lt;id&gt;/"]
    RJ["role.json<br/>kind person, agent or either"]
    SK["SKILL.md<br/>how to act in the role"]
    RP["role.ts, step 9, built<br/>RoleProgram checks"]
  end
  VO["Venture overlay<br/>governance/roles/&lt;id&gt;/role.json"] -- "replaces by id" --> RJ
  NA["Naive's own roles<br/>agents/&lt;id&gt;/, step 10"] -. "same shape" .-> RJ
  RJ -- "pcf: id and RACI, step 4" --> PCF["APQC PCF element<br/>functions/pcf.json"]
  RJ -- "onet: code, step 4" --> ON["O*NET occupation"]
  RJ -- "artifacts, step 2" --> AR["Record type or<br/>documents.json kind"]
  RJ -- "reads" --> RT["Record types read"]
  AR -- "linted, step 3" --> LI["naive lint artifacts"]
  RJ -- "deployed as, step 7" --> DW["Digital worker<br/>operations/workers/&lt;id&gt;.json"]
  DW -- "writes never wider than" --> RJ
  RT -. "depends-on derived, step 6" .-> GR["naive graph --role"]
  AR -. "depends-on derived, step 6" .-> GR
  SG["Staffing gate, step 8, built"] -- "a person decides" --> DW
```

A role module is a folder. Its `role.json` is a record that `packages/naive/src/records/role.schema.json` governs:

- Required for every role: `id`, `name`, `kind` (`person`, `agent` or `either`) and `description`.
- Required for an agent or either role: `function` (a departments.json id, or `all`), `grantable_classes`, `default_tier`, `lint_suites`, `verified_by` and `skill`.
- For a person role: `person_kind` (builder, investor, operator, advisor or governor), `founder` and `owns_when_solo`.
- Kept from the templates: `aliases`, `portfolio` with `default_measure_kinds` (a lead), `chief_delegator` and `also_verified_by`.
- Optional, for later steps: `status` (`durable` or `temporary`), `merged_from`, `proposed_by` and `created_at`; `onet` (`code`, `title`, `basis`, `by`); `pcf` (`id`, a hierarchy id in `functions/pcf.json`, and `raci`, one of responsible, accountable, consulted or informed); `reads`; `artifacts` (each a `record_type` or a `document_kind`); `standards` (reference ids); `research` (an ordered list of methods from standards, scientific, organizational, practitioner and stakeholder, with `questions`); and `level` (SFIA level 1 to 7).

Depends-on is never typed. Step 6 derives it from one role's `reads` against other roles' `artifacts`.

A deployment (step 7) at `operations/workers/<id>.json` carries `role`, `mode` (temporary or durable), `level`, `sponsor` (a person), `writes` (never wider than the role's or the deployer's reach), `started_at`, `expires`, `status` (proposed, active, suspended or ended, a statechart in pure TypeScript with a Lean model), `deployed_by` and `ended_at`. Specialists (EE-213) migrate into temporary deployments.

## Step 1: one role record (EE-229, built)

- `role.schema.json` replaces `role-template.schema.json` and `venture-role.schema.json`, and both old schemas are deleted. `packages/naive/src/records/types/records.d.ts` has `Role`.
- The library is `packages/naive/src/roles/<id>/`, a `role.json` and a `SKILL.md` per role. It holds 21 roles:
  - Agent roles: architect, builder, chief-of-staff, domain-lead, finance-agent, finance-lead, growth-lead, marketing-lead, people-lead, product-design-lead, product-lead, strategy-lead and validation-lead.
  - Either: counsel.
  - Person roles: founder, co-founder, general-partner, limited-partner, operator, advisor and board-member.
- From the agent capability register, `domain-lead` joined the library, because decision rights name it as the owner of `domain-fact`. `business-lead` was archived, superseded by the four leads (strategy-lead, product-lead, growth-lead and finance-lead), whose portfolios cover the 13 functions. `operations-finance-lead` was archived, superseded by `finance-agent` (EE-123), and decision rights now name `finance-agent` as the owner of `spend-register-upkeep`, `cancel-or-downgrade` and `move-payment-method`.
- The registers' model chains, tiers and conformance notes were read by no code and are archived with them. The tier descriptions moved into the schema's `default_tier` description.
- A venture's own roles live at `<venture>/governance/roles/<id>/role.json` and overlay the library by id. No test or example needed the old flat form, so it is gone.
- The registers, `AGENT_ROLES_AND_DECISION_RIGHTS.md`, `render-roles.py` and the vault-era Markdown role files are archived in `docs/archive/roles-2026-11/`.
- `loadRoles(dir)` in `packages/naive/src/roles/roles.ts` is the one loader. It reads the library and overlays the venture. `knownRoles(dir)` adds `<function>-agent` and `<function>-researcher`, and `isPersonRole` says whether a role is held only by a person. Delegation, team plans, lead plans, lead specs, the routing rule, element owners, the decision queue, detectors, publication, people, the SDLC catalog, the roadmap and venture types all read through it.
- `packages/naive/src/checks/check-roles.ts` checks every role file in the library and a venture's overlay:
  - it is JSON and validates;
  - its id matches its folder;
  - `verified_by` and each `also_verified_by` name a known role and never the role itself;
  - ids and aliases are unique;
  - a person role grants no agent tier.
- `check-roles-test.ts` breaks each rule on a copy. `node test.ts` runs both, and `naive check` runs the check on a venture.

## Step 4: PCF links both ways (EE-232, built)

- `check-roles.ts` checks each role's `pcf` against `functions/pcf.json`: every id a hierarchy id named once per role, at most one accountable role per element across the library and a venture's overlay, and an accountable role in the element's function or a lead whose portfolio covers it. The schema holds the RACI values and the O*NET-SOC code format; the check also looks each `onet[].code` up in the O*NET reference and compares its title.
- `scripts/import-onet.ts <onet db dir> --release <tag>` writes `functions/onet.json` (record type `onet`) from one O*NET text release: occupations by code and title, the detailed work activities, and each occupation's activity links, sorted, with O*NET's CC BY 4.0 attribution. The committed reference is release 31.0: 1,016 occupations, 2,087 activities and 18,583 links. Its test runs on a tiny release written in the test.
- `scripts/pcf-roles.ts` writes `functions/pcf-roles.json` (record type `pcf-roles`) through the pcf-roles generator: each element some role links to, with its roles and their RACI part. The role side is the source; `--check` fails when the element side is stale, and `node test.ts` runs it.
- `check-roles.ts --complete [--level <n>]` fails on each element of levels 1 to 2 (or n) under a function the business runs with no responsible or accountable role, and suggests three O*NET occupations by word overlap between the element's names and each occupation's title and activities (`engine/onet-match.ts`). A suggestion is a lead for a person, never a match.
- The library's links: the four leads are accountable for their portfolio categories; validation-lead, architect, builder, product-design-lead, marketing-lead, people-lead, counsel, finance-agent, chief-of-staff and domain-lead are responsible for their function's category, and for process groups their description plainly covers (2.2, 2.3, 3.2, 7.1, 7.2, 12.4 and 13.5). Six roles name an O*NET occupation their title matches (counsel, finance-lead, marketing-lead, people-lead, builder, architect), each with its basis and who matched it. `--complete` reports 67 of the 74 process groups; every category has an accountable role.

```mermaid
flowchart LR
  RJ["role.json pcf and onet"] -- "scripts/pcf-roles.ts" --> PR["functions/pcf-roles.json"]
  PR -. "--check" .-> RJ
  RJ --> PCF["functions/pcf.json"]
  RJ --> ON["functions/onet.json"]
  IM["scripts/import-onet.ts"] --> ON
  ON -- "onet-match.ts" --> CR["check-roles --complete<br/>gaps with suggested occupations"]
  RJ --> CR
```

## Step 6: roles in the graph (EE-234, built)

- `packages/naive/src/engine/element-graph.ts` reads the role library and the document catalog. Each role is a node, and so is each document kind a role produces.
- A role's `pcf` links are `raci` edges to elements, naming the RACI part; an element only a role names joins the graph with its ancestors.
- Artifacts resolve through `artifactKind`: a `record_type` is a `produces` edge to a record type, a `document_kind` a `produces` edge to the document kind, and an unknown one is left out. A role's `reads` and a document kind's sources (the record types its sections' `from` paths match) are `reads` edges.
- `depends-on` is derived: role A depends on role B when A reads a record type B produces, or produces a document kind rendered from one. Each edge names the record type and, when there is one, the document kind. A role reading what it produces itself is no dependency, and a cycle is reported, never refused.
- `naive graph --role <id> [--json] [--mermaid]` gives what the role depends on, what depends on it, its elements by RACI part, its artifacts and the library's cycles. Without `--role` the text output is unchanged.
- `naive effects` builds the graph without roles (`effectsGraph`), so no role takes a state.
- In the library only the architect (reads decision-record, produces adr) and the product and design lead (reads goal, produces product-capability) fill `reads` and `artifacts`, and no library role produces what they read, so the shipped graph has 21 role nodes and no `depends-on` edge until step 11 writes the business rows. The graph reads the library only, not Naive's own roles under `agents/`.

```mermaid
flowchart LR
  A["role A<br/>reads R, or produces document D from R"] -- "depends-on, evidence R (and D)" --> B["role B<br/>produces R"]
  A -- "raci" --> E["APQC element"]
  B -- "raci" --> E
```

## Step 10: rows for Naive (EE-238, built)

- Naive's own roles live at `agents/<id>/`, beside `agents/chief-of-staff/`: a `role.json` against `role.schema.json` and a SKILL.md, the shape of a role module. The chief of staff's folder holds an AGENTS.md and no `role.json`, because its role is in the library; a folder like it is a shipped agent of a library role, and `check-roles.ts` holds its name to one.
- They are a scope of their own. `naiveRoles()` in `packages/naive/src/roles/roles.ts` overlays the library with them for Naive; `loadRoles` and `knownRoles`, which venture checks read, never see them. `check-roles.ts` checks them when no venture is given, and checks a venture with the library alone, since each is its own business.
- One source of truth: a role may name a library role in `extends` and leave out every field it inherits but its aliases. Product-manager extends `product-design-lead` (whose alias product-manager is allowed beside it, since the role with that id extends the alias's owner), and architect extends the library's architect by the same id. Requirements-engineer, technical-writer and instruction-steward have no library counterpart and stand alone. Release-manager stood alone too until EE-273 added the library's change and release manager, which it now extends by the same id. The schema asks an agent role with `extends` only for its id, name, kind and description, and `check-roles.ts` validates the merged role.
- Each role is an agent role with PCF links, artifacts, standards (reference ids), research methods and an SFIA level, and is verified by another role:

| Role | PCF | Artifacts | Standards | Verified by |
|---|---|---|---|---|
| product-manager | 2.1.1, 2.1.2 accountable | product-capability, goal | APQC PCF | founder |
| architect | 8.2.3 responsible, 2.3.1.6 consulted | adr, design-document | ISO/IEC/IEEE 42010 | founder, also requirements-engineer |
| requirements-engineer | 2.3.1.6 accountable, 2.3.1.3 responsible | requirement, requirements-spec | ISO/IEC/IEEE 29148 | product-manager, also architect |
| release-manager | 8.6.3 accountable, 8.6.5 responsible | release | ISO/IEC/IEEE 12207 | product-manager, also founder |
| technical-writer | 13.6.5 accountable, 13.6.6 responsible | docs-page, release-note, changelog-entry | ISO/IEC/IEEE 26514 | product-manager, also release-manager |
| instruction-steward | 13.6.4 accountable, 8.1.5.3 responsible | decision-record | ISO/IEC/IEEE 26514 | founder |

- O*NET: requirements-engineer is 15-1211.00 Computer Systems Analysts and technical-writer 27-3042.00 Technical Writers; architect inherits 15-1299.08 from the library. No occupation in O*NET 31.0 fits the product manager, the release manager or the instruction steward closely enough, so they name none.
- The release manager holds the release's facts (the `release` record type) and the technical writer writes the pages. `documents.json` gains `docs-page`, a page of the docs site that reads a capability's summary, status and requirements and the decisions behind it, with holes for how to use it and what changed when, styled by the brand's name, voice, fonts, typefaces, colors and marks and the design system's components, and climbing to the live site. A kind's new `made_by` names the one role that may list it: `docs-page`, `release-note` and `changelog-entry` name technical-writer, and `check-roles.ts` fails when another role names one, or when technical-writer is in scope and leaves one out.
- The instruction steward is memoryless and reads only the codebase. It may propose deleting a stale instruction as a decision record and never deletes one without a person. Whether stale instructions may be deleted, and by whom, is not decided.
- `check-roles.ts` also checks, for every scope, that each artifact is a record type or a document kind (EE-230) and each standard is a reference id. The references for ISO/IEC/IEEE 29148, 26514 and 12207 were added with method `standards`.
- `functions/pcf-roles.json` keeps the library's links only: `agents/` is not in the package's `files`, and the file is the map a venture reads.

## Steps 2 to 11 (built)

Each step is one pull request with its decision id assigned.

2. **EE-230 Artifact types.** Every role artifact is a record type or a documents.json kind, and new kinds join documents.json. Each kind names the brand fields it uses (`marketing/brand`, `marketing/design-system`). Harness adapters gain an `artifacts` list: what the harness can produce, its format and its skill.
3. **EE-231 Artifact lint.** `naive lint artifacts`: protocol rules are errors, and design rules warn unless configured. Findings are logged to `.naive/lint-findings.jsonl`, and `naive lint report` groups them by rule, role and harness.
4. **EE-232 PCF links both ways.** The `pcf` and `onet` fields are filled. `scripts/import-onet.ts` imports O*NET, a generated `functions/pcf-roles.json` maps each element to its roles with `--check`, and `check-roles --complete` fails on a gap.
5. **EE-233 Research methods.** The method enum: references record their method, and the find-reference and research skills take a method.
6. **EE-234 Roles in the graph.** `naive graph` gains role nodes and the derived depends-on edges, and `naive graph --role`.
7. **EE-235 Digital workers (built).** The deployment record, its statechart with a Lean model, and `naive workers`. Specialists are migrated, leads write temporary roles and merges, and promotion is proposed as a decision only a person accepts. Built in `packages/naive/src/engine/agents/workers.ts`, `packages/naive/src/engine/kinds/worker.ts` (the worker as a node kind of the venture graph since EE-300) and `packages/naive/lean/Naive/Workers.lean`; see `packages/naive/src/engine/kinds/README.md` for the statechart. A worker goes active only when a person activates it, which is the hook step 8 uses.
8. **EE-236 Staffing gate (built).** SAD's gate questions run as checks. After 1B a lead drafts a staffing plan from the specs as one decision with EE-211 candidates. Deployments go active only once a person decides, and the gate fails closed (EE-217). See the step 8 section below.
9. **EE-237 Role programs on Effect (built).** The `RoleProgram` interface and `naive role check <role>`, which run deterministic checks of a role's artifacts. See the step 9 section below.
10. **EE-238 Rows for Naive (built, above).** `agents/<role>/` for the six Naive roles.
11. **EE-239 and after: rows for businesses.** One function per pull request. The first cut is one role per PCF level 2 process group (74), named after its best O*NET match.

## Step 8: the staffing gate (EE-236, built)

SAD's gate questions are asked of the venture's own records. SAD's documents are never read, so EE-036 stands, and this is its clause that SAD's surviving rules become checks.

- The gates are data in `packages/naive/src/phases/spec-gates.json`, governed by `packages/naive/src/records/spec-gates.schema.json`. Its generator refuses a record type the data model lacks or one with no venture paths.
- Each gate is named by its question. Each question names the record type that answers it, the field read on each record and the values that count. Where in the records each answer lives is cited in every report as `path#field`.
- A question no record type answers is a hole, reported as not built, and it never blocks. Today there are two: the research synthesis (0B) and the venture's own data model (1B).
- A gate passes when its other questions hold. It is reached when it and every gate before it pass.

| Gate | Its question | Answered by |
|---|---|---|
| 0A | Are the founder's ideas out of their head and in the records? | an idea dump, raw dump or idea map; the idea graph's `root` |
| 0B | Is the problem researched rather than assumed? | the problem's `statement` and `segment`; an interview or the problem's `evidence`; a market anatomy or a competitor; the synthesis is a hole |
| 0C | Is the vision stated, and is the thesis under it written so it can fail? | the telos's `end_state`; `venture.json` `core.promise`; an ICP profile; a pre-registration whose `status` is registered or judged |
| 1A | Is the scope of this version committed? | a goal whose `status` is active; exit criteria's `criteria`; constraints' `must_not`; a product's `name` |
| 1B | Is the version specified well enough to staff? | a capability building or live; every such capability naming `goals`; every requirement naming `verified_by`; an artifact whose `document_kind` is spec or adr; no open or deferred decision on a goal, requirement, constraint, exit criterion or capability; the data model is a hole |

After 1B is reached, the staffing gate follows.

- `naive staffing draft` is refused until 1B is reached. The refusal names every missing question, and nothing is written. This is EE-217's fail-closed rule.
- Once 1B is reached, the lead whose portfolio holds human capital (the strategy lead today) files one open decision, `staffing-plan`. It asks "Would you like to begin deploying agents?".
- Its EE-211 candidates are the distinct sets of proposed workers for the functions the specs name. Those are the functions a requirement constrains and the functions of the record types that answer 1B, kept to the venture's departments. `function-agents` proposes each function's own agent. `library-roles` proposes the library's agent roles that serve each function, never a lead or a person, and the function's agent where none does.
- Every deployment is checked with `deployPlan` before anything is written. Each worker is then written proposed and durable, with `plan` naming the decision and the candidate. It is proposed in the name of the lead whose portfolio holds its function, so its writes are never wider than that lead's portfolio or its role.
- A person decides with `naive decide staffing-plan --by <person> --answer <candidate>`. `naive staffing apply --by <person>` then activates the chosen candidate's workers through the worker activate path, with the decision, and ends the other candidates' workers that have not ended. When every chosen worker has ended, for example after the plan is decided again, it deploys that candidate afresh (see the Runtime view below). Apply refuses an acting agent, an undecided plan, and specs that no longer reach 1B.
- The plan's state is derived from the gates, the decision and its workers, so there is no new statechart and no Lean model. The worker statechart of step 7 is still the one that decides who activates.

```mermaid
flowchart TD
  R["Venture records"] --> E["spec-gates.ts<br/>0A, 0B, 0C, 1A, 1B by question"]
  G["phases/spec-gates.json"] --> E
  E -- "a question missing" --> X["draft refused, naming each one<br/>nothing written"]
  E -- "1B reached" --> L["human-capital lead drafts<br/>one decision: staffing-plan"]
  L --> C1["candidate function-agents<br/>proposed workers"]
  L --> C2["candidate library-roles<br/>proposed workers"]
  C1 --> P{"A person decides:<br/>Would you like to begin deploying agents?"}
  C2 --> P
  P --> A["naive staffing apply --by person"]
  A -- "chosen candidate" --> W["workers activated<br/>with the decision"]
  A -- "other candidates" --> N["workers not yet ended are ended"]
```

## Runtime view

How staffing runs, from the specs reaching 1B to active digital workers, and how a worker an agent spawns waits for a person.
Everything here runs on the laptop, one CLI process per command, over the venture folder. Each command writes records through `writeRecordEffect` with a provenance line. No command takes a lock on a worker or team record.

### State model checked first

`docs/design/models/staffing/Staffing.tla` models the staffing plan with two candidates, A and B, each proposing one worker, and a third worker S spawned outside the plan. A person decides the plan, decides it again with another answer (a new version, as `approve` in `packages/naive/src/engine/decisions.ts` allows), or reopens it. The specs drop below 1B and come back. A person runs apply. Around it each worker is activated, suspended, resumed, ended or expired along the worker kind's table (`packages/naive/src/engine/kinds/worker.ts`), and a person issues a worker token. TLC checked five rules:

- `AppliedMatchesChoice`: right after apply, a worker of the chosen candidate is live (active or suspended) and no other candidate's worker is.
- `DeployedIsTrue`: when `naive staffing status` says `deployed`, the same holds.
- `EndedStaysEnded`: a worker that ended stays ended.
- `OnlyAPersonActivates`: only a person moves a worker into active, by activate, resume, a person's spawn or apply.
- `TokenOnlyWhileLive`: an unrevoked token belongs to a live worker, because ending and expiring revoke it.

On the code as it was, TLC broke two of them. `AppliedMatchesChoice` breaks in 4 states (`Apply.cfg`). TLC prints one 4-state path (decide A, end A's worker, apply); this one, of the same length, shows the cause more plainly:

1. The lead has filed the plan, so A's worker and B's worker are both proposed.
2. A person decides the plan as B.
3. A person activates A's worker by hand with `naive workers activate`.
4. A person runs `naive staffing apply`. It activates B's worker and leaves A's active, because apply ended only the other candidates' proposed workers.

The same rule breaks on the longer path the code is more likely to meet: the plan is decided as A and applied (A active, B ended), then a person decides it again as B and applies. B's workers were ended by the first apply and ended is absorbing, so nothing is activated, and A's workers stay active against the decision. With `Staffing.cfg`, TLC breaks `DeployedIsTrue` in 3 states: decide A, end A's worker by hand, and `staffingState` reports `deployed` with no worker active, because it counted any status but proposed, ended included.

The fix, in `apply` and `staffingState` in `packages/naive/src/engine/staffing.ts`: apply ends every other candidate's worker that has not ended, live ones too; when every worker of the chosen candidate has ended, it deploys one new worker per role that candidate held, proposed in the name of the same lead, and the person activates it with the decision. `staffingState` reads `deployed` only while a chosen worker is live, none waits proposed, and no other candidate's worker is live; otherwise `ready-to-apply`. With `Fixed.cfg` (`Fix = TRUE`, at most two fresh deployments per candidate) TLC finds no broken rule (6,640 distinct states). `node packages/naive/src/engine/staffing-test.ts` replays the longer path: on the old code the plan decided again read `deployed` and apply changed nothing; now it reads `ready-to-apply`, and apply ends the old choice and activates the new one.

To run it, run TLC from `docs/design/models/staffing/` on `Staffing.tla` with `Fixed.cfg`, or with `Staffing.cfg` or `Apply.cfg` for the code as it was.

### 1. Draft at 1B

- Trigger: `naive staffing draft`, by the lead whose portfolio holds human capital, or a person running it in that lead's name.
- Steps: `specGatesEffect` reads the records each gate question names. While 1B is not reached the command is refused with rule `staffing-gate`, naming each missing question, and writes nothing. Once it is reached, every deployment is checked with `deployPlan` first; then `propose` writes the open decision `operations/decisions/staffing-plan.decision.json` with one candidate per distinct set of workers, and `deploy` writes each worker at `operations/workers/<id>.json` with status `proposed` and `plan` naming the decision and candidate.
- Authority: only a lead drafts; another agent acting in the lead's name is refused (rule `drafter`). The sponsor must be a person of the venture.
- Failure path: a deployment `deployPlan` refuses stops the draft before anything is written.
- Ends: with the plan filed. A rerun files nothing.

### 2. A person decides and applies

- Trigger: `naive decide staffing-plan --by <person> --answer <candidate>`, then `naive staffing apply --by <person>`.
- Steps: apply reads the gates, the decision and the plan's workers. It ends each other candidate's worker that has not ended (status `ended`, `ended_how` revoked, its tokens revoked in `.naive/worker-tokens.json`), activates each proposed worker of the chosen candidate with `decision: staffing-plan`, and deploys the chosen candidate afresh when all its workers have ended.
- Authority: only a person applies. An acting agent is refused (rule `person-only`), even when it names a person. A worker moves into active only through the worker kind's `activate` row, which refuses an agent.
- Failure path: refused, with nothing written, while the specs no longer reach 1B, while no decision exists, and while the decision is open, withdrawn or decided as no candidate. A move that fails partway leaves the workers already moved as they are. A rerun finishes ending and activating them, but if it stopped while deploying fresh workers for a chosen candidate whose workers had all ended, the roles not yet deployed stay undeployed, because the candidate no longer reads as all ended (not handled). Two `naive staffing apply` processes at once can each deploy (no lock, not built).
- Ends: with the chosen workers active and `naive staffing status` reading `deployed`. A second apply changes nothing.

### 3. The plan decided again

- Trigger: a person decides `staffing-plan` again with another candidate, which writes version 2 of the decision, or reopens it with `mentura reopen staffing-plan --by <person>` and decides it later.
- Steps: the status reads `ready-to-apply` (or `awaiting-decision` while reopened). Nothing moves until a person applies; then scenario 2 runs against the new answer.
- Authority: as in scenario 2. Reopening past Validation needs the person's override and reason.
- Failure path: while the plan is reopened, the workers of the earlier choice stay active; apply is refused until a person decides again.
- Ends: with the new choice active and the old choice ended.

### 4. An agent's spawn waits for a person

- Trigger: `naive agent spawn <function>-agent --task "<text>"`.
- Steps: `deploy` writes the worker proposed, with its expiry. When a person runs the spawn, `deploy` activates it at once in the person's name; when the agent runs it, it stays proposed, has no reach, and the router refuses its writes (rule `worker-reach`).
- Authority: only a person runs `naive workers activate <id> --by <person>`; an agent's activate or resume is refused, not held (`grants-reach`). A function agent spawns only itself.
- Failure path: a spawn wider than the agent's reach is refused (rule `never-wider`).
- Ends: active until it finishes, a person or its deployer ends it, or `naive workers expire` ends it past its expiry. Ending revokes its tokens.

```mermaid
sequenceDiagram
  autonumber
  participant L as human-capital lead
  participant S as naive staffing (staffing.ts)
  participant D as operations/decisions/staffing-plan
  participant W as operations/workers/id.json
  participant T as .naive/worker-tokens.json
  actor P as Person
  L->>S: draft
  S->>S: spec gates 0A to 1B, refused while one is missing
  S->>D: open decision, candidates function-agents and library-roles
  S->>W: each worker proposed, plan names its candidate
  P->>D: naive decide staffing-plan --answer candidate
  P->>S: apply --by person
  S->>S: refused if an agent acts, specs below 1B or no candidate decided
  S->>W: other candidates' workers ended, live ones too
  S->>T: their tokens revoked
  S->>W: chosen proposed workers active, with the decision
  opt every chosen worker has ended
    S->>W: one fresh worker per role, proposed by the lead, then active
  end
  Note over P,W: an agent's spawn stays proposed until P runs naive workers activate
```

### What the model does not cover

- Two processes deploying onto the same team seat at once. `deployPlan` checks the seat is vacant, and `takeSeat` in `packages/naive/src/engine/agents/workers.ts` reads the team again and writes it, but with no lock between the read and the write two processes can each take the seat and the later write wins, leaving one worker naming a team that does not seat it. `node packages/naive/src/checks/check-team.ts` reports that afterwards. A lock on the team record is not built.
- A worker past its expiry that no one has swept still holds its team seat until `naive workers expire` ends it. It has no reach and its tokens do not answer in that time, so the seat is held but idle.
- Temporary workers in a staffing plan (not built), timers that fire an expiry on their own (not built), and the sandbox each worker runs in, which `docs/design/models/hosted-worker/` models.

## Step 9: role programs (EE-237, built)

- `packages/naive/src/checks/role-program.ts` defines `RoleProgram` (`id`, `checks`), `RoleCheck` (`id`, `description`, `run(ctx)`, an Effect over `VentureFs` that fails only with the tagged errors in `packages/naive/src/core/effect/errors.ts`) and `RoleFinding` (rule, family protocol or design, severity, message, artifact, kind).
- Every role has the default program derived from its `role.json`: `artifact-types` (artifactKind on each artifact, and `lintArtifact` on each venture artifact record of a kind the role names), `reads` and `lint-suites`.
- A library role adds checks in `role.ts` beside `role.json`. They run after the default checks and may not reuse a default id. The architect's requires every `adr` artifact to be built from a decision record the venture has, and the product and design lead's requires each live or building capability to name goals the venture holds.
- A venture's `role.ts` is never loaded: the venture folder is data agents write and sync copies. `check-roles.ts` fails on one, and holds each library `role.ts` to a valid program for its role.
- `naive role check <role> | --all [--venture <dir>] [--json]` runs the programs, appends every finding to `.naive/lint-findings.jsonl` with lint `role`, and exits 1 on any error.
- The module sits in `packages/naive/src/checks/`, not `engine/agents/`, because it builds on the artifact lint and the engine never imports a check.

## Not built

- In step 11: roles for APQC elements below level 2.
- In step 8: a record type for the research synthesis and one for the venture's own data model, so their gate questions stop being holes; and a temporary worker in a staffing plan, whose expiry would run from the draft rather than the decision.
- The step 1 schema holds their optional fields, which every library role leaves empty except `pcf` and `onet` (step 4) and the `reads` and `artifacts` of the architect and the product and design lead (step 9); Naive's own roles under `agents/` fill them (step 10).
- Vault wikilinks to the archived `roles/ceo` and `roles/cto` remain in a few skills and the venture template's `index.md` and `pillars/product.md`. They pointed at vault paths that were already broken, and are left for the step that writes those rows.
