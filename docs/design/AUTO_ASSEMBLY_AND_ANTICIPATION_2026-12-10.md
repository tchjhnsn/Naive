# Auto assembly and anticipation

Date 2026-12-10. This note records two features Torian designed on 2026-12-09 and 2026-12-10. Auto assembly builds a document from records. Anticipation decides which document is needed, and when. No code in this change. The records are EE-104 and EE-314 through EE-332.

```mermaid
flowchart LR
  graph["Venture graph"] --> ant["Anticipation"]
  ant --> moment["What is needed, and when"]
  records["Records"] --> asm["Auto assembly"]
  template["One template, one audience"] --> asm
  moment --> asm
  asm --> doc["A document version"]
```

Anticipation reads the graph. Auto assembly reads records and fills a template. Neither calls a model.

## The names

The capability is anticipation. The standard is Robert Rosen's anticipatory system (1985). A system holds a model of itself or its surroundings, and it changes now because of what that model says about a later moment. The internal codename is Deluminator. The public name is still open. Precog is retired. EE-104 is that rename, and it points at the preserved source. The document feature is auto assembly (EE-314).

The research note of 2026-11-02, `docs/design/PRECOG_DEFINITION_2026-11-02.md`, recommended keeping the word precog. That recommendation is not in force. The note stays, with a pointer at the top.

## What the code already does

`naive render one-pager`, `naive render budget`, and `naive render spend-vs-budget` are one command. The kind is an id in `packages/naive/src/functions/documents.json`. `packages/naive/src/engine/render-document.ts` writes a Markdown reading copy and a JSON artifact record. `--format pdf` does not render a PDF. It prints instructions, and `packages/naive/src/interfaces/adapters/claude-code.json` names the pdf skill. `naive render folders` writes the business folder from the same records (`packages/naive/src/interfaces/folders.ts`).

A test on main `e606048f` reported that the runs it tried wrote only JSON, that `naive render one-pager` wrote Markdown, that `--format pdf` handed the work to Claude Code, and that several commands failed on the hidden layout because they looked for `venture.json` at the top. On main `5bb5a154`, `ventureFile` in `packages/naive/src/core/venture-paths.ts` maps the logical path `venture.json` to `.naive/business.json` when the layout is hidden. Callers that still open `venture.json` by name do not see that file. Moving those callers is not built.

The one-pager kind today has audience `investor` and `partner`, and six sections bound to `venture.json` and `foundation/problem.json`. The audience catalog also has `customer` (`packages/naive/src/functions/audiences.json`). A document rung is missing, drafted, approved, stale, or published (`packages/naive/src/engine/kinds/document.ts`). An approved rung becomes stale when a record it binds changes. Nothing in that table freezes the approved bytes and opens a new version beside them.

EE-184 already splits record types into master, reference, transactional, and derived. Master is one lasting fact, edited in place. Transactional is one event or one piece of work, and it accumulates. The founder asked for that split on 2026-11-26 as golden records versus transactional records.

The venture graph is the graph in force (EE-300). `docs/design/MONOREPO_LAYOUT_2026-12-09.md` describes a later packages/graph-kernel package and a packages/claims package. No decision record adopts that layout. The claims package is not created. Anticipation does not wait for it.

## What Torian decided

These eight are in force. The why on each record is Torian's, 2026-12-09/10, in words.

1. EE-104. The capability is anticipation. Precog is retired. Deluminator is the internal codename. The public name is open.
2. EE-314. Auto means the founder does not have to ask. Anticipation names the document and the moment. Auto assembly builds it then. The document feature is called auto assembly.
3. EE-315. Assembly may also build a preview early, so the founder can learn the document before it is needed. By default the founder is told when a preview is made. That notice is a setting.
4. EE-316. The founder can still ask for a document, and can ask for it to be assembled again as the records change.
5. EE-317. An approved document never changes. A later change is a new version under source control. The approved bytes stay.
6. EE-318. Assembly may also run on a schedule. The schedule follows the golden versus transactional split. Golden records are the master data of EE-184. Transactional records are EE-184's transactional data. Reference and derived are not given a schedule by this decision.
7. EE-319. Assembly uses zero tokens. A template places record components into slots. There is no model call. The comparison Torian used is a React component receiving props.
8. EE-320. Anticipation is not a model call. It is derived from the venture graph, and the same inputs always give the same answer.

```mermaid
flowchart TB
  person["A person turns prose work on"] --> model["A model writes records"]
  model --> records["Records"]
  records --> graph["Venture graph"]
  graph --> ant["Anticipation, no model call"]
  ant --> asm["Auto assembly, no model call"]
  asm --> doc["Document version"]
```

EE-319 and EE-320 are the lower half of that picture. A model is not on the path from the graph to the document. Recommendation EE-325 would keep models on the upper path only, and Torian has not decided that yet.

## Recommendations, for Torian to decide

Each item below is proposed. The record says so. None of them is in force.

**A. EE-321.** Each one-pager section is one fact record, held once. The sections are problem, solution, customer and market, business model, traction, competition, go-to-market, team, and ask. Wording for an audience is a variant record. The variant cites its fact and goes stale when the fact changes.

**B. EE-322.** A template is the audience. It names which sections, in which order, and at which length. The audiences are investor, customer, and partner. The workflow asks for the audience once and defaults to investor. It creates variants only for that audience. A variant can be written once and reused, or the template can hold the audience's phrasing so nothing is rewritten.

**C. EE-323.** The lifecycle is preview, then draft, then approved, then a new draft beside the approved version with a diff. A draft may be assembled again. Approved pins the exact record versions and does not change. Approving makes a git commit and a tag.

```mermaid
stateDiagram-v2
  [*] --> preview
  preview --> draft: the founder keeps it
  draft --> draft: assemble again
  draft --> approved: a person approves
  approved --> nextDraft: a record changes
```

EE-317 already says the approved bytes stay and a change is a new version. EE-323 adds preview, the diff, and the git commit and tag. Those three are not decided.

**D. EE-324.** Living documents come from golden records. The one-pager and the business plan are the examples. They are revised by version. Periodic documents come from transactional records. A monthly spend review and an investor update are the examples. Each run is a new dated document, never a revision of the last one. A schedule applies only to a periodic document. A person turns the schedule on. Only a person turns a worker on today, and this recommendation uses that rule.

```mermaid
flowchart TB
  master["Master records"] --> living["Living document, a new version"]
  txn["Transactional records"] --> periodic["Periodic document, a new date"]
  person["A person"] --> schedule["Schedule on"]
  schedule --> periodic
```

**E. EE-325.** Models only write records. Anticipation and assembly only read the graph and the records. Prose that does not exist yet is a separate workflow step. Anticipation queues that step. A person turns it on. A new variant, a decision draft, and a missing record are the examples.

**F. EE-326.** A record schema requires typed edges when the record is written. The edges named are `driver-of`, `part-of`, and `bears-on-decision`. A check flags a record with no edges, because a missing edge is a missed anticipation. This would replace the Jev detection in the 2026-11-02 precog note.

**G. EE-327.** Anticipation reads dependency edges, `needed_in` phase rules (EE-057), lifecycle playbooks, deadlines, the periodic schedule, and readiness. Readiness means every input is present and current, so the document can be assembled. Missing inputs are the next asks. Driver arithmetic stays in code. Next-likely comes from counted history, using Wilson intervals and the floored SPRT already stated for standing rules. Anticipation has three parts. They are impact forecasts, decision prefetch, and document prefetch. Document prefetch is the new part.

**H. EE-328.** PDF and the other formats use a deterministic renderer, Pandoc or Typst. They do not use a model. This would replace the pdf skill handoff in the Claude Code adapter.

**I. EE-329.** Auto assembly is a module on the existing workflow runner. It is not a new runtime. The pattern is a build. A dependency map, a staleness check, and a rebuild of only what changed.

**J. EE-330.** Every sentence cites its source record. A missing part is a visible hole and is never filled. Each section has a visibility level. Notices are batched.

**K. EE-331.** The blast radius is record types and ontology terms, the change-event stream in open pull request 496, git as the history of approved documents, moving the existing render commands onto templates and then deleting them, and the hidden-layout reads of `venture.json` which should be fixed first. Open pull requests 506, 494, 496, and 497 overlap this work.

**L. EE-332.** The first slice is on-request assembly of the one-pager, with an audience, an approval, and versions. It waits until the merge queue has drained.

## Where this disagrees with the log

EE-098 is in force and says precog is a capability of Mentura, not a product. EE-104 narrows that sentence to the name anticipation. The rest of EE-098 stays. EE-098 is not superseded.

EE-056 is still proposed. It leans toward a forecasting agent later. EE-320 says anticipation is not a model call. Those two cannot both be adopted as written. EE-056 is left proposed.

EE-057 is still proposed. It is the `needed_in` rule. EE-327 would use it. Until EE-057 is in force, anticipation has no decided phase filter.

EE-286 is proposed. An issued forecast does not change, and a revision is a new forecast. That agrees with EE-317. Impact forecasts in EE-327 are not the finance forecast record of EE-286. The two should not be given one name until Torian says they are the same thing.

The document rung goes stale in place. EE-317 says the approved bytes stay and the next copy is a new version. The rung table is unchanged until a later change builds that rule.

## Not yet in this repository

Preserved pull request 158, in Mentura at docs/design/preserved/framework/pr-158/, would also have added ontology terms for impact forecast, decision prefetch, forecast, two scoped senses of capability, and a driver-of relation. That patch was stored and not applied. EE-104 records the rename only. The extra terms stay in EE-326 and EE-327 as proposals.

EE-264 is scope levels in Naive and a hosted TypeSafe judge in Mentura3. This note does not use that id. EE-120 is the move of venture records into Neon Postgres. It exists in Mentura and Mentura3 and not in Naive. This note does not use that id and does not edit that decision. EE-049 stays unused, as EE-080 recorded.

There is no decision record for a stateful claim graph or a graph kernel. The only write-up is the monorepo layout note of 2026-12-09. EE-320 uses the venture graph that exists.

## The five-step algorithm

The plan was run through five steps. Question the requirements. Delete. Simplify. Accelerate. Automate.

**Question the requirements.** The founder does not need a new runtime to get a document. The runner already sends a step to an engine. Anticipation does not need a model, because Torian said the answer comes from the graph. Not every document needs a schedule. Living documents change when their records change. The public name does not have to be chosen before the first slice. The claims package does not have to exist. The ontology edits in preserved pull request 158 do not have to land with the rename.

**Delete.** The word precog is retired. A second document renderer, beside the catalog, is not added. A fifth data category, beside EE-184, is not added. Jev is not the detector for a missing document. That detection is the proposed edge check in EE-326. The pdf skill stays until EE-328 is decided, so this note does not delete it.

**Simplify.** One fact, then variants that cite it. One template per audience. Assembly reads. A model, when one is used at all, writes records. An approved version is immutable, so staleness is a new version rather than a rewrite of the approved file. The first slice is one document, the one-pager, and only when someone asks.

**Accelerate.** The hidden-layout reads of `venture.json` are fixed before assembly, because a render that cannot find the business cannot be the first slice. Assembly waits until pull requests 506, 494, 496, and 497 have landed or been dropped, so it does not start while the runner is still changing. The module sits on the runner that already exists.

**Automate.** After a person can ask for the one-pager and approve a version, anticipation may name the moment and assembly may run with no request. Previews and schedules come after that. A person still turns a schedule on.

## Open questions

- What is the public name, if it is not anticipation?
- Does golden mean only master data, or also reference data?
- Does Torian adopt EE-057, or does anticipation use another phase rule?
- Does Torian withdraw the forecasting agent in EE-056?
- Are the impact forecasts in EE-327 the same objects as the finance forecasts in EE-286?
- Does the one-pager gain the audience `customer`, which the catalog has and the kind does not?
- Is the source control in EE-317 the blob store and provenance, or the git commit and tag in EE-323?
- Do documents that auto assembly does not own still go stale in place?
- What window batches the notices in EE-330, and which settings record holds the preview notice?
- The Wilson bounds and the floored SPRT in the operating rules are provisional, pending Lean proofs. Are those the parameters EE-327 should use?
- Does the first slice wait for every overlapping pull request, or only for the ones that change the runner and the render path?
- Pull request 538 landed and removed the combined decision log. Each decision stays its own file. Readers compose the log. This branch does not put docs/decisions/decisions.json back.

## Which ids these records use

The id list was the inventory in Naive pull request 540, `docs/inventory/DOC_AND_DECISION_INVENTORY_2026-12-10.md` on `cursor/doc-decision-inventory-73fa`. That snapshot read Naive, Mentura at `3bcedff3`, Mentura3 at `5ca14765`, and Dogfood. It found 252 decision records. The highest id was EE-313. EE-104 was cited and had no record in any of the four repos. Open pull requests on Naive touched `docs/decisions/EE-313.json` and the combined log, and no file named EE-104 or EE-314 or above.

| Id | Status | What it records |
| --- | --- | --- |
| EE-104 | in force | Precog is retired. The capability is anticipation. |
| EE-314 | in force | Auto assembly runs when anticipation says, without a request. |
| EE-315 | in force | Previews, and a notice the founder can turn down. |
| EE-316 | in force | The founder can still request a document. |
| EE-317 | in force | Approved bytes stay. A change is a new version. |
| EE-318 | in force | Schedules follow golden and transactional records. |
| EE-319 | in force | Assembly makes no model call. |
| EE-320 | in force | Anticipation is a deterministic read of the venture graph. |
| EE-321 | proposed | Fact records and audience variants. |
| EE-322 | proposed | The template is the audience. |
| EE-323 | proposed | Preview, draft, approved, and a git tag. |
| EE-324 | proposed | Living documents and periodic documents. |
| EE-325 | proposed | Models only write records. |
| EE-326 | proposed | Typed edges at write time. |
| EE-327 | proposed | What anticipation reads, and its three parts. |
| EE-328 | proposed | A deterministic PDF renderer. |
| EE-329 | proposed | A module on the existing runner. |
| EE-330 | proposed | Citations, holes, visibility, and batched notices. |
| EE-331 | proposed | Blast radius. |
| EE-332 | proposed | The first slice. |

## Sources

- Mentura docs/design/preserved/framework/pr-158/pr-158.json. Title, "Decision EE-104: anticipation replaces precog in the ontology". Head `5e24e94aba92683362305f35ce5647a6efcaaed4`. The body retires precog, names Deluminator, and leaves the public name open. Recorded as not applied in PRESERVED.md beside it, on 2026-11-04.
- Mentura docs/reviews/2026-11-03-preservation/merged-ledger.md. Row for R13, C-096. EE-104 replaces precog with anticipation.
- `docs/design/PRECOG_DEFINITION_2026-11-02.md`. The earlier recommendation to keep the word precog.
- `docs/decisions/EE-098.json`, `EE-056.json`, `EE-057.json`, `EE-184.json`, `EE-286.json`, `EE-300.json`, `EE-307.json`.
- `docs/design/DECISION_ROADMAPS_AND_LIFECYCLE_PLAYBOOKS_2026-10-29.md`. After `naive roadmap install`, precog may pre-draft the next steps. That sentence uses the retired name. The behavior it describes is decision prefetch, which EE-327 proposes and does not decide.
- `packages/naive/src/engine/render-document.ts` and `packages/naive/src/interfaces/adapters/claude-code.json`.
