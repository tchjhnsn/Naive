# records

Up: [src](../README.md)

## What this is

The record types and the resolver for them: every `<name>.schema.json` the framework ships, the data model (`data-model.json`), the generated TypeScript types, the validator, the route table and the example ventures.
Code that reads a schema or the data model asks `index.ts` where it is instead of building the path from a folder name, so moving a file changes this module and no loader.
It imports nothing in the repository, and `node scripts/dependency-rules.ts` fails if it does.

The notes below the table are the per-type facts, one bullet per record type or group, with the decision that added it.

## Where things are

| Path | Holds |
|---|---|
| [`index.ts`](./index.ts) | `RECORDS` (the absolute folder that holds the record types, computed from the module's own place), `schemaFile(name)`, `dataModelFile()`, `readSchema(name)`, `readDataModel()`, `recordPath(stored)`, `listSchemas()`, `schemaNameOf(stored)`, `venturePaths(record)`, `recordsIn(root)`, `globRegExp(pattern)`, `pathKind(logicalPath, model)` with `KINDS`, and `APP_DATA_MODEL` with `mergeAppDataModel`. |
| [`tables.ts`](./tables.ts) | Records as tables, pure and importing nothing, so the HTTP API and the checkers both read it: `columnsOf(schema)` gives a record type's table columns (`id` first, then the schema's order, each typed text, number, boolean, date, datetime, select, tags, list or object, following local `$ref`s and marking required and nullable fields), `parseRowQuery` reads a row query (`filter=field:op:value`, `sort`, `q`, `page`, `per_page`) and `queryRows` turns a collection read into one page of rows. It moved here from the interfaces unit so a checker can read a schema's columns without importing the interfaces. |
| [`views.ts`](./views.ts) | Saved views: `viewProblems(view, schema)` checks a `saved-view` record against the columns `columnsOf` gives its record type, so a view is a definition and never code, and `listRouteOf` finds the record type's list collection in the route table. Pure: the caller reads the view and the schema, and `check-ventures.ts` and the HTTP API both call it. |
| [`views-test.ts`](./views-test.ts) | The saved-view schema's layout rules, `viewProblems` rule by rule against the product capability schema, and check-ventures failing a view that does not fit its record type on a copy of the software example. |
| [`document-catalog.schema.json`](./document-catalog.schema.json) | The document catalog's record type (EE-218), for the catalog at [`../functions/documents.json`](../functions/README.md): the formats a document may take, the rules for choosing one, the ladder each kind climbs (one chain, each rung naming the rung it comes after) and the kinds themselves, each with the records its sections read. A rung's `requires` is written in the shape EE-217's `prerequisitesOf` reads. [`artifact.schema.json`](./artifact.schema.json) gained `document_kind`, `format` and `approved_by`, so a check can tell which rung a rendered document sits on and whether a person approved it, and [`adapter.schema.json`](./adapter.schema.json) gained `documents`, the per-harness format-to-tool map, and later `hooks`, Naive's scripts a harness runs on its own events (EE-260). EE-230 added each kind's `style` (brand fields as `{ record_type, field }`), a section's `hole` in place of `from`, and an adapter's `artifacts` list (what the harness can produce, its formats and the skill or tool that makes it). A kind may name `made_by`, the one role that may list it among its artifacts (EE-238). EE-282 added a section's `write` beside `from` and `hole`, and `as` (text, list, table or entries) with `columns` and `items` for a bound section; a column field may start with `^` to read the record an item sits in. EE-300 made every field, `items` and column path a field path, so the patterns take `a.b`, `a[].b` for every item of a list and `a[key].b` for one. The document's own record, `document-passages`, is Markdown with no schema at `documents/<kind>.md` (route `documents/[id]`): the passage of each written section and each filled hole under its heading, with the section id in an HTML comment, so prose is kept as Markdown and facts as JSON. |
| [`examples/coaching/`](./examples/coaching/README.md) | The exemplar of a finished business folder: Steadfast Coaching, an invented online coaching service in Beachhead, holding 86 of the 128 business record types, all agreeing with each other, with a baseline provenance log |
| [`layers/`](./layers/) | Each layer's manifest (`layers/<layer>/layer.json`), its tooling list (`tooling/integrations.json`) and its references (`references/references.json`). They moved here from the layer folders at the repository root in EE-118 step 7, when the skills and templates went to the function modules in [`../functions/`](../functions/README.md). `layer.json` beside this README is the system layer's manifest. The purpose layer's manifest lists the strategy function's `competitor-research` and `pre-registration` skills. The 74 process group skills (EE-226) are listed by function: strategy's in the purpose layer, risk and compliance's and external relationships' in the governance layer, and every other function's in the operations layer. The purpose layer's references hold the standards Naive's own roles and the document catalog work to, among them ISO/IEC/IEEE 29148:2018 for the three requirements specifications and ISO/IEC/IEEE 29119-3:2021 for the test plan (EE-264), the second recorded with no url because iso.org refused the request that would have confirmed one. The operations layer's references hold ITIL 4 change enablement, the practice the change and release manager role works to (EE-273), DAMA-DMBOK, which the data steward works to, and the sources behind teams: Team Topologies, Domain-Driven Design and Lewis and Fowler's Microservices (EE-275). |

- `team.schema.json` is one team at `operations/teams/<id>.json` (route `operations/teams/[id]`, EE-276), a long-lived group as Team Topologies defines it: `name`, `topology` (stream-aligned, platform, enabling or complicated-subsystem), `mission`, `owns` (functions, record types and routes, its bounded context), `lead` (a role or a person), `members` as seats (`{ seat, worker?, person?, why? }`, several seats may share a role), `interactions` (`{ team, mode }`, with mode collaboration, x-as-a-service or facilitating) and `references`.
  It is a different fact from the team plan (`operations/team-plan.json`, EE-029), which lists each role the venture needs once by phase.
  `teamErrors` in `packages/naive/src/engine/agents/teams.ts` holds the rules over a set of teams and `packages/naive/src/checks/check-team.ts` runs them for every venture (`node packages/naive/src/engine/agents/teams-test.ts`).
- `party.schema.json` is one organization or person the business deals with, at `parties/<id>.json` (route `parties/[id]`).
  Master data: the party is named once, and `account.schema.json`, `customer.schema.json`, `investor.schema.json` and `supplier.schema.json` each point at it with an optional `party`, so each function's relationship record is a view over the one record.
  `kind` is organization or person, and the schema refuses the fields the other kind owns.
  It holds no contact details.
  `check-ventures.ts` fails a relationship record that names an unknown party and a person who is a member of anything but an organization (`node packages/naive/src/checks/parties-test.ts`).
- `saved-view.schema.json` is a declarative view over one record type, at `views/<id>.json` (route `views/[id]`): the record type it views, its fields, filters, sort and layout.
  It is checked against that record type's columns by `viewProblems` in [`views.ts`](./views.ts), never run as code, so `check-ventures.ts` and the HTTP API apply the same rules (`node packages/naive/src/records/views-test.ts`).
- `worker.schema.json` carries `team` (EE-277), the id of the team the digital worker sits on.
  A proposed worker may still take one; once the worker is live the field does not change, so a worker never moves team and never sits on two.
  `naive workers deploy <role> --team <id>` fills the team's first vacant seat of that role and writes the worker id into it.
- `worker-memory.schema.json` is one digital worker's own memory at `operations/workers/<id>/memory.json` (route `operations/worker-memory/[id]`, EE-277): `{ worker, entries: [{ at, by, text, source }] }`.
  The worker writes its own memory whenever it has reach and every other agent is refused before the schema (rule `worker-memory` in `packages/naive/src/engine/agents/reach.ts`); a person may write any of them.
  `workerTeamErrors` in `packages/naive/src/engine/agents/teams.ts`, run by `packages/naive/src/checks/check-team.ts`, fails a memory that names another worker.
- `research-method.schema.json` is the fixed list of research methods (EE-233), in the order they are worked: `standards`, `scientific`, `organizational`, `practitioner`, `stakeholder`, after evidence-based management's four sources with standards first.
  A schema that needs a method refers to it with `$ref`, as `reference.schema.json`'s required `method` does; code imports `RESEARCH_METHODS` and the type `ResearchMethod` from [`research-methods.ts`](./research-methods.ts), which reads the list from the schema.
  How to work each method is in the find-reference skill.
- `raw-source.schema.json` is one source at `raw/sources/<id>/source.json` (EE-070, EE-192).
  `fetched_at`, `url`, `archive_of`, `http_status` and `self_reported` are null when not known.
  `sha256` is the text, written by the router.
  A record from before EE-192 may omit the new fields.
- `venture.schema.json` names three layouts: flat, structured (EE-086) and src (EE-118 step 8, package folders under `src/<function>/` beside `public/`).
  `types/records.d.ts` is generated from the schemas.
- `evidence.schema.json` is one run of a check or eval (`evidence/results/<id>.json`).
  A test of a physical thing names the unit tested (`subject.article`, a serial), the `conditions` it ran under, and each result's `measured` values, each a quantity, a number, a UCUM unit code and an optional limit; `check-execution.ts` refuses a result that passes outside its limit.
  Units are not converted or checked against UCUM.
- `requirement.schema.json` is one requirement (`foundation/requirements/<id>.json`): its `owner` is one named person, and a requirement is never removed.
  Deleting one sets `status: "deleted"` with `deleted` (by, at, why, and the decision when one did it), so the deletion can be traced and the requirement added back; the schema refuses `deleted` on a live one and a deleted one without it.
  Readers skip a deleted requirement (`canonical.mjs`, the decision index, premise lint).
  The router has no delete action.
- `workspace.schema.json` and `venture.schema.json` each carry an optional `scope`, fixed to the scope level the record is (EE-264): `global` on a workspace, the tenant, and `project` on a venture, a resource in a resource hierarchy.
  It is optional, so a record written before that decision stays valid.
  The levels themselves, their Naive names and `scopeOf(dir)` are in [`../core/scope.ts`](../core/README.md), which sits below this folder, so the binding between the two is two type-checked lines in `packages/naive/src/core/scope-test.ts`.
- `venture.schema.json` `mode` (EE-193) is optional, `observed` or `run`.
  Absent is unknown and is not read as `run`.
  It is not the loop mode in `naive.config.json` (manual, ask or auto) and not `people.json` mode (solo or team).
  `packages/naive/src/engine/init-venture.ts` writes it with `--mode`.
  With no `--mode` the field stays absent.
  `packages/naive/src/checks/check-venture-mode.ts` judges it through `packages/naive/src/terms/conduct.ts`.
- `trace-span.schema.json` is one line of a venture's `traces/<session>.jsonl`, a span after the OpenTelemetry GenAI conventions, hash-chained (EE-121); `provenance-entry.schema.json` names the span a write ran in, and `naive-config.schema.json` turns traces on with `traces`.
- `provenance-entry.schema.json` also carries `rechained_from` (EE-177, offline sync): a line a working copy wrote offline that a push wrote again on top of the business store's chain keeps its own time, entity, activity, agent and sha256, takes `prev` and `hash` from the store's chain, and names in this block the `hash` and `prev` it had in the working copy's log and the `working_copy` it came from.
  `packages/naive/src/core/rechain.ts` writes the block and `packages/naive/src/platform/check-provenance.ts` refuses one that does not hold.
- `provenance-entry.schema.json` carries `confidence` (EE-257): the number an agent's write carried through the router, which the gate's confidence rules read.
  `confidence_by` says whether it is the agent's own or the judge's from the independent write check (`packages/naive/src/router/write-check.ts`), and `agent_confidence` keeps the agent's own number beside the judge's, never read by the gate.
- `provenance-entry.schema.json` carries `agent.token`: the id of the worker token the HTTP API checked (`packages/naive/src/platform/worker-tokens.ts`), so the line's `agent.id` is the worker the token was issued to and not a name the caller chose.
- `provenance-entry.schema.json` lists two more activities the code already wrote: `create`, a record written for the first time by code that knows it is new, and `port`, a folder moved into the venture whole.
  `data-model.json` names `packages/naive/src/platform/direct-writes.json` as a file that is not a record.
  It names `scripts/layers.json` and `scripts/layer-rules.json`, the layer check's map and its list of accepted wrong-way imports, the same way.
- `naive-config.schema.json` holds `durable.engine` (memory, sqlite or postgres; EE-161), read by `packages/naive/src/core/effect/durable.ts`.
  Each entry of `publish_lint.marks` is a name or an object with `name`, `private` (never public) and `why` (EE-214).
- `publish-terms.schema.json` is the marketing function's own publishing terms at `marketing/publish-terms.json` (EE-214): `marks`, each a `name` with optional `private`, `why` and `until`.
  It takes no severity and no waiver, which stay in `naive.config.json`, so the function that owns the words can only tighten the gate.
- `marketing-sitemap.schema.json` gives a section `draft_copy` (`text`, `status` of draft, ready or published, `sources`, `by`, `at`) and takes no other field, so copy lives in a field the publishing lint reads and an invented one is refused by name (EE-214).
- `naive-config.schema.json` holds `loops` (EE-183): `mode`, `functions` and `workflows`, each manual, ask or auto, and `set_by`, read by `packages/naive/src/engine/loop.ts`.
- Time boxes (EE-186).
  `time-box.schema.json` is one campaign or sprint at `operations/time-boxes/<id>.json` (route `operations/time-box/[id]`), in the operations layer with function null, data transactional and writer person: its kind, title, goal, `starts`, `ends`, status (active, closed or cancelled), the `functions` or `workflows` it covers (at least one of the two), and an optional `loop_mode`, which requires `set_by`.
  It is open while active, from `starts` until `ends`, unless every one of its `exit_criteria` is met.
  A write whose end is not after its start is refused.
  `exit_criteria` say what must be true for it to close, beyond its end date (EE-264): each has an id, a plain statement and how it is judged, by a record route that must be live, by a goal measure `<goal>/<measure>` against a `threshold` (`direction` at-least or at-most), or by a person, whose `confirmed_by` the schema allows on that kind alone.
  A status of closed or cancelled requires `closed_by`, the person who ended it and when, and only a person writes the record at all.
  The verdict is [`../engine/time-box-exit.ts`](../engine/time-box-exit.ts), which fails closed.
  `function-workflow.schema.json` gives a trigger an optional `during`, campaign or sprint: the workflow is due only while such a time box is open that covers it.
- Product capabilities (EE-224).
  `product-capability.schema.json` is one capability of a product, or a category of them, at `product/capabilities/<id>.json` (route `product/capabilities/[id]`), in the purpose layer with function products and data master: its `name`, the `product` it belongs to, its `kind` (category or capability), its `parent` category (null for a category directly under the products function; a capability always has one), the agent role that `owner`s it and its `status` (live, building or retired).
  An app reads it to staff a capability agent and to give a site container its owner.
  `check-ventures.ts` checks the tree across files.
  The example venture relay has two (`product/capabilities/`).
  Since EE-228 a capability may name the `goals` it serves (a goal id or `goal/measure`), the `requirements` it meets and a person's `rice` inputs (reach, impact on Intercom's 0.25 to 3 scale, confidence 0 to 1, effort in person-months, `set_by`, `at`), and `bug.schema.json` gains `capability`, the capability a bug breaks; all are optional, and `check-ventures.ts` checks that each names a record of the venture.
  The feature report reads them ([`../engine/feature-report.ts`](../engine/feature-report.ts)).
- Version scopes (EE-264).
  `version-scope.schema.json` is the cut of a product's vision that one version ships, at `product/versions/<id>.json` (route `product/versions/[id]`), in the purpose layer with function products and data master: a `version` held to Semantic Versioning 2.0.0 by that standard's own pattern, the `product` it belongs to, the `vision` it cuts from (the statement it reaches, and optionally the `record` that holds it and the measures it serves), `includes` (at least one capability or requirement id), `excludes` (each with `why` and optionally the `planned_for` version), a `status` (proposed, committed, shipped or superseded), `committed_by` and `committed_at`, `shipped_at` and `superseded_by`.
  Release planning and the product vision stay apart: the vision names no version, and the scope names one.
  Only a person commits what a version ships, so the router holds an agent's write that commits, ships or supersedes a scope as a draft (`versionScopeCommits` in [`../engine/version-scopes.ts`](../engine/version-scopes.ts)), and `check-ventures.ts` checks the cut across files.
  The example venture relay has one (`product/versions/`).
- Authorship (EE-264).
  `product.schema.json` and `artifact.schema.json` each gain two optional fields: `license`, an SPDX license expression (reference `spdx-license-list`), and `contributors`, each one `contributor.schema.json`, the part schema both reference.
  A contributor is a `kind` of person or agent, an `id` (a person of the venture when the kind is person, the role that ran the agent when it is agent) and the `roles` it holds, one or more of the 14 CRediT roles of ANSI/NISO Z39.104-2022 (reference `niso-2022-credit`).
  The 14 ids are written once, as that schema's enum, so `packages/naive/src/checks/check-authorship.ts` reads the taxonomy from the schema instead of keeping a second copy.
  `spdx-licenses.schema.json` is the committed SPDX release the expressions are read against, `packages/naive/src/functions/spdx-licenses.json`: the licence, deprecated and exception identifiers of one SPDX License List release with its version, its date and its reference source, and no licence text, name or URL.
  Both fields are optional, so a venture that records neither still validates.
- Pre-registration (EE-220).
  `pre-registration.schema.json` is the plan for one test at `foundation/pre-registration/<id>.json` (route `foundation/pre-registration/[id]`), in the purpose layer with function strategy, data master and decision class `strategy-or-constitution`: a `thesis` (a statement and what would falsify it), `assumptions` each with `criticality` and `uncertainty`, a `method` (who, how many, recruitment, what is asked or observed), `measures` each with a `threshold` (operator, value, who set it) and the `judged_by` date, `exclusions` (what does not count as evidence), `on_pass` and `on_fail` (persevere, pivot or stop, with what that means), then `deviations`, `results`, a `verdict`, and `supersedes` with `supersede_reason`.
  An optional `experiment` names the catalog entry the plan was drafted from (`naive prereg draft <id> --experiment <catalog id>`), frozen with the rest at registration, so a subphase running several experiments at once tells each plan's result and verdict from the next.
  Status draft, registered, judged, superseded or withdrawn.
  A draft is asked only for its thesis, and registering it is what requires the rest: the registered branch of the schema asks for the assumptions, the method, a threshold and a date on every measure, an exclusion, both actions and who registered it when, so no agent is pushed into inventing a threshold to satisfy a draft.
  From registration on those fields never change; `packages/naive/src/engine/pre-registration.ts` holds that rule, the router applies it to every write and `packages/naive/src/checks/check-pre-registration.ts` compares each one with the version in the blob store.
- Bets (EE-221).
  `bet.schema.json` is one strategic claim at `foundation/bets/<id>.json` (route `foundation/bets/[id]`), in the purpose layer with function strategy, data master and decision class `strategy-or-constitution`: a `kind` (`empirical`, `forecast`, `causal`, `premise` or `selection-rule`), the founder's own `statement`, and then either a `claim` (population, measure, comparator, `threshold` with who set it, `compared_with`, `resolves_by`, source and denominator) or, for a selection rule alone, a `rule` (`back`, `do_not_back` and an `observable_test`).
  The schema holds those apart: a selection rule must carry the rule and must not carry a claim, and every other kind the reverse.
  Then `falsified_by` (what would show it wrong, with a date), `premises` (ids of bets of kind `premise`), `rivals` each with the statement and what `separates` it, `evidence` each with `supports` true or false, `confidence` each with `p`, `set_by`, `at` and `data_seen` (the OSF template's five answers, from `before-data-exists` to `after-analysis`), a `resolution` (outcome `happened`, `did-not-happen`, `mixed` or `unresolvable`, what was observed, when and by whom), `intends_to_cause`, `used_by`, `owner`, `registered_at` and `registered_by`, and `supersedes` with `supersede_reason`.
  Status proposed, registered, supported, weakened, refuted, superseded or withdrawn; a registered status asks for who registered it when, a verdict asks for the resolution, and a supersede asks for both sides and a reason.
  `packages/naive/src/engine/bets.ts` holds the lifecycle, the fixed sentence per kind and the freeze, the router applies it to every write and `packages/naive/src/checks/check-bets.ts` compares each frozen field with the version in the blob store.
- Target architecture (EE-266).
  `target-architecture.schema.json` is what the maker means the business or one product to be: `foundation/target/business.json` (route `foundation/target`) and `foundation/target/products/<product>.json` (route `foundation/target/products/[id]`), in the purpose layer with function strategy, data master and decision class `strategy-or-constitution`.
  A `level` (business or product), on a product target the `product` and the `parent` (`foundation/target`), and `parts`, each with an `id`, a `slot` (a Venture Anatomy sub-matrix and optional cell, a Product Anatomy column, or a linked `record` route of the telos, a goal, a requirement or a bet, never copied), a `value` in the maker's words (absent for a linked record), an `origin` (original, or adopted with the block `<catalog>/<block>`), `why`, and `accepted_by` with `accepted_at`, each requiring the other.
  `concept_of_operations` is one part that links the telos (ISO/IEC/IEEE 29148).
  Only a person accepts a part: the router refuses an agent's write of either field ([`packages/naive/src/router/target.ts`](../router/target.ts)).
  The baseline and the gap have no record type: [`packages/naive/src/engine/gap.ts`](../engine/gap.ts) reads them on each call (EE-267, EE-269), and a gap decision is a decision record.
  A gap whose slot the current phase gate reads holds the phase change ([`packages/naive/src/engine/lifecycle.ts`](../engine/lifecycle.ts)).
  Borrowed parts for an empty slot have no record type either: [`packages/naive/src/engine/borrowed-parts.ts`](../engine/borrowed-parts.ts) files them as candidates on a decision record, `target-borrow-<slot>`, each a part with origin adopted (EE-268).
- Meetings (EE-200).
  `meeting.schema.json` is one meeting at `operations/meetings/<id>.json` (route `operations/meeting/[id]`), in the operations layer with function null, data transactional and writer any: a `goal` and `outcome_expected` stated before it opens, `called_by`, `attendees` (people and agents), an `agenda` worked in order whose items may name a `step` of the `workflow` it walks, each item pending, done, skipped or handed-off, then `minutes`, the `outcome`, per-attendee `takeaways` and the `recording`.
  Status planned, open, closed or abandoned; an open meeting has `opened_at`, and a closed one has its outcome, `closed_at` and no pending item.
  A command that runs a meeting is not built in Naive.
- `naive-config.schema.json` holds `sync.host`, the business store `naive sync link` signs in to when `--host` is not passed (EE-178), read by `packages/naive/src/engine/sync.ts`.
  No token lives there: it goes to the operating system's keychain.
  The data model's `files` give `instance/**/.naive/sync.json` the kind derived, because one working copy's sync state belongs to that copy alone and a full pull rebuilds it.
- `naive-config.schema.json` holds `phase_gates` (EE-156): `preset` (lenient, standard or strict), `enforce` (lifecycle advance refuses a fail-closed shortfall), `items` (per phase and gate item, `min` and `boundary`), `count_levels` (the interview counts that reach low, moderate and high, in place of the policy file's), `staleness_months` (how old evidence may be before it drops a level, default 18) and `ambiguity` (EE-264: `set_by` the person who set the lines and when, and `max`, the highest ambiguity rate each record type may hold, a share of 0 to 1 per record type the premise lint rates; Naive ships none, so with no line the `unambiguous` item is reported as not set), read by `packages/naive/src/engine/phase-gate.ts`.
  `packages/naive/src/engine/gate-calibration.ts` proposes the last two from the venture's market and industry (EE-157).
  `gate-calibration.schema.json` is the shape of its rules file, `packages/naive/src/phases/gate-calibration.json`.
  `validation-plan.schema.json` is a venture's `validation/plan.json`, the assumptions each with its test, pass result and date, which the gate's coverage item reads.
- `naive-config.schema.json` holds `artifact_lint.rules` (EE-231): each design rule of the artifact lint (`style-filled`, `voice-terms`, `heading-levels`, `length`) `off`, `warn` or `error`, and `set_by`, read by `packages/naive/src/checks/artifact-lint.ts`; a protocol rule cannot be named there.
  `artifact.schema.json` gains optional `role` and `harness`, the role that made the artifact and the harness adapter that rendered it, which the lint names on each finding.
  `lint-finding.schema.json` is one line of `.naive/lint-findings.jsonl`, the log the publish lint and the artifact lint share: `lint`, `rule`, `severity` and `message`, and for an artifact its `family`, path, `kind`, `role` and `harness`.
- `naive-config.schema.json` holds `judge` (EE-252): `send` lets a judgment's state leave the machine for the judge, and the schema requires `set_by` naming the person who turned it on when `send` is true (EE-253), read by `judgeConsented` in `packages/naive/src/engine/caching.ts`.
  `beta.jev` still lets feedback routing alone send, and requires `set_by` the same way.
- `naive-config.schema.json` holds `cascade` (EE-263): `set_by` a person, and under `sites.copy-draft` the environment variables holding the cheap model's command (`draft`) and the stronger one's (`escalate`, default `NAIVE_AGENT_CMD`), each matching `^NAIVE_[A-Z0-9_]+_CMD$` so the config never holds a command line.
  `packages/naive/src/engine/cascade.ts` reads it; running the cascade in copy drafting is not built.
- `judge-question.schema.json` is one judge question (EE-253): a Noul, a Choice (1 to 255 options), a Score (2 to 10 levels) or a Box.
  The judge protocol's question types in `packages/naive/src/core/judge-protocol.ts` are generated from it.
  `question-file.schema.json` is a question file (record type `question-file`, `<site>.questions.json` beside the module that asks it): its site, module, detector, the line in force (Typesafe's default, yes 0.7 and no 0.3, or another with a reason), whether the state may leave the machine with a redaction note, the fills its placeholders take, and its questions, each a judge question or an open choice whose options are filled at the call.
  `packages/naive/src/checks/check-judges.ts` checks every one.
- `judge-answer.schema.json` is one line of `<venture>/.naive/judge-answers.jsonl` (EE-252): a judgment request the judgment cache answered, with its site, question ids, the versioned model, the input tokens, and which questions were cached, asked and unanswered.
- `lint-finding.schema.json` takes `lint: "role"` (EE-237): a finding of a role's program of checks (`packages/naive/src/checks/role-program.ts`), which names the `role` whose program ran and the rule's `family`.
- `detector.schema.json` is one yes or no call a venture makes on evidence (`governance/detectors/<id>.json`), after signal detection theory: its question, impact tier, where its signals come from (`evidence.sources`: a source of the venture and the route of the records read there), sensor, criterion, the costs of the four outcomes and the base rate.
  The tier sets the default costs: at low a miss costs the same as a false alarm, at costly three times as much, and a one_way_door detector has no costs and the criterion `route: person`, so every call goes to a person.
  `detector-trial.schema.json` is one line of the detection ledger beside it (`<id>.trials.jsonl`): a trial (score, criterion in force, call) or a resolution (hit, miss, false-alarm or correct-rejection, and who settled it), hash-chained like the provenance log.
  `evidence.scale.yes_when` is `above` (the default: a score at or above the yes line is yes) or `below` (a score strictly below it is yes, as the gate holds a write), and a trial copies it into its criterion; scores are never inverted.
  A line Naive ships, chosen by hand in Naive and not by a person of the venture, is `set_by: "default"`; those defaults are in `packages/naive/template/governance/detectors/`.
  The example is `examples/software/ventures/relay/governance/detectors/`.
  An optional `assign_to` names the role a yes call's decision is put to, as a seam detector names the lead whose portfolio spans the seam; `decision-record.schema.json` carries it as `assigned_to`, and the trial the decision settles as `detector_trial` (lead agents build item 6).
- `standard.schema.json` (EE-150): one outside standard per file at `packages/naive/src/terms/standards/<id>.json`, with its status, the nouns and record types that use it, and its gaps.
  See [the standards catalog](../terms/standards/README.md).
- `decision-record.schema.json` carries `duplicate_of`, `withdrawn_by` and `withdrawn_at` on a decision a person withdrew, `duplicate_of` naming the decision that asks the same question (EE-185).
- `decision-record.schema.json` carries `candidates` and `reopened` (EE-211).
  A candidate is one idea for the record the decision decides: an id, a label, a `why`, `proposed_by` (a person or an agent), `evidence`, and either `body`, the whole proposed record, or `patch`, the fields it proposes, never both; a candidate with neither is an option with provenance whose label merges as the answer.
  Any number coexist while the decision is open, so an undecided record holds several ideas at once, which a record type with no options of its own, a goal or a requirement, could not do before.
  A withdrawn candidate keeps `withdrawn_by`, `withdrawn_at` and `withdrawn_why` and is never removed.
  `reopened` is one entry per reopen: the version, the answer it held, who, when, in which phase, why, and `override` when the person reopened it past Validation or reopened a one-way door.
  The rules are in `packages/naive/src/engine/decision-candidates.ts` and the doors in `packages/naive/src/engine/decisions.ts`.
- `goal.schema.json` is a durable record (EE-210), like the decision ledger: `status` (proposed, active, met, missed, dropped or superseded, defaulting to proposed so a goal written before the ledger stays valid) with `status_by` and `status_at`, the goal it serves (`parent`), the goals it replaces (`supersedes`, `superseded_by`), a `due` date, where it came from (`sources`) and the `result` it was settled on.
  Three invariants are in the schema: a superseded goal names its successor and only a superseded goal has one, and a met or missed goal has a result.
  `packages/naive/src/engine/goals.ts` holds the lifecycle and the write rule the router applies, and `packages/naive/src/checks/check-goals.ts` the links between goals and the requirements that derive from them.
- `decision-record.schema.json` carries `sync_conflict` on a decision offline sync files (EE-175): the record file, the path, the base, local and store values and who wrote each.
  A person answers `store`, `local` or a value of their own as JSON, and merging the decision writes it at the path (`packages/naive/src/platform/sync-apply.ts`).
- `decision-record.schema.json` carries `phase_change` on a decision that records a lifecycle phase change (EE-264): the `kind` of gate outcome, after Cooper's Stage-Gate (go, kill, hold, recycle), the phase it came `from`, the phase it went `to`, and the `gate_items` of the phase it left that motivated it, by id.
  Only `recycle` is built, a person's move back to an earlier phase, written as a decided decision by `naive phase recycle` ([`lifecycle.ts`](../engine/lifecycle.ts)) because the person has made the move; go is a plain advance and records no decision of its own, and kill and hold are not built.

- `decision-record.schema.json` `decision_maker` is a person id or a role id, or null when the in-venture maker is unknown (EE-193).
  Absent means the same as null.
  It is not the actor, and nothing fills it with the founder or the agent.
  `people.schema.json` `mode` is `solo`, `team` or null (null means ownership is not known; `solo` still means one person owns every function), and a person may set `reports_to` to another person's id or null.
  `venture.schema.json` `mode` is `observed` or `run` when a later write sets it, and a function `owner` may be null.
  `founder.schema.json` `joined` is a date or null.
  An observed venture leaves it null unless `joined_source` names where the date came from.
  `calendar.schema.json` `owner` may be null.
- `capability-cluster.schema.json` and `connection.schema.json` (lead agents, build plan item 7, docs/design/LEAD_AGENTS_2026-11-08.md).
  The catalog at `packages/naive/src/functions/it/capability-clusters.json` lists the whole-venture monorepo thesis's six capability clusters, the functions (`departments.json` ids) that depend on each and the gap kinds that justify an outside tool (regulated authority, a network or money rail, a runtime, a UI preference); every object allows only its listed properties, so a vendor field fails the schema.
  A `connection` (`it/connections/<id>.json`, function it, owned by the it package) is one outside system a venture connects under the thesis's eight-point contract: `authoritative_for` (source map rules named by record type and attribute, since rules carry no id), `sync` (default tool to repo, references only), `access` reads and writes with scopes, signed `events`, `external_id` with provenance and last-synced time, `actions` each naming its approval class, `idempotency` with retries and reconciliation, `exit`, and `failure` (what goes stale, blocks or degrades).
  It optionally names its `integration`.
  `packages/naive/src/checks/check-connections.ts` checks what the schema cannot.
- `handoff.schema.json` names the method the work runs under in `method` (EE-154): the framework (`mad`, the only one with a contract), the path to its record from the venture, the part of the project and the templates as `<id>@<version>`.
  `assignment`, from MAD before its restart, stays and is not checked.
- `tool-catalog.schema.json` (EE-163).
  The catalog at `packages/naive/src/functions/tools.json` is a taxonomy of function (a `departments.json` id), APQC level 2 process group and tool.
  A tool names the record types it reads and writes, which must be in the data model, and the ones it proposes, which must not be; a tool with function null is universal.
  It names no vendor.
  Its process groups carry the hierarchy ids, names and element ids of APQC's PCF 8.0 (EE-166).
  `packages/naive/src/checks/check-tools.ts` checks it across files, and `packages/naive/src/checks/check-pcf.ts` fails when a process group differs from `pcf.json`.
- `language-rubric.schema.json` (EE-189).
  The rubric at `packages/naive/src/functions/it/language-rubric.json` holds criteria for judging which programming language fits a system, each with a question, why, the ISO/IEC 25010:2023 characteristics it serves, described levels on a 0 to 4 scale, a default weight that is an unvalidated prior, an optional `gate` (a 0 rules a candidate out) and reference ids as `sources`, and worked examples: a system, its target, optional `weights` and `must` for that system, candidates scored with a reason for each score, the person's choice and the decisions that record it.
  `packages/naive/src/checks/check-language-rubric.ts` checks what the schema cannot (weights sum to 1, sources and decisions resolve).
- `visibility-rubric.schema.json` (EE-222).
  The rubric at `packages/naive/src/functions/it/visibility-rubric.json` holds criteria for judging how far a tool gives the system visibility of an activity and how far the venture owns the record, each with a question, why, the ISO/IEC 25010:2023 characteristics it serves, described levels on a 0 to 4 scale, a default weight that is an unvalidated prior, reference ids as `sources`, an optional `gate` (a 0 rules a candidate out) and an optional `blind_spot` (a 0 means the tool records nothing, which is flagged and never rules a candidate out).
  It also holds the `channels` an activity is performed on, each with clauses on the words of its statement as the activity catalog's `kinds` hold them (one channel is the `default` and names none), and the `tool_kinds` that capture each, with prior scores and a reason per score, named as kinds and never as vendors.
  Worked examples name an activity, its channel, the candidates, optional `weights` and `must`, the person's choice and the decisions that record it.
  A venture's own `weights` and `must` live under `visibility` in `naive-config.schema.json`.
  `packages/naive/src/checks/check-visibility-rubric.ts` checks what the schema cannot.
- `anatomy-parts.schema.json` and `anatomy-profiles.schema.json` (EE-302, the element anatomy).
  The parts at `packages/naive/src/functions/anatomy-parts.json`: groups, and parts each with its group, definition, where the framework and a business hold it, and the element graph's node kinds and edges in kebab case.
  The profiles at `packages/naive/src/functions/anatomy-profiles.json`: the levels, performers and outcomes, and rules each naming a part, levels, performers (agent or person), an outcome (required, inherited, not-at-level or person-performs) and why.
  `check-anatomy.ts` holds them to each other.
  They are not `anatomy-cell.schema.json`, which is the Venture Anatomy Matrix's cell (EE-157).
- `container-catalog.schema.json` (EE-280).
  The layout role's container catalog at `packages/naive/src/roles/web-and-digital-interface-designer/containers.json`: the `stack` (framework, components, styling and the forbidden frameworks with the imports and classes that give each away), the fixed `layouts` each with one sentence, and the `kinds`, each a component name with its landmark (`section`, `header` or `footer`), its layout, what it is for, the chrome items it `holds`, and its slots (id, the element its words render as, the message kinds it takes by `$ref` to `marketing-message.schema.json#/$defs/kind`, and whether it is required).
  `marketing-message.schema.json` keeps its kind enum in `$defs.kind` for that reference.
- `pattern-catalog.schema.json` (EE-268).
  One catalog of the pattern library at `packages/naive/library/patterns/<catalog>.json`: its standard (TOGAF 10's term, architecture building block, with a reference id), its source, its attribution and its blocks.
  Each block has an id, a name, the slot it fills (`submatrix`, a Venture Anatomy Matrix sub-matrix id, and an optional `aspect`), a summary in Naive's own words, `requires` and `conflicts` by block id, `instances` (companies that use it, with a url or a reference, kept as evidence) and a `pointer` to the source's entry.
  `packages/naive/src/checks/check-patterns.ts` checks it across files.
  `vocab/business-models.json` now names the St. Gallen catalog in `catalog` and keeps only its `extras`, so the 55 ids are written once.
  `naive target recommend` (`packages/naive/src/engine/borrowed-parts.ts`) short-lists a catalog's blocks by their slot, `requires` and `conflicts` for an empty slot of the business target.
- `experiment-catalog.schema.json`.
  The experiment catalog at `packages/naive/src/functions/strategy/experiments.json`, in the purpose layer with function strategy, level method and data reference: the ways a venture tests a business idea.
  The structure is Bland and Osterwalder, *Testing Business Ideas* (Wiley, 2019), whose Experiment Library gives the 44 experiments, their eight `types`, their scores and their themes; *The Real Startup Book* is the second source.
  The catalog names its `source` (a reference id), `book_experiments` (44, the cap on experiments naming that source, so one from another book does not spend it), its four `scales` on 1 to 5, its three `themes` and its `types`, each in one phase.
  Each experiment names its `type` and that type's `phase`, the themes it tests, its `cost`, `setup_time`, `run_time` and `evidence_strength`, whether it is `public`, the `page_kind` it needs on the venture's own site or null, the record types a run `writes`, a `sources` list (each entry the name that book gives it, a `match` of `same-name` or `same-method`, a locator and a url) and a `pre_registration` template in the shape `pre-registration.schema.json` requires of a registered plan (EE-220), whose every measure carries an `example_threshold` and never a `threshold`, because Naive ships no threshold, and whose every assumption carries the `criticality` and `uncertainty` that record requires.
  Check-experiments.ts turns each template into that record, with every example_threshold becoming a threshold and the envelope a venture fills in supplied, and validates it, so the shape is checked and not merely claimed.
  `title_confirmed` and `scores_estimated` say what a person has read in a book, and each needs a source with a locator.
  Only names, links, scores and Naive's own descriptions are stored, never a source's text.
  `packages/naive/src/checks/check-experiments.ts` checks it across files.
- `capability-registry.schema.json`.
  The capability registry at `packages/naive/src/engine/capabilities.json`, in the operations layer with function strategy and level method: what each capability a subphase's exit unlocks covers.
  Each entry names its `id` (as a subphase's `unlocks` names it), a `title`, `what` the venture may do once it is open in one sentence a founder reads in a refusal, the `routes` it covers as route patterns, the `workflows` it opens, an optional `requires` `$ref`ed from `function-workflow.schema.json` for what it needs beyond its checkpoint, and a `note`.
  Which checkpoint unlocks a capability is not here: that is the subphase's own `unlocks` in `packages/naive/src/phases/<id>/phase.json`, and `packages/naive/src/checks/check-capabilities.ts` holds the two sets to each other both ways.
  `packages/naive/src/engine/capabilities.ts` reads it as the router's route lock.
- `activity-catalog.schema.json` (EE-164).
  The catalog at `packages/naive/src/functions/activities.json` lists the scales an activity may be scored on and the activities: each an O*NET task statement under an APQC level 2 process group, optionally a level 3 process from `packages/naive/src/functions/pcf.json`, with a scope that is cross-industry or one NAICS code, an optional source reference, and optional ratings, which require `rated` (who, when, on what basis).
  `packages/naive/src/checks/check-activities.ts` checks it across files.
  `proposal_rules` (EE-169) are optional: each rule is `{id, when, asks, basis}`, where `when` lists lines on scales (`{scale, at_least?, at_most?}`), `asks` is the question for a person and `basis` says why the lines sit there.
  `naive-config.schema.json` has `activity_proposals.rules`, a venture's own lines per proposal rule: `off`, or `{ when }` in the shape of the catalog's lines (EE-170).
  `activity-assignments.schema.json` is the venture's `operations/activity-assignments.json`: per activity id, `performer` (agent or person) and `approval` (person or none), written by merging a decided activity proposal (EE-172).
  A proposal rule's optional `sets` in `activity-catalog.schema.json` names which of the two its answer sets.
  A function agent's brief for the venture carries the assignments of its function's activities (EE-173, `packages/naive/src/engine/agents/assignments.ts`).
  An assignment's key is a catalog activity or the hierarchy id of an APQC level 4 activity such as `3.5.1.6` (EE-176), which is what the shipped workflow steps name; a person writes those through `operations/activity-assignments`, and no rule proposes them.
  The catalog's `kinds` (EE-179) say which activities a person performs by default: each kind is `{id, performer, when, basis}`, where `when` is a list of clauses of `verbs`, `terms` or both, read against the first word and the later words of an activity's statement.
  The record holds no default: an activity the venture has not assigned takes its kind's.
- `function-workflow.schema.json`: a step with `consider` is one to consider, not one the workflow requires, and says `why` and optionally `when` (EE-181).
- `function-workflow.schema.json`: an optional `subject` says what one run is about, for a workflow that runs once per thing rather than once for the venture: what the subject is (`kind`), the file in this repository whose list holds the subjects (`from`) and the array in it (`list`), and what naming one means.
  `naive workflow run <function>/<workflow> --for <id>` names it, every step's task carries it, the run is keyed by it and the run log line records it as `for` (`packages/naive/src/engine/workflow-subject.ts`).
  `strategy/run-experiment` is the first: one run per experiment of the catalog.
- `function-workflow.schema.json`: every workflow has a `goal`, what one run must make true in one sentence, and `measures`, the telos measure kinds the run moves, which `packages/naive/src/checks/check-functions.ts` holds to a subset of its function's in `function.json` (EE-215).
  A trigger's `cadence` is required for `schedule` and refused elsewhere, and its `route` is required for `event` and refused elsewhere, so neither kind can be written in a shape that is never due.
- `function-workflow.schema.json`: an optional `process` names the APQC level 3 process the workflow performs, by hierarchy id; `packages/naive/src/checks/check-pcf-coverage.ts` holds it to the function's category, one workflow per process per module, and every step's activity under it (EE-226).
- Prerequisites (EE-217).
  `function-workflow.schema.json` gives a workflow, and a step of its own, an optional `requires` with three lists: `records` (routes whose record must be live, never a held draft), `meetings` (`<function>/<workflow>`, a meeting record closed with its goal reached, EE-200) and `decisions` (decision ids a person has decided).
  It is read fail closed by `packages/naive/src/engine/prerequisites.ts`, and `packages/naive/src/checks/check-functions.ts` holds every ref to a real record route, workflow or decision id and refuses a cycle.
  `naive-config.schema.json` holds `prerequisites`, a venture's own lines: `set_by` is required and names a person, so only a person opens a lock, and `workflows.<function>/<workflow>` carries `off` (entries to take off, by ref or as `"<kind> <ref>"`) and `records`, `meetings` and `decisions` to add.
  `provenance-entry.schema.json` carries `override`: a person's explicit override of a fail-closed rule, with the `rule`, the person who passed it in `by`, the `why` and the `missing` list at the time.
  An agent never writes one.
- `function-workflow.schema.json`: a step may name the `activity` it performs, the hierarchy id of an APQC level 4 activity in `packages/naive/src/functions/pcf.json` or the id of an activity in `packages/naive/src/functions/activities.json` (EE-168).
  `packages/naive/src/checks/check-functions.ts` checks it sits under the function's APQC category.
- `function-workflow.schema.json`: every step names its `engine`, code, judge, generate or person, what decides its output (EE-254), and a judge step, and only one, carries `judge`: its `questions` (inline, each with an id, a type of Noul, Choice, Score or Box, options or `options_from` for a Choice, and criteria; or the path of a question file) and its `detector`.
  `packages/naive/src/checks/check-functions.ts` holds the engine rules in `packages/naive/src/engine/step-engine.ts`.
- `department-catalog.schema.json` (EE-047, EE-199).
  `packages/naive/src/functions/departments.json` lists the 13 functions.
  Each `apqc` entry has the category's hierarchy id, its PCF 8.0 name and its element id from `pcf.json`.
- `pcf.schema.json` (EE-165).
  `packages/naive/src/functions/pcf.json` is APQC's Process Classification Framework: its version, edition (cross-industry only), month published, a reference source, APQC's required attribution verbatim, and every element of levels 1 to 5 as `{id, name, pcf, level}`.
  A category's id ends in `.0`; below it each part counts from 1.
  Element ids (`pcf`) are not required to be unique, because APQC repeats a few.
  `scripts/import-pcf.ts` writes the elements and `packages/naive/src/checks/check-pcf.ts` checks them across elements.
- `onet.schema.json` (EE-232).
  `packages/naive/src/functions/onet.json` is a compact O*NET reference: the release, the month published, a reference source, O*NET's CC BY 4.0 attribution, every detailed work activity as `{id, title}` and every occupation as `{code, title, dwas}`.
  An empty reference is valid.
  `scripts/import-onet.ts` writes it.
- `naics.schema.json` (EE-278).
  `packages/naive/src/functions/naics.json` is the NAICS reference: the version, a reference source and every code from two to six digits as `{code, title, level}`.
  A range such as 31-33 is one level 2 code, and the three-digit codes whose first two digits it holds are under it.
  `scripts/import-naics.ts` writes it and `packages/naive/src/checks/check-naics.ts` checks it across codes.
- `pcf-roles.schema.json` (EE-232).
  `packages/naive/src/functions/pcf-roles.json` is the element side of the links between roles and PCF elements: the PCF version, APQC's attribution, and each linked element with its roles and their RACI part.
  `scripts/pcf-roles.ts` generates it from the roles' `pcf` fields and its `--check` fails when it is stale.
- `element-owners.schema.json` (EE-187) is the venture's `operations/element-owners.json`: per element of APQC's framework, by its hierarchy id at any level (`3.0`, `3.5`, `3.5.1.6`), the accountable owner, either `{ role }` (a role template id or `<function>-agent`) or `{ person }` (a name), never both.
  An element with no entry takes its parent's owner, and `packages/naive/src/engine/element-owners.ts` resolves the rest.
- `lean-canvas.schema.json` is the Lean Canvas definition (EE-155), `packages/naive/src/functions/strategy/lean-canvas.json`: nine boxes, each naming the record type and attribute it references; `venture.schema.json` core gains `unfair_advantage`, which the canvas's unfair-advantage box reads.
- The customer problem hierarchy (EE-219, `docs/design/PROBLEM_HIERARCHY_2026-11-26.md`).
  `validation-problem.schema.json` keeps one root problem in `statement`, and each form in `forms[]` gains `parent` (the form it is a narrower case of, Torres's opportunity solution tree), `cause_of` (the forms it is a cause of, the Logical Framework Approach's problem tree) and two more statuses, `target` and `parked`, beside open and dropped.
  A form with no parent sits directly under the statement, so a record written before this change is a tree one level deep and needs no migration.
  `icp-profile.schema.json` gains `core_problem`, the one problem of that profile's the venture exists to solve, single so two core problems for one profile cannot be written.
  `validation-interview.schema.json` gains `problems[]`, the coding of what the person said per problem (`raised` unprompted or prompted, `ranked_first`, `pays_for_workaround`), which is where the evidence counts come from.
  `validation-solution.schema.json` gains `problem`, the form it solves.
  `problem-priority.schema.json` is the priority definition at `packages/naive/src/functions/strategy/problem-priority.json`: the standards, the weights, the statuses the ranking covers, the labels primary, secondary and tertiary, and `requires_target`, the record types that wait for a core problem and a target.
  `naive-config.schema.json` gains `problems.weights` with `set_by`, a venture's own weights.
  Nothing stores a rank: `packages/naive/src/engine/problems.ts` computes it on every read and `packages/naive/src/checks/check-problems.ts` checks the tree and the fail-closed rule.
  The business's own problems are not here: a problem the venture has, rather than its customers, is a decision, a seam or a handoff.
- `venture-anatomy.schema.json` is the Venture Anatomy Matrix definition (EE-157), `packages/naive/src/functions/strategy/venture-anatomy.json`: the coverage items (Regulation S-K), the sub-matrices (record types, owner, items covered, phase expected, nesting) and the viewpoints.
  `anatomy-cell.schema.json` is a part, not a record type: the one cell shape (status known, estimated or unknown, never null; value; evidence; `valid_from` and `valid_to`, application time) that `market-anatomy.schema.json` (`markets/<id>.json`, route `markets/[id]`, function marketing-and-sales) and `industry-anatomy.schema.json` (`industries/<id>.json`, route `industries/[id]`, function strategy) use for every cell.
  The purpose layer owns all three record types.
  The examples are the relay venture's `markets/primary.json` and `industries/naics-513210.json`.
- `phase-module.schema.json` is a lifecycle phase as a module (EE-126), `packages/naive/src/phases/<id>/phase.json`: its step, question, subphases (each with `runs`, an exit checkpoint, an entry checkpoint when it needs one, and the capability ids it unlocks, the last one carrying `gate: true` and no exit of its own), stage gate (name, the questions it asks and the exit evidence it requires, each naming the record type it is kept in), the function workflows active in it and the weights per function.
  A subphase checkpoint's `requires` is `$ref`ed from `function-workflow.schema.json`, so a checkpoint and a workflow's ground are the one shape the EE-217 prerequisites lock reads.
  `lifecycle-playbook.schema.json` makes a playbook's `gate` optional: a playbook names one only when it renames the phase module's.
  `packages/naive/src/checks/check-phases.ts` checks what the schema cannot.
- `spec-gates.schema.json` is the specification gates and the staffing gate (EE-236), `packages/naive/src/phases/spec-gates.json`: the gates 0A to 1B in order, each with its question and questions, each question answered by records (`record`, `field`, `in`, `where`, `min`, `every`, or `none` with `touches` for a blocker) or a `hole`, never both, and the staffing gate (`after`, `decision`, `at`, `question`, `drafted_by_function`, `mode`, `candidates`).
  `packages/naive/src/engine/generators/spec-gates.ts` refuses a record type the data model lacks or one with no venture paths, a staffing gate after no gate, and a repeated id.
- `phase-gate-policies.schema.json` is how strict each phase gate is (EE-156), `packages/naive/src/phases/gate-policies.json`: per phase, the gate items (what each asks, the record type that proves it or null for a person's act, how its strength is measured: count, grade, coverage, authority or ambiguity, and the fields it requires) and named presets giving each item a minimum evidence level (very low to high) and a boundary, fail-closed or fail-open.
  `packages/naive/src/engine/generators/phase-gate-policies.ts` checks what the schema cannot (known record types, presets that cover every item) and scores a preset's strictness.
  `validation-plan.schema.json` is a venture's `validation/plan.json`, owned by the validation package: the open assumptions, each with the gate item it bears on, its test, the result that passes and a date.
- `handoff.schema.json` done criteria have an optional `runs`, `bash` (the default) or `effect` (EE-161): an effect criterion's `check` is a venture program run on the venture runtime by `run-handoff.ts`.
- `handoff.schema.json` has two optional fields for the handoff claim (lead agents, build plan item 5, docs/design/LEAD_AGENTS_2026-11-08.md): `requested_by`, the lead role or person that wrote the handoff and verifies it, and `verification` (`by`, `at`, `outcome` accepted or rework, `reason`), the requester's verdict on done work.
  `claimed_by` is set by the router's `claim` action.
  A handoff without them is unchanged.
- `publication-policy.schema.json` gives each content rule of a channel two optional fields from Aristotle's circumstances of action (EE-129, proposed): `role`, who the venture or person speaks as there (founder, company, maintainer), and `end`, what publishing that content there is for.
  `role` names a voice, not a role id; drafters and approvers name role ids.
  `packages/naive/src/checks/check-publication.ts` warns when a rule has no `end`.
  The examples in tandem and relay fill both.
- `competitor.schema.json`: besides the name, a competitor record may hold `kind` (competitor, or an alternative the customer uses in its place), `basis` (interview, public-source or guess), `offering`, `for`, `price`, `does`, `does_not`, `sources` with the date each was read, and `next_move`.
  All are optional.
  `competitor-signals.schema.json` gains `prices` and `hiring`, folded from the `price-change` and `job-posting` signal types.
- The signal library's record types (build item 2 of the signal library design , everything-ecosystem docs/design/SIGNAL_LIBRARY_2026-11-06.md).
  `signal-type.schema.json` is a component: id, semver version, props (a JSON Schema), the parts it composes, `projects` (folds into record routes from six fixed reducers: set, first, max, min, union, and append with unique_by; `once` creates a person's master record only when it is missing; `subject_field` names the record field that holds the subject), `freshness.max_age` and worked cases.
  `signal.schema.json` is an element: CloudEvents names with `producer` and `props`, a valid `time` and a transaction time `observed`, an Admiralty `rating` (reliability A to F, credibility 1 to 6), `cites`, and at most one of `retracts` or `supersedes`; its `id` is the first 24 hex characters of the sha256 of the canonical JSON of every other field (`packages/naive/src/core/signal-id.ts`).
  `signal-library.schema.json` is a library's `library.json` (contract `naive-signal-library@1`), and `signal-log.schema.json` one line of its day index `log/<type>/<yyyy-mm-dd>.jsonl`.
  `listener.schema.json` is a part, not a file: `naive-config.schema.json` holds `listeners` (each naming its consumer) and `listeners_off`, `frame.schema.json` holds `listens` (the frame is the consumer, and a frame's listener never projects), and `packages/naive/src/checks/check-data-model.ts` checks a package manifest's `listeners`.
  A listener hears a type range, carries a criterion (a worst rating, producer prefixes and predicates whose operand is a literal, `{ "read": "<file>#<field>" }` or `{ "ids": "<collection>" }`) and then projects, proposes or revalidates; only edge listeners (propose, revalidate) may carry `max_age`.
  `knowledge-sources.schema.json` gives a source `carries`: records or signals, and `confirmed_by` (a person and a time), without which a signal library whose connector is not the filesystem is not read.
  `competitor.schema.json` is a person's master record (`competitors/<id>.json`) and `competitor-signals.schema.json` what signals say about it (`competitors/<id>/signals.json`), which the data model marks `writer: projection`.
  Both are owned by the competitors package (`packages/naive/library/packages/competitors/`, build item 6), not the purpose layer.
  The examples are in `examples/signals/`.
  The router enforces `writer: projection` (build item 4): only the signal projector writes such a record, and everyone else, a person included, is refused with the hint to emit a superseding signal (`writerRule` in `packages/naive/src/engine/gate.ts`).
  `packages/naive/src/engine/signals/render.ts` renders signals into records as pure functions, `packages/naive/src/engine/signals.ts` reads libraries and merges listeners, and `naive signals pull` (`packages/naive/src/router/orchestration/signals.ts`) commits as the projector.
  `packages/naive/src/checks/check-signals.ts` checks signal libraries, signal types (each worked case rendered) and listeners beyond what these schemas can say.
- The autoresearch record types (build plan item 3 of the autoresearch design, everything-ecosystem docs/design/AUTORESEARCH_RECORDS_2026-11-06.md).
  A recipe is TypeScript source at `<pattern>.recipe.ts` beside the records it makes, so its record type has the new form `typescript`: `recipe.schema.json` governs only what the module exports (`hears` and `knobs`, as the sandbox's `recipeExports` reads them), and `validate.ts` never reads the file.
  A path segment `[id]` in a pattern is literal.
  `eval-plan.schema.json` is `<pattern>.plan.json`: the as-of points of the training, dev and holdout windows, `horizon`, `gap`, `read_cut`, `weights` (uniform or cited), `min_gain`, an optional block `bootstrap`, `budgets` for dev evaluations and holdout checks, compute `limits`, a person as `made_by`, and `sha`, the sha256 of the canonical JSON of every other field.
  `experiment.schema.json` is one line of `<pattern>.experiments.jsonl`, hash-chained like provenance: an experiment (candidate, base and plan sha, verdict keep, discard or fail, the dev score with its standard error and margin, the actor and the trace span) or a person's holdout check (pass or fail, and whether accepted over it, which `mentura accept recipes/<pattern>` writes, build plan item 8).
  `reception.schema.json` is `<record>.reception.json`: per heard signal, salient (with the fields it fed) or noise (with every reason it failed), its valid, transaction and withdrawal times, the bitemporal factors (lag, age, the producer's confirmed and withdrawn shares, uptake), an optional hindsight label (helpful, inert or harmful, with the recipe's sha), and on a noise reception only an optional `probe` (its rate: the signal was surfaced anyway, so a recipe that would surface it can be scored on its outcome, weighted by one over the rate; `research.probe_rate` in `naive-config.schema.json` sets the share, 0 by default, and `packages/naive/src/engine/recipes/probes.ts` draws it); the data model marks it `writer: projection`.
  A projected record type may carry `settles` (`data-model.schema.json`): horizon, cadence, a loss per field from exact, set-jaccard and abs-scaled, forecast fields each resolved by signal type ranges or a person's decision within a window, and minimum rows per window; `competitor-signals` settles its funding, first and last seen and forecasts `p_raise_90d`.
  The data model's `files` give `_eval/**` (a frozen eval set, at `<venture>/_eval/<sha>/`) the kind record: an eval set cannot be rebuilt, so a host commits it, and it never changes, so a base check can only pass.
  The examples sit beside the signal examples in `examples/signals/`, and `packages/naive/src/checks/check-recipes.ts` checks that they agree across files.
  `naive recipes plan` writes a plan and its eval set (`engine/recipes/eval-set.ts`), `naive recipes init` a person's starter recipe (`engine/recipes/starter.ts`), and the signal pull writes receptions beside each record a live recipe renders, as the projector, and fills their hindsight (`engine/recipes/render.ts`, build plan item 9).
  Nothing writes experiment lines in a venture yet, and programs are a person's (`writer: person`); the gate rule that keeps plans a person's is a later build item, and receptions are the projector's (`writer: projection`).
- Research programs (build plan item 11 of the autoresearch design).
  `research-program` is `programs/<function>.md`, prose with no schema, at layer operations, with `writer: "person"`: a new value of `writer` in `data-model.schema.json` that lets only a person write a record type, so the router refuses every agent, a `<function>-researcher` included, before anything else (`writerRule` in `packages/naive/src/engine/gate.ts`).
  Its route is `operations/research-program/[id]`, whose id is a function.
  Each function module ships a starter at `packages/naive/src/functions/<function>/templates/research-program.md`, drafted by `packages/naive/src/engine/generators/research-program.ts` and copied into a venture by `packages/naive/src/engine/research-programs.ts`.
- Digital workers (EE-235, `docs/design/ROLES_AS_AGENTS_2026-11-28.md`), which replaced temporary specialists (EE-213).
  `worker.schema.json` is one role deployed as a running agent, at `operations/workers/<id>.json` (route `operations/workers/[id]`), in the operations layer with function null and data transactional: its id (`<stem>-worker-<slug>`, or a migrated `<function>-specialist-<slug>`, which is what `MENTURA_ACTOR_ID` is set to), its `role`, `mode` (temporary or durable, and a temporary one has a `task` and an `expires`), `level`, `sponsor` (a person of the venture), the `writes` it was given, `started_at`, `deployed_by`, a status of proposed, active, suspended or ended, who activated it and when (`activated_by`, `activated_at`, the `decision` behind it), how it ended (`ended_at`, `ended_by`, `ended_how`) the `run` and `session` that ran it, and the staffing `plan` (decision and candidate) that proposed it, which never changes (EE-236).
  The record is the reach, and the router intersects it with the role's reach and the deployer's on every write, so a worker is never wider than either whatever the file says ([`workerReach`](../engine/agents/reach.ts)).
  An optional `element` (EE-302) is a hierarchy id, fixed once the worker is proposed.
  When it is set, that reach is also only the routes the element's steps write.
  `naive upgrade` moves old specialist records here (migration `specialists-to-workers`).
- `marketing-message.schema.json` (EE-216) is one element of a public page, at `marketing/message/<id>.json` (route `marketing/message/[id]`), written by the marketing and sales function under decision class `public-commitment`: the words, where they sit, a `destination` for a call to action (`none` says it leads nowhere yet) and `cites`, the records the words come from.
  `function-workflow.schema.json` lets a step name the copy it drafts.
- Leads (lead agents design, build plan item 3, `docs/design/LEAD_AGENTS_2026-11-08.md`).
  The role schema (then `role-template.schema.json`, now `role.schema.json`) gains `portfolio` (departments.json ids) and `default_measure_kinds` (telos measure kinds, or `primary`), each requiring the other; a role with a portfolio is a lead.
  `lead-plan.schema.json` is one lead's plan at `operations/leads/<lead>.json` (route `operations/lead/[id]`; not `*.plan.json`, which `evidence/eval-plan` matches), in the operations layer with function null: the lead, its portfolio, its bound telos measure ids, its bets citing measure and handoff ids, and its review cadence.
- The spend register (lead agents design, build plan item 2, `docs/design/LEAD_AGENTS_2026-11-08.md`).
  `spend-register.schema.json` is one spend line, `finance/spend/<id>.json`, owned by the finance package with function `finance`: vendor, purpose, amount, currency, cadence, renewal and last charge dates, the paying account as a money record id that must start with a letter (so a card or account number is refused), the using function (a `departments.json` id), optional `cluster` and `connection` ids (their record types are build item 7, not built), `approval` (the id of IT's tool record) and status (active, cancel-requested, cancelled).
  The data model marks it `writer: "function"`, a new value of `writer` in `data-model.schema.json`: only the record type's function agent (`<function>-agent`, EE-123) or a person writes it, and the router refuses every other agent role, or none, before the team plan (`writerRule` in `packages/naive/src/engine/gate.ts`).
  The it function's `connection` (`it/connections/<id>.json`) has `writer: "function"` too, so only `it-agent` or a person writes one.
  `knowledge-sources` also covers `packages/naive/template/knowledge/sources.json`, the template's source map, which holds the register's access matrix.
- The marketing and sales and customer service function modules' record types.
  `opportunity.schema.json` is one potential sale at `sales/opportunities/<id>.json` (route `sales/opportunities/[id]`, sales package): `pipeline_stage` from lead to won or lost (APQC PCF 3.5.1), source and channel, first response time, value, MEDDIC qualification and, once closed, a win-loss `outcome` with its reason, category and whether the buyer or the seller gave it.
  `support-policy.schema.json` is `support/policy.json` (route `support/policy`, support package): channels and hours, response targets per channel and segment (APQC PCF 6.1.5), the refund rule and limit, what goes to a person at once, and the contact reason list; its data model entry has `decision_class: "public-commitment"`, so an agent's write is held for a person.
  `support-case.schema.json` is one customer contact at `support/cases/<id>.json` (route `support/cases/[id]`, support package): kind (question, problem, request, or complaint per ISO 10002), contact reason, status, first response and resolution times, repeat contacts, a linked bug, the capability it concerns and its severity on the bug scale (EE-258, set from case triage's sure answers), and a refund naming the spend-money decision behind it; it holds no transcript and no contact details.
  All three have `writer: "function"`, so only `marketing-and-sales-agent` or `customer-service-agent`, or a person, writes them.
- Function module record types (writer `function` each).
  `raise.schema.json` is one fundraise at `investor-relations/raises/<id>.json` (APQC PCF 12.1): the ask, the milestone it reaches, opening and stop dates, the securities exemption, materials, target investors with their status and every meeting with its follow-up; investors are named by investor record id.
  `stakeholder-update.schema.json` is one investor or board update at `investor-relations/updates/<id>.json`, with at most three asks.
  Both are owned by the investor-relations package, function `external-relationships`.
  `process.schema.json` is one process in the process catalog at `capabilities/processes/<id>.json` (APQC PCF 13.1, SIPOC, cycle time, rework rate, first-pass yield) and `postmortem.schema.json` one blameless postmortem at `capabilities/postmortems/<id>.json` (Google SRE book ch.
  15, ISO 9001:2015 clause 10.2); both are owned by the capabilities package, function `capabilities`.
- The finance, assets and risk-and-compliance function modules' record types (function modules, 2026-11-22).
  Each has `writer: "function"`, so only its function's agent or a person writes it.
  `budget.schema.json` is one budget, `finance/budget/<id>.json` (route `finance/budget/[id]`, finance package): currency, scenario (base, downside, upside), first and last month, opening cash with its source, and lines of category, month, revenue or spend, amount and source (a record route, or `assumption:` and the reasoning); runway is projected by `projectRunway` in `packages/naive/src/engine/generators/budget.ts`, never stored (APQC 9.1.1).
  `fixed-asset.schema.json` is one asset register entry, `assets/register/<id>.json`, and `lease.schema.json` one lease, `assets/leases/<id>.json`, both owned by the assets package (`packages/naive/library/packages/assets/`, function `assets`; ISO 55000:2024, ASC 842 and IFRS 16).
  `risk.schema.json` is one risk register entry with likelihood and impact as 90% ranges, `legal/risks/<id>.json` (ISO 31000:2018), whose impact cites a source (`impact.source`) or is marked an estimate (`impact.estimate`, with `basis` and `by`) and never both (EE-212), and `obligation.schema.json` one compliance calendar duty, `legal/obligations/<id>.json` (ISO 37301:2021), both owned by the legal package, function `risk-and-compliance`.
  Their routes come from `PACKAGE_ROUTE` in `routes/routes.ts`.
- `money-summary.schema.json` is `money/_summary.json` (route `purpose/money/summary`, EE-070): cash, monthly flows and runway.
  It comes from the money source's last sync or from the finance agent, whose intake and monthly spend review write it from the money accounts (`money/<id>.json`) and the budget, with `source` set to `records`.
  `synced_at` is required only for a summary that came from a sync; a summary with `source` `records` leaves it out, and its `as_of` is when the finance agent wrote it (the schema's `if` and `then`).
  An agent reads it and the money accounts, and check-private keeps the transaction streams out of model inputs and releases; nothing in the router hides the accounts from a model.
- Raw capture and triage (build plan item 1, `docs/design/RAW_TRIAGE_2026-11-09.md`).
  `raw-dump` is one capture in the founder's own words at `raw/dump/<id>.md`, prose with `writer: "person"` (route `purpose/raw/dump/[id]`); the single `raw/dump.md` of `idea-dump` stays readable.
  `triage.schema.json` is one triage run at `raw/triage/<id>.json` (route `raw/triage/[id]`): the raw entry, the model, the line, every label with its kind (noul, score or choice, with the option a choice picked, EE-258), probability, whether it was sure and a person's answer, what was filed and held, `to_person` and the status.
  The raw package (`packages/naive/library/packages/raw/package.json`) owns both, and the router refuses to rewrite either once written, as it does for `raw-source` and `raw-text`.
  Their generators are `packages/naive/src/engine/generators/raw-dump.ts` and `packages/naive/src/engine/generators/triage.ts`.
  The `triage-accept` detector (`packages/naive/template/governance/detectors/triage-accept.json`) holds the line, 0.95 by default; its score is Jev's certainty, max(p, 1 - p), and yes (below the line) means the label is held for a person.
  The deciding code is `packages/naive/src/engine/triage.ts`.
  A `founder-reference` triage files sits at `people/<person-id>/references/<id>.json`, beside the person's ideas; `founders/<handle>/references/` stays readable until the founders folder moves.
- `founder-idea.schema.json` is an idea a person owns.
  Its `relations[].relation` and `scope.via` take kebab-case names only (`builds-on`, `appends-to`, `derives-from`), from the relation table in [`packages/naive/src/terms/relations.ts`](../terms/relations.ts).
  Its optional `resolved` names the business the idea became (its folder relative to the workspace), when and by whom, with the resolution an override replaced in `replaces` (EE-271); only `naive capture resolve` sets it.
- The strategy records (EE-283) are named after the documents they build: `mission`, `vision`, `values`, `value-proposition`, `market-analysis`, `business-model` and `swot` at `foundation/<type>.json`, and `strategic-initiative` at `foundation/initiatives/<id>.json`.
  Each element of the strategy documents has one home among them, listed in `packages/naive/src/functions/strategy/elements.json` (`document-elements.schema.json`, whose home fields are field paths since EE-300) and held to the data model by `node packages/naive/src/checks/check-elements.ts`.
  `venture.schema.json` gains `location`, and `goal.schema.json` gains `cycle`, the year or quarter a goal is an objective of.
- `idea-profile.schema.json` (EE-279) is the idea's profile, `people/<person-id>/ideas/<id>.profile.json`, beside the `founder-idea` it names in `idea`: what a conversation-first onboarding read out of a person's own words, as ten slots (`industry`, `offering`, `customer`, `problem`, `revenue`, `place`, `team`, `practice`, `resources`, `ambition`).
  The idea's text stays in the idea, verbatim (EE-114).
  Every slot has the same base (`$defs/slot`): its `value`, `confidence` from 0 to 1, `source` (`inferred` by a model, or stated by the `person`), `confirmed` with `confirmed_by` and `confirmed_at`, and the `words` it was read from; each slot then names its own value shape, `industry` as `{system: "naics", code, label}` exactly as `venture.schema.json` holds it, `place` as online or a free label until the places reference is built, `team` as members with the same `skills` and `hours_per_week` the people record keeps, and `resources` as money on hand, land, equipment, existing customers and the month income is needed by.
  A slot nobody filled is absent, never guessed.
  Three rules are the schema's own: a value the person stated is certain (`source` `person` means `confidence` 1), an inferred value carries its `words`, and a confirmed slot names who confirmed it and when.
  Only a person confirms a slot, and no write path enforces that yet, because the router serves no workspace-level record (not built).
  Its generator is [`packages/naive/src/engine/generators/idea-profile.ts`](../engine/generators/idea-profile.ts), which reads its slot names from this schema and drops any confirmation it is handed.
  The same onboarding adds two optional fields elsewhere: `revenue_description` on `product.schema.json`, how the product makes money in the person's own words, beside `business_model` and never instead of it, and `skills` (plain words, not O*NET ids, which are not imported) with `hours_per_week` on each person of `people.schema.json`.
- `role.schema.json` (EE-229) is one role module in the role library, `packages/naive/src/roles/<id>/role.json`, beside the role's `SKILL.md`, and it replaces `role-template.schema.json` and `venture-role.schema.json`.
  `kind` is required: `person`, `agent` or `either`.
  An agent or either role also needs `function`, `grantable_classes`, `default_tier`, `lint_suites`, `verified_by` and `skill`, which delegation reads.
  A person role carries `person_kind`, `founder` and `owns_when_solo`, which create-venture and the people checks read, and its `default_tier`, when it has one, is `person`.
  `onet`, `pcf`, `reads`, `artifacts`, `standards`, `research`, `level`, `status` and `merged_from` are optional now; later steps of the roles plan fill and check them (not built).
  A venture's own roles at `governance/roles/<id>/role.json` overlay the library by id, and so do Naive's own roles at `agents/<id>/role.json` for Naive itself (EE-238).
  A role in either overlay may name a library role in `extends` and leave out what it inherits, every field but `aliases`; an agent role with `extends` need not repeat what delegation needs, because the role it extends carries it.
  `packages/naive/src/checks/check-roles.ts` checks every role file, and the merged role too.
- `schemaFile` and `readSchema` take a name, `venture` or `venture.schema.json`, never a path.
- `recordPath` maps a stored repository path, as the data model and the package manifests name a schema (`packages/naive/src/records/venture.schema.json`), to the absolute file.
  A stored path under another folder, such as an app's `app/schemas/claim.schema.json`, resolves from the repository root.
  The prefixes it reads are listed in `PREFIXES`, so the move can accept `packages/naive/src/records/` and keep `schema/` for one release.
- Every record type in `data-model.json` names its owning `function`, an id in `packages/naive/src/functions/departments.json`, or null for a type several functions share or none owns (workspace records, provenance, decisions, signals, recipes and the rest of the framework's plumbing).
  `data-model.schema.json` requires it and lists the ids, and `node packages/naive/src/checks/check-data-model.ts` checks that list against the catalog and each record type against `PACKAGE_FUNCTION` in `packages/naive/src/core/venture-paths.ts` and its owning package.
  `PACKAGE_FUNCTION` stays the map the src layout reads, because core sits below records and cannot read the data model; the check keeps the two in agreement.
  An app's records in `naive.data-model.json` name a function too.
- Every workspace and venture record type in `data-model.json` names `data` (EE-184), what its records are to the business in data management's terms: `master` (a lasting fact kept as one current record, such as a customer or the goals), `reference` (a list or setting other records are read against, such as the glossary), `transactional` (one event or piece of work at a time, such as a support case, a handoff or a signal) or `derived` (computed from other records).
  `dataOf(recordType)` reads it.
  Of the 149 such types, 86 are master, 10 reference, 45 transactional and 8 derived.
  Nothing but `check-data-model.ts` reads it yet.
- A JSON file in the repository that is not a record is named in `data-model.json` with the reason it is not one, so `check-data-model.ts` passes over it: npm manifests and lockfiles, tsconfigs, and `doc-claims.lock.json`, the hashes behind the doc claims pinned to source lines, which `check-docs-claims.ts` reads (`packages/naive/src/checks/doc-pins.ts`).
- A record type's `refs` in `data-model.json` name each field that points at another record type and the checker that reports a broken reference.
  `node packages/naive/src/checks/check-data-model.ts` fails when the checker named is not there and warns when `checked_by` is null, so a reference nothing checks is visible.
  The spec-level references among them, the ones that say which record a record derives from, are the chain `packages/naive/src/checks/check-derivation.ts` holds (EE-264), and its test fails when that check's table names a field or a parent type the data model does not declare.
  A `checked_by` is also what gives a record route its `check` action (`routes/routes.ts`), so naming the checker for a reference nothing was recorded as checking is a change to the route table too, and `docs/reference/ROUTES.md` is regenerated with it.
- `venturePaths(record)` gives a venture-level record type's paths relative to a venture folder.
  In `data-model.json` those paths carry the prefix `VENTURE_PREFIX` (`instance/**/`), the name the data model has always used for a workspace.
  It names no folder Naive reads, so code asks `venturePaths` instead of slicing the prefix.
- `pathKind(logicalPath, model)` says what kind of file sits at a logical path in a venture, so a host that commits a working copy knows what to do with it (hosted working copy design, section 2).
  A `record` is written whole through the store.
  A `log` is append-only, so a commit may only add lines at the end.
  A `derived` file is a cache Naive rebuilds, which a host may keep or drop.
  The kind comes from the matching record type's `kind` in `data-model.json` (default `record`), or from the data model's `files` entries, which name the venture files no record type covers: READMEs, briefs and charters in prose, and Naive's own files under `.naive/`.
  It returns null when nothing names the path, and throws when two matches disagree.
  A host passes the model it holds, and the patterns are compiled once per model.
  Today's logs are `provenance.jsonl`, `traces/<session>.jsonl`, `knowledge/freshness.jsonl`, `.naive/telemetry.jsonl`, `.naive/decision-index-history.jsonl`, `.naive/trigger-errors.jsonl`, `.naive/lint-findings.jsonl` and `.naive/events.jsonl`.
  The blob store `.naive/blobs/**` is a record kind: a blob never changes and an as-of read cannot rebuild it.
  The derived files are `.naive/decision-index.json` and everything under `.naive/cache/`, `.naive/types/`, `.naive/upgrade/` and `.naive/publish/`.
  `node packages/naive/src/checks/check-data-model.ts` fails when a file in an example venture has no kind.
- `readDataModel` appends an app's own record types.
  An app that uses Naive, such as Mentura, keeps its record types out of Naive's data model and lists them in `naive.data-model.json` at the root of the repository being checked: `{ "records": [...], "ignore": [...], "files": [...] }`, each entry shaped as in `data-model.json`.
  Anything else in that file is refused.
  Every check that reads the data model then checks the app's records like Naive's.
  Naive itself has no such file.
  The docs site's JSON under `site/` (its configuration, lockfile, frozen facts and gate lists) is in `data-model.json`'s `ignore`: the site is an app inside this repository, not records.
  The same list ignores `packages/naive/founder-templates/**/*.json`, `packages/naive/exemplars/**/*.json` and `packages/naive/evals/**/*.json` (EE-198).
  Those files are public templates, synthetic exemplars and eval files, not venture records.
- `schemaNameOf` turns a stored path into the name `node packages/naive/src/records/validate.ts --schema` takes.
- `recordsIn(root)` gives the same functions for another copy of the repository, such as a test's temp copy (the `EE_ROOT` pattern of `packages/naive/src/checks/check-data-model.ts`).

`index.ts` and its test are TypeScript; the package ships them compiled (EE-159), so an app that imports `naive-framework/src/records/index.mjs` still resolves.

`node packages/naive/src/records/validate.ts` validates records in JavaScript, with no Python and no dependency.
It takes `--schema`, `--def` and `--file`.
It covers the JSON Schema 2020-12 keywords these schemas use and exits 2 on a keyword it does not know.
Of the formats it checks only `date`, as Python's jsonschema does without optional packages.
`node packages/naive/src/records/validate-test.ts` checks that it and jsonschema give the same verdict and the same failing paths on every record and on mutants of each; it runs where python3 with jsonschema is installed (CI has it) and says it skipped otherwise.
Every runtime check calls it in process through `validateFile(schema, file)` or `validateValue(schema, value)`, which return what the command would (status 0 valid, 1 invalid with one `path: message` line each, 2 could not check), so the router, the engine, the CLI and the ontology gate run with no Python.
`useValidator(v)` swaps in another `Validator`, for a host with schemas of its own or a test that needs a checker that cannot run.

`record-validator.ts` is the same validator for Effect code (EE-161, phase 6).
`RecordValidator` is a `Context.Reference`, so an Effect that asks for it needs no layer: its default checks through `validateValue` (so `useValidator` applies), and `RecordValidatorOver(validator)` is a layer over another registry.
`validate(schema, value)` fails with `SchemaInvalid` (the validator's lines) or `CannotRun` (the checker could not run, which a caller must not record as a reject).
`decodeRecord<T>(schema, value)` gives the value back typed as `T`, its generated type in `types/records.d.ts`.
`recordView<T>(schema)` is an Effect Schema for one record type, built with `Schema.declareConstructor`, whose check is this validator and whose issue message is its lines.
Effect's own JSON Schema import is not used, because it rejects the cross-file `$ref`, `if`, `dependentRequired` and `contains` these schemas use.
No caller is moved onto it yet (not built; the router's writes move in phase 8).
`node packages/naive/src/records/record-validator-test.ts` decodes every JSON record in the example ventures through its view and `decodeRecord`, and checks a broken record, an unknown schema and another registry.

## Run and test

- `node packages/naive/src/platform/check-record-paths.ts` fails when code outside this module builds a schema or data-model path from the folder name (`join(root, "schema", name)`, a path literal such as `"packages/naive/src/records/data-model.json"`, a concatenation, a stored path read by its prefix, or a Python `root / "schema"`).
  Its allowlist names each exception with a reason.
- `node packages/naive/src/platform/check-record-paths-test.ts` checks that every schema resolves by name and by stored path and that every schema the data model names exists, and breaks the check on copies.
- `node test.ts` runs both.

## How it connects

- Called by: the checkers in [`checks/`](../checks/README.md) and the modules in [`engine/`](../engine/README.md) that read the data model or a schema, [`packages/naive/src/router/router.ts`](../router/router.ts), [`packages/naive/src/router/boundaries.ts`](../router/boundaries.ts), [`packages/naive/src/router/context.ts`](../router/context.ts), the CLI, [`packages/naive/src/router/orchestration/`](../router/orchestration/README.md), [`packages/naive/src/records/routes`](routes/README.md), the idea map, the console bridge (through the framework it is pointed at), create-venture and the ontology scripts in `scripts/`.
- Calls: only Node built-ins.

## Not built

- This folder is not an npm workspace package yet, like `packages/naive/src/core`.
