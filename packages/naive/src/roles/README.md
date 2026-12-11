# roles

Up: [src](../README.md)

## What this is

Two node kinds of the graph: the role, which is the catalog entry, and the digital worker, which is one role deployed as a running agent and recorded in the business.

The role library (EE-229): every role Naive knows, agent or person, as one module. A role is a folder holding `role.json`, a record that [`role.schema.json`](../records/role.schema.json) governs, and a short SKILL.md that tells an agent how to act in the role or how to work with the person who holds it. `kind` says who may hold the role: `agent`, `person` or `either`. An agent or either role carries what delegation needs (its function, the decision classes it may be granted, its default tier, its lint suites, its verifier and its skill); a person role carries what governance needs (`person_kind`, `founder`, `owns_when_solo`). A role with a `portfolio` is a lead. The library replaced the role templates under the venture template and the two role registers, which are archived in [`docs/archive/roles-2026-11/`](../../../../docs/archive/roles-2026-11/README.md).

One role deployed as a running agent is a digital worker, recorded in the venture at `operations/workers/<id>.json` and activated only by a person (EE-235). The library is the catalog; a worker is one deployment from it.

A venture's own roles live at `<venture>/governance/roles/<id>/role.json` and overlay the library by id: a venture role with a library role's id replaces it, and any other id adds a role. Naive's own roles, the ones that build Naive itself, live at [`agents/<id>/`](../../../../agents/README.md) in the same shape and overlay the library for Naive alone (EE-238). A role in either overlay may name a library role in `extends` and leave out every field it inherits but its aliases, so what the two share has one source: Naive's product-manager extends `products-agent`, whose aliases are product-design-lead and product-manager, and Naive's release-manager extends the library's change and release manager, `release-manager` (EE-273), which holds APQC 8.6.3 and 8.6.5 for any business, whether it builds the systems it runs on or buys them.

## Where things are

| Path | Holds |
|---|---|
| `<id>/role.json` | One role: id, name, kind, description and the fields for its kind |
| `<id>/SKILL.md` | How an agent works in the role, or with the person in it |
| `<id>/role.ts` | Optional: more checks of what the role makes, added to its program (EE-237). `architect/role.ts`, `products-agent/role.ts` and `web-and-digital-interface-designer/role.ts` are the three so far |
| `web-and-digital-interface-designer/containers.json`, `layout.ts`, `layout-test.ts` | The layout role's container catalog (record type `container-catalog`) and the pure proof code beside it that its `role.ts` and Naive's site run (EE-280) |
| [`roles.ts`](./roles.ts) | The role library's loader (EE-229). `loadRoles(dir)` reads every `<id>/role.json` here and overlays the venture's own `governance/roles/<id>/role.json` by id, `naiveRoles()` is Naive's own scope, the library overlaid by `agents/<id>/role.json` (EE-238), which no venture reads, `extendRole(role, library)` fills a role that names a library role in `extends` with every field it leaves out but its aliases, `roleFiles(base)` lists a scope's role files for the check, `isPersonRole(role)` says whether a role is held only by a person, and `knownRoles(dir)` is every role id a venture can address: the library's, the venture's, and `<function>-researcher` for the 13 functions, which is in no file (EE-214). [`../../checks/check-ready.ts`](../checks/check-ready.ts) and [`../../checks/check-execution.ts`](../checks/check-execution.ts) read it, so a handoff addressed to a function agent passes |

The roles: `architect`, `builder`, `chief-of-staff`, `domain-lead`, `finance-lead`, `growth-lead`, `marketing-lead`, `people-lead`, `product-lead`, `strategy-lead` and `validation-lead` are agent roles; `counsel` is either; `founder`, `co-founder`, `general-partner`, `limited-partner`, `operator`, `advisor` and `board-member` are person roles.

The function agents (EE-123): every function of the 13 in [`departments.json`](../functions/departments.json) has its agent as a library role, `<function>-agent`, an agent role responsible for its function's APQC category, verified by the lead whose portfolio holds the function, and pointing its `skill` at that function module's `agent.md`. `products-agent` is also the product and design lead, whose ids `product-design-lead` and `product-manager` are its aliases. [`../engine/agents/function-spec.ts`](../engine/agents/function-spec.ts) reads the role record, so a function id the library has no role for is an error rather than a derived agent.

Strategy process group roles (EE-239): `business-intelligence-analyst` (1.1), `management-analyst` (1.2), `project-management-specialist` (1.3), `financial-and-investment-analyst` (1.4), each accountable for one APQC process group and named after its closest O*NET occupation.

Products process group roles (EE-240): `architectural-and-engineering-manager` (2.1), each accountable for one APQC process group and named after its closest O*NET occupation.

Marketing and sales process group roles (EE-241): `market-research-analyst` (3.1), `advertising-and-promotions-manager` (3.3), `sales-manager` (3.4), `sales-representative-of-services` (3.5), each accountable for one APQC process group and named after its closest O*NET occupation.

Supply chain process group roles (EE-242): `supply-chain-manager` (4.1), `purchasing-agent` (4.2), `industrial-production-manager` (4.3), `logistician` (4.4), each accountable for one APQC process group and named after its closest O*NET occupation.

Service delivery process group roles (EE-243): `general-and-operations-manager` (5.1), `operations-research-analyst` (5.2), `administrative-services-manager` (5.3), `business-operations-specialist` (5.4), each accountable for one APQC process group and named after its closest O*NET occupation.

Process group roles for customer-service (EE-244), one accountable for each of 6.1 to 6.5: `customer-service-representative`, `claims-adjuster` and `survey-researcher` are agent roles; `customer-service-management-analyst` and `regulatory-affairs-specialist` are either.

Process group roles for human-capital (EE-245), one accountable for each of 7.3 to 7.8: `training-and-development-specialist` and `human-resources-assistant` are agent roles; `labor-relations-specialist`, `compensation-and-benefits-manager`, `human-resources-specialist` and `internal-public-relations-specialist` are either.

Process group roles for it (EE-246), one accountable for each of 8.1 to 8.7: `computer-systems-analyst`, `information-security-analyst`, `database-architect`, `computer-systems-engineer`, `information-technology-project-manager` and `network-and-computer-systems-administrator` are agent roles; `computer-and-information-systems-manager` is either.

Further it roles (EE-275), so a platform team can seat every role it needs: `site-reliability-engineer` (alias `sre`, an agent role) is accountable for 8.1.5 and 8.3.7 and works to Google's Site Reliability Engineering book, and `data-steward` (either) is accountable for 8.4.2.4 and 8.4.4.1 and works to DAMA-DMBOK's data steward. Neither links an O*NET occupation, because O*NET 31.0 has none that matches; each SKILL.md names the nearest occupations and why they are not this role.

Process group roles for assets (EE-248), one accountable for each of 10.1 to 10.4: `facilities-manager` (10.1), `construction-manager` (10.2), `first-line-supervisor-of-mechanics-installers-and-repairers` (10.3) and `appraiser-of-personal-and-business-property` (10.4). The construction manager and the first-line supervisor are agent roles; the facilities manager and the appraiser are either.

Process group roles for finance (EE-247, roles plan step 11), each accountable for one APQC level 2 process group and named after its O*NET match: `budget-analyst`, `billing-and-posting-clerk`, `accountant`, `financial-analyst`, `payroll-clerk`, `bookkeeping-clerk`, `treasurer`, `auditor`, `tax-preparer`, `controller` and `customs-broker`.

Process group roles for risk and compliance (EE-249, roles plan step 11), each accountable for one APQC level 2 process group and named after its O*NET match: `financial-risk-specialist`, `compliance-manager`, `compliance-officer` and `business-continuity-planner`.

Process group roles for external relationships (EE-250, roles plan step 11), each accountable for one APQC level 2 process group and named after its O*NET match: `fundraising-manager`, `public-relations-manager`, `executive-secretary` and `public-relations-specialist`.

Page layout (EE-280): `web-and-digital-interface-designer`, an agent role in marketing and sales verified by `marketing-lead`, owns the layout of every public page and writes no words. Its SKILL.md states the layout principles, `containers.json` names the container kinds, and `layout.ts` proves a catalog, a page's placement and a container's source.

Process group roles for capabilities (EE-251, roles plan step 11), each accountable for one APQC level 2 process group and named after its O*NET match: `industrial-engineer`, `portfolio-project-management-specialist`, `quality-control-systems-manager` (which makes the `test-plan` document kind, to ISO/IEC/IEEE 29119-3, EE-264), `industrial-organizational-psychologist`, `document-management-specialist`, `statistician`, `data-scientist`, `occupational-health-and-safety-specialist` and `sustainability-specialist`.

## Role programs

Every role has a program (EE-237, [`role-program.ts`](../checks/role-program.ts)): deterministic checks of what the role makes, each an Effect over `VentureFs` that fails only with Naive's tagged errors. The default program comes from `role.json`:

- `artifact-types`: each of its `artifacts` is a record type or a document kind (`artifactKind`), and in a venture each artifact record of a kind the role names, made by it or by no named role, passes the artifact lint (`lintArtifact`) with that rule's family and level.
- `reads`: each record type it reads is in the data model, and in a venture a record of it exists (a warning when none does).
- `lint-suites`: each of its `lint_suites` is a command route, and in a venture each suite runs; its findings warn, or fail when the suite's rule is fail-closed.

A library role may add checks in `role.ts`, a default export `{ id, checks }` whose id is the role's. They run after the default ones and may not reuse a default check's id, so `role.ts` extends the program and never replaces it. `architect/role.ts` requires every `adr` artifact to be built from a decision record the venture has. `products-agent/role.ts` warns on a live or building product capability that names no goal and fails on a goal it names that the venture lacks. `web-and-digital-interface-designer/role.ts` checks its container catalog against the marketing matrix, the sections each kind gathers included (`catalog-holds`) and, in a venture, that every message record sits in a container whose kind takes it (`every-word-in-a-container`) and that no slot is filled twice and a page has one h1, with a warning for an empty required slot or a link that leads nowhere (`containers-filled`).

A role program's own design rules, `reads-present` and the design rules a library `role.ts` reports (`capability-names-goal`, `required-empty`, `leads-nowhere`; `ROLE_DESIGN_RULES` in [`role-program.ts`](../checks/role-program.ts)), are off, warn (the default) or error under `role_lint.rules` in `naive.config.json`, read with the workspace's decided settings over it, so a workspace may tighten one and a venture may not loosen it. The artifact lint's findings keep `artifact_lint.rules` and a lint suite's keep that suite's own rule modes. `check-config.ts` refuses any other rule id and any other level there, through the schema, and a `role.ts` check that reports a design rule `ROLE_DESIGN_RULES` does not list is a protocol error, so a new design rule cannot slip past the setting. `ctx.recordsOf` reads a record type's files at every path the data model gives it, a wildcard in a folder (`operations/workers/*/memory.json`) or a `**` included, never descending into a hidden folder or a nested venture.

Naive loads only the library's `role.ts`, never one in a venture's `governance/roles/<id>/`: the venture folder is data that agents write and sync copies, and importing its code would run it with the CLI's rights outside the gate. A venture role's program is the default one for its `role.json` plus the library's `role.ts` of the same id.

```mermaid
flowchart LR
  RJ["role.json<br/>artifacts, reads, lint_suites"] --> DP["Default program<br/>artifact-types, reads, lint-suites"]
  RT["role.ts in the library<br/>default export { id, checks }"] -- "extends, never replaces" --> P["RoleProgram"]
  DP --> P
  VT["role.ts in a venture"] -. "never loaded" .-> X["check-roles fails"]
  P -- "each check: Effect over VentureFs" --> F["Findings<br/>protocol always error, design warn"]
  AL["lintArtifact, EE-231"] --> DP
  LS["lint suites<br/>command routes"] --> DP
  F -- "lint: role" --> LOG[".naive/lint-findings.jsonl"]
  LOG --> RPT["naive lint report --by role"]
  F -- "any error" --> EXIT["naive role check exits 1"]
```

## Run and test

- `node packages/naive/src/checks/check-roles.ts [venture dir] [--json]` checks the library and, with a venture, its overlay, or with none Naive's own roles under `agents/`: every file validates, its id matches its folder, `verified_by` and each `also_verified_by` name a known role and never the role itself, ids and aliases are unique, a person role grants no agent tier, each library `role.ts` exports a valid program whose id is its role's, and no venture role has a `role.ts`.
- It also checks the links to APQC's framework and O*NET (EE-232): each `pcf[].id` is a hierarchy id in [`pcf.json`](../functions/pcf.json), named once per role; at most one role is accountable for an element, across the library and a venture's overlay; an accountable role is in the element's function or is a lead whose portfolio covers it; and each `onet[].code` is an occupation in [`onet.json`](../functions/onet.json) with the same title.
- `node packages/naive/src/checks/check-roles.ts [venture dir] --complete [--level <n>]` also fails on each element of levels 1 to `--level` (2 by default) under a function the business runs (all 13, or the venture's `venture.json` departments) that no role is responsible or accountable for, and suggests three O*NET occupations for it by word overlap ([`onet-match.ts`](../engine/onet-match.ts)). A suggestion is a lead for a person, never a match.
- `node scripts/pcf-roles.ts` writes [`pcf-roles.json`](../functions/pcf-roles.json), the element side of the links, from every role's `pcf` field; `node scripts/pcf-roles.ts --check` fails when it is stale.
- `naive role check <role> [--venture <dir>] [--json]` and `naive role check --all` run programs (`node packages/naive/src/checks/role-check.ts <role> [<venture dir>] [--json]`), append every finding to `.naive/lint-findings.jsonl` with lint `role`, and exit 1 on any error. With no venture only the checks that need none run and nothing is logged. `node packages/naive/src/checks/role-program-test.ts` tests the programs over an in-memory `VentureFs`.
- `node packages/naive/src/checks/check-roles-test.ts` breaks each rule on a copy of the library, and `node packages/naive/src/engine/generators/pcf-roles-test.ts` tests the element side. `node test.ts` runs them, the stale check included, and `naive check` runs the check on a venture.
- `node packages/naive/src/checks/check-delegation.ts [venture dir]` checks what delegation needs from the roles: a verifier for every role that is not a person's, grantable classes, and leads' portfolios covering the 13 functions once each.

## How it connects

A role names the PCF elements it answers for and the O*NET occupations it matches; the element side is generated from the role side, so the link is held both ways (EE-232).

```mermaid
flowchart LR
  RJ["roles/&lt;id&gt;/role.json<br/>pcf: id and RACI<br/>onet: code, basis, by"] -- "scripts/pcf-roles.ts" --> PR["functions/pcf-roles.json<br/>each element, its roles"]
  PR -. "--check fails when stale" .-> RJ
  RJ -- "pcf ids looked up" --> PCF["functions/pcf.json<br/>APQC PCF 8.0"]
  RJ -- "onet codes looked up" --> ON["functions/onet.json<br/>O*NET 31.0 occupations and DWAs"]
  IM["scripts/import-onet.ts<br/>an O*NET text release"] --> ON
  CR["check-roles.ts --complete"] -- "elements with no responsible<br/>or accountable role" --> GAP["gaps"]
  ON -- "word overlap, onet-match.ts" --> GAP
  GAP -- "suggested occupations,<br/>a person names the role" --> RJ
```

Today the four leads are accountable for the categories in their portfolios, each function role is responsible for its function's category and for the process groups its description plainly covers, and each process group role (step 11 of the roles plan, EE-239 to EE-251) is accountable for its process group and names the O*NET occupation it is named after, with its basis and who matched it. `--complete` reports no gaps at levels 1 and 2.

## The tools a role needs

A role declares the tools it needs beside the skills it uses (EE-311): `tools` in its `role.json`, `required` and `preferred`, each entry naming a capability cluster from [`capability-clusters.json`](../functions/it/capability-clusters.json) or a tool kind from [`visibility-rubric.json`](../functions/it/visibility-rubric.json), with an optional `why`. It names a kind of tool and never a vendor, a host or a secret, which is what the capability cluster catalog is for. `check-roles.ts` holds every entry to those two files and refuses a tool named both required and preferred.

`tools` is written out on one role, `purchasing-agent`, whose function names no clusters. The 13 function agents each have a `role.json` here and leave `tools` out on purpose, as do the four leads: their clusters are their function module's `clusters`, typed once there, and a copy in the role would drift from it. A role that declares none derives them, as decision rights fall back to a function's matrix ([`role-tools.ts`](../engine/role-tools.ts), `toolsOf`): a `<function>-agent` takes its function module's `clusters`, a lead takes every cluster its portfolio's functions rely on, all preferred, because a lead plans and verifies and sends, pays and signs nothing itself, and any other role takes none, so it reaches no tool. Whether a derived cluster is required or preferred is the catalog's own answer: a cluster one of whose gap kinds is the weakest reason is preferred, and one whose gap is law, a rail or a runtime is required.

The declaration is a ceiling, not a grant. What a role actually reaches is its business's permission record (`it/permissions/<role>.json` `tooling.connections`, EE-308), read with `toolingOf` in [`permissions.ts`](../engine/permissions.ts); each id must fill a cluster the role's own tools name, and the door refuses one outside it in every status and for a person too. `naive role check` reports nothing about tools; `check-connections.ts` reports, for each role acting in a business, every required tool nothing it may reach answers.

- Read through [`loadRoles`, `knownRoles` and `isPersonRole`](./roles.ts), the one loader. Every reader goes through it: delegation, team plans, lead plans, the routing rule, element owners, the decision queue, detectors, publication and people checks.
- Records that name a role: decision rights owners, delegation grants, team plans, lead plans (`operations/lead/[id]`), element owners (`operations/element-owners`), handoffs and detectors.

## Not built

- `reads`, `artifacts`, `standards`, `research` and `level` are all filled on 34 library roles, among them the change and release manager (EE-273) and the site reliability engineer (EE-275), and on Naive's own roles under `agents/` (EE-238), written or inherited through `extends`, except that the instruction steward reads nothing. Thirty-six more, the rest of the process group roles (EE-239 to EE-251) and the data steward (EE-275) among them, fill every field but `artifacts`. The architect, the products agent (EE-237) and the web and digital interface designer fill `reads` and `artifacts` and leave `standards`, `research` and `level` empty. Thirty library roles leave all five empty: the twelve function agents other than `products-agent`, the four leads, `builder`, `chief-of-staff`, `domain-lead`, `marketing-lead`, `people-lead`, `validation-lead`, `counsel` and the seven person roles. `check-roles.ts` checks each artifact that is there, the kinds only one role makes (`made_by` in `documents.json`) and each standard.
- A role is deployed as a digital worker (EE-235, `naive workers deploy <role> --sponsor <person>`), and only a person activates one. Deploying Naive's own roles against Naive's records is not built (`agents/README.md`).
- Roles for APQC activities and tasks (levels 4 and 5) are not built: each level 3 process is held responsible by the role accountable for its process group, and no role is linked below it. The person roles link to no PCF element.
- An entry in `tools` names a cluster or a kind and no action, so nothing holds an action to an approval class, and the generated plugin listing is not built.
- Setting a role program's own design rules (`reads-present`, a `role.ts` warning) off, warn or error is not built: they always warn. The artifact lint's design rules follow `artifact_lint.rules`, and a lint suite's findings follow that suite's own rule modes.
- `ctx.recordsOf`, which a `role.ts` uses to read a record type's files, reads only paths whose folder has no wildcard.
