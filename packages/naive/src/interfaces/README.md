# interfaces

Up: [src](../README.md)

## What this is

The ways a person, or an agent, works with a venture: the `naive` and `mentura` CLIs, the MCP server and the local HTTP API, all over one router (EE-030). Also the skills the Claude Code plugin ships, the harness adapters, the agent harness and the operator console.

## Where things are

| Path | Holds |
|---|---|
| [`adapters/`](./adapters) | Harness adapters: Claude Code, Codex, Cursor. An adapter's optional `documents` map names which of that harness's own tools renders each document format the catalog leaves to the harness (EE-218), so [`../functions/documents.json`](../functions/README.md) names no vendor and the adapter does; `claude-code.json` has one and a format with no entry is left to whatever the agent has. An adapter's `artifacts` list is every kind of artifact the harness can produce, with the formats it yields and the skill or tool that makes it (EE-230): Claude Code lists claude-doc, artifact-page, slides, dashboard, pdf, docx, pptx and xlsx, and Codex and Cursor list none. `adapters verify` fails when a format in `documents` has no `artifacts` entry that yields it with the same tool. Each harness gets the code-over-docs rule (EE-225, `packages/naive/src/core/code-over-docs.ts`): Claude Code's `CLAUDE.md` and Cursor's rule state it, and Codex reads it in the venture's AGENTS.md. `adapters verify` checks it. An adapter's optional `hooks` list names Naive's scripts the harness can run on its own events: Claude Code's names the citation hook on `Stop`. |
| [`adapters.ts`](./adapters.ts) | Adapters (Z-4). |
| [`api/`](./api) | The local HTTP API over the router. |
| [`cli/`](./cli) | `naive.ts` and `mentura.ts`, the CLIs. `naive help` lists every command, and each file's header documents them with their flags. What they dispatch is below. |
| [`context-test.ts`](./context-test.ts) | Tests for context (packages/naive/src/router/context.ts), instrumentation (packages/naive/src/core/instrumentation.ts) and agent vitals (packages/naive/src/router/vitals.ts). |
| [`demo/`](./demo) | Demos: the decision harness and a live agent over MCP. |
| [`dev/`](./dev) | `naive dev` setup and its test. |
| [`harness/`](./harness) | The agent harness, its evals and examples, and the citation hook (`citation-hook.ts`, EE-260), which checks an agent's cited answer when it stops (below). Hosted (`NAIVE_RUNTIME=hosted`), `run.mjs` refuses to start, and `site.ts` reads a site and judges it through the host's `site` and `judge` hooks, refusing without a `site` hook. Its first pass proposes wording for `founding-team` only while that question is still open. `site.ts` runs the guardrail screen ([`engine/screen.ts`](../engine/screen.ts), EE-259) on every page it reads, and a quarantined page counts as not read, with the reason in its error. |
| [`mcp/`](./mcp) | The MCP server over the router. It lists a resource for each record route without a dynamic segment (`[id]` or the recipe route's `[...pattern]`). `mentura_agent_brief` tells any MCP client how to act as a function agent or lead, and at which scope level (global, project or local, EE-264), and `mentura_route_task` who takes a task ([`engine/agents`](../engine/agents/README.md)): given `functions` it routes them by code, and given only `task` text it asks the judge to label the task first ([`engine/classify-task.ts`](../engine/classify-task.ts), EE-257), answering with no judge or no consent that the task was not labelled. |
| [`mcp/`](./mcp), skill suggestion | `mentura_agent_brief` takes an optional `task`: the judge then suggests the skills it needs and the brief carries only those, with `skill_suggestion` saying which, or every skill with why (EE-263, [`../engine/agents/skill-suggest.ts`](../engine/agents/skill-suggest.ts)). |
| [`operator-console/`](./operator-console/README.md) | The operator console. |
| [`plugin-mcp.json`](./plugin-mcp.json) | The Claude Code plugin's MCP server entry (EE-084). |
| [`plugin-test.ts`](./plugin-test.ts) | The Claude Code plugin (EE-084). |
| [`skills/`](./skills) | The interface layer's skills: install, create, setup, choosing artifacts, writing documents, run a playbook, research, Naive's one generic research skill for every function's researcher (the autoresearch loop and its rules), and lead, Naive's one generic lead skill, which every lead role points at (EE-215): the lead plan, turning a bet into handoffs, verifying work others did, and what stays a person's. [`skills/writing-documents/SKILL.md`](./skills/writing-documents/SKILL.md) is the instructions for making a document (EE-218): the ladder (a printable reading copy a person approved, then slides or an interactive page, then the live site), the rules for choosing a format, what to do per format, how to present each rung for approval, and a Claude Code section naming Anthropic's `pdf`, `docx`, `pptx` and `xlsx` skills (Apache 2.0) and `artifact-design` for a page. `choosing-artifacts` stays the skill for whether to build an artifact at all and which kind. The plugin ships create, setup and research. |
| [`test.ts`](./test.ts) | Tests for the router and the three interfaces over it (EE-030). |
| [`tests/`](./tests/README.md) | Tests that run a module in `packages/naive/src/engine/` through the router. |

## What the CLIs run

Every command below is dispatched from [`cli/naive.ts`](./cli/naive.ts) or [`cli/mentura.ts`](./cli/mentura.ts) to the module named with it. `mentura` stays as an alias, and any command `naive` does not have itself runs as the same `mentura` command, so `naive <route> <action>`, `naive decide`, `naive decisions` and `naive accept` work inside a venture.

- `naive lint` runs `premises` (the premise-attack linter), `artifacts [<venture dir>]` (the artifact lint, EE-231, `packages/naive/src/checks/artifact-lint.ts`) and `report [--by rule|role|harness] [--since <iso>]` (counts of `.naive/lint-findings.jsonl`, `packages/naive/src/engine/lint-findings.ts`).
- `naive role check <role>` or `naive role check --all` runs role programs (EE-237, `packages/naive/src/checks/role-check.ts`), in the venture it runs inside when there is one.
- `naive new [dir]` runs create-venture's questions and scaffold, and `naive help` lists both sets of commands.
- `mentura withdraw <decision> --by <person> [--duplicate-of <other>]` withdraws an open decision, as a duplicate of another when it asks the same question (EE-185).
- `mentura withdraw <decision> --by <person> --option <id>` is the same command for one of its options, leaving the decision open; nothing is removed either way (EE-211).
- `mentura option add <decision> --input <file.json>` puts one more idea on an open decision, as an agent or, with `--by`, as a person; a person adding a withdrawn id puts that idea back.
- `mentura reopen <decision> --by <person> [--why <text>] [--override]` reopens a decided decision, freely in Discovery and Validation and with `--override` after that or for a one-way door.
- `naive goals [list]`, `naive goals show <id>`, `naive goals history <id>` and `naive goals status <id> <status> --by <person>` run [`goals.ts`](../engine/goals.ts): the goal tree with the goals waiting as held drafts, one goal as it is or as it stood (`--at <iso>`), every version from the provenance log and the blob store, and a person settling a goal (EE-210).
- `naive features [list|report <id>] [--json] [--md]` runs [`feature-report.ts`](../engine/feature-report.ts): the venture's features by product and category, or one feature's report from its records, with a hole for each fact no record holds (EE-228).
- `naive due` runs [`due.ts`](../engine/due.ts): which function workflows are due and why (EE-182).
- `naive loop` runs [`loop.ts`](../engine/loop.ts): the loop that starts due workflows as far as the mode under `loops` in `naive.config.json` allows (EE-183), and a workflow blocked on its prerequisites is reported and never started.
- `naive timebox [list] [--at <iso>] [--json]` runs [`time-box-exit.ts`](../engine/time-box-exit.ts): every campaign and sprint with where it stands (waiting, open, met, ended, closed or cancelled) and each exit criterion met, unmet or unresolved (EE-264). It reads only, and a time box whose criteria are all met covers no workflow from then on; a person closes the record itself through `operations/time-box/<id>`, which is what writes `closed_by`.
- `naive blocked [--json]` runs [`prerequisites.ts`](../engine/prerequisites.ts): each of the venture's function workflows in phase, function and workflow order, met or missing, and what unblocks it first (EE-217).
- `mentura <route> write --override --by <person> --why <text>` is a person's explicit override of that lock, which the provenance line keeps; an agent never may.
- `mentura decisions/<id> read|write --scope workspace` reads and writes the workspace's own decisions, in `decisions/` beside `naive-workspace.json`, through the router; a decided one that sets fields of `naive.config.json` flows down to every venture in the workspace ([`workspace-rules.ts`](../engine/workspace-rules.ts), EE-264).
- `naive prereg show | register <id> --by <person> | result <id> --measure <m>=<value>` runs [`orchestration/pre-registration.ts`](../router/orchestration/pre-registration.ts) through the router (EE-220): the venture's pre-registrations with their thresholds, the dates they are judged by and what does not count as evidence; a person registering one, which fixes its thesis, assumptions, method, measures, thresholds, dates, exclusions and decision rules for good; and one measure's observed value with its pass or fail against the registered threshold, which is arithmetic. The verdict over a test is a person's and is written through the route.
- `naive bets show | register <id> --by <person> | confidence <id> --p <0..1> --by <person> --data-seen <answer> | resolve <id> <happened|did-not-happen|mixed|unresolvable> --by <person> | score` runs [`orchestration/bets.ts`](../router/orchestration/bets.ts) through the router (EE-221): the venture's bets with the fixed sentence rendered beside the founder's own wording; a person registering one, which fixes the claim, what would show it wrong and the premises under it for good; a person's odds with what they had already seen; a person's resolution; and the Brier score of each prior. None of it supplies a line, a date or a probability, and an acting agent is refused.
- `naive phase recycle <earlier phase> --by <person> --why <text> [--items <a,b>]` runs the lifecycle's recycle door ([`lifecycle.ts`](../engine/lifecycle.ts), EE-264): a person moves the venture back to an earlier phase, recorded as a decided decision carrying the phases, the reason and the gate items of the phase it left. It refuses an acting agent, a missing name, a missing reason, a phase that is not earlier and a gate item that phase does not have; `naive phase <next>` refuses an earlier phase and names this command, so no backward move goes unrecorded.
- `naive target [show] [--product <id>] [--json] | propose --part <file.json> [--product <id>] [--by <person>] | accept <part> --by <person> [--product <id>]` runs [`target.ts`](../engine/target.ts) (EE-266): the business target or a product's, with each part's slot, origin and acceptance and the parts proposed on its open decision; propose files a part as a candidate as the acting agent or a person, and accept is a person's, deciding and merging in their name. The baseline and the gap are not built.
- `naive owners` runs [`element-owners.ts`](../engine/element-owners.ts): the accountable owner of each APQC element the venture runs, a person or an agent, and where it came from (EE-187).
- `naive problems [tree|rank] [--json]` runs [`problems.ts`](../engine/problems.ts): the venture's customer problem tree, with each form's narrower cases and the problems that cause it, and the ranking computed from the evidence coded on its interviews, labelled primary, secondary and tertiary, with its basis given as evidence or hypothesis (EE-219); it reads only.
- `naive graph [--venture <dir>] [--function <id>] [--element <id>] [--role <id>] [--json] [--mermaid]` runs [`element-graph.ts`](../engine/element-graph.ts) over the shipped function modules and needs no venture, and `--venture <dir>` narrows it to the functions that business lists in venture.json departments: which APQC elements feed which through the routes their workflows write and read, with the evidence, and the routes read that no workflow writes or written that none reads; `--mermaid` prints the feeds between functions (EE-188). `--role <id>` prints one library role's place in the graph, the elements it is linked to and the roles it depends on through the artifacts it reads, and with `--mermaid` that depends-on graph (EE-234).
- `naive effects [<element>] [--at <iso>] [--json]` runs [`element-effects.ts`](../engine/element-effects.ts) on the venture: each element's state, capability level and why, the harm and caps it takes from the elements that feed it, and for one element what happens downstream if it were absent, weak or strong (EE-190).
- `naive skipped [--function <id>] [--at <iso>] [--json]` runs [`skipped.ts`](../engine/skipped.ts): the work left behind in hierarchical order, with what each item blocks downstream, and `naive skipped handback <item> [--to <role>]` files one open decision asking the owning function agent to recommend do-now, defer or drop (EE-213).
- `naive agent list|brief|run` runs [`agents/run.ts`](../engine/agents/run.ts): run hands a role's prompt to `NAIVE_AGENT_CMD` as that role, or prints it, and `naive agent spawn <function>-agent --task "<text>" [--skills a,b] [--ttl "2 hours"] [--writes a,b]` deploys a temporary digital worker of that agent with reach equal to or narrower than its own and runs it the same way once a person has activated it (EE-235), and `naive workers [list|count|history] [--json]` lists, counts and gives the history of the venture's digital workers, with `deploy`, `activate`, `suspend`, `resume`, `end`, `expire`, `role`, `promotions` and `promote` (`packages/naive/src/engine/agents/workers.ts`).
- `naive staffing [status|draft|apply] [--json]` runs [`staffing.ts`](../engine/staffing.ts): SAD's 0A to 1B gate questions asked of the venture's records, then the staffing plan a lead drafts as one decision once 1B is reached, and a person's apply (EE-236). `mentura` stays as an alias.
- `mentura <route> write --as person --revert` marks a write as restoring the version before (provenance activity `rollback`), which resolves the gate's no call on the reverted write as a miss when the venture keeps the gate detector.
- `naive trace append` and `naive trace show` run [`trace-cli.ts`](../engine/trace-cli.ts) on the venture's trace files (EE-121).
- `naive activities list|propose` run [`activity-proposals.ts`](../engine/activity-proposals.ts): what the activity catalog's scores propose for the venture's functions, filed as open decisions by `propose` (EE-169).
- `naive tools recommend [--goal <id>] [--activity <id>] [--function <id>] [--json] [--propose]` runs [`tool-recommendations.ts`](../engine/tool-recommendations.ts): which of a goal's activities the system cannot see today, the kinds of tool that would record each one, how each kind scores on the visibility rubric, and the blind spots, filed as one open decision per function by `propose` for a person to settle (EE-222).
- `naive signals emit|pull|explain|replay` run the signal library's [`orchestration/signals.ts`](../router/orchestration/signals.ts) on the venture (signal library build item 5).
- `naive recipes init`, `naive recipes plan` and `naive recipes check` run [`recipes/cli.ts`](../engine/recipes/cli.ts): a person's starter recipe, a person's eval plan, and training feedback on it.
- `naive recipes search <pattern>` runs [`orchestration/recipe-search.ts`](../router/orchestration/recipe-search.ts): a knob descent with no model, each step written through the recipe route, so a keep is held for a person.
- `mentura accept recipes/<pattern>` sends a recipe's held tip to its route's `accept`, which runs the holdout check, instead of moving a draft into place.
- `mentura operations/handoff/<id> claim --venture <id>` takes a ready, unclaimed handoff for the acting role once, through the router's [`handoff-claim.ts`](../router/handoff-claim.ts); `claimed_by` is `MENTURA_SESSION`, else the role.
- `mentura index` also returns the decision queue across functions (`queue`, EE-127).
- `naive handoff run <id>` runs a handoff's done-criteria, as a durable workflow when `durable.engine` is set ([`durable-handoff.ts`](../router/orchestration/durable-handoff.ts)) and through `run-handoff.ts` otherwise.
- `naive run <file>` runs a venture program on the venture runtime ([`venture-program.ts`](../engine/venture-program.ts), EE-161).
- `naive sync link <business>`, `naive sync pull`, `naive sync push` and `naive sync status` run [`sync.ts`](../engine/sync.ts) on the venture: the device sign-in, the store's changes merged into the files, this copy's changes sent with their base versions, and where the copy stands with no network (EE-178).
- `naive dev` starts each server before it prints or uses its address, so no other process takes a port between a probe and the listen.
- `naive check` also checks the venture's Effect pin and that it resolves the same version of Effect as Naive ([`effect-pin.ts`](../engine/effect-pin.ts), EE-161).
- `naive activities defaults [--function <id>] [--json]` lists the activities a person performs by default for their kind (EE-179).
- `naive activities briefing [--venture <dir>] [--function <id>] [--json]` prints what each function's APQC process groups need from a person (EE-180), and `mentura operations/activity-briefing run --venture <id>` returns the same as JSON through the router, with one route per function (`operations/activity-briefing/<function>`). Both CLIs call `blockingStdio()` from [`core/stdio.ts`](../core/stdio.ts) first, so output to a pipe is whole before the process exits. The CLI parses a route action's `--input` file once, before the route runs. When the file is not JSON, the command exits 2 with one line naming the file and the parse error. The command writes no provenance line.
- `naive check` also runs `check-citations`, which judges every APQC citation in `departments.json` and `ontology.json` (EE-199).
- `naive check` also runs `check-authorship`, which reads every licence and contributor list a product card or an artifact records against the committed SPDX release and the 14 CRediT roles (EE-264).
- `naive memory propose <meeting>` runs [`meeting-memory.ts`](../engine/meeting-memory.ts): what a closed meeting should be remembered for, filed as open decisions a person decides (EE-263).

## Run and test

- `node packages/naive/src/interfaces/test.ts` tests the router and the three interfaces over it.
- `node packages/naive/src/interfaces/plugin-test.ts` tests the plugin manifest and skills.

## How it connects

- Calls: [`router`](../router/router.ts).

`naive dev` checks each record as it is saved with `validateFile` from [`packages/naive/src/records/validate.ts`](../records/README.md), and `naive info` no longer reports a Python version, because nothing here needs one.

`naive upgrade --framework` moves a git pin (`git+https://...#<sha>`, which create-venture writes from a clone) to the commit of the Naive running it and installs from that clone with `npm install --no-save`, so the update needs no network. The clone is `PACKAGE_ROOT` from [`core/scripts.ts`](../core/scripts.ts), the folder above `dist/` when the CLI runs compiled (EE-159).

`naive migrate --from <project> --venture <dir> [--answer <file>]` is dispatched from `cli/naive.ts` to [`migrate-venture.ts`](../router/orchestration/migrate-venture.ts). Its agent is `NAIVE_AGENT_CMD` (EE-255); with none it prints the prompt and plans nothing, and `--answer` reads the answer a person got from any agent.

Before it proposes the decisions, migrate checks each plan item's sentence-like fields against its source files through the citation check (EE-262): the judge's least support becomes the item's confidence, the agent's is kept as `agent_confidence`, and an item below 0.7 is named in its decision's note. With no judge the agent's confidence stands and the note says so. `naive activities defaults --judge` asks the judge for the kinds of the activities the current venture has not assigned (EE-262, [`packages/naive/src/engine/activity-kinds.ts`](../engine/activity-kinds.ts)).

`naive copy gaps|draft|check|one-shot` (EE-216) is dispatched from `cli/naive.ts` to [`copy.ts`](../functions/marketing-and-sales/marketing/copy.ts): a public page's words are `marketing-message` records a person approves before any design is built.

## Writes from the interfaces

The discovery harness (`harness/run.ts`, `harness/site.ts`) and `cli/naive.ts` write a venture's records through `packages/naive/src/store/record-write.ts`, which checks each against its schema and logs it. What they still write directly (the agent's MCP config, the run trace, generated type files) is listed with its reason in `packages/naive/src/checks/direct-writes.json`.

## naive check

`naive check` runs every checker in [`../checks/`](../checks/README.md) that reads a venture folder, on the venture you are in. A checker of Naive's own files (the data model, the nouns, the docs) is not run here: `node test.ts` runs those. A checker a venture names under `checks.off` in `naive.config.json`, by its path (`packages/naive/src/checks/check-telos.ts`), is skipped and shown as off. One under `checks.warn` is run and reported and does not fail the command. `tests/naive-cli-test.ts` fails when a checker that reads a venture is added to the folder and left out of the command.

`naive check` runs `check-derivation` (EE-264) beside `check-goals`: the one checker that holds the whole spec chain, from the goals through the requirements to the product capabilities, with the bets and the pre-registrations beside it ([`../checks/check-derivation.ts`](../checks/check-derivation.ts)).

`naive runs [verify <run>]` and `naive workflow run <function>/<workflow>` (EE-227) are dispatched from `cli/naive.ts` to [`run-proof.ts`](../engine/run-proof.ts) and [`workflow-run.ts`](../engine/workflow-run.ts): every run's package checked against the provenance log and the blob store, and a workflow run step by step with each step's evidence gathered by its session. `naive check` runs `check-runs`. The lead skill ([`skills/lead/SKILL.md`](./skills/lead/SKILL.md)) verifies run packages, never an agent's say-so.

## The citation hook (EE-260)

[`harness/citation-hook.ts`](./harness/citation-hook.ts) checks an agent's answer that quotes records in the fetch-first form: the sentence, the record's words on lines starting with `> `, and `Source: <route or path>#<field>`. It reads the hook input on stdin, takes `last_assistant_message` or the last assistant message in `transcript_path`, and runs `checkCitations` from [`../engine/citations.ts`](../engine/README.md): code finds each quote in the cited field or marks it fabricated, and only then the judge's citation-check question says whether the field supports the sentence. It prints each claim that is not supported. With no judge, or no `judge.send` with `judge.set_by` in the venture's `naive.config.json`, only the code check runs and it says the support check was not asked. With `--block` a claim that is not supported stops the agent once (exit 2); otherwise it only reports. `harness/citation-hook-test.ts` tests it with a stand-in judge.

A venture installs it in Claude Code's own settings, `.claude/settings.json` in the venture, with the compiled copy the installed package ships:

```json
{ "hooks": { "Stop": [{ "hooks": [{ "type": "command", "command": "node node_modules/naive-framework/dist/packages/naive/src/interfaces/harness/citation-hook.mjs --block" }] }] } }
```

The hook reads the venture from `--venture`, else `NAIVE_VENTURE`, else the directory Claude Code runs in. `adapt` writes nothing for it, because `.claude/settings.json` is the founder's file. Cursor and Codex have no hook on the reply; a check when a reply is written as a record through the router is not built.
