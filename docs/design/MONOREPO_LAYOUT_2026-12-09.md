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

Date: 2026-12-09. Updated 10 December 2026 with the decisions of 9 December and the practices checked that day. Read against main `bbf20df5`. This is the target layout. No file in this change moves code.

Torian decided on 9 December 2026 that this repository is the monorepo. That is the institutional layer of the Everything Ecosystem thesis. Google and Facebook, cited below, keep one repository, and that is the precedent he is following. He also finds a monorepo confusing when a product and a shared package look the same, so each folder has one purpose and a dependency list a check can read.

The direction he agreed is one engine and many graphs. This document does not reopen that direction. The decisions at the end record what he accepted. Bringing the other repositories in is deferred. His words were "we're not gonna do that yet, we're gonna wait."

The near-term work is the graph-kernel extraction. `packages/claims` and `packages/identity` are not created until a product that needs them exists. No such product is scheduled.

The dynamic knowledge layer is a separate design, [draft pull request #528](https://github.com/tchjhnsn/Naive/pull/528), file `docs/design/DYNAMIC_KNOWLEDGE_LAYER_2026-12-09.md` on `cursor/dynamic-knowledge-layer-2212` at `a23b2eb7`. That note was reviewed against main `086155e4`. Main has since gained the publication kind in `94397c88` and the signing-key kind in `bbf20df5`. This document links that note and does not restate it.

## What the code is on this commit

The repository is one installable package, `naive-framework`, at the root `package.json`. That file has no `workspaces` field. `packages/create-venture/package.json` depends on `naive-framework` by version. `site/package.json` depends on it by `file:..`. Neither is a workspace. `scripts/dependency-rules.ts` already treats a folder as a unit. `unitOf` maps `packages/naive/src/<name>` to one unit, another folder of `packages/naive` to one unit, `packages/<name>` to one unit, and any other top-level folder to one unit. `known_cycles` in `scripts/dependency-rules.json` is empty, so a new cycle fails. `imports_only` allows `packages/naive/src/platform` to import only `packages/naive/src/core`, `packages/naive/src/records`, and `packages/naive/src/store`.

Three different things are already called a package.

- `packages/naive` is the framework.
- `packages/create-venture` is the generator.
- `packages/naive/library/packages/<name>` is a venture kit, a record bundle, not an npm package a product depends on.

`node packages/naive/src/checks/check-boundary.ts` refuses a code reference to `platform` or `console`. Those names are the apps that live outside this repository. The check does not know a product from a library.

The engine that already exists is `packages/naive/src/platform/graph/`. `machine.ts` imports `node:crypto` and nothing else. It defines `step`, `replay`, `describe`, and a process-wide `register`. The registry holds kind tables, which are code. It does not hold a venture's log. `replay` folds `Occurrence` values and fires a `Timer` when the caller passes an `Instant`. It does not read a clock. `propagate.ts` imports only `machine.ts`. `conformance.ts` is the fixture table. `admit.ts`, `timeline.ts`, and `checkpoints.ts` stay beside them and do the venture's I/O. `timeline.ts` reads `packages/naive/src/platform/clock.ts`. `zoneOf` walks parent directories for `venture.json`, `naive-workspace.json`, and `workspace.json`. It does not open `.naive/business.json`. `clock.ts` also exports an `Instant` of its own, a `Date`, a number, or a string. The `Instant` in `machine.ts` is a branded string. The extract keeps both names. `checkpoints.ts` reads the log through `VentureFs`.

Twenty-three kinds run on that machine. Seventeen are hand-written in `packages/naive/src/engine/kinds/index.ts`, including `publication` from `94397c88` and the signing key from `bbf20df5`. Six are generated from a schema `transitions` block. The root `README.md` still says there is no single node interface and no single replay, and it still counts twenty-one kinds. This design follows the code and `AGENTS.md`, not those two sentences.

The closed unions in `machine.ts` are venture words. `Actor` includes `worker` with a role and a token. `SystemId` names `clock`, `projector`, `evidence`, `evaluator`, `release`, `sync`, `judge`, and `runner`. `CauseKind` names `run-failed`, `period-closed`, `unowned`, and the rest of that list. `EdgeKind` names `feeds`, `decides`, `accountable`, and the rest. `RefuseRule` includes `grants-reach`. `Edge.source` in `propagate.ts` names `ref`, `workflow`, `catalog`, `phase`, and `link`. A domain-free engine cannot keep those lists inside the interpreter.

Claims already have a home in the venture product, and only there. `statementForm`, `brierOf`, and `calibration` live in `packages/naive/src/engine/bets.ts`. `brierOf` returns null when the bet has no probability. `brier` in `packages/naive/src/engine/recipes/scoring.ts` is the squared error, and a missing probability passed into that function counts as 0, which is the recipe rule. There is no claim type a sentence can become outside a bet record.

Identity is also still the venture's. A person of a venture is `people/people.json`. A party the venture deals with is `parties/<id>.json`. Roles are `packages/naive/src/roles/`, checked against APQC and O\*NET. The 10 November note [PERSON_GRAPH_2026-11-10.md](./PERSON_GRAPH_2026-11-10.md) called Reflect itself the identity layer and put every person graph in one hosted store. The 9 December decision splits that. Identity is a shared package. Reflect is a product. This document follows the later decision.

There is one log per venture folder. `provenance.jsonl` and `.naive/timeline.json` are that folder's. Nothing in the code is a share reference from one owner's graph to a node in another. `scopeOf` in `packages/naive/src/core/scope.ts` names workspace, venture, and local. A workspace decision can flow into a venture's config. That flow is config. The knowledge-layer note already says it is not a content edge.

The checks this repository already runs are the practices the research section keeps. `scripts/dependency-rules.ts` fails a new import cycle, and its `known_cycles` list is empty, so the list can only shrink. The same script fails when two package manifests ask for one dependency at two versions. `node scripts/quick-check.ts` runs the tests a change touches. `.github/workflows/ship-steward.yml` merges only when the checks are green and the owner has commented `PASS` with the current head sha. `scripts/effect-codemods/` is a script that rewrites a unit, which a reviewer can run again.

## What the large monorepos repeat

Checked from this environment on 10 December 2026. Each URL returned HTTP 200.

The same seven practices show up in the public writeups. One trunk. Dependencies declared, and cycles refused. Boundaries a tool enforces. One version of a dependency. CI that runs what the change affects. Main gated so a red or stale branch does not land. A wide change made by a tool, then split into reviewable pieces.

Google keeps one trunk in Piper. Potvin and Levenberg describe trunk-based development on that repository. https://research.google/pubs/why-google-stores-billions-of-lines-of-code-in-a-single-repository/ *Software Engineering at Google*, chapter 16, records the one-version rule. A developer must not have a choice of which version of a component to depend on. https://abseil.io/resources/swe-book/html/ch16.html Google's third-party policy states the same rule for `//third_party`. https://opensource.google/documentation/reference/thirdparty/oneversion Chapter 22 describes large-scale changes as tool-generated, then sharded. https://abseil.io/resources/swe-book/html/ch22.html

Meta's engineers work in one monorepo with a single main branch. Sapling is the source control they built for that. https://engineering.fb.com/2022/11/15/open-source/sapling-source-control-scalable/ Buck2 is the build system, with remote caching and one dependency graph. https://engineering.fb.com/2023/04/06/open-source/buck2-open-source-large-scale-build-system/

Microsoft moved the Windows codebase, previously spread across more than 40 depots, into one Git repository so a change can cross the tree. Brian Harry, "The largest Git repo on the planet," 24 May 2017. https://devblogs.microsoft.com/bharry/the-largest-git-repo-on-the-planet/ Rush, Microsoft's JavaScript monorepo tool, has `ensureConsistentVersions` so projects do not pick different versions of one dependency. https://rushjs.io/pages/configs/rush_json/

Uber moved Go services into one monorepo and builds it with Bazel. A package is built and tested when it or a dependency changed, using Bazel's remote cache. SubmitQueue keeps the master branch able to build and test. https://www.uber.com/us/en/blog/go-monorepo-bazel/

Airbnb generates a file-level dependency graph from import statements and refuses a cycle, because Bazel needs a directed acyclic graph of targets. They broke cycles before adding `BUILD.bazel` files. https://airbnb.tech/web/adopting-bazel-for-web-at-scale/

Stripe's Ruby monorepo is about 50 million lines. Selective test execution reruns a test when the files it read intersect the change. https://stripe.dev/blog/selective-test-execution-at-stripe-fast-ci-for-a-50m-line-ruby-monorepo Their JVM upgrade tool reads the build graph and opens bounded pull requests instead of one opaque rewrite. https://stripe.dev/blog/modern-java-at-stripe-language-upgrades-as-a-service

Naive already has the parts of this list that do not need a new build system. The dependency script is the acyclic check and the one-version rule. `quick-check.ts` is the affected-only run. The ship steward is the gate on main. The effect codemods are the tool-made change. The direction check in this design is the missing boundary tool. It joins the dependency script. It does not replace it.

### What does not fit

Piper and Sapling are custom version-control systems. This repository is Git on GitHub. Adopting either would replace the history and the pull requests. It does not.

Bazel and Buck2 are the build systems those companies use to get a declared graph and a remote cache. Torian decided there is no Bazel here. The dependency script already reads the import graph. A second build system is not required for the boundary check.

OWNERS files at Google name the people who may approve a directory. Chapter 9 describes them. https://abseil.io/resources/swe-book/html/ch09.html This repository has one owner. A file that lists approvers would name the same person in every directory. The root `AGENTS.md` and the per-package `AGENTS.md` below say what a folder is. They are not an approval roster.

Google's large-scale change is two phases. A backward-compatible edit lands first, across many shards, and a second change deletes the old pattern. Rosie shards the first phase by project and by OWNERS. Chapter 22 and the Potvin and Levenberg paper both describe that. Naive's wide change is smaller, and it is the playbook below. One codemod, then one pull request per unit. Not two phases, and not a shard mailed to a local owner.

GitHub's merge queue tests a pull request against the latest main and against the pull requests already waiting. The docs say it gives the same safety as "Require branches to be up to date before merging," without making the author update the branch first. https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue The queue is available in any public repository owned by an organization, or in a private repository owned by an organization on GitHub Enterprise Cloud. https://docs.github.com/en/pull-requests/concepts/deploying-code This repository is private and owned by the personal account tchjhnsn. The queue is not available, and this design does not use one.

xAI and Anthropic have not published a repository layout. The public text is job listings. An xAI developer-experience listing asks for large monorepos and for Bazel. https://jobs.8vc.com/companies/x-ai/jobs/55135947-software-engineer-developer-experience An Anthropic build-systems listing describes a monorepo, remote build execution, and caching, and says build infrastructure is strained as humans and agents both write more code. https://jobs.menlovc.com/companies/anthropic/jobs/66505829-staff-software-engineer-build-systems Those listings are not a design this repository can copy. They are the reason the affected-only check and the gate on main matter as agent-written changes increase. They are not a reason to adopt Bazel.

## Where products and packages sit

The directory names below are the decided names.

Two roots make the cut visible. `packages/` holds shared libraries. `products/` holds products. A library has no product behavior. A product has no library that another product may import. The tree below is the decided naming. It is not the near-term layout. Naive does not move in the extract.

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

`packages/claims` and `packages/identity` are not created until a product needs them. `products/polity`, `products/debate`, and `products/reflect` are not created at all until Torian says the other repositories move in. That move is deferred, not scheduled. An empty folder is not a product. The near-term tree is the one that adds `packages/graph-kernel` and leaves everything else where it is.

```text
/
  packages/
    graph-kernel/     added by the extract. README.md and AGENTS.md required.
    naive/            stays. The product, until a later unit decides a move.
  packages/create-venture/
  site/               Vercel project root today.
  scripts/
  docs/
```

What sits in the naive product today, and moves only when that product's directory moves, is `packages/naive`, `packages/create-venture`, `site/`, `frameworks/`, `beta/`, and `schema/`. `agents/` stays at the repository root. Those roles work on this repository, not inside a venture. `packages/naive/library/packages/` stays inside the naive product. Those kits are venture record bundles.

`scripts/`, `docs/`, and `repos/` stay at the root. They are the repository's own tools and notes.

```mermaid
flowchart BT
  kernel["packages/graph-kernel"]
  naive["packages/naive, stays through the extract"]
  naive --> kernel
```

The target, after a product exists that needs claims or identity, and after the deferred repositories move. Those nodes are not a schedule.

```mermaid
flowchart BT
  kernel["packages/graph-kernel"]
  claims["packages/claims, only when a product needs it"]
  identity["packages/identity, only when Reflect is built"]
  naive["products/naive, a later unit, not the extract"]
  polity["products/polity, deferred"]
  debate["products/debate, deferred"]
  reflect["products/reflect, deferred"]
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

An arrow means the package at the tail imports the package at the head. Claims and identity do not import each other. No arrow runs from a package to a product. No arrow runs from one product to another. A debate about a public promise does not import Polity. It stores a share reference, defined below. Until those packages exist, the only arrow is the near-term one, from `packages/naive` to `packages/graph-kernel`.

When identity exists, naive imports it because a founder is a person. A customer stays a party record in the naive product. The party schema is not the person schema.

## How a dependency is refused

The check extends `scripts/dependency-rules.ts`. It reads the same relative imports that script already counts. A type-only import is still not an edge. The new rule is a classification on those units.

Each unit is a package, a product, or part of the repository. Packages and products carry an id. `packages/graph-kernel` is the package `graph-kernel`. Naive stays at `packages/naive` through the extract. These paths are the product `naive`, listed by path: `packages/naive`, `packages/create-venture`, `site`, `frameworks`, `beta`, and `schema`. `frameworks/telos/adapter.ts` already imports `packages/naive/src/core/venture-paths.ts`, so those roots are one product, not a library another product could import. That list is the exception baseline. It may only shrink. The check fails if a pull request adds an entry. The check fails if a listed path is gone and the entry is still there, so the unit that moves the path deletes the entry in the same change. After a later unit moves naive, the path is the classification. `packages/<id>` is a package. `products/<id>` is a product. `scripts`, `docs`, `agents`, and `repos` stay the repository. They may import a product. `scripts/graph-lean.ts` already imports the kind list. The check does not forbid that.

The same check fails unless every classified package root and every classified product root contains `README.md` and `AGENTS.md`. `packages/naive` already has a README. The repository's `AGENTS.md` is at the root, not inside that product. The extract writes both files in `packages/graph-kernel`, and it adds `AGENTS.md` to each naive root that lacks one, so the check is green the day it lands. Those files say what the folder is and what it may import. They are not an OWNERS roster.

The rule has four lines.

1. A product may import a package.
2. A product may not import another product.
3. A package may not import a product.
4. A package may import another package only when its dependency list names it. The lists in the tree above are that data.

`imports_only` for `packages/naive/src/platform` gains `packages/graph-kernel` in the extract unit, because `timeline.ts`, `checkpoints.ts`, and `admit.ts` stay in platform and call the engine. The edge is one way. The kernel does not import platform. The layer-rules allowlist in `scripts/layer-rules.json` does not gain a line. A new folder gets a line in `scripts/layers.json` when the folder exists, which is the rule that file already has.

`check-boundary.ts` stays as it is until the host question below is decided. It still refuses the names `platform` and `console`. It is not the product boundary.

The root `package.json` does not gain a `workspaces` field in these units. Publishing a package is out of scope. Pull request #528 already decided that the knowledge layer is not distributed as an npm package, and this layout follows that decision. A directory with a purpose and a dependency list is the package.

Vercel deploys one project per directory. You create a project and set its root directory to the folder that holds that app. https://vercel.com/docs/monorepos The preview on this pull request is the mentura-docs project, and its root directory is `site`, which already has its own `package.json`. When Polity moves in, which is deferred, that product will likely need its own `package.json` so a Vercel project can take its directory as the root. This design does not add that file, and it does not add a workspaces field to get there.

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

A claim is one sentence made stateful on the kernel. The package is not created until a product needs it. No product that needs it is scheduled. The example, when that package exists, is "it will rain tomorrow", or a promise a politician made. The naive bet record is the venture product's claim today. It is not the only shape, and the claims package does not import the bet schema.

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

The identity package is the person, the life functions, and the roles Naive and Reflect share. It depends on the kernel and not on claims. It is not created until Reflect is built. That build is deferred. Reflect is the product that runs a person's life graph. It is not the package.

The recommendations for a share reference, for life functions, and for roles are in the decisions below. They wait until that package is actually built. This document does not invent a life-function list, and it does not move `packages/naive/src/roles/`.

The 10 November person-graph note remains the record of the earlier cut. Where a life graph is stored is part of the deferred move, not a second design.

## One graph per owner

Each owner has a graph, and the graph has its own log. Replay of one graph never reads another graph's lines.

- A person's life graph holds that person's private nodes. It names each of their ventures by a share reference. It does not contain the venture's nodes.
- Each venture has the graph the code already has, one folder and one timeline.
- Polity has one public graph.
- A debate has its own graph. It names a claim in another graph by a share reference.

A share reference is a value in the graph that holds it. It names the other graph, the node, and the content hash. It is not an `Edge`. `propagate` never receives it. Writing one does not copy the node and does not subscribe the two logs.

```mermaid
flowchart LR
  life["Life graph, deferred"]
  ven1["Venture graph, own log, exists"]
  ven2["Venture graph, own log, exists"]
  pub["Polity graph, deferred"]
  deb["Debate graph, deferred"]
  life -->|share ref| ven1
  life -->|share ref| ven2
  pub -->|share ref| life
  deb -->|share ref| pub
```

The arrow is a pointer plus a hash. It is not a `feeds` edge, a `derives` edge, or any other content edge. Only the venture graphs exist today. The life graph, the Polity graph, and the debate graph are the target, and they are not scheduled. Workspace config that flows into a venture stays config. Question 14 of the knowledge-layer note still asks whether that config counts as a given input. This document does not answer it.

## How this fits the knowledge layer

Pull request #528 specifies the four content kinds, the slot, the hole, the content address, the frozen generation, and the rule that a derived node does not call a model. This layout is where those types sit, and how many logs there are.

Use that note for the type sketches, the Effect shape, the fill race, erasure, untrusted inputs, and the walk's soundness. Use this note for the directories, the dependency direction, the claim object, the identity package, and the separate graphs.

The two notes meet in three places.

- The content kinds are kernel types. The naive templates that declare slots stay in the naive product. Other products declare their own slots in their own templates. They do not edit the 13 function modules to do it.
- #528 deletes a cross-venture content edge. This note makes that rule the rule for every owner. A share reference is the only cross-graph link, and it is not an edge the propagator reads.
- #528 keeps one log as the event store and refuses a second propagator. This note keeps that. Each graph has its own log. All of them use the same `step` and `replay`.

Question 4 of that note, whether the content kinds register beside the lifecycle kinds, stays open there. Landing the types in the kernel does not register them.

## A wide change

A wide change touches more than one unit. Google shards that with Rosie, in two phases. This repository does not. The playbook is the one `scripts/effect-codemods/` already follows.

1. Write a script that does the edit. A reviewer can run it again.
2. Land one pull request per unit. The next unit does not start on a red check.
3. Main stays green after each pull request. If the first unit moves a file that other units still import, that first pull request leaves a re-export at the old path. Each later pull request moves one unit's imports. The last pull request deletes the re-export. The re-export is not a second implementation, and the list of remaining callers only shrinks.

The kernel extract uses this playbook, because `scripts/graph-lean.ts` and the engine kinds import the interpreter from outside `packages/naive/src/platform`.

## How main is gated

Two gates, and no merge queue.

GitHub's branch protection "Require branches to be up to date before merging" is the first. A pull request that is behind main does not merge. https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches

The second is the one the ship steward already runs. `.github/workflows/ship-steward.yml` squash-merges only when every check is green and the owner has commented `PASS <sha>` or `PASS+NOTES <sha>` on the first line, naming that exact head. A comment that names an older commit does not count.

## The migration

The near-term work is the extract. The units after it are either a follow-on to that kernel or they are deferred. Deferred means not scheduled. Each scheduled unit ends in a check. The effect baseline in `packages/naive/src/checks/effect-foundation.json` does not grow. A file that moves takes its count with it, and the count does not rise. `machine.ts` is at `throw-error` 5 for the five `throw new Error` calls in `nodeId`, `describe`, and `register`.

1. **Extract the interpreter, with no behavior change.** This is the near-term unit. Move `machine.ts`, `machine-test.ts`, `propagate.ts`, `propagate-test.ts`, and `conformance.ts` to `packages/graph-kernel/`. Write `README.md` and `AGENTS.md` there. Add the kernel to platform's `imports_only`. Add the direction rule, with the kernel as a package and the current naive paths as the product `naive`. The exception list may only shrink, and the check fails otherwise. The same check fails a classified root that lacks `README.md` or `AGENTS.md`. Add the `scripts/layers.json` line for the new folder. Naive stays at `packages/naive`. Do not create claims or identity. Do not add Bazel. Caller updates follow the wide-change playbook. The gate is the machine test, the propagate test, the timeline test, the checkpoints test, `node scripts/graph-lean.ts --check`, `node scripts/dependency-rules.ts`, `node scripts/layer-rules.ts`, `node packages/naive/src/checks/check-types.ts`, and `node packages/naive/src/checks/check-effect-foundation.ts`.

2. **Take the venture words out of the unions.** This follows the extract. It is still the kernel, not a new package. `Actor`, `SystemId`, `CauseKind`, `EdgeKind`, `RefuseRule`, and `Edge.source` become data the product passes in. The gate is the same `step` answers. `node scripts/graph-lean.ts --check` still matches, and the generated cases do not change result. Unit 1 alone still carries the venture words, because changing them is a behavior risk the extract does not take.

3. **Add the content types to the kernel.** The four kinds, the slot, and the hole, as pull request #528 specifies them. Do not register them as node kinds. The gate is a test that a content node is one of the four, the type check, and an effect baseline that did not grow. The module is pure, so it adds no count. This unit waits until a product will read the types. It does not by itself create claims or identity.

4. **Move the naive product to `products/naive`.** Not part of the extract. After the extract is on main, this is its own unit, and it is decided then. It deletes the path exception. `create-venture`, `site`, `frameworks`, `beta`, and `schema` move with it, still one product. The gate is the dependency check with the exception gone, the type check, the effect baseline, and the packed-install tests that already import the framework.

5. **Deferred. Do not schedule.** Bring in Polity from tchjhnsn/polity-app, and Reflect and Mentura from tchjhnsn/Mentura3, including their git history. Polity's public-graph hosting and the workspace setup travel with that move. Torian deferred this on 9 December 2026. His words were "we're not gonna do that yet, we're gonna wait." `packages/claims` is created only when a product that needs it exists. `packages/identity` is created only when Reflect is built. Neither product is scheduled, so neither package is scheduled. A debate product is the same. None of them import the naive product. No empty directory is created to stand for them.

## The five steps

The plan was run through five steps again on 10 December 2026, after the decisions. Question the requirement, delete, simplify, accelerate, then automate.

**Question.** The requirement for now is the graph-kernel extraction, with products and packages visible to a check. Creating claims and identity before a product needs them is not that requirement. Adopting Bazel is not that requirement. Moving Polity and Reflect in now is not that requirement.

**Delete.** Delete a second `step`. Delete a second Brier function, when claims is eventually built. Delete empty product directories. Delete a content edge across graphs. Delete an invented list of life functions. Delete a `workspaces` field from the extract. Delete moving `timeline.ts` and `clock.ts` into the kernel, because both know the venture folder. Delete Bazel, Piper, Sapling, Buck2, OWNERS, the two-phase large-scale change, and a merge queue.

**Simplify.** Two directory names, `packages/` and `products/`, with naive staying in `packages/naive` until its own later unit. One direction rule on the import graph that already exists. One exception list, and it only shrinks. One share-reference type, and it is not an `Edge`.

**Accelerate.** The extract is a move of files that already have tests. The direction rule is in that unit, so the kernel cannot import the product. Derived dates and scores do not wait on a model, when a claim package exists. A gate does.

**Automate.** The direction check fails the build. It fails if the exception list grows, and it fails if a classified root lacks `README.md` or `AGENTS.md`. The effect check fails if a count grows. `graph-lean.ts --check` fails if a moved table drifts. A wide change is a script, then one pull request per unit.

## Prior art

The monorepo sources are in "What the large monorepos repeat," above. This list is the claim, for when that package exists. The claim package uses the kernel. It does not import these systems.

Checked from this environment on 10 December 2026. Each URL returned HTTP 200 unless the line says otherwise.

- Metaculus writes a question so that it can resolve. The help page returned HTTP 403 from this environment. https://www.metaculus.com/help/faq/ Wikipedia, which returned HTTP 200, says a binary question resolves yes or no, and that the site also runs numerical-range and date-range questions. https://en.wikipedia.org/wiki/Metaculus
- Kowalski, Robert, and Marek Sergot. "A logic-based calculus of events." New Generation Computing 4(1), 1986. Events and the times they initiate and terminate. https://link.springer.com/article/10.1007/BF03037383 and https://doi.org/10.1007/BF03037383
- Zettlemoyer, Luke S., and Michael Collins. "Learning to Map Sentences to Logical Form: Structured Classification with Probabilistic Categorial Grammars." UAI 2005. A sentence in, a logical form out. https://homes.cs.washington.edu/~lsz/papers/zc-uai05.pdf
- RDF 1.1 Semantics, section on reification. A statement about a statement. https://www.w3.org/TR/rdf11-mt/#reification
- Groth, Paul, Andrew Gibson, and Jan Velterop. "The anatomy of a nanopublication." Information Services and Use 30(1-2), 2010. An assertion, its provenance, and its publication info, named as a unit. The DOI page returned HTTP 403 from this environment. The working draft of the guidelines returned HTTP 200. https://doi.org/10.3233/ISU-2010-0613 and https://nanopub.net/guidelines/working_draft
- Brier, Glenn W. "Verification of Forecasts Expressed in Terms of Probability." Monthly Weather Review 78(1), 1950. The squared error this repository already computes in `brier`. The DOI returned HTTP 403 from this environment. https://doi.org/10.1175/1520-0493(1950)078%3C0001:VOFEIT%3E2.0.CO;2
- Dung, Phan Minh. "On the acceptability of arguments and its fundamental role in nonmonotonic reasoning, logic programming and n-person games." Artificial Intelligence 77(2), 1995. Arguments and an attack relation. https://doi.org/10.1016/0004-3702(94)00041-X
- Kialo. A thesis, then pro and con arguments that support or attack it. The tour page says each argument can branch into further arguments that support or attack it. https://www.kialo.com/tour

## Decisions

Torian accepted these on 9 December 2026. Each line is the recommendation and the reason. The deferred line is his, and it is not a recommendation.

1. **Directory names. Decided.** Use the names in the trees above. They already say which folder is the engine, which is a claim, which is a person, and which is a product. Publishing stays closed, as pull request #528 decided. The names are directories, not npm publications.

2. **Where naive sits. Decided.** Naive stays at `packages/naive` until the graph-kernel extraction has landed. The move to `products/naive` is its own unit after that, and it is decided then, not inside the extract. Moving it in the same change would mix a path rewrite with the behavior-preserving extract.

3. **Share references. Recommendation, deferred until Reflect and identity are built.** A person who can write the graph that holds the pointer may write it, and the target graph records an allow line before any read follows the pointer. A pointer alone would let one graph name a private node it was not given. There is no second graph yet, so the check is not built now.

4. **Life functions. Recommendation, deferred until identity is built.** Do not copy the 13 APQC functions. When a person has a life graph, the life functions are the ones that person names there. APQC classifies a venture. Starting a life graph from it would blur the two products. This repository grows no catalog in the meantime.

5. **Roles. Recommendation, deferred until identity is built.** Identity holds the person and the roles that person holds in their own life. The naive product keeps `packages/naive/src/roles/` and the worker kind. Those files are bound to APQC and O\*NET, and activating a worker grants reach inside a venture. A venture names a founder by a share reference. It does not copy the life graph.

6. **Bringing the other repositories in. Deferred.** Polity from tchjhnsn/polity-app, and Reflect and Mentura from tchjhnsn/Mentura3, including their git history, Polity's public-graph hosting, and the workspace setup. Torian's words on 9 December 2026 were "we're not gonna do that yet, we're gonna wait." The units that would do this are marked deferred. They are not scheduled. `check-boundary.ts` still treats `platform` and `console` as outside apps, which matches the wait.

7. **No Bazel. Decided.** The dependency script already reads the import graph. A new build system is not the boundary check.

Question 4 of the knowledge-layer note stays that note's question. It is not answered here.

## What this design leaves out

The fill, the derive function, and the gate walk are the knowledge-layer note. This document does not build them.

The edge producer that reads a venture and emits lifecycle edges is already named as not built in `packages/naive/src/platform/graph/README.md`. Share references do not replace it.

No scheduled unit creates `packages/claims`, `packages/identity`, `products/polity`, `products/debate`, or `products/reflect`. No unit adds a `workspaces` field, publishes a package, adopts Bazel, or changes the root install. No unit merges a person's log with a venture's log.
