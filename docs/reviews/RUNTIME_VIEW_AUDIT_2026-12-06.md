# Runtime view audit of Naive, 2026-12-06

Goal: find which Naive features have an end-to-end walkthrough (an arc42 section 6 runtime view) and which do not, rank the gaps with the flows a person meets first, and name the file where each walkthrough should live.

Read from: tchjhnsn/naive main `4e3f6d6`, tchjhnsn/mentura3 main `5ca1476` (Mentura's platform library and web app; tchjhnsn/mentura is archived), tchjhnsn/naive-plugins `1ec383f`. Criteria: the runtime-view skill proposed in the lab thread (has, needs, alternative).

The first pass is a script, so it can be rerun after the gaps are filled: `node /mnt/project-files/naive-audit/runtime-view-audit.ts <naive> <mentura3>`. Its raw output, one row per item, is `runtime-view-audit-2026-12-06.tsv` beside this file. I graded the ranked list below by reading the code and the docs; the script's grade is a floor.

## The short answer

No feature in Naive has a runtime view that meets the criteria.

- Design docs: 76. None has a section titled Runtime view. Six contain a mermaid sequence diagram, and each covers one call path, not a scenario with where-it-runs, authority, failure and end state. Seven more have a heading such as "Worked example" or "The flow" but no sequence diagram. 39 have only state or flow charts. 23 have no diagram and no walkthrough.
- CLI commands: 72 `naive` commands. None is walked through anywhere. The script's three "inside a sequence diagram" hits (`agent`, `check`, `workflow`) are the plain words in unrelated diagrams. Eight commands (`activity`, `calendar`, `diagnose`, `frame`, `framework`, `inbox`, `read`, `workspace`) are named in no README, SKILL.md or design doc at all.
- AGENTS.md feature bullets: 138. 95 describe behaviour with no walkthrough, 42 are rules, checks or catalogs that need a passing and a failing case instead, and 1 cites a design with a sequence diagram (`naive openapi`).
- Mentura platform library: 9 READMEs plus the web README. None has a walkthrough, though the hosted and sync flows run across both repositories.

## Ranked gaps, worst first

Ranking: how directly a person meets the flow, then whether it crosses machines or repositories (where a reader is most lost), then how much code is behind it.

### 1. Plugin setup (the front door)

- Code: `naive-plugins/plugins/naive/bin/naive-mcp.mjs` (runs `naive mcp` from the npm package on the person's machine, or offers one tool, `naive_new_venture`, in an empty folder), skills `new-venture` and `naive-setup`.
- Docs: the plugin README lists three steps. The spec from the plugin thread (`/mnt/project-files/naive-design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md`) has "2. The workflow end to end" in prose, with no sequence diagram, no failure path and no built or not built per step.
- Grade: needs (known gap, already being worked).
- Live in: that spec's Runtime view section once it lands as `docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md`, with the plugin README linking to it.
- Note: today's plugin runs everything locally from npm. The hosted-first rule means the walkthrough will show steps that are not built.

### 2. Offline sync between a laptop and the hosted store

- Code, client: `packages/naive/src/engine/sync.ts`, `platform/sync-credentials.ts` (`naive sync link|pull|push|status`). Code, host: `mentura3/web/src/server/sync-api.ts`, `device-auth.ts`, `web/src/app/api/naive/device/*`.
- Docs: `OFFLINE_SYNC_2026-11-25.md` has one state diagram (the merge of one field), nothing about the device sign-in, the first pull, a 409 retry or a conflict decision. The AGENTS.md bullet describes it in a paragraph. Mentura's web README names sync in a table row.
- Grade: needs. It crosses two machines and two repositories, and nobody can follow one run without reading both codebases.
- Live in: `docs/design/OFFLINE_SYNC_2026-11-25.md` Runtime view (scenarios: link a copy, first pull, offline edits then push, push refused with 409, same-field conflict filed as a decision). `mentura3/web/README.md` links to it for the host side.

### 3. Hosted agents (a worker running on our cloud)

- Code, Naive: hooks in `packages/naive/src/core/runtime.ts`, worker tokens (`platform/worker-tokens.ts`), `engine/runtime-policy.ts`, `engine/agents/openshell-bridge.ts`, `NAIVE_AGENT_CMD` for laptops. Code, Mentura: `packages/platform/hosted/` (check out, run, commit, retry on conflict).
- What the read found: the host registers only a `judge` hook (`mentura3/packages/platform/integrations/typesafe-judge.ts`). No `agent` hook is registered anywhere, and `hosted/run.ts` registers none. So a hosted agent run refuses with `missingHook` today. A walkthrough would have shown this at once.
- Docs: `AGENT_STACK_2026-12-01.md` has 7 diagrams, all flowcharts and state machines. `HOSTED_WORKING_COPY_2026-11-07.md` has one state diagram. `hosted/README.md` is a file table.
- Grade: needs, and the path is mostly not built on the host.
- Live in: `docs/design/AGENT_STACK_2026-12-01.md` Runtime view (deploy, a person activates, token issued, sandbox created, writes through the API, a refused write, suspend, end). The checkout and commit half goes in `docs/design/HOSTED_WORKING_COPY_2026-11-07.md`, and `mentura3/packages/platform/hosted/README.md` links to both.

### 4. Changing phase (advance, refusal, override, recycle)

- Code: `naive phase <next>`, `naive phase recycle`, `engine/lifecycle.ts`, `engine/phase-gate.ts`, `engine/phase-proof.ts`, gaps from `engine/gap.ts`.
- Docs: `PHASE_GATE_STRENGTH_2026-11-22.md` (a flowchart and a state diagram), ARCHITECTURE View 7 (a flowchart). Nothing walks one advance that is refused for missing proof, then passes, or one recycle with its decision record.
- Grade: needs.
- Live in: `docs/design/PHASE_GATE_STRENGTH_2026-11-22.md` Runtime view, linked from `packages/naive/src/phases/README.md`.

### 5. The loop (due work, ask, auto, time boxes)

- Code: `naive due`, `naive loop plan|tick|watch|mode`, `naive timebox`, `engine/loop.ts`, `engine/due.ts`.
- Docs: `HOOKS_AND_LOOPS_2026-11-26.md` has 9 diagrams, the closest thing in the repository to a walkthrough, but they are flowcharts and one state diagram. None states where it runs, what carries between ticks, the failure path or what ends a `watch`.
- Grade: needs (partial material to build on).
- Live in: `docs/design/HOOKS_AND_LOOPS_2026-11-26.md` Runtime view (an `ask` tick that files a decision and a person starts it, an `auto` tick that runs a workflow, a failed run asked about before it restarts, a watch across a restart, which is not built).

### 6. Starting a business without the plugin

- Code: `naive new` (create-venture), `naive setup`, `engine/init-venture.ts`, default departments (EE-270).
- Docs: `packages/create-venture/README.md` and the AGENTS.md bullets. No first-run walkthrough.
- Grade: needs. Live in: `packages/create-venture/README.md`, a short Runtime view, or folded into item 1 as the "no plugin" scenario.

### 7. A decision, from proposal to merge

- Code: `engine/decisions.ts`, `engine/decision-candidates.ts`, `mentura decide|merge|withdraw|reopen`, `mentura option add`.
- Docs: `engine/README.md` sections "Candidates and fluid decisions" and "The decision queue", prose only. No design doc.
- Grade: needs. Nearly every other flow ends in a decision a person settles, so this one is shared by all of them.
- Live in: `packages/naive/src/engine/README.md`, a Runtime view under the decisions sections.

### 8. Running a workflow and proving it

- Code: `naive workflow run`, `naive runs`, `naive runs verify`, `engine/workflow-run.ts`, `engine/run-proof.ts`, `engine/step-judge.ts`.
- Docs: `PROVING_WORK_2026-11-27.md` (a flowchart), ARCHITECTURE View 6 (a flowchart).
- Grade: needs. Live in: `docs/design/PROVING_WORK_2026-11-27.md` Runtime view (a run with a judge step and a generate step, a step left unproven, a run killed and resumed).

### 9. Deploying and staffing digital workers

- Code: `naive workers deploy|activate|suspend|end|token`, `naive staffing draft|apply`, `naive agent spawn`.
- Docs: `ROLES_AS_AGENTS_2026-11-28.md` (4 state and flow diagrams).
- Grade: needs. Live in: `docs/design/ROLES_AS_AGENTS_2026-11-28.md` Runtime view (staffing at 1B through to active workers; an agent's spawn held until a person activates it).

### 10. Words to a public page (copy, render, publish)

- Code: `naive copy gaps|draft|check|one-shot`, `naive render`, `naive publish check`, `publish-build.ts`.
- Docs: `DOCUMENTS_2026-11-26.md`, `BUSINESS_DOCUMENTS_2026-12-01.md` (flowcharts), `functions/marketing-and-sales/README.md`.
- Grade: needs. Live in: `packages/naive/src/functions/marketing-and-sales/README.md` Runtime view for copy to publish; `docs/design/BUSINESS_DOCUMENTS_2026-12-01.md` for rendering and the Obsidian read-back.

### 11. Connecting a harness (MCP, HTTP API, sandbox settings)

- Code: `naive mcp`, `naive api`, `POST /mcp`, `naive sandbox claude-code|codex|openshell`.
- Docs: `interfaces/README.md`, prose and tables.
- Grade: needs. Live in: `packages/naive/src/interfaces/README.md` Runtime view (Claude Code connects over stdio; a worker calls `POST /mcp` with a token; a write to a record file is denied by the sandbox settings).

### 12. Capturing an idea and turning it into a business

- Code: `naive capture`, `naive capture resolve`, idea profile.
- Docs: `IDEA_GENERATOR_2026-11-30.md` has "building an idea step by step", which is the plan, not a run. Slot engine not built.
- Grade: needs. Live in: `docs/design/IDEA_GENERATOR_2026-11-30.md` Runtime view.

### 13. Target, baseline and gap

- Code: `naive target show|propose|accept|gap|recommend`, second door workflow.
- Docs: `MAKERS_TARGET_BASELINE_GAP_2026-11-29.md` (2 flowcharts).
- Grade: needs. Live in: that doc's Runtime view (second door: maker states intent, parts proposed and accepted, gap blocks the phase, person changes the target).

### 14. Signals pulled into records

- Code: `naive signals emit|pull|explain|replay`, `engine/signals.ts`, `router/orchestration/signals.ts`.
- Docs: the signal library design lives in the archived everything-ecosystem repository; Naive has `engine/signals/README.md` only.
- Grade: needs. Live in: `packages/naive/src/engine/signals/README.md` Runtime view.

### 15. Pre-registration and bets

- Code: `naive prereg draft|register|result`, `naive bets register|confidence|resolve|score`, `strategy/run-experiment`.
- Docs: `PRE_REGISTRATION_2026-11-26.md`, `BETS_2026-11-26.md` (flowcharts).
- Grade: needs. Live in: `docs/design/PRE_REGISTRATION_2026-11-26.md` Runtime view covering one experiment from draft to verdict, which also walks the bet it tests.

### 16. Upgrading, porting and migrating a business

- Code: `naive upgrade`, `naive port`, `naive migrate`.
- Docs: `docs/upgrades/*.md` (per version), AGENTS.md bullets.
- Grade: needs. Live in: `packages/naive/src/engine/README.md`, or the upgrade guide template.

### 17 onward. System flows with no person in the scenario

These need a runtime view too, but a person meets them only through the flows above. In order:

| Flow | Commands and code | Best existing material | Live in |
|---|---|---|---|
| The write path (route, locks, gate, provenance, blob) | `router/router.ts` | ARCHITECTURE View 3 (flowchart) | `packages/naive/src/router/README.md` |
| The judge seam | `engine/caching.ts`, question files | ARCHITECTURE View 4 (sequence diagram, closest to "has") | add failure and where-it-runs to View 4 |
| Raw triage | `engine/triage.ts` | `RAW_TRIAGE_2026-11-09.md` "Waking a run" | that doc |
| Recipes and autoresearch | `naive recipes`, `recipes/<pattern>` route | none in Naive | `packages/naive/src/engine/recipes/README.md` |
| Observed company import | `naive library import` | `OBSERVED_VENTURES_2026-11-26.md` 6.1 (sequence diagram) | that doc, add failure and end state |
| Venture graph machine and timeline | `platform/graph/` | `VENTURE_GRAPH_2026-12-03.md` (state charts) | that doc |
| Element effects and propagation | `naive effects`, `naive graph` | `ELEMENT_ANATOMY_2026-12-04.md` | that doc |
| Validation study and beta gate | `naive beta`, `naive bugs` | none | `packages/naive/src/interfaces/README.md` |
| Seams and detection ledger | `router/orchestration/seams.ts` | `SIGNAL_DETECTION_2026-11-07.md` | that doc |

## Items that need an alternative, not a runtime view

42 AGENTS.md bullets are rules, checkers, catalogs or pure functions: `check-pcf`, `check-naics`, `check-tools`, `check-activities`, `check-experiments`, the language and visibility rubrics, `detection.ts`, the field path grammar, record types and the rest (full list in the TSV). Per the skill, each needs one passing and one failing case, or one filled-in worked example. Each has a `*-test.ts` beside it that breaks the rule on a copy, so the cases exist as tests. None is written out in a README for a reader. That is a lower priority than any flow above.

Design docs that are research, comparisons or inventories and describe no run, so they need no runtime view: AGENT_RUNTIME, AGENT_SPAWN_COALITION_RESEARCH, BLACKBOARD_STORAGE_COST, BUILD_OR_INTEGRATE, IMPACT_TIERS_BRIEF, LAYER_INVENTORY, MEASURED_EVIDENCE, NAIVE_NEXTJS_TRANSLATION, NOUNS_VERBS_VS_PALANTIR, PALANTIR_ONTOLOGY, PCF_COVERAGE, PRECOG_DEFINITION, README_DOCS_CONVENTIONS, RESEARCH_PRIORITIES, RL_METHOD_ROUTER_RESEARCH, STANDARDS_CATALOG, SYMBOLIC_SYSTEM_ONTOLOGY, TERM_GRADE_NAMES_PREMISE, TYPESAFE_JEV_VS_LLM, UPPER_ONTOLOGY, VENTURE_ORG_ONTOLOGY, WORKTREES_BRANCHES_RESEARCH. A check would need a way to mark these.

## The code check, for discussion before anything is built

The idea: `check-docs-claims.ts` fails a design doc with no `Runtime view` section, and fails one that names a CLI command or route no scenario uses. Three things to settle first:

1. Today it would fail 54 of 76 design docs. It needs either a dated cut-off (only docs created after the rule) or a frontmatter field such as `kind: research` for the 22 above.
2. "A command no scenario uses" is checkable from the mermaid blocks, as the audit script already does, but matching words like `check` and `agent` gives false hits. It should match `naive <command>` only.
3. Cross-repository flows (sync, hosted) would put the runtime view in Naive and a link in mentura3. The check in Naive cannot see mentura3, so the link would be on trust.

## Where the docs and the code disagree

- `mentura/AGENTS.md` says the platform library moved to `tchjhnsn/reflect`. It is in `tchjhnsn/mentura3`, which has the same commit as the `reflect` checkout here; the project memory says reflect was renamed mentura3.
- AGENTS.md says hosted agents run through the `agent` host hook. Naive defines the hook, but Mentura's host registers only `judge`, so no hosted agent path exists yet.
- The naive-plugins README says "Start a new venture", while the UI rule says business, not venture.
- Eight CLI commands (listed above) appear in `naive.ts` and in no doc.
