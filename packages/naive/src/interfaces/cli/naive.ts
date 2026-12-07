#!/usr/bin/env node
// The framework CLI (EE-072), the way `next` is Next.js's: run it inside a venture and it finds the
// venture.json in the current directory or its parents. mentura stays for platform commands and as an
// alias, so `mentura typegen` and `mentura upgrade` run these same commands.
//
//   naive new [dir] [--yes] [--type <type>] [...]    start a venture: create-venture's questions and scaffold (EE-082)
//   naive agent [list] | brief <role> | run <role> "<task>" | spawn <function>-agent --task "<text>"
//                                                   Naive's agents from the terminal: run uses NAIVE_AGENT_CMD (such as claude -p), else prints
//                                                   the prompt, and spawn deploys a temporary worker of that agent, run once a person activates it (EE-213, EE-235)
//   naive <route> <action> | decide | decisions | accept | ...
//                                                   every record command of mentura runs here too: see naive help
//   naive dev [--port 4331]                         the setup page at /setup and the board, live: edit a record and it updates; each saved
//                                                   record is checked against its schema as you go (I-17, I-24)
//   naive build                                     check every package and write a release (I-17)
//   naive start                                     serve the latest release read-only (I-17)
//   naive check                                     run every check that reads a venture, less the ones its config turns off (I-9)
//   naive info                                      versions, the venture, and which agents are connected (I-6)
//   naive api [--port 4330]                         serve the router over HTTP on 127.0.0.1, with the beta gate
//   naive mcp                                       serve the venture to an agent over MCP (stdio)
//   naive types                                     the venture types, each with its roles, packages and first decisions (EE-082)
//   naive setup [state|artifact|answer|point|confirm]  set the venture up: the state, an artifact of it, and
//                                                   confirming the answers the model relayed (EE-083)
//   naive frame "<the founder's words>"             match the words to a frame in the decision library, judge its
//                                                   premises against the venture and propose its decisions, open
//   naive roadmap [list | install <id>]             a decision roadmap: propose each step's frame decisions, open, in order
//   naive library import <dir>... --to <dir> | index | companies | search "<words>" | room <id> | doc <id> <doc> | people
//                                                   the reference library: observed companies from public filings, one queryable index
//   naive typegen                                   write .naive/types/ from the route table and the MCP tools
//                                                   and, in a venture, the record and recipe types its recipes import
//   naive upgrade [<venture dir>] [--framework]     move a venture onto the next Naive layout; --framework first
//   naive upgrade --layout src [--check]          move a venture onto the src layout: src/<function>/<package>/ (EE-118 step 8)
//   naive upgrade --layout structured [--check]   move a flat venture onto the structured layout: k-base/, meta/ (EE-086)
//   naive upgrade --layout hidden [--check]       move a venture onto the hidden layout: the whole store under .naive/,
//                                                 and the rules its agents read: AGENTS.md, .claude/ and .cursor/rules/
//                                                   updates the installed framework with the venture's package manager (I-29)
//   naive phase [<next phase>] [--meet <criterion> --evidence <text>] [--reason] [--override <why>]
//                                                   the venture development lifecycle: where the venture is, its gate's exit
//                                                   criteria, and moving to the next phase once a person has met them
//   naive phase recycle <earlier phase> --by <person> --why <text> [--items <a,b>]
//                                                   the gate's recycle outcome (EE-264): a person moves the venture back to an
//                                                   earlier phase, recorded as a decided decision with its reason
//   naive publish build <channel> | naive publish <channel> --by <person> [--as <role>] [--door] [--exposure] | naive publish rollback <channel> | naive publish status
//                                                   compile public MDX into an artifact, then publish it through the one-way/two-way door gate
//   naive port <folder> --venture <dir> [--to <path>]  plan moving a folder into the venture as it is (codebase/<name>)
//   naive port --venture <dir> --apply --confirm port
//                                                   carry out that plan (EE-076)
//   naive migrate --from <project> --venture <dir> [--answer <file>]  an agent (NAIVE_AGENT_CMD) rewrites the project as Naive records, as a plan and decisions
//   naive migrate --venture <dir> --apply           write what a person decided (EE-076)
//   naive publish check <paths>... [--json]         the publish lint: copy distance, leaks, brand, claims, marks,
//                                                   personal data, secrets; rules off|warn|error in naive.config.json
//   naive publish check --report                    the rules most often waived and leaks found after publish
//   naive capture "<text>"                          keep the text in the workspace's raw/, and file each chunk in the
//                                                   venture it fits, or in the workspace inbox when unsure
//   naive capture resolve <idea> --venture <dir> --by <person> [--override --why <text>]
//                                                   mark the moment an idea became that business (EE-271), a person's
//   naive idea <show|next|read|listen|set|confirm|clear> <idea> [<slot>]
//                                                   the slots of an idea's profile, which only its person confirms (EE-279)
//   naive inbox [list | assign <chunk> <venture>]   the chunks waiting for the founder, and choosing their venture
//   naive read <venture> <path>                     read another venture's published artifact, if the workspace allows
//   naive framework list | new <id> | check [<id>] | publish <id> --dry-run
//                                                   the founder's own frameworks and playbooks in the workspace's frameworks/,
//                                                   beside the built-in ones; publishing only packs a bundle for now
//   naive diagnose [--since <iso>] [--dir <transcripts>] [--all]  find frameworks, playbooks, ideas and decisions in the founder's own
//                                                   words in agent transcripts (redacted first) and draft them as a raw source;
//                                                   --if-due runs it only past naive.config.json diagnose.threshold
//   naive activity [--from <date>] [--to <date>] [--write]  time spent in each venture per day from transcript timestamps:
//                                                   sessions, active minutes, messages, tokens in; --write keeps
//                                                   operations/activity/<date>.json and the streak (internal)
//   naive activities [list|propose] [--venture <dir>] [--json]
//                                                   what the activity catalog's scores propose for the venture's functions;
//                                                   propose files each as an open decision for a person (EE-169). Not
//                                                   `naive activity`, which is time spent
//   naive activities defaults [--function <id>] [--json]
//                                                   the activities a person performs by default for their kind: a
//                                                   decision, a value, a commitment or a relationship (EE-179)
//   naive activities briefing [--venture <dir>] [--function <id>] [--json]
//                                                   what each function's APQC process groups need from a person: the
//                                                   activities a person performs or approves, and how many are the
//                                                   agent's (EE-180)
//   naive goals [list] [--json]                     the goal tree: each goal under the goal it serves, its status,
//                                                   measures and owner, with the goals waiting as drafts (EE-210)
//   naive goals show <id> [--at <iso>] [--json]     one goal, as it is now or as it stood at a transaction time
//   naive goals history <id> [--json]               every version of it, from the provenance log and the blob store
//   naive goals status <id> <status> --by <person> [--note <text>] [--measure <id>=<value>] [--superseded-by <id>]
//                                                   a person moves a goal on: proposed, active, met, missed, dropped
//                                                   or superseded. Only a person settles a goal
//   naive due [--at <iso>] [--function <id>] [--json]  which function workflows are due now and why, from each workflow's
//                                                   trigger, the run log and the provenance log (EE-182)
//   naive due record <function>/<workflow> [--outcome done|failed|skipped] [--by <who>]
//                                                   record that a workflow ran
//   naive runs [--workflow <id>] [--json]          every run with its state and whether it verifies, and naive runs
//                                                   verify <run> checks one and naive runs chain prints the log's chain
//   naive runs show <run> [--json]                  one run laid out: the workflow-run kind's chart as mermaid with the
//                                                   run's state marked, each step with its result, engine, why and
//                                                   evidence, and the run's children (EE-227)
//   naive skipped [--function <id>] [--at <iso>] [--json]
//                                                   the work left behind, in hierarchical order: occurrences a person
//                                                   skipped and the steps a reporting run left out, each with what it
//                                                   blocks downstream (EE-213)
//   naive skipped handback <item> [--to <role>]     hand one item to the owning function agent as an open decision:
//                                                   it recommends do-now, defer or drop, and a person decides
//   naive memory propose (<meeting> | --transcript <path>) [--send] [--json]
//                                                   what a closed meeting should be remembered for (EE-263): the judge
//                                                   reads each minute for a lasting fact, a decision made and a
//                                                   commitment, and each is filed as an open decision a person decides
//   naive memory search "<query>" [--worker <id>] [--meeting <id>] [--json]
//                                                   the memory the business holds: every worker's own entries (EE-277)
//                                                   and every closed meeting's takeaways (EE-263), matched on plain
//                                                   terms and ranked, each hit citing its record and entry. A person
//                                                   sees all of it; an agent sees only its own, as its brief does
//   naive problems [tree|rank] [--json]             the customer problem tree: each problem a narrower case (parent)
//                                                   or a cause (cause_of) of another, the one target and each
//                                                   profile's core problem; rank orders them by what the interviews
//                                                   counted, labelled primary, secondary and tertiary (EE-219)
//   naive features [list|report <id>] [--json] [--md]
//                                                   feature reports from the venture's records (EE-228): list is the
//                                                   portfolio by product and category; report is one capability's
//                                                   place, status history, goals, RICE, bugs, feedback, adoption and
//                                                   proof, with a hole for each fact no record holds
//   naive position [--json]                         where the business is: its phase, the subphases running inside
//                                                   it (several while a parallel group is open), each checkpoint met
//                                                   or unmet with what it still needs and what would produce it,
//                                                   what each next checkpoint unlocks, and the capabilities open so
//                                                   far. Worked out from the records on each call, stored nowhere
//   naive need-now [--json]                         what the venture needs now, soon, or should hold back (EE-028),
//                                                   with the records the next unmet checkpoint needs first, each
//                                                   with the workflow that would produce it and what it unlocks
//   naive capabilities [--json]                     what the business may do: each capability a checkpoint unlocks,
//                                                   open or locked, what a locked one still needs and the routes and
//                                                   workflows it holds. The router refuses the doing of a locked one
//   naive blocked [--json]                          every workflow of the venture's functions, in hierarchical order,
//                                                   met or blocked, and what unblocks it first (EE-217)
//   naive bets [show [<id>]] [--json]               the venture's bets: each claim, the fixed form of it, what would
//                                                   show it wrong, the bets it rests on, the evidence for and
//                                                   against, the odds a person put on it and the outcome (EE-221)
//   naive bets register <id> --by <person>          a person fixes the claim: from then on its kind, statement,
//                                                   claim, rule, premises and falsified_by never change
//   naive bets confidence <id> --p <0..1> --by <person> --data-seen <answer> [--why <text>]
//                                                   a person puts odds on it, saying how much of the evidence they
//                                                   had seen. The first entry is the prior, and it is what is scored
//   naive bets resolve <id> <happened|did-not-happen|mixed|unresolvable> --by <person> [--observed <value>]
//                                                   a person records what happened, once. Only a person resolves
//   naive bets score [--json]                       the Brier score of each resolved bet and the mean, with the ones
//                                                   the venture worked to make true reported apart
//   naive target [show] [--product <id>] [--json]  the target architecture (EE-266): the business target, or one
//                                                   product's, with each part's slot, origin and acceptance, and the
//                                                   parts proposed on its open decision
//   naive target propose --part <file.json> [--product <id>] [--by <person>]
//                                                   files a part as a candidate on the target's open decision, as the
//                                                   acting agent or a person; a rerun of the same part adds nothing
//   naive target accept <part> --by <person> [--product <id>]
//                                                   a person accepts a part: the decision is decided and merged in
//                                                   their name. Only a person accepts a part
//   naive target gap [--product <id>] [--json] [--propose]
//                                                   each accepted part met, open (differs) or open (unknown) against
//                                                   its baseline read from cited evidence, and whether it blocks the
//                                                   phase gate; --propose files one gap decision per blocking gap
//   naive target patterns [<catalog> | <catalog>/<block>] [--json]
//                                                   the pattern library (EE-268): every catalog and block, one catalog,
//                                                   or one block with the blocks that require it; needs no venture
//   naive target recommend [--json] [--propose]    building blocks for each empty slot of the business target that
//                                                   fit its accepted original parts: code short-lists, the judge
//                                                   ranks; --propose files one open decision per slot,
//                                                   target-borrow-<slot>. Nothing is adopted until a person does
//   naive prereg [show [<id>]] [--json]             the venture's pre-registrations: the thesis, the measures with the
//                                                   thresholds and dates they are judged by, what does not count as
//                                                   evidence, and what it said it would do on a pass and a fail (EE-220)
//   naive prereg draft <id> --experiment <catalog id>
//                                                   the plan one experiment of the catalog is a template for: its
//                                                   words, and every measure with no line and no date, because the
//                                                   catalog ships examples and the line is the venture's own
//   naive prereg register <id> --by <person>        a person fixes the plan: from then on its thesis, assumptions,
//                                                   method, measures, thresholds, dates, exclusions and decision rules
//                                                   never change, and a change is a deviation or a new version
//   naive prereg result <id> --measure <m>=<value> [--evidence <ref>] [--by <person>]
//                                                   what was observed for one measure, with its pass or fail against
//                                                   the registered threshold; the verdict over the test is a person's
//   naive staffing [status|draft|apply] [--json]   the specification gates, SAD's 0A to 1B asked of the venture's records,
//                                                   then the staffing plan: draft files one decision a lead drafts with
//                                                   proposed workers, refused while a gate is missing, and apply --by
//                                                   <person> activates the chosen ones once a person decides (EE-236)
//   naive owners [--function <id>] [--level <n>] [--json]
//                                                   the accountable owner of each APQC element the venture runs, a
//                                                   person or an agent, and where it came from (EE-187)
//   naive workers [list|count|history [<id>]] [--json]
//                                                   the venture's digital workers: the live ones, how many are active by
//                                                   role, function and mode, and every change from provenance (EE-235)
//   naive workers deploy <role> --sponsor <person> [--mode temporary|durable] [--task "<text>"] [--team <id>] | activate <id> --by <person>
//                                                   deploy a role as a worker, proposed until a person activates it;
//                                                   suspend, resume, end and expire move it on; role and promotions
//                                                   write a lead's temporary roles and propose them as durable
//   naive workers sandbox <id> [--json] | sandbox sync --api <host:port> [--model <host:port>] [--dry-run] [--json]
//                                                   the worker's sandbox and generation, and one pass over the
//                                                   pending create, stop and delete actions
//   naive workers sandbox proposals [--api <host:port>] [--json]
//                                                   one decision per pending network rule, then the ones a person decided
//   naive tools recommend [--goal <id>] [--activity <id>] [--function <id>] [--json] [--propose]
//                                                   which activities a goal needs to be visible, the tool kinds that
//                                                   cover each, how they score on visibility and ownership, and the
//                                                   blind spots; --propose files one open decision per function for a
//                                                   person (EE-222)
//   naive obsidian [<venture dir>] --out <folder in a vault> [--json]
//   naive obsidian [<venture dir>] --read --from <the mirror's folder> [--dry-run] [--json]
//                                                   the business as Obsidian notes, one per record, with a Bases
//                                                   table per record type and per saved view; derived, read-only
//   naive export retrieval [<venture dir>] --out <folder> [--format jsonl|md] [--json]
//                                                   each syncable record as one cited document under --out, outside
//                                                   the venture; a rerun writes the same bytes
//   naive languages [criteria | score <file.json>] [--json]
//   naive openapi
//                                                   the language rubric's criteria, or a ranking of a system's
//                                                   candidates on it; a person decides (EE-189)
//   naive graph [--venture <dir>] [--function <id> | --element <id> | --role <id>] [--json] [--mermaid]
//                                                   the element graph: which APQC elements feed which through the
//                                                   routes the function workflows write and read, and the routes
//                                                   read that no workflow writes or written that none reads (EE-188);
//                                                   --role gives a role's derived depends-on both ways, its elements
//                                                   by RACI part and its artifacts (EE-234)
//   naive anatomy show <element> [--json]           one element's framework cells, the neighbours along each part's
//                                                   edges, graded by the profile (EE-302)
//   naive anatomy rollup <function> [--json]       one function's framework cells rolled up to its category (EE-302)
//   naive anatomy count [--json]                    business cells counted with enumerate's selectors (EE-302)
//   naive anatomy gaps [--json]                     business cells that are not verified and not not-applicable
//   naive effects [<element>] [--at <iso>] [--json]  each element's state, capability level (ISO/IEC 33020, capped at
//                                                   3) and the harm and caps it takes from what feeds it; for one
//                                                   element, what happens downstream if it were absent, weak or
//                                                   strong (EE-190)
//   naive loop [plan] [--at <iso>] [--json]         what the loop would do with each due workflow under the venture's
//                                                   loop modes; writes nothing (EE-183)
//   naive loop tick [--max <n>] [--json]            ask, skip and start once: an ask files a decision, a start runs the
//                                                   workflow as its function agent through NAIVE_AGENT_CMD
//   naive loop watch [--every <duration>] [--max <n>]
//                                                   tick now and again every 15 minutes, or every <duration>
//   naive loop mode [<manual|ask|auto> [--function <id> | --workflow <function>/<workflow>] --by <person>]
//                                                   show each workflow's mode, or set one as a person
//   naive sandbox <claude-code|codex> [--worker <id>] [--element <id>] [--json]
//                                                   print the harness settings that deny direct writes to records and
//                                                   allow the naive MCP server; --element limits the places to that
//                                                   element's routes (EE-302); writes nothing
//   naive sandbox claude-code --install [--worker <id> | --element <id>] [--json]
//                                                   install those settings in the business folder, keeping a file
//                                                   a person changed (packages/naive/src/interfaces/rules.ts)
//   naive sandbox openshell --worker <id> --api <host:port> [--mcp <host:port>] [--boundary] [--json]
//                                                   print the OpenShell sandbox policy for an active worker, or the
//                                                   role's boundary with --boundary; writes nothing
//   naive watch [--once] [--list] [--every <duration>] [--json]
//                                                   find records changed outside the router and file a decision for
//                                                   each: adopt the change or restore the last recorded version.
//                                                   On the hidden layout it reads the business folder's pages back
//                                                   first, so a person's edit is a write in their name
//   naive timebox [list] [--at <iso>] [--json]      every campaign and sprint with where it stands (waiting, open,
//                                                   met, ended, closed or cancelled) and each exit criterion met,
//                                                   unmet or unresolved (EE-264). One whose criteria are all met
//                                                   covers no workflow, and a person closes the record
//   naive workspace init [<dir>] [--name <name>] (--venture <name> | --port <folder> | --migrate <project>)
//                                                   a workspace with its clock, its calendar and its first venture
//   naive workspace rename <name>                   rename the workspace this runs in (logged in its meta/provenance.jsonl)
//   naive calendar [list [--from <date>] [--to <date>] | add --title <t> --start <local time> | export --ics <file>]
//                                                   the workspace calendar: stored events and those derived from dated records
//   naive beta status|feedback <capability>|unlock  the plugin beta: which capabilities are open, the checkpoint feedback
//                                                   that unlocks the next, and unlocking it (beta.enabled in naive.config.json)
//   naive bugs [--all]                              open P0 and P1 bugs; stable means none
//   naive handoff run <id> [--runner <id>]           a handoff's done-criteria, durable when naive.config.json sets durable.engine (EE-161)
//   naive run <file> [--json]                       a venture program on the venture runtime: an Effect or a function (EE-161)
//   naive trace append [--session <id>]             span lines on stdin, chained into traces/<session>.jsonl (EE-121)
//   naive trace show [<session>] [--json]           the venture's trace sessions, or one as a tree of spans, offline
//   naive signals emit <type> --props '<json>' [--subject <id>] [--time <date>] [--rating B2] [--by <person>] [--cite <url>]
//                     [--supersedes <signal id> | --retracts <signal id>]
//                                                   record a signal in the venture's local library, raw/signals/, as a person
//   naive signals pull [--now <iso>]                render what new signals say into records through the listeners, or
//                                                   through a pattern's live recipe in the sandbox, as the signal projector,
//                                                   with receptions beside each recipe's record and hindsight once the
//                                                   horizon passed; a pull after a pull writes nothing
//   naive signals explain <signal id> [--now <iso>] the signal at every listener: salient or noise, and why
//   naive signals replay                            render every projected record again from what it cites and report drift
//   naive recipes init <pattern> --by <person>     a person writes the starter recipe, the plain fold from the signal
//                                                   types' projects, at <pattern>.recipe.ts
//   naive recipes plan <pattern> --by <person> [--weights uniform|cited] [--gap <duration>] [--min-gain <n>]
//                                                   a person's eval plan: writes <pattern>.plan.json and freezes _eval/<sha>/
//   naive recipes check <pattern> [--json]          training feedback: per-row losses, settled and predicted, noise disagreements
//   naive recipes search <pattern> [--factor 2] [--shrinks 2] [--max-writes 200] [--json]
//                                                   knob descent with no model: each knob step an experiment write to
//                                                   recipes/<pattern>, scored by the router; keeps are held as drafts
//   naive recipes outcome <record> <signal> <0..1> --by <person> [--json]
//                                                   a person records what they made of a signal a record surfaced, probed
//                                                   noise included, as a probe-outcome signal in the local library
//   naive recipes estimate <pattern> --candidate <file> [--json]
//                                                   inverse propensity estimate of a candidate recipe against the live one
//                                                   from the logged receptions and the outcomes people recorded
//   naive sync link <business> [--host <url>]      sign this working copy in to a business store with a device code,
//                                                   and keep the token in the operating system's keychain
//   naive sync pull [--json]                        what the store changed since the sync point, merged field by
//                                                   field into the files; same-field conflicts become decisions
//   naive sync push [--json]                        what this working copy changed, each record with its base
//                                                   version; a store that moved is pulled, merged and tried again.
//                                                   On the hidden layout the business folder's pages are read back
//                                                   first, so the push carries a person's page edits
//   naive sync status [--json]                      where this working copy stands, with no network
//   naive copy gaps [--page <id>] [--json]        what each page shows, the record that holds it, or what is missing
//                                                   and which upstream record a draft would come from (EE-216)
//   naive copy draft [--element <id>] [--propose] [--print]
//                                                   one open decision per missing or undecided element, with two or
//                                                   three options a person picks between, drafted through NAIVE_AGENT_CMD;
//                                                   with no harness it prints the prompt and files the gap alone
//   naive copy check [--json]                       the copy gate: it refuses while any element the sitemap plans has
//                                                   no record a person stands behind, and names each one
//   naive copy one-shot --by <person> [--why <text>]  a person skips approving the text: recorded as a decision, and
//                                                   every page built from then on is marked unapproved
//   naive render [<document kind>] [--format md|pdf|docx|pptx|html|site] [--json]
//                                                   the document catalog, or one document's reading copy written from
//                                                   the records it cites. Markdown is rendered here; a heavier format
//                                                   is the harness's, and a rung above the reading copy is refused
//                                                   until a person approved the one below (EE-218)
//   naive render folders [--json]                   the business folder a person sees: one plain-named folder per
//                                                   function the business runs, its pages rendered from the records
//                                                   and its open questions under the function that owns them. It
//                                                   installs the rules its agents read first. A rerun rewrites only
//                                                   what it wrote (hidden layout only)
//   naive render folders --read [--dry-run] [--json]
//                                                   the other way: a person's edit to a page becomes a write
//                                                   through the router in their name. An edit it cannot place is
//                                                   refused with what to do instead, and an edited question is
//                                                   left as it was, because only naive decide answers one
//   naive lint premises [<route>] [--drafts] [--json] [--propose]
//                                                   attack the premises of the venture's goals, requirements, exit criteria,
//                                                   constraints and decisions; --propose writes findings as open decisions
//   naive lint artifacts [<venture dir>] [--json]   check each artifact against the type it declares: protocol rules
//                                                   always error, design rules off|warn|error under artifact_lint.rules;
//                                                   every finding goes to .naive/lint-findings.jsonl (EE-231)
//   naive lint report [--by rule|role|harness] [--since <iso>] [--json]
//                                                   count the findings in .naive/lint-findings.jsonl
//   naive role check <role> | --all [--json]        run a role's program: the default checks from its role.json and
//                                                   the library role.ts's; findings go to .naive/lint-findings.jsonl
//                                                   with lint role, and any error exits 1 (EE-237)
//
// --venture <dir> names the venture when you are not inside it.

import { spawnSync, type SpawnSyncOptions } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, watch, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { basename, join, relative, resolve } from "node:path";
import { CODE_OVER_DOCS } from "../../core/code-over-docs.ts";
import { asRouted, findVenture } from "./find-venture.ts";
import { isVentureDir, layoutOf, logical, ventureFile } from "../../core/venture-paths.ts";
import { MARKER } from "../folders.ts";
import { checkWorkspace, ensureWorkspace, findWorkspace } from "../../engine/workspace.ts";
import { checkCopies } from "../../platform/effect-pin.ts";
import { checksFor, configFor } from "../../engine/naive-config.ts";
import { schemaNameOf } from "../../records/index.ts";
import { naiveScript, PACKAGE_ROOT, SRC } from "../../core/scripts.ts";
import { validateFile } from "../../records/validate.ts";
import type { VentureTypes } from "../../records/types/records.d.ts";
import { blockingStdio } from "../../core/stdio.ts";
import { programWriter, writeRecord, writerFromEnv } from "../../store/record-write.ts";

blockingStdio();
const repo = new URL("../../../../..", import.meta.url).pathname;
const [cmd, ...rest] = process.argv.slice(2);
const opt = (n: string): string | undefined => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : undefined; };
const run = (script: string, args: string[], opts: SpawnSyncOptions = {}): number => spawnSync("node", [join(repo, script), ...args], { stdio: "inherit", ...opts }).status ?? 1;
const version = () => JSON.parse(readFileSync(join(repo, "package.json"), "utf8")).version;

// The venture: --venture <dir>, else the one this command runs inside.
function here() {
  const named = opt("venture");
  const dir = named ? (isVentureDir(resolve(named)) ? resolve(named) : null) : findVenture();
  if (!dir) {
    console.error(named ? `${named} has no venture record: no venture.json, and no .naive/business.json` : `no venture here: run naive ${cmd} inside a venture (a directory with venture.json, or .naive/business.json on the hidden layout), or pass --venture <dir>`);
    process.exit(1);
  }
  return dir;
}

// Whether this business has a folder of rendered pages to read back: the hidden layout, where the records are under
// .naive/ and the function folders are the view (docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section
// 4.2). On every other layout the records are the folder a person opens, so there is nothing to read back.
const readsFolders = (dir: string): boolean => layoutOf(dir) === "hidden" && existsSync(join(dir, MARKER));

// A person's edits to the pages, as writes through the router in their name (packages/naive/src/interfaces/
// folders-read.ts). It runs before naive watch and before naive sync push, which the business folder's design asks
// for: an edit must be a recorded write before anything else reads the records. A failure is reported and does not
// stop the command that follows, because the read-back is a step of it and not its purpose.
function readBackPages(dir: string, dryRun: boolean): void {
  run("packages/naive/src/interfaces/folders-read.ts", [dir, ...(dryRun ? ["--dry-run"] : [])]);
}

// The schema a venture file is checked against, from the route table (records only).
async function schemaFor(file: string): Promise<string | null> {
  const { glob, routes } = await import("../../router/router.ts");
  return routes().find((r) => r.kind === "record" && r.schema && (r.files ?? []).some((g) => glob(g).test(file)))?.schema ?? null;
}

async function dev(dir: string): Promise<void> {
  // The root layout is required (I-21): a venture without AGENTS.md gets a stub, as next dev writes a root layout.
  if (!existsSync(join(dir, "AGENTS.md"))) {
    writeRecord(dir, "AGENTS.md", `# AGENTS.md: ${basename(dir)}\n\nThe map of this venture for agents. Read it, then a route's layout, before writing anything here.\n\n- ${CODE_OVER_DOCS}\n\n## Instructions\n\nphase: ${JSON.parse(readFileSync(ventureFile(dir, "venture.json"), "utf8")).phase}\nprivate: _private/\n`, { agent: programWriter("naive-dev"), activity: "create", note: "the root layout stub naive dev writes when AGENTS.md is missing" });
    console.log("   wrote AGENTS.md, the venture's root layout, because it was missing");
  }
  const { workspace, venture } = asRouted(dir);
  process.env.MENTURA_WORKSPACE = workspace;
  // One origin: /setup is the setup page (packages/naive/src/interfaces/dev/setup.ts); everything else is the board, served
  // on a port of its own and passed through.
  const { serve } = await import("../demo/board.ts");
  const { handle } = await import("../dev/setup.ts");
  // Each server listens before its address is printed or used, so no other process can take a port between a probe and
  // the listen (the board takes any free port; the setup server the one asked for, else the next free one).
  const board = serve(0, venture);
  if (!board.listening) await new Promise((ok) => board.once("listening", ok));
  const boardPort = (board.address() as AddressInfo).port;
  const { createServer: http, request } = await import("node:http");
  const server = http(async (req, res) => {
    if (await handle(req, res, dir)) return;
    const up = request({ host: "127.0.0.1", port: boardPort, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); });
    up.on("error", (e) => { res.writeHead(502); res.end(String(e.message)); });
    req.pipe(up);
  });
  const port = await new Promise<number>((ok, fail) => {
    const at = (p: number) => {
      server.once("error", (e: NodeJS.ErrnoException) => e.code === "EADDRINUSE" && p !== 0 ? at(p + 1) : fail(e));
      server.listen(p, "127.0.0.1", () => { server.removeAllListeners("error"); ok((server.address() as AddressInfo).port); });
    };
    at(Number(opt("port") ?? 4331));
  });
  const name = JSON.parse(readFileSync(ventureFile(dir, "venture.json"), "utf8")).name ?? venture;
  console.log(`\n  ▲ Naive ${version()}\n  - Venture:  ${name} (${relative(process.cwd(), dir) || "."})\n  - Setup:    http://127.0.0.1:${port}/setup\n  - Board:    http://127.0.0.1:${port}/\n  - Map:      http://127.0.0.1:${port}/map\n\n  Watching for changes. Each saved record is checked against its schema. Ctrl-C to stop.\n`);
  // Live feedback on save (I-24): a record that no longer matches its schema says so at once.
  const pending = new Map<string, NodeJS.Timeout>();
  watch(dir, { recursive: true }, (_, raw) => {
    if (!raw || !raw.endsWith(".json") || raw.startsWith("node_modules") || raw.startsWith(".naive")) return;
    // The record's logical path (packages/naive/src/core/venture-paths.ts): knowledge/foundation/icp.json is foundation/icp.json.
    const physicalPath = raw, f = logical(dir, raw);
    if (f.startsWith("_private")) return;
    clearTimeout(pending.get(f));
    pending.set(f, setTimeout(async () => {
      pending.delete(f);
      if (!existsSync(ventureFile(dir, physicalPath))) return;
      const schema = await schemaFor(f);
      if (!schema) return;
      const v = validateFile(schemaNameOf(schema), ventureFile(dir, physicalPath));
      const out = (v.stdout + v.stderr).trim();
      if (v.status === 0) console.log(`  ✓ ${f}`);
      else console.log(`  ✗ ${f} does not match ${schema}\n${out.split("\n").map((l) => `      ${l}`).join("\n")}`);
    }, 150));
  });
}

// The checks that read a venture, run on this venture: it and the ventures nested in it, not its neighbours.
// Every checker that takes a venture folder is here. A checker of Naive's own files (the data model, nouns, the docs)
// is not: node test.ts runs those. check-anatomy and check-graph-coverage are the exceptions that are here and still read
// no venture: they check the framework's anatomy files and its venture graph coverage (EE-305), and ignore the directory this passes. checks.off and checks.warn in naive.config.json
// are honoured, by the checker's path in Naive (packages/naive/src/checks/check-telos.ts), as the router's check action honours them.
const CHECKS = ["check-ventures", "check-venture-mode", "check-config", "check-people", "check-owners", "check-departments", "check-team", "check-roles", "check-delegation", "check-governance",
  "check-provenance", "check-traces", "check-sources", "check-records", "check-data-packages", "check-where-used", "check-private", "check-connections", "check-signals",
  "check-telos", "check-goals", "check-derivation", "check-runs", "check-timeline", "check-signatures", "check-problems", "check-validation", "check-pre-registration", "check-execution", "check-detectors", "check-documents", "check-audience",
  "check-bets", "check-target", "check-reasons", "check-validation-study", "check-recipes", "check-research-programs", "check-assets", "check-brand", "check-publication", "check-citations", "check-anatomy", "check-graph-coverage", "check-authorship", "check-observed",
  "lint-investors", "lint-product", "lint-money", "lint-customers", "lint-validation", "lint-finance", "lint-legal", "lint-people", "lint-foundation"];
function check(dir: string): number {
  let failed = 0;
  let plan: { check: string; mode: string }[];
  const short = (c: string) => c.replace(/^check-/, "");
  // A config that cannot be read turns nothing off: every check runs, and check-config says what is wrong with it.
  // The checker's source path, in whichever unit holds it (checks or platform), as naive.config.json names it.
  const path = (c: string) => `packages/naive/src/${relative(SRC, naiveScript(c)).replace(/\.mjs$/, ".ts")}`;
  try { plan = checksFor(configFor(dir), CHECKS.map(path)); } catch { plan = CHECKS.map((c) => ({ check: path(c), mode: "run" })); }
  for (const [i, c] of CHECKS.entries()) {
    const mode = plan[i]?.mode ?? "run";
    if (mode === "off") { console.log(`off   ${short(c)}: turned off in naive.config.json`); continue; }
    const r = spawnSync("node", [naiveScript(c), dir], { encoding: "utf8" });
    const last = (r.stdout + r.stderr).trim().split("\n").filter(Boolean).at(-1) ?? "";
    const bad = r.status !== 0;
    if (bad && mode !== "warn") failed++;
    console.log(`${!bad ? "pass" : mode === "warn" ? "warn" : "FAIL"}  ${short(c)}: ${last}`);
    if (bad) console.log((r.stdout + r.stderr).trim().split("\n").slice(0, 12).map((l) => `      ${l}`).join("\n"));
  }
  // One Effect, shared (EE-161): the venture pins Naive's exact effect version and loads the copy Naive loads.
  const effect = checkCopies(dir);
  if (!effect.ok) failed++;
  console.log(`${effect.ok ? "pass" : "FAIL"}  effect: ${effect.message}`);
  // The workspace the venture sits in: its naive-workspace.json matches the schema.
  const ws = findWorkspace(dir);
  if (ws) { const e = checkWorkspace(ws); if (e) failed++; console.log(`${e ? "FAIL" : "pass"}  workspace: ${e ? e.split("\n")[0] : "naive-workspace.json matches its schema"}`); }
  console.log(failed ? `\n${failed} failing` : "\nall passing");
  return failed ? 1 : 0;
}

function info(dir: string | null): void {
  const v = dir && JSON.parse(readFileSync(ventureFile(dir, "venture.json"), "utf8"));
  // Supported agents (I-6): the MCP clients Naive is tested with, and whether this venture is connected to each.
  /** An MCP client config file: only the servers it names. */
  type McpConfig = { mcpServers?: Record<string, unknown> } | null;
  const agents: [string, string, (j: McpConfig) => unknown][] = [
    ["Claude Code", ".mcp.json", (j) => j?.mcpServers?.naive || j?.mcpServers?.mentura],
    ["Cursor", ".cursor/mcp.json", (j) => j?.mcpServers?.naive || j?.mcpServers?.mentura],
  ];
  const read = (f: string): McpConfig => { try { return JSON.parse(readFileSync(f, "utf8")) as McpConfig; } catch { return null; } };
  const lines = [
    `Naive        ${version()} (${repo.replace(/\/$/, "")})`,
    `Node         ${process.version}`,
    `Platform     ${process.platform} ${process.arch}`,
    `Venture      ${v ? `${v.name ?? v.id} (${v.phase}) at ${dir}` : "none here"}`,
    "Agents       " + agents.map(([name, f, ok]) => `${name}: ${dir && ok(read(ventureFile(dir, f))) ? "connected" : "not connected"}`).join(", "),
  ];
  console.log(lines.join("\n"));
}

function upgradeFramework(dir: string): number {
  const pkg = join(dir, "package.json");
  const deps = existsSync(pkg) ? { ...JSON.parse(readFileSync(pkg, "utf8")).devDependencies, ...JSON.parse(readFileSync(pkg, "utf8")).dependencies } : {};
  const name = Object.keys(deps).find((d) => d === "naive-framework");
  if (!name) { console.error("this venture does not install the framework from its package.json, so there is nothing to update; upgrading its layout only"); return 0; }
  const pm = existsSync(join(dir, "pnpm-lock.yaml")) ? "pnpm" : existsSync(join(dir, "yarn.lock")) ? "yarn" : existsSync(join(dir, "bun.lockb")) || existsSync(join(dir, "bun.lock")) ? "bun" : "npm";
  // A git pin (naive#70) moves to the commit of the Naive running this command when that is a clone, and installs from
  // the clone, so the update needs no network; the new pin is what another machine installs. The clone is the
  // package root, above dist/ when this runs compiled (EE-159).
  const gitPin = /^(git\+|github:)/.test(deps[name]) && deps[name].includes("#");
  const head = gitPin && existsSync(join(PACKAGE_ROOT, "test.ts")) ? spawnSync("git", ["rev-parse", "HEAD"], { cwd: PACKAGE_ROOT, encoding: "utf8" }).stdout?.trim() : "";
  if (pm === "npm" && /^[0-9a-f]{40}$/.test(head ?? "")) {
    const pin = deps[name].replace(/#.*$/, `#${head}`);
    const j = JSON.parse(readFileSync(pkg, "utf8"));
    for (const k of ["devDependencies", "dependencies"]) if (j[k]?.[name]) j[k][name] = pin;
    writeRecord(dir, "package.json", j, { agent: writerFromEnv("cli"), note: `pinned the framework to ${pin}` });
    console.log(`updating the framework: pinned ${pin}; npm install --no-save ${PACKAGE_ROOT}`);
    return spawnSync("npm", ["install", "--no-save", PACKAGE_ROOT], { cwd: dir, stdio: "inherit" }).status ?? 1;
  }
  const spec = deps[name].startsWith("file:") || gitPin ? deps[name] : `${name}@latest`;
  const args = pm === "npm" ? ["install", "--save-dev", spec] : pm === "yarn" ? ["add", "--dev", spec] : ["add", "-D", spec];
  console.log(`updating the framework: ${pm} ${args.join(" ")}`);
  return spawnSync(pm, args, { cwd: dir, stdio: "inherit" }).status ?? 1;
}

if (cmd === "dev") await dev(here());
else if (cmd === "check") process.exit(check(here()));
else if (cmd === "types") {
  // What create-venture can make, for an agent to offer the founder: each type with its roles, by name.
  const { roles, types } = await import("../../engine/venture-type.ts");
  const R = new Map(roles().map((r) => [r.id, r.name]));
  console.log(JSON.stringify((types() as VentureTypes["types"]).map((t) => ({ id: t.id, label: t.label, description: t.description, examples: t.examples, roles: t.roles.map((r) => ({ id: r, name: R.get(r) })), default_role: t.default_role, first_decisions: t.decisions })), null, 2));
}
else if (cmd === "api") {
  // The local HTTP API with the beta gate's route lock registered (packages/naive/src/interfaces/cli/api.ts).
  process.exit(run("packages/naive/src/interfaces/cli/api.ts", rest));
} else if (cmd === "mcp") {
  // The MCP server, on the venture this runs in: `claude mcp add naive -- npx naive mcp`. Outside a
  // venture (a plugin starts it in every project), the current folder is the workspace, so a venture
  // created here is found at once.
  const env = { ...process.env };
  const at = opt("venture") ? here() : findVenture();
  if (!env.MENTURA_WORKSPACE) env.MENTURA_WORKSPACE = at ? asRouted(at).workspace : process.cwd();
  process.exit(spawnSync("node", [join(repo, "packages/naive/src/interfaces/mcp/server.ts")], { stdio: "inherit", env }).status ?? 1);
}
else if (cmd === "info") { const named = opt("venture"); info(findVenture() ?? (named && isVentureDir(resolve(named)) ? resolve(named) : null)); }
else if (cmd === "build" || cmd === "start") {
  // The release itself is written and served by packages/naive/src/router/orchestration/build-release.ts and packages/naive/src/interfaces/cli/start-release.ts.
  const script = cmd === "build" ? "packages/naive/src/router/orchestration/build-release.ts" : "packages/naive/src/interfaces/cli/start-release.ts";
  if (!existsSync(join(repo, script))) { console.error(`naive ${cmd} runs ${script}, which this version of Naive does not have yet`); process.exit(1); }
  process.exit(run(script, [here(), ...rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture")]));
} else if (cmd === "upgrade") {
  // Outside a venture with none named, upgrade-venture.ts prints its usage.
  const dir = rest[0] && !rest[0].startsWith("--") ? resolve(rest[0]) : (opt("venture") ? here() : findVenture());
  if (dir && rest.includes("--framework") && upgradeFramework(dir) !== 0) process.exit(1);
  // --layout src (EE-118 step 8) or structured (EE-086): move a venture onto that layout. No logical path changes,
  // so routes, citations and the provenance log read the same; --check says what would move.
  const LAYOUTS: Record<string, [string, string]> = { src: ["../../engine/migrations/src-layout.ts", "src/<function>/ beside public/ (EE-118 step 8)"], structured: ["../../engine/migrations/structured-layout.ts", "k-base/ and meta/ (EE-086)"], hidden: ["../../engine/migrations/hidden-layout.ts", "the whole store under .naive/, with the rules for agents the only thing a person sees"] };
  const layout = opt("layout");
  if (dir && layout) {
    if (!LAYOUTS[layout]) { console.error(`unknown layout ${layout}: one of ${Object.keys(LAYOUTS).join(", ")}`); process.exit(2); }
    const { apply } = await import(LAYOUTS[layout][0]);
    const dry = rest.includes("--check"), notes: string[] = [], escalated: string[] = [];
    apply(dir, { dry, note: (m: string) => notes.push(m), escalate: (m: string) => escalated.push(m) });
    if (!notes.length && !escalated.length) console.log(`this venture is already on the ${layout} layout`);
    for (const n of notes) console.log(`${dry ? "would: " : ""}${n}`);
    for (const e of escalated) console.log(`decide: ${e}`);
    if (!dry && notes.length) {
      const { agentFromEnv, record } = await import("../../core/provenance.ts");
      record(dir, { entity: "venture.json", activity: "write", agent: agentFromEnv("person", "cli"), note: `moved onto the ${layout} layout: ${LAYOUTS[layout][1]}` });
    }
    // On the hidden layout the business folder gets the rules its agents read and the settings that back them
    // (packages/naive/src/interfaces/rules.ts, the business folder section 5). The install is idempotent, so a
    // venture already on the layout is brought up to date and a file a person changed is kept.
    if (!dry && layout === "hidden") {
      const { installRules, rulesReport } = await import("../rules.ts");
      const { runVenture } = await import("../../core/effect/run.ts");
      // On this business's own runtime, so the install's span is written to its trace files (EE-121) instead of
      // being lost to the process runtime, which is pinned to ".".
      const installed = await runVenture(dir, installRules(dir));
      if (!installed) process.exit(1);
      for (const line of rulesReport(installed)) console.log(line);
    }
    process.exit(0);
  }
  // Flags (--check, --guide, --adopt, --canary, --agent, --accept, --confirm) pass through to upgrade-venture.ts; --framework and --venture are handled here.
  const flags = rest.filter((a, i) => !(i === 0 && !a.startsWith("--")) && a !== "--framework" && a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/upgrade-venture.ts", dir ? [dir, ...flags] : flags));
} else if (cmd === "frame") {
  // The decision library (packages/naive/src/engine/frames.ts): naive frame "<the founder's words>" runs the frame those words fit.
  const sub = rest[0];
  if (["list", "match", "check", "eval"].includes(sub)) process.exit(run("packages/naive/src/engine/frames.ts", rest));
  const words = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture" && a !== "--frame" && rest[i - 1] !== "--frame" && a !== "--lookup" && rest[i - 1] !== "--lookup").join(" ");
  const frame = opt("frame"), lookup = opt("lookup");
  process.exit(run("packages/naive/src/engine/frames.ts", ["run", here(), ...(frame ? [frame] : []), ...(words ? ["--text", words] : []), ...(lookup ? ["--lookup", lookup] : [])]));
} else if (cmd === "roadmap") {
  // Decision roadmaps (packages/naive/src/engine/roadmaps.ts): naive roadmap install <id> proposes each step's decisions, open.
  if (rest[0] === "install") process.exit(run("packages/naive/src/engine/roadmaps.ts", ["install", here(), rest[1]]));
  process.exit(run("packages/naive/src/engine/roadmaps.ts", ["list"]));
} else if (cmd === "phase") {
  // The venture development lifecycle (packages/naive/src/engine/lifecycle.ts): where the venture is, its gate, moving on, and going back.
  // naive phase | naive phase --meet <criterion> [--evidence <text>] | naive phase <next> [--reason] [--override]
  // naive phase recycle <earlier phase> --by <person> --why <text> [--items <a,b>]   the gate's recycle outcome (EE-264)
  const back = rest[0] === "recycle";
  const args = back ? rest.slice(1) : rest;
  const flags = ["--venture", "--meet", "--evidence", "--reason", "--override", "--by", "--why", "--items"];
  const target = args.find((a, i) => !a.startsWith("--") && !flags.includes(args[i - 1]));
  const pass = ["evidence", "reason", "override", "by", "why", "items"].flatMap((k) => { const v = opt(k); return v !== undefined ? [`--${k}`, v] : []; });
  const meet = opt("meet");
  process.exit(run("packages/naive/src/engine/lifecycle.ts", [here(), ...(back ? ["recycle", target ?? ""] : meet ? ["meet", meet] : target ? ["advance", target] : []), ...pass, ...(rest.includes("--json") ? ["--json"] : [])]));
} else if (cmd === "setup") {
  // Setup in the model's harness (EE-083): the state, the artifact, and the founder confirming relayed answers.
  process.exit(run("packages/naive/src/router/orchestration/setup.ts", [here(), ...(rest.length ? rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture") : ["state"])]));
} else if (cmd === "publish") {
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  if (args[0] === "check") {
    // The publish lint (packages/naive/src/engine/publish-lint.ts). Inside a venture, --venture defaults to it.
    const v = opt("venture") ?? findVenture();
    process.exit(run("packages/naive/src/engine/publish-lint.ts", [...args, ...(v ? ["--venture", v] : [])]));
  }
  // The publishing gate (packages/naive/src/engine/publish.ts): build, publish, rollback, status.
  const sub = ["build", "rollback", "status"].includes(args[0]) ? args.shift() ?? "publish" : "publish";
  process.exit(run("packages/naive/src/engine/publish.ts", [here(), sub, ...args]));
} else if (cmd === "port" || cmd === "migrate") {
  // Inside a venture, --venture defaults to it.
  const args = rest.includes("--venture") ? rest : [...rest, "--venture", here()];
  process.exit(run(cmd === "migrate" ? "packages/naive/src/router/orchestration/migrate-venture.ts" : "packages/naive/src/engine/port-venture.ts", args));
} else if (cmd === "capture" || cmd === "inbox" || cmd === "read") {
  // The workspace (packages/naive/src/engine/workspace.ts): the one above the venture this runs in, else above this folder.
  const venture = opt("venture") ? here() : findVenture();
  const ws = findWorkspace(venture ?? process.cwd());
  if (!ws) { console.error("no naive-workspace.json here or above"); process.exit(1); }
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  // naive capture resolve: the moment an idea becomes a business, marked on the idea by a person (EE-271).
  if (cmd === "capture" && args[0] === "resolve") {
    if (!venture) { console.error("usage: naive capture resolve <idea> --venture <dir> --by <person> [--override --why <text>] [--json]"); process.exit(2); }
    process.exit(run("packages/naive/src/engine/idea-resolve.ts", [ws, ...args.slice(1), "--venture", venture]));
  }
  // naive read names the venture this session is in as the one reading.
  const from = venture ? JSON.parse(readFileSync(ventureFile(venture, "venture.json"), "utf8")).id ?? basename(venture) : "";
  process.exit(run("packages/naive/src/engine/workspace.ts", cmd === "read" ? ["read", ws, from, ...args] : [cmd, ws, ...args]));
} else if (cmd === "idea") {
  // The idea generator's slot engine (packages/naive/src/engine/idea.ts, EE-279): the workspace above the venture this runs in, else above this folder.
  const ws = findWorkspace(opt("venture") ? here() : findVenture() ?? process.cwd());
  if (!ws) { console.error("no naive-workspace.json here or above"); process.exit(1); }
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/idea.ts", [ws, ...(args.length ? args : ["show"])]));
} else if (cmd === "framework") {
  // A founder's own frameworks (packages/naive/src/engine/user-frameworks.ts): the workspace above the venture, else above this folder.
  const from = opt("venture") ? here() : process.cwd();
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  const [sub = "list", ...more] = args;
  process.exit(run("packages/naive/src/engine/user-frameworks.ts", [sub, ...more, from]));
} else if (cmd === "library") {
  // The reference library (packages/naive/src/engine/library/): observed companies from public filings, imported and queried.
  process.exit(run("packages/naive/src/engine/library/cli.ts", rest));
} else if (cmd === "diagnose") {
  process.exit(run("scripts/diagnose-transcripts.ts", rest));
} else if (cmd === "activity") {
  process.exit(run("packages/naive/src/engine/activity.ts", rest));
} else if (cmd === "workspace") {
  // A workspace (packages/naive/src/engine/workspace-init.ts): made with its clock, calendar and first venture; renamed in place.
  const [sub, ...args] = rest;
  if (sub === "init") process.exit(run("packages/naive/src/engine/workspace-init.ts", args));
  if (sub === "rename") {
    const ws = findWorkspace(opt("workspace") ?? process.cwd());
    if (!ws) { console.error("no naive-workspace.json here or above"); process.exit(1); }
    process.exit(run("packages/naive/src/engine/workspace.ts", ["rename", ws, ...args.filter((a, i) => a !== "--workspace" && args[i - 1] !== "--workspace")]));
  }
  console.error("naive workspace init [<dir>] [--name <name>] (--venture <name> | --port <folder> | --migrate <project>)\nnaive workspace rename <name>");
  process.exit(2);
} else if (cmd === "calendar") {
  const ws = findWorkspace(opt("workspace") ?? process.cwd());
  if (!ws) { console.error("no naive-workspace.json here or above"); process.exit(1); }
  // A workspace from before the calendar gets its clock and calendar the first time it asks for them.
  try { if (!existsSync(join(ws, "calendar/calendars"))) ensureWorkspace(ws); } catch (e) { console.error((e as Error).message); process.exit(1); }
  const [sub = "list", ...args] = rest[0] && !rest[0].startsWith("--") ? rest : ["list", ...rest];
  process.exit(run("packages/naive/src/engine/calendar.ts", [sub, ws, ...args.filter((a, i) => a !== "--workspace" && args[i - 1] !== "--workspace")]));
} else if (cmd === "beta" || cmd === "bugs") {
  // The plugin beta's gate (packages/naive/src/interfaces/beta-gate.ts) and the bug summary (packages/naive/src/engine/bugs.ts).
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run(cmd === "beta" ? "packages/naive/src/interfaces/beta-gate.ts" : "packages/naive/src/engine/bugs.ts", [here(), ...(cmd === "beta" && !args.length ? ["status"] : args)]));
} else if (cmd === "handoff") {
  // A handoff's done-criteria: a durable workflow when durable.engine is sqlite or postgres, else run-handoff.ts (EE-161).
  const [what, id, ...args] = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  if (what !== "run" || !id) { console.error("usage: naive handoff run <id> [--runner <id>] [--venture <dir>]"); process.exit(2); }
  const dir = here();
  const { durableEngine } = await import("../../router/orchestration/durable-handoff.ts");
  const durable = durableEngine(dir) !== "memory";
  process.exit(run(durable ? "packages/naive/src/router/orchestration/durable-handoff.ts" : "packages/naive/src/engine/run-handoff.ts", [dir, id, ...args]));
} else if (cmd === "run") {
  // A venture program on the venture runtime (packages/naive/src/engine/venture-program.ts, EE-161).
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/venture-program.ts", [...args, "--venture", here()]));
} else if (cmd === "trace") {
  // Traces in the venture's files (packages/naive/src/interfaces/cli/trace-cli.ts, EE-121).
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/interfaces/cli/trace-cli.ts", [here(), ...(args.length ? args : ["show"])]));
} else if (cmd === "goals") {
  // The goal ledger (packages/naive/src/engine/goals.ts, EE-210): the tree, one goal, its history, and a person
  // settling it. Not `naive goal`, and not the discovery goal of the setup page, which is a decision.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  const [what = "list"] = args.filter((a) => !a.startsWith("--"));
  if (!["list", "show", "history", "status"].includes(what)) { console.error("usage: naive goals [list] | show <id> [--at <iso>] | history <id> | status <id> <status> --by <person> [--note <text>] [--measure <id>=<value>] [--superseded-by <id>] [--venture <dir>] [--json]"); process.exit(2); }
  process.exit(run("packages/naive/src/engine/goals.ts", [here(), ...args]));
} else if (cmd === "due") {
  // Which function workflows are due, and recording a run (packages/naive/src/engine/due.ts, EE-182).
  // --at, --function and --json pass through, and --outcome, --by and --steps for record.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/due.ts", [here(), ...args]));
} else if (cmd === "runs") {
  // Proof of work (packages/naive/src/engine/run-proof.ts, EE-227): every run's package checked against the provenance
  // log and the blob store, or one run by id, or the run log's hash chain (chain). --workflow and --json pass through.
  // show lays one run out instead (packages/naive/src/engine/run-show.ts): the workflow-run kind's chart from its own
  // table with the run's state marked, each step with its result, engine, why and evidence, and the run's children.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  if (args[0] === "show") {
    if (!args[1] || args[1].startsWith("--")) { console.error("usage: naive runs show <run id> [--json] [--venture <dir>]"); process.exit(2); }
    process.exit(run("packages/naive/src/engine/run-show.ts", [here(), ...args.slice(1)]));
  }
  process.exit(run("packages/naive/src/engine/run-proof.ts", [here(), ...args]));
} else if (cmd === "workflow") {
  // Running a workflow step by step, observed (packages/naive/src/engine/workflow-run.ts, EE-227): each step an Effect
  // workflow activity, its evidence gathered from the provenance log by session. A workflow that runs once per thing
  // is run about one subject (--for). With --wait a person's step suspends the run on a durable wait point until
  // they answer its decision, and resume picks that run up from the step they answered (exit 4 while it waits, and 5
  // when another process is running the workflow for that subject).
  // rerun is a person's: a new run of that workflow carrying the steps before --from that the old run proved.
  // --for, --as, --by, --from, --wait, --print and --json pass through.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  const [what, ...more] = args;
  const usage = "usage: naive workflow run <function>/<workflow> [--wait] [--for <subject>] [--as <role>] [--print] [--json] [--venture <dir>] | naive workflow resume [<run>] [--by <person>] | naive workflow rerun <run> --from <step> --by <person>";
  if (what === "resume") process.exit(run("packages/naive/src/engine/workflow-run.ts", [here(), "resume", ...more]));
  if (what === "rerun") {
    if (!more.length) { console.error(usage); process.exit(2); }
    process.exit(run("packages/naive/src/engine/workflow-run.ts", [here(), "rerun", ...more]));
  }
  if (what !== "run" || !more.length) { console.error(usage); process.exit(2); }
  process.exit(run("packages/naive/src/engine/workflow-run.ts", [here(), ...more]));
} else if (cmd === "position") {
  // Where the business is (packages/naive/src/engine/position.ts, P2 of the subphases build plan): the phase, the
  // subphases running inside it, each checkpoint met or unmet with what it still needs, and what the next one
  // unlocks. --json passes through. It reads only.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/position.ts", [here(), ...args]));
} else if (cmd === "need-now") {
  // What the venture needs now (packages/naive/src/engine/need-now.ts, EE-028), with what the next unmet checkpoint
  // needs ranked above the phase priors (P8 of the subphases build plan). --json passes through. It reads only.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/need-now.ts", [here(), ...args]));
} else if (cmd === "authority") {
  // Who may fire each event of the shipped kinds (packages/naive/src/engine/authority.ts, EE-300). --json prints
  // the rows. --check fails when docs/reference/AUTHORITY.md is stale. It reads no venture.
  // --map widens it to every rule Naive states, coloured by how it is checked (packages/naive/src/checks/rule-map.ts):
  // proved, model-checked, tested, enforced, checked or not on the machine. --check fails when docs/reference/RULE_MAP.md is stale.
  if (rest.includes("--map")) process.exit(run("packages/naive/src/checks/rule-map.ts", rest.filter((a) => a !== "--map")));
  process.exit(run("packages/naive/src/engine/authority.ts", rest));
} else if (cmd === "capabilities") {
  // What the business may do (packages/naive/src/engine/capabilities.ts, P6 of the subphases build plan): each
  // capability a subphase's exit unlocks, open or locked, with what a locked one still needs. --json passes
  // through. It reads only.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/capabilities.ts", [here(), ...args]));
} else if (cmd === "blocked") {
  // Which workflows may run and which are locked, in hierarchical order (packages/naive/src/engine/prerequisites.ts,
  // EE-217). --json passes through.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/prerequisites.ts", [here(), ...args]));
} else if (cmd === "graph") {
  // The element graph over the shipped function modules (packages/naive/src/engine/element-graph.ts, EE-188), with
  // --function <id>, --element <id>, --json and --mermaid passed through. It needs no venture; --venture <dir> narrows
  // it to the functions the business lists in venture.json departments.
  process.exit(run("packages/naive/src/engine/element-graph.ts", rest));
} else if (cmd === "anatomy") {
  // Framework cells are show (packages/naive/src/engine/anatomy/framework.ts). Business cells are count and gaps
  // (packages/naive/src/engine/anatomy/business.ts, EE-302). show reads the shipped graph and no venture.
  // count and gaps read the venture. --json passes through.
  const [what, ...tail] = rest;
  if (what === "rollup") {
    // One function's framework cells rolled from the task up to the category (packages/naive/src/engine/anatomy/function-cells.ts).
    process.exit(run("packages/naive/src/engine/anatomy/function-cells.ts", ["rollup", ...tail.filter((a, i) => a !== "--venture" && tail[i - 1] !== "--venture")]));
  }
  if (what === "count" || what === "gaps") {
    const flags = tail.filter((a, i) => a !== "--venture" && tail[i - 1] !== "--venture");
    process.exit(run("packages/naive/src/engine/anatomy/business.ts", [here(), what, ...flags]));
  }
  const [element, ...more] = tail;
  if (what !== "show" || !element || element.startsWith("--")) {
    console.error("usage: naive anatomy show <element> [--json]\n       naive anatomy rollup <function> [--person] [--json]\n       naive anatomy count [--element <id>] [--category <id>] [--level <n>] [--part <id>] [--layer business|framework] [--state <state>] [--json]\n       naive anatomy gaps [the same selectors] [--json]");
    process.exit(2);
  }
  process.exit(run("packages/naive/src/engine/anatomy/framework.ts", ["show", element, ...more]));
} else if (cmd === "effects") {
  // Each element's state, capability level and effects for the venture (packages/naive/src/engine/element-effects.ts,
  // EE-190), or for one element what happens downstream if it were absent, weak or strong. --at and --json pass through.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/element-effects.ts", [here(), ...args]));
} else if (cmd === "loop") {
  // The loop that starts due workflows as far as the venture's mode allows (packages/naive/src/engine/loop.ts, EE-183).
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/loop.ts", [here(), ...args]));
} else if (cmd === "sandbox") {
  // Harness settings that refuse direct writes to records (packages/naive/src/engine/harness-sandbox.ts), printed, or
  // installed with --install through the rules installer's marker (packages/naive/src/interfaces/rules.ts).
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  if (args.includes("--install")) {
    const at = args.findIndex((a, i) => !a.startsWith("--") && args[i - 1] !== "--worker" && args[i - 1] !== "--element");
    const more = args.filter((a, i) => a !== "--install" && i !== at);
    process.exit(run("packages/naive/src/interfaces/rules.ts", [here(), "--sandbox", at < 0 ? "" : args[at], ...more]));
  }
  process.exit(run("packages/naive/src/engine/harness-sandbox.ts", [here(), ...args]));
} else if (cmd === "watch") {
  // Records whose bytes no provenance line explains, each filed as an adopt or restore decision (packages/naive/src/engine/unattributed.ts).
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  const dir = here();
  // A person's edits to the business folder's pages are read back first, so an edit is a write in their name before
  // anything is counted as a change nothing explains. --list writes nothing, so the read-back does not either.
  // --once and --list scan once, so they read back once before it; the loop reads back on every tick, ahead of each
  // scan (packages/naive/src/interfaces/watch-folders.ts).
  const once = args.includes("--once") || args.includes("--list");
  if (readsFolders(dir) && !once) process.exit(run("packages/naive/src/interfaces/watch-folders.ts", [dir, ...args]));
  if (readsFolders(dir)) readBackPages(dir, args.includes("--list"));
  process.exit(run("packages/naive/src/engine/unattributed.ts", [dir, ...args]));
} else if (cmd === "timebox") {
  // The venture's campaigns and sprints with the verdict on their exit criteria (packages/naive/src/engine/time-box-exit.ts,
  // EE-264). --at and --json pass through. It reads only: a person closes a time box by writing the record.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  const [what = "list"] = args.filter((a) => !a.startsWith("--"));
  if (what !== "list") { console.error("usage: naive timebox [list] [--at <iso>] [--json] [--venture <dir>]"); process.exit(2); }
  process.exit(run("packages/naive/src/engine/time-box-exit.ts", [here(), ...args]));
} else if (cmd === "tools") {
  // Tool recommendations for a goal or an activity, scored on the visibility rubric
  // (packages/naive/src/engine/tool-recommendations.ts, EE-222). --goal, --activity, --function, --json and --propose
  // pass through.
  const given = rest.filter((a, i) => !(a === "--venture" || rest[i - 1] === "--venture"));
  const args = given[0] && !given[0].startsWith("--") ? given : ["recommend", ...given];
  const [what, ...more] = args;
  if (what !== "recommend") { console.error("usage: naive tools recommend [--goal <id>] [--activity <id>] [--function <id>] [--json] [--propose] [--venture <dir>]"); process.exit(2); }
  process.exit(run("packages/naive/src/engine/tool-recommendations.ts", [here(), ...more]));
} else if (cmd === "obsidian") {
  // A business folder as Obsidian notes and Bases views (packages/naive/src/interfaces/harness/obsidian.ts): one note
  // per record and one Bases file per record type and saved view, written under --out. The records stay the source.
  process.exit(run("packages/naive/src/interfaces/harness/obsidian.ts", rest.length && !rest[0].startsWith("--") ? rest : [here(), ...rest]));
} else if (cmd === "languages") {
  // The language rubric as a command (packages/naive/src/engine/languages.ts, EE-189): its criteria, or a ranking of a
  // system's candidates from a score file. It needs no venture and writes nothing.
  process.exit(run("packages/naive/src/engine/languages.ts", rest));
} else if (cmd === "openapi") {
  // The HTTP API's contract as OpenAPI 3.1, generated from the route table and record schemas
  // (packages/naive/src/interfaces/api/openapi.ts). It needs no venture and prints the document, writing nothing.
  process.exit(run("packages/naive/src/interfaces/api/openapi.ts", rest));
} else if (cmd === "memory") {
  // Simple memory for meetings, and for an agent's transcript outside one (packages/naive/src/engine/meeting-memory.ts,
  // EE-263), and searching the memory the business holds (packages/naive/src/engine/memory-search.ts). --send, --json,
  // --transcript, --worker and --meeting pass through. The search answers as whoever this process says is acting
  // (MENTURA_ACTOR_ID), so a worker sees only its own.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  const transcript = args.includes("--transcript");
  const usage = 'usage: naive memory propose (<meeting> | --transcript <path>) [--send] [--json] [--venture <dir>]\n       naive memory search "<query>" [--worker <id>] [--meeting <id>] [--json] [--venture <dir>]';
  if (args[0] === "search") {
    if (!args[1] || args[1].startsWith("--")) { console.error(usage); process.exit(2); }
    process.exit(run("packages/naive/src/engine/memory-search.ts", [here(), ...args.slice(1)]));
  }
  if (args[0] !== "propose" || (!transcript && (!args[1] || args[1].startsWith("--")))) { console.error(usage); process.exit(2); }
  process.exit(run("packages/naive/src/engine/meeting-memory.ts", [here(), ...args.slice(1)]));
} else if (cmd === "skipped") {
  // The work left behind, and handing one item to its function agent (packages/naive/src/engine/skipped.ts, EE-213).
  // --function, --at and --json pass through, and --to for handback.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/skipped.ts", [here(), ...args]));
} else if (cmd === "render") {
  // A document's reading copy from the records the catalog says it is made of (packages/naive/src/engine/render-document.ts,
  // EE-218). With no kind it prints the catalog. --format and --json pass through; a rung above the reading copy is
  // refused until a person approved the one below, and the heavier formats are the harness's, not Naive's.
  // naive render folders writes the whole business folder instead: every function's pages and its open questions
  // (packages/naive/src/interfaces/folders.ts). "folders" is no document kind, so the two never collide. With
  // --read it goes the other way: a person's edit to a page becomes a write through the router in their name
  // (packages/naive/src/interfaces/folders-read.ts).
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  const folders = args[0] === "folders";
  const script = folders
    ? (args.includes("--read") ? "packages/naive/src/interfaces/folders-read.ts" : "packages/naive/src/interfaces/folders.ts")
    : "packages/naive/src/engine/render-document.ts";
  process.exit(run(script, [here(), ...(folders ? args.slice(1).filter((a) => a !== "--read") : args)]));
} else if (cmd === "problems") {
  // The customer problem tree and its ranking (packages/naive/src/engine/problems.ts, EE-219). The subcommand, tree or
  // rank, and --json pass through. It reads only.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/problems.ts", [here(), ...args]));
} else if (cmd === "features") {
  // Feature reports (packages/naive/src/engine/feature-report.ts, EE-228). list or report <id>, --json and --md pass
  // through. It reads only.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  const [what = "list"] = args.filter((a) => !a.startsWith("--"));
  if (!["list", "report"].includes(what)) { console.error("usage: naive features [list|report <id>] [--json] [--md]"); process.exit(2); }
  process.exit(run("packages/naive/src/engine/feature-report.ts", [here(), ...args]));
} else if (cmd === "bets") {
  // The venture's strategic claims (EE-221, packages/naive/src/router/orchestration/bets.ts). register, confidence
  // and resolve are a person's; show and score read only.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  const [what = "show"] = args.filter((a) => !a.startsWith("--"));
  if (!["show", "register", "confidence", "resolve", "score"].includes(what)) { console.error("usage: naive bets [show [<id>]] | register <id> --by <person> | confidence <id> --p <0..1> --by <person> --data-seen <answer> | resolve <id> <happened|did-not-happen|mixed|unresolvable> --by <person> | score [--venture <dir>] [--json]"); process.exit(2); }
  process.exit(run("packages/naive/src/router/orchestration/bets.ts", [here(), ...args]));
} else if (cmd === "target") {
  // The target architecture (EE-266, packages/naive/src/engine/target.ts). show reads only; propose files a candidate
  // on the target's open decision; accept is a person's. gap compares each accepted part with its baseline
  // (EE-267, EE-269, packages/naive/src/engine/gap.ts), and its --propose files the gap decisions. recommend ranks
  // building blocks for the empty slots (EE-268, packages/naive/src/engine/borrowed-parts.ts) and adopts nothing.
  // patterns prints the pattern library itself (packages/naive/src/engine/patterns.ts).
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  const [said] = args.filter((a, i) => !a.startsWith("--") && !["--part", "--product", "--by"].includes(args[i - 1]));
  if (said !== undefined && !["show", "propose", "accept", "gap", "recommend", "patterns"].includes(said)) { console.error("usage: naive target [show] [--product <id>] | propose --part <file.json> [--product <id>] [--by <person>] | accept <part> --by <person> [--product <id>] | gap [--product <id>] [--propose] [--venture <dir>] [--json] | recommend [--propose] [--venture <dir>] [--json] | patterns [<catalog> | <catalog>/<block>] [--json]"); process.exit(2); }
  // The pattern library is the framework's, so it needs no venture: the script takes the working directory and ignores it.
  if (said === "patterns") process.exit(run("packages/naive/src/engine/patterns.ts", [process.cwd(), ...args.filter((_, i) => i !== args.indexOf("patterns"))]));
  if (said === "gap") process.exit(run("packages/naive/src/engine/gap.ts", [here(), ...args.filter((_, i) => i !== args.indexOf("gap"))]));
  if (said === "recommend") process.exit(run("packages/naive/src/engine/borrowed-parts.ts", [here(), ...args.filter((_, i) => i !== args.indexOf("recommend"))]));
  process.exit(run("packages/naive/src/engine/target.ts", [here(), ...(said === undefined ? ["show"] : []), ...args]));
} else if (cmd === "prereg") {
  // Pre-registrations: the plan for a test, fixed before it runs (EE-220,
  // packages/naive/src/router/orchestration/pre-registration.ts). register is a person's.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/router/orchestration/pre-registration.ts", [here(), ...(args.length ? args : ["show"])]));
} else if (cmd === "keys") {
  // Signing keys (docs/design/SIGNED_IDENTITY_2026-12-08.md, packages/naive/src/router/orchestration/keys.ts): list,
  // propose a key with its private half filed in this laptop's key store, bootstrap the first person key, activate
  // and revoke, each a person's signed act.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/router/orchestration/keys.ts", [here(), ...(args.length ? args : ["list"])]));
} else if (cmd === "workers") {
  // Digital workers (EE-235, packages/naive/src/engine/agents/workers.ts): the live workers, the count by role,
  // function and mode, their history, and deploying, activating, suspending, resuming and ending one. Activate and
  // resume are a person's, and so is promote.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/agents/workers.ts", [here(), ...(args.length ? args : ["list"])]));
} else if (cmd === "staffing") {
  // The specification gates and the staffing gate (EE-236, packages/naive/src/engine/staffing.ts). status reads only;
  // draft is a lead's; apply is a person's.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/staffing.ts", [here(), ...(args.length ? args : ["status"])]));
} else if (cmd === "owners") {
  // Who is accountable for each element of APQC's framework (packages/naive/src/engine/element-owners.ts, EE-187).
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  process.exit(run("packages/naive/src/engine/element-owners.ts", [here(), ...args]));
} else if (cmd === "activities") {
  // What the activity catalog's scores propose for this venture (packages/naive/src/engine/activity-proposals.ts, EE-169).
  const [what = "list", ...args] = rest.filter((a, i) => !(a === "--venture" || rest[i - 1] === "--venture"));
  // The activities a person performs by default for their kind (packages/naive/src/engine/activity-kinds.ts, EE-179).
  // With --judge it asks the judge for the kinds of the activities this venture has not assigned (EE-262).
  if (what === "defaults") process.exit(run("packages/naive/src/engine/activity-kinds.ts", args.includes("--judge") ? ["--venture", here(), ...args.filter((a) => a !== "--judge")] : args));
  // The briefing a person reads, APQC levels 1 and 2 (packages/naive/src/engine/activity-briefing.ts, EE-180).
  if (what === "briefing") process.exit(run("packages/naive/src/engine/activity-briefing.ts", [here(), ...args]));
  if (!["list", "propose"].includes(what)) { console.error("usage: naive activities [list|propose] [--venture <dir>] [--json], naive activities defaults [--function <id>] [--judge] [--json], or naive activities briefing [--venture <dir>] [--function <id>] [--json] (time spent is naive activity)"); process.exit(2); }
  process.exit(run("packages/naive/src/engine/activity-proposals.ts", [here(), what, ...args]));
} else if (cmd === "signals") {
  // The signal library (signal library design, build item 5): packages/naive/src/router/orchestration/signals.ts.
  const [what, ...args] = rest.filter((a, i) => !(a === "--venture" || rest[i - 1] === "--venture"));
  if (!["emit", "pull", "explain", "replay"].includes(what)) { console.error("usage: naive signals emit <type> --props '<json>' | pull | explain <signal id> | replay [--venture <dir>]"); process.exit(2); }
  process.exit(run("packages/naive/src/router/orchestration/signals.ts", [here(), what, ...args]));
} else if (cmd === "recipes") {
  // Starter recipes, eval plans and training feedback for a venture's recipes (packages/naive/src/engine/recipes/cli.ts).
  // That script reads --by, --weights, --gap, --min-gain and --json; the rest pass through. The knob search writes
  // through the router (packages/naive/src/router/orchestration/recipe-search.ts). A person's probe outcomes and the
  // estimate over them are packages/naive/src/engine/recipes/probe-outcomes.ts.
  const args = rest.filter((a, i) => a !== "--venture" && rest[i - 1] !== "--venture");
  if (args[0] === "search") process.exit(run("packages/naive/src/router/orchestration/recipe-search.ts", [here(), ...args.slice(1)]));
  if (args[0] === "outcome" || args[0] === "estimate") process.exit(run("packages/naive/src/engine/recipes/probe-outcomes.ts", [here(), ...args]));
  process.exit(run("packages/naive/src/engine/recipes/cli.ts", [here(), ...args]));
} else if (cmd === "sync") {
  // Offline sync with the business store (EE-178, packages/naive/src/engine/sync.ts). Refused in hosted mode.
  const args = rest.filter((a, i) => !(a === "--venture" || rest[i - 1] === "--venture"));
  const [what = "status", ...more] = args;
  if (!["link", "pull", "push", "reset", "status"].includes(what)) { console.error("usage: naive sync link <business> [--host <url>] | pull | push | reset --by <person> | status [--json] [--venture <dir>]"); process.exit(2); }
  const dir = here();
  // A push sends what this working copy changed, and an edit to a page is one of them, so the pages are read back
  // into the records first and the push carries the records.
  if (what === "push" && readsFolders(dir)) readBackPages(dir, false);
  process.exit(run("packages/naive/src/engine/sync.ts", [dir, what, ...more]));
} else if (cmd === "lint") {
  const [what, ...args] = rest.filter((a, i) => !(a === "--venture" || rest[i - 1] === "--venture"));
  if (what === "premises") process.exit(run("packages/naive/src/checks/premise-lint.ts", [here(), ...args]));
  if (what === "artifacts") {
    // The artifact lint (EE-231): a venture directory may be named in place of --venture.
    const named = args[0] && !args[0].startsWith("--") && isVentureDir(resolve(args[0])) ? resolve(args.shift() as string) : null;
    process.exit(run("packages/naive/src/checks/artifact-lint.ts", [named ?? here(), ...args]));
  }
  if (what === "report") process.exit(run("packages/naive/src/engine/lint-findings.ts", [here(), ...args]));
  console.error("usage: naive lint premises [<route>] [--drafts] [--json] [--propose] | artifacts [<venture dir>] [--json] | report [--by rule|role|harness] [--since <iso>] [--json]");
  process.exit(2);
} else if (cmd === "role") {
  // Role programs (EE-237): packages/naive/src/checks/role-check.ts. Outside a venture only the checks that need none run.
  const [what, ...args] = rest.filter((a, i) => !(a === "--venture" || rest[i - 1] === "--venture"));
  const named = args.filter((a) => !a.startsWith("--"));
  if (what !== "check" || named.length !== (args.includes("--all") ? 0 : 1)) {
    console.error("usage: naive role check <role> | --all [--venture <dir>] [--json]");
    process.exit(2);
  }
  const at = opt("venture") ? here() : findVenture();
  process.exit(run("packages/naive/src/checks/role-check.ts", [...args, ...(at ? [at] : [])]));
} else if (cmd === "copy") {
  // The site's words before the site (EE-216): packages/naive/src/functions/marketing-and-sales/marketing/copy.ts.
  const args = rest.filter((a, i) => !(a === "--venture" || rest[i - 1] === "--venture"));
  const [what = "gaps"] = args;
  if (!["gaps", "check", "draft", "one-shot"].includes(what)) { console.error("usage: naive copy gaps [--page <id>] | check | draft [--element <id>] [--propose] [--print] | one-shot --by <person> [--why <text>]   [--venture <dir>] [--json]"); process.exit(2); }
  process.exit(run("packages/naive/src/functions/marketing-and-sales/marketing/copy.ts", [here(), ...args]));
} else if (cmd === "typegen") {
  const { TOOLS } = await import("../mcp/server.ts");
  const { routes } = await import("../../router/router.ts");
  const out = join(repo, ".naive/types");
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, "tools.json"), JSON.stringify(TOOLS, null, 2) + "\n");
  writeFileSync(join(out, "routes.json"), JSON.stringify(routes().map((r: { route: string, actions: string[], kind: string }) => ({ route: r.route, actions: r.actions, kind: r.kind })), null, 2) + "\n");
  console.log(`wrote ${out}`);
  // Inside a venture, or with --venture, also the types its recipes import with `import type` (engine/recipes/types.ts).
  const venture = opt("venture") ? here() : findVenture();
  if (venture) {
    const { writeRecipeTypes } = await import("../../engine/recipes/types.ts");
    const { runVenture } = await import("../../core/effect/run.ts");
    const wrote = await runVenture(venture, writeRecipeTypes(venture));
    if (!wrote) process.exit(1);
    for (const f of wrote) console.log(`wrote ${join(venture, f)}`);
  }
} else if (cmd === "agent") {
  // list, brief and run for the function and lead agents (packages/naive/src/engine/agents/run.ts, EE-124).
  // --json, --print and --workflow pass through; a run whose --workflow is blocked is refused (EE-217).
  process.exit(run("packages/naive/src/engine/agents/run.ts", rest));
} else if (cmd === "new") {
  // A new venture: create-venture's questions and scaffold, so the whole lifecycle starts from this one command.
  process.exit(run("packages/create-venture/index.mjs", rest));
} else if (cmd === "export") {
  if (rest[0] !== "retrieval") { console.error("usage: naive export retrieval [<venture dir>] --out <folder> [--format jsonl|md] [--json]"); process.exit(2); }
  const args = rest.slice(1);
  process.exit(run("packages/naive/src/engine/retrieval-export.ts", args.length && !args[0].startsWith("--") ? args : [here(), ...args]));
} else if (cmd && cmd !== "help" && cmd !== "--help" && !rest.includes("--help")) {
  // Every other command is a record command: the routes, drafts, decisions and freshness over the router (EE-030).
  // They live in mentura.ts, and naive runs them, so one CLI covers the whole venture; mentura stays as an alias.
  process.exit(run("packages/naive/src/interfaces/cli/mentura.ts", [cmd, ...rest]));
} else {
  const lines = (file: URL, from: string): string[] => readFileSync(file, "utf8").split("\n").filter((l) => l.startsWith("//   ")).map((l) => (from ? l.slice(5).replace(from, "naive ") : l.slice(5)));
  const records = lines(new URL("./mentura.ts", import.meta.url), "mentura ");
  console.error([...lines(new URL(import.meta.url), ""), "", "Record commands (the same as mentura <command>):", ...records].join("\n"));
  process.exit(cmd && cmd !== "help" && cmd !== "--help" ? 1 : cmd ? 0 : 2);
}
