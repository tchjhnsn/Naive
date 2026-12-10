---
type: design
tags: [naive, monorepo, graph, claims, identity, products]
created: 2026-12-09T00:00:00Z
source: hybrid
description: >
  This repository is the monorepo. One domain-free engine replays many graphs.
  Products and shared packages stay visibly apart, and a check refuses the
  wrong dependency direction. This is the target. No code moves in this change.
---

# One engine, many graphs

Date: 2026-12-09. Read against main `94397c88` on 10 December 2026. This is the target layout. No file in this change moves code.

Torian decided on 9 December 2026 that this repository is the monorepo. Polity, now in tchjhnsn/polity-app, Reflect and Mentura, now in tchjhnsn/Mentura3, a debate product, and other products move here over time. That is the institutional layer of the Everything Ecosystem thesis. Google and Facebook, cited below, keep one repository, and that is the precedent he is following. He also finds a monorepo confusing when a product and a shared package look the same, so each folder has one purpose and a dependency list a check can read.

The direction he agreed is one engine and many graphs. This document does not reopen that direction. The open questions at the end are the forks it does not settle.

The dynamic knowledge layer is a separate design, [draft pull request #528](https://github.com/tchjhnsn/Naive/pull/528), file `docs/design/DYNAMIC_KNOWLEDGE_LAYER_2026-12-09.md` on `cursor/dynamic-knowledge-layer-2212` at `a23b2eb7`. That note was reviewed against main `086155e4`. Main has since gained the publication kind in `94397c88`. This document links that note and does not restate it.

## What the code is on this commit

The repository is one installable package, `naive-framework`, at the root `package.json`. That file has no `workspaces` field. `packages/create-venture/package.json` depends on `naive-framework` by version. `site/package.json` depends on it by `file:..`. Neither is a workspace. `scripts/dependency-rules.ts` already treats a folder as a unit. `unitOf` maps `packages/naive/src/<name>` to one unit, another folder of `packages/naive` to one unit, `packages/<name>` to one unit, and any other top-level folder to one unit. `known_cycles` in `scripts/dependency-rules.json` is empty, so a new cycle fails. `imports_only` allows `packages/naive/src/platform` to import only `packages/naive/src/core`, `packages/naive/src/records`, and `packages/naive/src/store`.

Three different things are already called a package.

- `packages/naive` is the framework.
- `packages/create-venture` is the generator.
- `packages/naive/library/packages/<name>` is a venture kit, a record bundle, not an npm package a product depends on.

`node packages/naive/src/checks/check-boundary.ts` refuses a code reference to `platform` or `console`. Those names are the apps that live outside this repository. The check does not know a product from a library.

The engine that already exists is `packages/naive/src/platform/graph/`. `machine.ts` imports `node:crypto` and nothing else. It defines `step`, `replay`, `describe`, and a process-wide `register`. The registry holds kind tables, which are code. It does not hold a venture's log. `replay` folds `Occurrence` values and fires a `Timer` when the caller passes an `Instant`. It does not read a clock. `propagate.ts` imports only `machine.ts`. `conformance.ts` is the fixture table. `admit.ts`, `timeline.ts`, and `checkpoints.ts` stay beside them and do the venture's I/O. `timeline.ts` reads `packages/naive/src/platform/clock.ts`. `zoneOf` walks parent directories for `venture.json`, `naive-workspace.json`, and `workspace.json`. It does not open `.naive/business.json`. `clock.ts` also exports an `Instant` of its own, a `Date`, a number, or a string. The `Instant` in `machine.ts` is a branded string. The extract keeps both names. `checkpoints.ts` reads the log through `VentureFs`.

Twenty-two kinds run on that machine. Sixteen are hand-written in `packages/naive/src/engine/kinds/index.ts`, including `publication` from `94397c88`. Six are generated from a schema `transitions` block. The root `README.md` still says there is no single node interface and no single replay, and it still counts twenty-one kinds. This design follows the code and `AGENTS.md`, not those two sentences.

The closed unions in `machine.ts` are venture words. `Actor` includes `worker` with a role and a token. `SystemId` names `projector`, `evidence`, `evaluator`, `release`, `sync`, `judge`, and `runner`. `CauseKind` names `run-failed`, `period-closed`, `unowned`, and the rest of that list. `EdgeKind` names `feeds`, `decides`, `accountable`, and the rest. `RefuseRule` includes `grants-reach`. `Edge.source` in `propagate.ts` names `workflow`, `catalog`, `phase`, and `link`. A domain-free engine cannot keep those lists inside the interpreter.

Claims already have a home in the venture product, and only there. `statementForm`, `brierOf`, and `calibration` live in `packages/naive/src/engine/bets.ts`. `brierOf` returns null when the bet has no probability. `brier` in `packages/naive/src/engine/recipes/scoring.ts` is the squared error, and a missing probability passed into that function counts as 0, which is the recipe rule. There is no claim type a sentence can become outside a bet record.

Identity is also still the venture's. A person of a venture is `people/people.json`. A party the venture deals with is `parties/<id>.json`. Roles are `packages/naive/src/roles/`, checked against APQC and O\*NET. The 10 November note [PERSON_GRAPH_2026-11-10.md](./PERSON_GRAPH_2026-11-10.md) called Reflect itself the identity layer and put every person graph in one hosted store. The 9 December decision splits that. Identity is a shared package. Reflect is a product. This document follows the later decision.

There is one log per venture folder. `provenance.jsonl` and `.naive/timeline.json` are that folder's. Nothing in the code is a share reference from one owner's graph to a node in another. `scopeOf` in `packages/naive/src/core/scope.ts` names workspace, venture, and local. A workspace decision can flow into a venture's config. That flow is config. The knowledge-layer note already says it is not a content edge.

## Where products and packages sit

Working directory names are used here so the tree can be read. Torian has not chosen them. The open questions say so.

Two roots make the cut visible. `packages/` holds shared libraries. `products/` holds products. A library has no product behavior. A product has no library that another product may import.

```text
/
  packages/
    graph-kernel/          the engine. No venture, polity, or life words.
    claims/                a sentence as a stateful claim. Depends on graph-kernel.
    identity/              person, life functions, roles. Depends on graph-kernel.
  products/
    naive/                 venture templates, the 13 functions, the 5 phases, CLI, MCP.
    polity/                statements, promises, votes, the civic record.
    debate/                support and attack on claims.
    reflect/               one person's life graph.
  scripts/                 the direction check, beside the dependency rules.
  docs/
  repos/                   vendored libraries, read-only, not a product and not a package.
```

`products/polity`, `products/debate`, and `products/reflect` are not created until those products move. An empty folder is not a product.

What sits in the naive product today, and moves only when that product's directory moves, is `packages/naive`, `packages/create-venture`, `site/`, `frameworks/`, `beta/`, and `schema/`. `agents/` stays at the repository root. Those roles work on this repository, not inside a venture. `packages/naive/library/packages/` stays inside the naive product. Those kits are venture record bundles.

`scripts/`, `docs/`, and `repos/` stay at the root. They are the repository's own tools and notes.

```mermaid
flowchart BT
  kernel["packages/graph-kernel"]
  claims["packages/claims"]
  identity["packages/identity"]
  naive["products/naive"]
  polity["products/polity"]
  debate["products/debate"]
  reflect["products/reflect"]
  claims --> kernel
  identity --> kernel
  naive --> kernel
  naive --> claims
  naive --> identity
  polity --> kernel
  polity --> claims
  polity --> identity
  debate --> kernel
  debate --> claims
  reflect --> kernel
  reflect --> claims
  reflect --> identity
```

An arrow means the package at the tail imports the package at the head. Claims and identity do not import each other. No arrow runs from a package to a product. No arrow runs from one product to another. A debate about a public promise does not import Polity. It stores a share reference, defined below.

Naive imports identity because a founder is a person. A customer stays a party record in the naive product. The party schema is not the person schema.

## How a dependency is refused

The check extends `scripts/dependency-rules.ts`. It reads the same relative imports that script already counts. A type-only import is still not an edge. The new rule is a classification on those units.

Each unit is a package, a product, or part of the repository. Packages and products carry an id. `packages/graph-kernel` is the package `graph-kernel`. Until the naive tree moves, these paths are the product `naive`, listed by path: `packages/naive`, `packages/create-venture`, `site`, `frameworks`, `beta`, and `schema`. `frameworks/telos/adapter.ts` already imports `packages/naive/src/core/venture-paths.ts`, so those roots are one product, not a library Polity could import. That list is an exception, and it only shrinks. The move unit deletes the exception. After the move, the path is the classification. `packages/<id>` is a package. `products/<id>` is a product. `scripts`, `docs`, `agents`, and `repos` stay the repository. They may import a product. `scripts/graph-lean.ts` already imports the kind list. The check does not forbid that.

The rule has four lines.

1. A product may import a package.
2. A product may not import another product.
3. A package may not import a product.
4. A package may import another package only when its dependency list names it. The lists in the tree above are that data.

`imports_only` for `packages/naive/src/platform` gains `packages/graph-kernel` in the extract unit, because `timeline.ts`, `checkpoints.ts`, and `admit.ts` stay in platform and call the engine. The edge is one way. The kernel does not import platform. The layer-rules allowlist in `scripts/layer-rules.json` does not gain a line. A new folder gets a line in `scripts/layers.json` when the folder exists, which is the rule that file already has.

`check-boundary.ts` stays as it is until the host question below is decided. It still refuses the names `platform` and `console`. It is not the product boundary.

The root `package.json` does not gain a `workspaces` field in these units. Publishing a package is out of scope. Pull request #528 already decided that the knowledge layer is not distributed as an npm package, and this layout follows that decision. A directory with a purpose and a dependency list is the package.

## What the kernel holds

The kernel is the domain-free part of `packages/naive/src/platform/graph/`, plus the content types the knowledge-layer note specifies. It does not hold venture records, the 13 functions, the five phases, or a product's kinds.

```mermaid
flowchart TB
  subgraph kernel [packages/graph-kernel]
    step["step, replay, timers, table hash"]
    prop["propagate, given the edges"]
    content["content kinds, slots, holes, share references"]
  end
  subgraph store [stays with the product store]
    log["timeline.ts and clock.ts"]
    door["admit.ts"]
    cache["checkpoints.ts"]
  end
  store --> kernel
```

`step` and `replay` move as they are. `describe` hashes the kind table with sha256. That hash is the table's content address. The blob store in `packages/naive/src/core/blobs.ts` stays in core. A slot address is the one the knowledge-layer note defines, four parts hashed like a provenance line. The kernel owns that address when the content types land. It does not own a second blob store.

Timers move with `replay`. The caller passes the branded `Instant` from `machine.ts`. `clock.ts` stays in the product, because `zoneOf` knows the venture folder and `pinned` knows the hosted runtime.

The event log the kernel owns is the fold. An `Occurrence` in, a state out. The writer that appends `.naive/timeline.json` stays in the product. Each graph has its own writer and its own file. The kernel never opens a second graph's file.

`propagate` stays pure. It sees only the edges it is given. A share reference is not an edge, so harm cannot cross a graph by accident.

The four content kinds are `given`, `generated`, `derived`, and `gate`, as the knowledge-layer note defines them. This document does not paste those types. They live in the kernel so every product uses one definition. They are not registered as lifecycle kinds. Whether a venture record also carries one is question 4 of that note, and this document does not answer it.

Slots and holes are the same note's typed holes and content-addressed slots. The 13 function templates and the five phase templates that declare them stay in the naive product. The kernel holds the slot and the hole. The product holds the declaration.

The venture words in the unions leave the kernel in their own unit, after the move and before claims. The product passes `CauseKind`, `EdgeKind`, `SystemId`, `RefuseRule`, and the actor variants as data. `GraphCases` must give the same answers after that change. If they do not, that unit stops.

`register` stays a registry of kind tables. Two graphs in one process share those tables and do not share a log.

## What a claim is

A claim is one sentence made stateful on the kernel. The example is "it will rain tomorrow", or a promise a politician made. The naive bet record is the venture product's claim. It is not the only one, and this package does not import the bet schema.

| Step | Content kind | What it is |
|---|---|---|
| The sentence | Given | A person entered the words. Nothing regenerates them. |
| The parse | Generated | One declared slot. A model fills it once. The line freezes. |
| The absolute date | Derived | A pure function of the parse and the `Instant` on the given line, when the parse names a day. |
| The due time | Timer | `replay` fires it from that instant. The timer is not a log line. |
| The resolution | Derived, generated, or gate | Derived when a recorded observation already decides it. Generated when a model must read a source once. A gate when the sentence is ambiguous, or when two readings disagree. |
| The score | Derived | A pure function of the stated probability and the resolution. No probability means no score. |

The date is not derived when the parse says "soon" and names no day. That claim waits on a person. The gate does not invent a date.

The score for a stated probability is `brier` from `packages/naive/src/engine/recipes/scoring.ts`, moved into this package so there is one function. `bets.ts` and `scoring.ts` import it. `brierOf` still returns null when a bet has no probability, and a recipe row still passes a missing forecast as 0. A promise that resolves yes or no with no probability keeps a count of resolutions. That count is not a Brier score.

Support and attack are the debate product's edge kinds, supplied as data after the unions are parameterized. They are not kernel vocabulary. Dung's attack relation and Kialo's pro and con tree are the prior art for that product, not a second engine.

## What identity holds

The identity package is the person, the life functions, and the roles Naive and Reflect share. It depends on the kernel and not on claims. Reflect is the product that runs a person's life graph. It is not the package.

The first identity unit moves the person schema only if the bytes stay the same and the venture checks still pass. A life-function list is not added. This repository has no such list, and this document does not invent one.

The role library stays in the naive product until the role question below is answered. Those files are bound to APQC and O\*NET. A digital worker stays a naive kind. Activating a worker grants reach inside a venture. That is not a fact about a person.

The 10 November person-graph note remains the record of the earlier cut. Where a life graph is stored is the hosting question below, not a second design.

## One graph per owner

Each owner has a graph, and the graph has its own log. Replay of one graph never reads another graph's lines.

- A person's life graph holds that person's private nodes. It names each of their ventures by a share reference. It does not contain the venture's nodes.
- Each venture has the graph the code already has, one folder and one timeline.
- Polity has one public graph.
- A debate has its own graph. It names a claim in another graph by a share reference.

A share reference is a value in the graph that holds it. It names the other graph, the node, and the content hash. It is not an `Edge`. `propagate` never receives it. Writing one does not copy the node and does not subscribe the two logs.

```mermaid
flowchart LR
  life["Life graph, one person, own log"]
  ven1["Venture graph, own log"]
  ven2["Venture graph, own log"]
  pub["Polity graph, own log"]
  deb["Debate graph, own log"]
  life -->|share ref| ven1
  life -->|share ref| ven2
  pub -->|share ref| life
  deb -->|share ref| pub
```

The arrow is a pointer plus a hash. It is not a `feeds` edge, a `derives` edge, or any other content edge. Workspace config that flows into a venture stays config. Question 14 of the knowledge-layer note still asks whether that config counts as a given input. This document does not answer it.

## How this fits the knowledge layer

Pull request #528 specifies the four content kinds, the slot, the hole, the content address, the frozen generation, and the rule that a derived node does not call a model. This layout is where those types sit, and how many logs there are.

Use that note for the type sketches, the Effect shape, the fill race, erasure, untrusted inputs, and the walk's soundness. Use this note for the directories, the dependency direction, the claim object, the identity package, and the separate graphs.

The two notes meet in three places.

- The content kinds are kernel types. The naive templates that declare slots stay in the naive product. Other products declare their own slots in their own templates. They do not edit the 13 function modules to do it.
- #528 deletes a cross-venture content edge. This note makes that rule the rule for every owner. A share reference is the only cross-graph link, and it is not an edge the propagator reads.
- #528 keeps one log as the event store and refuses a second propagator. This note keeps that. Each graph has its own log. All of them use the same `step` and `replay`.

Question 4 of that note, whether the content kinds register beside the lifecycle kinds, stays open there. Landing the types in the kernel does not register them.

## The migration

Each unit ends in a check. The next unit does not start on a red check. No unit adds an empty product directory. The effect baseline in `packages/naive/src/checks/effect-foundation.json` does not grow. A file that moves takes its count with it, and the count does not rise. `machine.ts` is at `throw-error` 5 for the five `throw new Error` calls in `nodeId`, `describe`, and `register`.

1. **Extract the interpreter, with no behavior change.** Move `machine.ts`, `machine-test.ts`, `propagate.ts`, `propagate-test.ts`, and `conformance.ts` to `packages/graph-kernel/`. Update callers. Do not leave a re-export at the old path. Add the kernel to platform's `imports_only`. Add the direction rule, with the kernel as a package and the current naive paths as the product `naive`. Add the `scripts/layers.json` line for the new folder. The gate is the machine test, the propagate test, the timeline test, the checkpoints test, `node scripts/graph-lean.ts --check`, `node scripts/dependency-rules.ts`, `node scripts/layer-rules.ts`, `node packages/naive/src/checks/check-types.ts`, and `node packages/naive/src/checks/check-effect-foundation.ts`.

2. **Take the venture words out of the unions.** `Actor`, `SystemId`, `CauseKind`, `EdgeKind`, `RefuseRule`, and `Edge.source` become data the product passes in. The gate is the same `step` answers. `node scripts/graph-lean.ts --check` still matches, and the generated cases do not change result. This unit is what makes the kernel domain-free. Unit 1 alone still carries the venture words, because changing them is a behavior risk the extract does not take.

3. **Add the content types to the kernel.** The four kinds, the slot, and the hole, as pull request #528 specifies them. Do not register them as node kinds. The gate is a test that a content node is one of the four, the type check, and an effect baseline that did not grow. The module is pure, so it adds no count.

4. **Add the claims package.** `packages/claims` depends on the kernel only. The walk in the table above is the test, including a sentence with no day, which stays a gate. Move `brier` and keep `scoring-test` and `bets-test` green. Do not rewrite `bet.schema.json` in this unit. A later unit may read a bet as a claim. Polity does not need that unit.

5. **Add the identity package.** Depend on the kernel only. Move the person schema only when the bytes and the venture checks stay the same. Do not add a life-function catalog. Do not move `packages/naive/src/roles/`.

6. **Move the naive product to `products/naive`.** This is the unit that deletes the path exception. `create-venture`, `site`, `frameworks`, `beta`, and `schema` move with it, still one product. The gate is the dependency check with the exception gone, the type check, the effect baseline, and the packed-install tests that already import the framework. This unit changes export paths. It waits on the open question of when.

7. **Bring a product in, one product per pull request.** Polity depends on the kernel, claims, and identity. Debate depends on the kernel and claims. Reflect depends on the kernel, claims, and identity. None of them import `products/naive`. The gate is the direction check, the type check, and that product's own tests. The order of these three is the open question of when each moves. They do not share a pull request.

Identity does not import claims, so unit 5 does not need unit 4 to have landed first. It does need unit 2, so the person types do not import venture unions. The sequence above is the one stream. A unit that does not import the previous package may land beside it after the shared gate is green.

## The five steps

The plan was run through five steps, in order. Question the requirement, delete, simplify, accelerate, then automate.

**Question.** The requirement is that a person can see a product and a shared package apart, and that one engine replays every graph. A new build system is not that requirement. An npm publication is not that requirement. Pull request #528 already kept the knowledge layer in this repository. One shared log for a person's life and their ventures is not the requirement. The decision is separate graphs and share references. Putting a politician's promise into the venture kind list is not the requirement. A promise is a claim.

**Delete.** Delete a second `step`. Delete a second Brier function. Delete a re-export shim at the old graph path. Delete empty product directories. Delete a content edge across graphs. Delete an invented list of life functions. Delete a `workspaces` field from the first units. Delete moving `timeline.ts` and `clock.ts` into the kernel in the extract, because both know the venture folder.

**Simplify.** Two directory roots. One direction rule on the import graph that already exists. One share-reference type, and it is not an `Edge`. Claims and identity depend on the kernel and not on each other. The content kinds stay the ones #528 named.

**Accelerate.** Unit 1 is a move of files that already have tests. The direction rule is in that unit, so the kernel cannot import the product while later units are still ahead. Derived dates and scores do not wait on a model. A gate does.

**Automate.** The direction check fails the build. The effect check fails if a count grows. `graph-lean.ts --check` fails if a moved table drifts. A reviewer does not compare import lists by hand.

## Prior art

Checked from this environment on 10 December 2026. Each URL returned HTTP 200 unless the line says otherwise.

Monorepos, as prior art for one repository with a visible dependency direction. Not as a requirement to adopt the tool.

- Potvin, Rachel, and Josh Levenberg. "Why Google Stores Billions of Lines of Code in a Single Repository." Communications of the ACM 59(7), 2016. The ACM page returned HTTP 403 from this environment. The Google Research page returned HTTP 200. https://research.google/pubs/why-google-stores-billions-of-lines-of-code-in-a-single-repository/ and https://doi.org/10.1145/2854146
- Bazel documents a repository as a graph of targets with declared dependencies. https://bazel.build/
- Goode, Durham, and Rain. "Scaling Mercurial at Facebook." 7 January 2014. The byline on the page is those two names. One repository, and the tooling that made it usable. https://engineering.fb.com/2014/01/07/core-data/scaling-mercurial-at-facebook/
- Nx describes projects and the dependency graph between them. https://nx.dev/docs/concepts/mental-model
- Turborepo documents a workspace of packages with an internal dependency graph. https://turborepo.com/docs
- pnpm documents `workspaces` as the field that lists those packages. https://pnpm.io/workspaces

Claims, as prior art for a sentence that resolves. The claim package uses the kernel. It does not import these systems.

- Metaculus writes a question so that it can resolve. The help page returned HTTP 403 from this environment. https://www.metaculus.com/help/faq/ Wikipedia, which returned HTTP 200, says a binary question resolves yes or no, and that the site also runs numerical-range and date-range questions. https://en.wikipedia.org/wiki/Metaculus
- Kowalski, Robert, and Marek Sergot. "A logic-based calculus of events." New Generation Computing 4(1), 1986. Events and the times they initiate and terminate. https://link.springer.com/article/10.1007/BF03037383 and https://doi.org/10.1007/BF03037383
- Zettlemoyer, Luke S., and Michael Collins. "Learning to Map Sentences to Logical Form: Structured Classification with Probabilistic Categorial Grammars." UAI 2005. A sentence in, a logical form out. https://homes.cs.washington.edu/~lsz/papers/zc-uai05.pdf
- RDF 1.1 Semantics, section on reification. A statement about a statement. https://www.w3.org/TR/rdf11-mt/#reification
- Groth, Paul, Andrew Gibson, and Jan Velterop. "The anatomy of a nanopublication." Information Services and Use 30(1-2), 2010. An assertion, its provenance, and its publication info, named as a unit. The DOI page returned HTTP 403 from this environment. The working draft of the guidelines returned HTTP 200. https://doi.org/10.3233/ISU-2010-0613 and https://nanopub.net/guidelines/working_draft
- Brier, Glenn W. "Verification of Forecasts Expressed in Terms of Probability." Monthly Weather Review 78(1), 1950. The squared error this repository already computes in `brier`. The DOI returned HTTP 403 from this environment. https://doi.org/10.1175/1520-0493(1950)078%3C0001:VOFEIT%3E2.0.CO;2
- Dung, Phan Minh. "On the acceptability of arguments and its fundamental role in nonmonotonic reasoning, logic programming and n-person games." Artificial Intelligence 77(2), 1995. Arguments and an attack relation. https://doi.org/10.1016/0004-3702(94)00041-X
- Kialo. A thesis, then pro and con arguments that support or attack it. The tour page says each argument can branch into further arguments that support or attack it. https://www.kialo.com/tour

## Open questions

Only Torian decides these. This document does not.

1. What are the directory names, and is any of them also an npm name? The tree uses working names. Pull request #528 already decided the knowledge layer is not published as an npm package. This question does not reopen publishing. It asks what the folders are called.
2. When does the naive tree move from `packages/naive` to `products/naive`? The sequence above puts that move before a second product, and deletes the path exception in the same unit. He can bring another product in first. The check allows that, because the exception list names the naive paths until the move.
3. When does Polity move into this repository, and is the public Polity graph hosted separately from the filesystem this repository already uses for a venture?
4. When does Reflect move in, and does Mentura the host stay a separate repository after that? `check-boundary.ts` still treats `platform` and `console` as outside apps. The same question covers where a person's life graph is stored. The code today has `people/<id>/` in a workspace, and the 10 November note put every person graph in one hosted store.
5. Who may write a share reference? This document says it is a value in the graph that holds the pointer, written by someone who may write that graph, and that it names a hash. It does not say whether the graph it points at must also record that the pointer is allowed.
6. What are the life functions? The identity package is their home. This repository has no catalog, and no unit in the sequence invents one.
7. Which roles are a person's, and move to the identity package, and which stay venture roles in the naive product? The library today is APQC and O\*NET, and a worker is a venture deployment.

Question 4 of the knowledge-layer note stays that note's question. It is not answered here.

## What this design leaves out

The fill, the derive function, and the gate walk are the knowledge-layer note. This document does not build them.

The edge producer that reads a venture and emits lifecycle edges is already named as not built in `packages/naive/src/platform/graph/README.md`. Share references do not replace it.

No unit here creates `products/polity`, `products/debate`, or `products/reflect`. No unit adds a `workspaces` field, publishes a package, or changes the root install. No unit merges a person's log with a venture's log.
