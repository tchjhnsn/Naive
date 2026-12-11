# Naive codebase gap audit (Dec 11, 2026)

Read-only audit of tchjhnsn/Naive at main e96b8877cbe4604187f1bce21bd44233202614dd (the box clone /workspace/naive-ro, fetched about 4:25 AM CT, Dec 11, 2026). Nothing was committed, pushed or opened. Every number below came from running the repo's own checkers or a small script against the files. Each number says how it was measured. The scratch copy used for one generator run is /tmp/naive-audit, which is a throwaway export and not the repo.

## The goal

The 1.1 pilot design (docs/design/APQC_1_1_PILOT_2026-12-11.md) found gaps in Strategy 1.1. This audit asks two things. Does each gap repeat across all 13 functions? And are there other gaps of the same kind?

## Words used here

- **Element**: one entry in APQC's process list. The levels are category (1.0), process group (1.1), process (1.1.1), activity (1.1.1.1) and task (1.1.1.1.1).
- **Hierarchy number**: the dotted number such as 1.1.1. APQC renumbers these between versions.
- **Stable ID**: APQC's five-digit element number, such as 10017. It does not change between versions.
- **Step**: one line of work inside a workflow file (functions/<function>/workflows/*.json).
- **Write reach**: the list of records a function's agent may write. engine/agents/reach.ts builds it with functionWrites().
- **Handoff**: a record (operations/handoff/*) a step writes to give work to another function.
- **Port**: a typed question a step asks the outside world, such as "find pages" or "company profile". Providers answer it.
- **Checker**: a script under packages/naive/src/checks/ that fails when the code breaks a rule.
- **Generator**: a script that builds a file from other files. Its --check mode fails when the built file is out of date.

## Summary

| Rank | Gap | Size (measured) | Recurs beyond 1.1? |
|---|---|---|---|
| 1 | Steps cannot name the tools they use | 0 of 2,737 steps have a tool or port field | Yes, all 13 functions |
| 2 | Links use hierarchy numbers, not stable IDs | 2,490 hand-written links across 7 kinds of file | Yes, all 13 |
| 3 | Activities have no responsible role | 1,345 of 1,352 activities | Yes, all 13 |
| 4 | Checkers stop at levels 2 and 3 | CI checks roles to level 3 only; anatomy, tools and activity ratings stop at level 2 | Yes |
| 5 | Built or not-built status is typed by hand in two places | 261 hand-set states in 87 anatomy files, plus 290 not-built ledger items | Yes |
| 6 | Nothing checks that every read has a writer | 87 of 132 read routes have no workflow step that writes them | Yes |
| 7 | A step's role belongs to a different function | 12 steps in 12.4.4 to 12.4.6 | Only external-relationships |
| 8 | Work outside APQC elements | 37 workflows with no process, 1,179 steps with no activity | Yes |
| 9 | A generator check fails and no test runs it | data-model.json fails record-catalog --check (formatting only) | n/a |
| 10 | Schemas only their catalog entry mentions | 13 of 303 schemas | n/a |

Checked and found clean. These are things the pilot worried about that do not recur:
- **Writes outside reach: none.** check-functions.ts passes (13 function modules), and its rule at checks/check-functions.ts:329 fails any step write outside the function's reach. 439 of the 1,850 declared step writes go through operations/handoff/*.
- **Every process has a workflow.** 363 of 363 level-3 elements are named by a workflow's process field.
- **Every activity has at least one step.** 1,352 of 1,352 level-4 elements are named by a step's activity field. check-pcf-coverage.ts --complete passes, and every activity value is a real element under its workflow's process (0 mismatches).
- **Docs match the code.** check-docs-claims.ts passes 7,672 claims in 413 docs, and design-index --check passes for 139 design docs.
- **Generated files are fresh**, except the one in gap 9. workflow-json --check passes for 400 modules, pcf-roles --check passes for 454 elements, and record-kinds --check passes for 85 blocks.

## Where the gaps cluster

```mermaid
flowchart TB
  PCF["functions/pcf.json<br/>2,017 elements<br/>(has stable IDs)"]
  subgraph KEYED["Gap 2: everything else points at hierarchy numbers"]
    ROLES["roles/*/role.json pcf<br/>475 links"]
    WF["workflows process<br/>363"]
    STEP["steps activity<br/>1,359"]
    ANAT["anatomy/*.json<br/>87 files"]
    SKILL["SKILL.md process_group<br/>74"]
    TOOLS["tools.json tool groups<br/>94"]
    ACTS["activities.json<br/>38"]
  end
  PCF -. "number lookup" .-> KEYED
  subgraph L4["Level 4 and 5: where the gaps pile up"]
    NOROLE["Gap 3: 1,345 activities<br/>with no role"]
    NOTOOL["Gap 1: 0 of 2,737 steps<br/>name a tool"]
    TASKS["215 tasks: no step, no role<br/>(by design, inherit)"]
  end
  STEP --> L4
  subgraph CHECKS["Gap 4: checkers stop early"]
    CR["check-roles in CI: level 3"]
    CEA["check-element-anatomy: levels 1-2"]
    CT["check-tools: level 2"]
  end
  CHECKS -. "never looks at" .-> L4
  subgraph STATUS["Gap 5: status typed by hand"]
    CTRL["anatomy controls<br/>87 built, 174 not-built"]
    LEDGER["docs/debt/not-built<br/>290 items"]
  end
  PROP["platform/graph/propagate.ts<br/>computes status"] -. "should be the only source" .-> STATUS
  READS["Gap 6: 87 read routes<br/>no workflow writer"] --- WF
```

## The gaps, ranked by impact

### 1. Steps cannot name the tools they use

- **What.** The step format has no field for a tool or port. The keys that do appear on steps are id, do, engine, skill, activity, raises, judge, writes, consider, ask, group and requires. Workflows have no tools field either. The only link from work to tools is functions/tools.json, which ties 89 tools to process groups (94 links to level-2 elements).
- **Where.** records/function-workflow.schema.json, engine/workflow-module.ts, functions/*/workflows/*.ts and .json, functions/tools.json.
- **Size.** 0 of 2,737 steps declare a tool (script over all 400 workflow JSON files). A keyword search finds 120 generate or code steps whose instructions mention outside data such as "published", "search", "filing", "regulation" or "job post", spread across 12 functions (it 16, strategy 15, external-relationships 14, human-capital 12, customer-service 11, and the rest under 11). The keyword count is rough. The real number of steps that need outside data is probably higher.
- **Why it matters.** An agent running a step has no declared way to reach the outside world. Nobody can tell which providers a venture must connect, and the checker cannot prove that a step's sources are allowed.
- **Fix.** Add the pilot's ports field to the step contract, then have each function's worker fill it from the step's instruction.
- **Swarm.** The schema and the contract code change once, in one PR, before anyone else starts. After that, one worker per function edits only functions/<function>/workflows/.

### 2. Links use hierarchy numbers, not stable IDs

- **What.** Only pcf.json carries the five-digit stable IDs, plus the process-group list inside tools.json (74 entries). Every other file links to elements by dotted number.
- **Where and size** (script count of hand-written links):
  - roles/*/role.json pcf: 475 (all dotted)
  - workflow process: 363
  - step activity: 1,359
  - functions/*/anatomy/*.json: 87 files, each named by number (1.1.json) and keyed by an element field
  - skills/*/SKILL.md process_group frontmatter: 74
  - functions/tools.json tool process_groups: 94
  - functions/activities.json process_group and process: 38 entries
  - **Total: 2,490**, plus the generated pcf-roles.json (454 elements), which follows the role files.
- **Why it matters.** When APQC publishes a new version and renumbers, every one of these links can quietly point at the wrong element. Nothing would fail, because the old number still exists, just for a different element.
- **Fix.** One script rewrites every link to the stable ID using pcf.json. The checkers then reject dotted numbers in links. Dotted numbers stay only as labels people read.
- **Swarm.** Don't swarm this. It's one script run over all files in one PR, because splitting it would mean two ID formats living side by side. File names such as anatomy/1.1.json can keep the number as a label.

### 3. Activities have no responsible role

- **What.** check-roles.ts --complete --level 4 exits 1 with 1,345 gaps. Every role link stops at level 3, except 4 links at level 4.
- **Where.** roles/*/role.json, functions/pcf-roles.json.
- **Size, per category** (from the checker's own GAP lines): 1.0 strategy 82, 2.0 products 63, 3.0 marketing-and-sales 149, 4.0 supply-chain 121, 5.0 service-delivery 53, 6.0 customer-service 49, 7.0 human-capital 100, 8.0 it 246, 9.0 finance 190, 10.0 assets 64, 11.0 risk-and-compliance 34, 12.0 external-relationships 25, 13.0 capabilities 169. In total that's 1,345 of 1,352 activities. The 215 tasks have no role either, which is expected because the pilot has them inherit their activity's role.
- **Why it matters.** This is the hiring handoff you wanted. When you hire someone, nothing says which activities move from agents to that person.
- **Fix.** The pilot's unit 6: each function's worker adds stable-ID pcf entries to the role files that function owns, using O*NET task matches as evidence.
- **Swarm.** Yes, one worker per function, with one exception. Roles whose function is "all" (founder, advisor and similar) are shared, so one worker owns them. pcf-roles.json is generated, so no worker commits it. It's rebuilt once in the last PR, or each PR rebases and regenerates it.

### 4. Checkers stop at levels 2 and 3

- **What and size.**
  - CI runs check-roles only with --level 3 (test.ts:233). Level 4 fails today (gap 3), and nothing in CI notices.
  - check-element-anatomy.ts checks 87 records, which are exactly the 13 categories plus 74 process groups. No process or activity has an anatomy record (test.ts:291).
  - check-tools.ts maps tools to 74 process groups (level 2) and nothing below.
  - check-activities.ts rates 38 activities in 1 process group (3.1) of 1 function, out of 1,352 activities.
  - check-pcf-coverage.ts does reach level 4, but it only checks that some step names the activity. It doesn't check what the step reads, writes, uses or who does it.
- **Why it matters.** Most of the work sits at level 4, and that's exactly where nothing is checked, so gaps there stay hidden. Gap 3 is a clear example.
- **Fix.** Land the pilot's element checker and gap map, which work at level 4. Then switch CI to --level 4 once gap 3 is closed.
- **Swarm.** No. Checkers are shared files, so freeze them before the swarm (the pilot's units 1 and 2).

### 5. Built or not-built status is typed by hand in two places

- **What.** The pilot's rule is that status is computed (platform/graph/propagate.ts) and never stored. In practice two hand-kept sources exist:
  - Each anatomy file has controls with a typed state: 87 built and 174 not-built across 87 files.
  - docs/debt/not-built holds 290 not-built items under 30 owners (check-not-built.ts passes).
- **Why it matters.** Three sources can disagree. When a feature lands, someone has to remember to flip the text, which is exactly the kind of drift your rules forbid.
- **Fix.** Compute control state from the code or checker each control names, and have the not-built ledger list only what the gap map can't derive.
- **Swarm.** The anatomy files are per function, so the edits can be swarmed. The rule that computes state has to land first, once.

### 6. Nothing checks that every read has a writer

- **What.** Workflows declare what they read, and nothing proves that something writes it.
- **Size.** 87 of the 132 distinct read routes across the 400 workflows (for example foundation/telos, governance/board, marketing/voice and operations/workers) aren't written by any workflow step. This is measured by script, comparing reads against step writes with [id] and * removed. Some of the 87 are surely written by a person, an import or the signal projector. I couldn't tell which, because writers live in records/routes/routes.ts and data-model.json in a shape no checker joins with workflows. That missing join is the gap.
- **Why it matters.** A step can wait forever on a record nothing produces, and the venture graph shows it as blocked without saying why.
- **Fix.** The pilot's checker rule 5 (every read has a writer, a named outside writer, or a handoff).
- **Swarm.** The rule goes in the shared checker first. Then each function fixes its own missing writers.

### 7. A step's role belongs to a different function

- **What.** In 12 external-relationships steps under 12.4.4, 12.4.5 and 12.4.6 (legal matters), the responsible role is counsel, whose function is risk-and-compliance. The step's write reach comes from external-relationships, so the role doing the work and the function allowed to write disagree. Separately, 20 steps sit under processes that have only an accountable role, with no responsible one.
- **Size.** Script check of each step's nearest mapped role against its workflow's function: 12 mismatches, all in external-relationships.
- **Why it matters.** This is the pilot's role-owner-mismatch rule. Either the work belongs to counsel's function or it needs a handoff.
- **Fix.** Decide whether 12.4.4 to 12.4.6 move under risk-and-compliance or name a handoff, then add the pilot's rule 12 as a warning.
- **Swarm.** It's small enough for one PR.

### 8. Work outside APQC elements

- **What.** 37 workflows have no process field: 13 intake workflows plus reviews such as weekly-pipeline-review, quarterly-risk-review, postmortem and run-experiment. Separately, 1,179 steps inside process workflows have no activity, mostly gate, review and record-keeping steps around the activity steps.
- **Why it matters.** This work has no element, so it gets no role, no stable ID and no place in the gap map. When you hire, the recurring reviews wouldn't show up in anyone's job.
- **Fix.** Map recurring reviews to APQC's own management activities where one fits (for example 13.x for performance management). Otherwise mark them as Naive-native in the contract, so the gap map counts them on purpose.
- **Swarm.** Yes, per function. Each worker edits only its own workflows.

### 9. A generator check fails and no test runs it

- **What.** node scripts/record-catalog.ts --check exits 1 with "data-model.json is stale".
- **Size.** I regenerated the file in the throwaway copy and compared it as data: the result was identical, and only the layout differed (a 144-line text diff in the files section). Nothing in test.ts or scripts/quick-check.ts runs this check, which is why it went unnoticed. The file last changed in 81aa307 (#495, Dec 10, 11:46 PM CT).
- **Why it matters.** It's low risk today, but it means a generator check exists that CI never runs. Real drift in data-model.json would slip through the same way.
- **Fix.** Make the check compare data, not layout, or regenerate the file, and add it to test.ts behind path detection.
- **Swarm.** One small PR.

### 10. Schemas only their catalog entry mentions

- **What.** 13 of the 303 schemas under records/ are mentioned by no file except their own entry in data-model.json: market-analysis, decision-queue-order, venture-types, lifecycle-shapes, business-model, systems-catalog, route-aliases, data-room-catalog, swot, profile-attributes, strategic-foundation, value-proposition and values.
- **Size.** Measured by a name search over all tracked files. Whether anything checks records against them through data-model.json at run time is inferred, not proven. Some of these, such as swot, value-proposition and values, are records Strategy work clearly needs.
- **Why it matters.** Either they're dead, or they're records that no workflow or checker uses yet, which is the "document a step needs that no schema defines" gap turned around.
- **Fix.** For each one, name its writer step or delete it.
- **Swarm.** Yes, per owning function.

## Not audited

I didn't do a dead-code sweep of TypeScript modules, because it needs an import graph and wasn't measured. I didn't run the long test suite either.

## Swarm plan in one view

| Unit | Who | Writes | Shared? |
|---|---|---|---|
| A. Stable-ID rewrite (gap 2) | one PR, one script | every file in gap 2 | yes, so not swarmed and done first |
| B. Step contract gets ports; element checker and gap map (gaps 1, 4, 6) | one PR | function-workflow.schema.json, engine/workflow-module.ts, checks/check-functions.ts, engine/element-gaps.ts | yes, frozen before C |
| C. Per-function fill: ports on steps, activity roles, review workflows mapped, anatomy state, schema writers (gaps 1, 3, 5, 8, 10) | 13 workers, one per function | functions/<fn>/**, roles whose function is <fn> | no |
| C0. Cross-function roles (function "all") | one worker | those role files | owned by one worker |
| D. Regenerate pcf-roles.json; switch CI to check-roles --level 4 | last PR | functions/pcf-roles.json, test.ts | yes, done last |
| E. Small fixes (gaps 7, 9) | independent PRs | external-relationships workflows 12.4.x; scripts/record-catalog.ts, test.ts | no overlap with C if 12.4.x is left out of the C worker for external-relationships |

## How this was checked (pstack)

- **Explain the number.** I ruled out two of my own measures. A read-to-writer join through data-model routes matched 0 of 87, because the route names live in records/routes/routes.ts, so I report the 87 only as "no workflow writer". The stale data-model.json turned out to be a layout difference, confirmed by comparing the files as data.
- **Prove it works.** Every count came from running a checker (check-functions, check-roles at levels 3 and 4, check-pcf-coverage, check-pcf, check-element-anatomy, check-tools, check-activities, check-docs-claims, check-not-built, and the --check modes of four generators) or a script over the files. None came from reading docs.
- **Foundational thinking and model the domain.** Gaps 2, 5 and 6 are the same problem in different places: data stored twice or keyed loosely, where it should be derived from one source (pcf.json IDs, computed status, a reads-to-writers join).
- **Boundary discipline.** Gap 1 is a missing boundary. Outside data has no typed entry point on a step.
