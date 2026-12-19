# Daedalus: its part of the master design

Up: [the master design](../README.md)

Daedalus is the build kit, one package, [`packages/daedalus`](../../../packages/daedalus/README.md). It is two things ([EE-392](../../decisions/EE-392.json), narrowing [EE-359](../../decisions/EE-359.json)):

1. A general architecture framework that conforms to ISO/IEC/IEEE 42010. It holds the standard for a complete architecture: the eight aspects, the element views, the relationships, what every view and build spec contains, and how each part is made good.
2. A build kit with bindings. It holds every repository to that standard: the architecture graph, the checks, the gates and the build method. Effect and TypeScript are the first binding.

Naive is the product. Naive's master design is an architecture description that conforms to a pinned Daedalus release. Naive inherits the standard and does not restate it ([EE-371](../../decisions/EE-371.json)). The framework is called general only once a second binding works.

```mermaid
flowchart TB
  subgraph repo["MGNMTY/Naive repository"]
    subgraph product["Product zone: packages/"]
      naive["Naive, the product"]
      daedalus["Daedalus, the build kit"]
      sdk["Extension SDK, in Naive's platform"]
    end
    subgraph company["Company zone: company/"]
      pin["daedalus.json, our pin"]
    end
    master["docs/master/, the one master design"]
  end
  daedalus -- "is offered to businesses through" --> sdk
  sdk -- "is part of" --> naive
  pin -- "the health run checks out this release" --> daedalus
  master -- "Naive's views conform to the pinned standard" --> daedalus
  daedalus -- "checks" --> master
```

## Where things are

The prose of each Daedalus view lives in a folder here. The encoded standard (the section list, the header schema, the relationship kinds) will live as data in `packages/daedalus/src/standard/`, so every release carries it (not built). Three views still sit among Naive's views and move here in roadmap item `daedalus-part`.

| View | Where | Status |
|---|---|---|
| Purpose and context | [purpose-and-context](purpose-and-context/README.md) | described |
| The architecture standard, with the general metamodel and the 13 sections of a view | [architecture-standard](architecture-standard/README.md) | partly built: two checks; the rest described. The metamodel and the section list decided on delegation 2026-12-17 10:26Z ([EE-405](../../decisions/EE-405.json), [EE-406](../../decisions/EE-406.json)) |
| Groundwork and who runs the ISO/IEC/IEEE 15288 processes | [groundwork-and-who-runs-it](groundwork-and-who-runs-it/README.md) | described, decided on delegation 2026-12-17 10:26Z ([EE-407](../../decisions/EE-407.json), [EE-408](../../decisions/EE-408.json)) |
| The architecture graph | [IT view, section 10.1](../C2-8-it-apqc-8-0/README.md#101-the-architecture-as-a-stateful-graph) and [the build method in Effect](../D14-the-build-method-in-effect/README.md) | mostly built in `packages/daedalus/src/` |
| Build readiness | [Build readiness](../D11-build-readiness/README.md) | mostly built |
| Roadmap state | [Roadmap state](../D12-roadmap-state/README.md) | built |
| The build method as a program | [build-method-program](build-method-program/README.md) | not built |
| Testing and releases | [testing-and-releases](testing-and-releases/README.md) | built, except a published package |
| Aspects and the vendor registry | added by the aspects-registry docs pull request (not on main yet) | described in its draft |
| Interfaces: black-box and white-box views, the contract, its check | [interfaces](interfaces/README.md) | described; the check not built |
| Driving ports: the command line, the Model Context Protocol server and the HTTP interface | [driving-ports](driving-ports/README.md) | described, verified 2026-12-17 22:05Z ([EE-421](../../decisions/EE-421.json) to [EE-428](../../decisions/EE-428.json)); nothing built |
| Physical realization ports, the driven ports | [physical-realization-ports](physical-realization-ports/README.md) | described, agreed 2026-12-17 08:28Z |
| Standards coverage: the index of the standards Daedalus rests on, and the citation check | [standards-coverage](standards-coverage/README.md) | described ([EE-403](../../decisions/EE-403.json)); catalog records built |
| The rule registry: one permanent id per rule, in one list a consumer can pin | [rule-registry](rule-registry/README.md) | described and model checked ([EE-392](../../decisions/EE-392.json), [EE-429](../../decisions/EE-429.json) to [EE-436](../../decisions/EE-436.json)); not built |
| Named first consumer, and readiness from real use | [consumer-readiness](consumer-readiness/README.md) | described ([EE-437](../../decisions/EE-437.json) to [EE-444](../../decisions/EE-444.json)); neither rule built |
| Configuration management: canonical manifest, generated inventories, metadata and prose checks (ISO/IEC/IEEE 15288 6.3.5) | [configuration-management](configuration-management/README.md) | built (`daedalus.manifest.json`, `check-config-manifest.ts`, `check-generated-blocks.ts`, widened `check-docs-claims.ts`); single-source registry check (`EE-465`) not built |

[`builds/`](builds/) holds the build records of this repository whose `realizes` names only the build method's own views, `D11`, `D12` and `D14` (EE-361). Every other record stays in `docs/master/builds/`, a record that realizes a product view too included, and an id names one build, so it is in one folder. [Build readiness](../D11-build-readiness/README.md#the-records-it-reads) states the rule and [`packages/daedalus/src/builds.ts`](../../../packages/daedalus/src/builds.ts) checks it.

The extension SDK stays in Naive's platform ([SDKs and variation points, section 6](../A5-sdks-and-variation-points/README.md#6-the-extension-sdk)). Daedalus is offered through it and cites it.

## Generality and scope

Every part sits in one of three tiers:
1. **General.** The idea holds for any system: software, a building, a factory, a business.
2. **Information-realizable.** The kit builds and verifies it alone, because what is built is information.
3. **Physical.** The idea is general, but making it true needs a realization port in the outside zone. Software holds the records and the checks. It does not do the work.

| Part | Tier | Physical counterpart |
|---|---|---|
| The eight aspects, the element views, the relationships, the design order | general | the same |
| Decisions and their rationale | general | the same |
| The architecture graph and the roadmap, as ideas | general | parts and assemblies as nodes |
| ISO/IEC/IEEE 42010 views and ISO/IEC/IEEE 15288 stages | general | the same standards |
| Git as the one event stream | information-realizable | a PLM change order as the event |
| Placement: every folder realizes a view | information-realizable | a bill of materials ([ISO 10303](ref:iso-10303) STEP): every part realizes a design element |
| Build specs and the preflight | information-realizable | a work order and its release gate |
| CI checks, the canary corpus and the health run | information-realizable | inspection and statistical process control with known-bad samples |
| The build itself | information-realizable | a factory run by an MES under [ISA-95](ref:iec-62264) |
| Watching the built system | information-realizable | sensors and a digital twin |
| The Effect binding | information-realizable | none: it is the software binding of the effects aspect |
| TLA+ and Lean | information-realizable for logic | FEA or CFD simulation, then prototype tests, for physics |
| ISO/IEC 25010 quality | information-realizable | the general quality slot ([architecture standard](architecture-standard/README.md)) |

Every part built today is in the information tier. The physical tier is reached through the [physical realization ports](physical-realization-ports/README.md).

## Found on main and not yet fixed

Each is owned by roadmap item `daedalus-part` unless it says otherwise.
1. [The build method in Effect](../D14-the-build-method-in-effect/README.md), gap 10, says two views declaring one module fail the placement check. [`packages/daedalus/README.md`](../../../packages/daedalus/README.md) says they are not refused, and the code matches the README.
2. [The IT view](../C2-8-it-apqc-8-0/README.md) section 10 opens with the words `Not built`, while most of 10.1 and the view-sections check of 10.2 are built.
3. Fixed: `packages/daedalus/package.json` named the repository tchjhnsn/naive, and now names MGNMTY/Naive, where the repository moved.
4. `packages/daedalus/module.json` realizes the build method in Effect view and the IT view. After the move it realizes the Daedalus views.
5. The Build readiness and Roadmap state headers say they move to the IT view. They move here instead.
6. [EE-368](../../decisions/EE-368.json) says our CI runs the last released kit, never the branch under test. Every job now reads the pin, and the pinned 0.1.0 kit predates the placement, deletions and canary checks as they stand, so all three still run from the branch and each run says why ([testing and releases](testing-and-releases/README.md)). The pin upgrade to 0.2.0, its own pull request, moves them over.
7. A design pull request that adds a model must add its canary cases in `packages/daedalus/corpus/cases/`, and that file counts as code to preflight, so the pull request needs a build spec. Counting corpus cases that only cover a model added in the same change as docs would fix it.
8. Decision ids collide between open pull requests: `node packages/daedalus/scripts/decisions.ts --check` sees only one tree. The check that refuses an id used on main or in another open pull request is designed in [the rule registry](rule-registry/README.md#one-claim-rule-for-a-rule-id-and-a-decision-id) ([EE-435](../../decisions/EE-435.json)) and is not built.
9. The rule map lists only the first invariant of a config whose `INVARIANTS` keyword stands on its own line, the inherit model among them. The cause is the one-line expression `tlaRules` matches, not a parenthesis, as [the rule registry](rule-registry/README.md#what-it-fixes-on-the-way-past) records; the fix is not built.
10. [EE-406](../../decisions/EE-406.json) changed the 13 sections of a view: Context, Black box, White box and Relationships replace Design, Partition, Interfaces and Records and kinds. [`check-view-sections.ts`](../../../packages/daedalus/src/checks/check-view-sections.ts) still reads the previous list, and its baseline [`view-sections.json`](../../../packages/daedalus/src/checks/view-sections.json) still counts misses against it. Changing both is code, so it owes a build record and its own pull request; EE-406 approves the baseline reset in advance. Owned by roadmap item `bm-4-view-sections`, not `daedalus-part`.
11. Gate 6's frozen check in [`packages/daedalus/scripts/preflight.ts`](../../../packages/daedalus/scripts/preflight.ts) diffed the skeleton and the head two-dot, so a change main made to a frozen file, merged in as AGENTS.md requires of a skeleton branch, counted as the builder's edit. [EE-351](../../decisions/EE-351.json) (#728) changed `packages/naive/src/engine/program/run-test.ts` after the b1-run-pin skeleton, and gate 6 read that as the builder's. Build [`gate6-frozen-merge`](builds/gate6-frozen-merge.json) fixes it: a frozen path counts only when the head differs from the skeleton and from what main holds.
12. `moduleFor` in [`packages/daedalus/scripts/tla.ts`](../../../packages/daedalus/scripts/tla.ts) finds a config's module only when the folder holds one `.tla` file or the config's name starts with the module's name. Four model folders break that rule and have no module TLC can be told to check: `run-lifecycle` (three modules, configs named `rv-`, `st-` and `tc-`), `workflow-run`, `box-lifecycle` and `keys`. A check over every model folder would catch it, and either a `MODULE` line in each config or a map in the model's README would say which module a config checks.
13. The workflow-run skeleton changed its node kind without the kind contract [`docs/master/B15-programs/kinds/workflow-run.json`](../B15-programs/kinds/workflow-run.json), so the contract-machine check read a sha mismatch at the skeleton commit. A skeleton that changes a kind changes its contract in the same commit.
14. AGENTS.md told a builder to find an open build with `gh api repos/tchjhnsn/naive/...`; the repository is MGNMTY/Naive, and that line is fixed with this list. Two parts are still open: the older skeleton pull requests #654, #656 and #662 carry the label `code` and not `open-build`, so a query by that label does not find them, and `packages/daedalus/scripts/claims.ts` is not on their branches, so `node packages/daedalus/scripts/claims.ts take` cannot run from a checkout of one.

## Candidate checks

Agreed as design only by Torian on 2026-12-17 at 09:55Z (cmsg_01TRojivaFzywKqAKrsycdv8KAZe9Gbh2LAwg3yLtp556S) and 10:02Z (cmsg_01TRojivaFzywKqAKrsycdv86x47U3As5BDM8gEUUQkjPh). Owned by roadmap item `daedalus-rule-registry`.

**Subsystem detection** is a fitness function on the architecture graph. It is not built. It reads imports between modules, `uses` edges between views and `realizes` edges, needs no model and reads no file contents. It computes:

- (a) the modules of [Gallai](ref:gallai-1967-transitiv-orientierbare-graphen)'s modular decomposition of the import graph;
- (b) [Simon](ref:simon-1962-architecture-of-complexity)'s near-decomposability, the edges inside a group against the edges leaving it, scored by [Newman](ref:newman-girvan-2004-community-structure) modularity;
- (c) entry points, from [dominators](ref:lengauer-tarjan-1979-dominators) and [articulation points](ref:hopcroft-tarjan-1973-graph-manipulation);
- (d) a design structure matrix (DSM) of the graph, clustered to find modules ([Steward](ref:steward-1981-design-structure-system); [Eppinger](ref:eppinger-browning-2012-dsm) and Browning). The DSM works in every binding: a component DSM describes a physical product the same way, and a process DSM, sequenced by partitioning and tearing, orders tasks by their dependencies;
- (e) coupling and cohesion per module ([Stevens](ref:stevens-myers-constantine-1974-structured-design), Myers and Constantine). The software binding uses Robert C. [Martin](ref:martin-2002-agile-software-development)'s package metrics: afferent and efferent coupling, instability, abstractness and distance from the main sequence.

| Finding | Meaning | Next step |
|---|---|---|
| Unrecognized subsystem | a group passes the boundary test and has no view of its own | propose a view with its context, black box and white box |
| Leaky view | outsiders reach a view's internals past its black box (gray-box use) | the view's black box is incomplete |
| Split candidate | a subsystem whose outside links all go through its contract | evidence for EE-368's split triggers |

It starts advisory. A person sets the thresholds, and only then does it become a failing check, with a shrink-only list of known leaks. How each of the five lands, and what each owes before it may be promoted, is in [the rule registry](rule-registry/README.md#how-the-candidate-rules-register) ([EE-431](../../decisions/EE-431.json)).

**Named first consumer** and **readiness counts only real use**, agreed by Torian on 2026-12-17 at 10:07Z (cmsg_01TRojivaFzywKqAKrsycdv8FxuPgs7TP7n6v91wmg2enA), are designed in their own view, [named first consumer, and readiness from real use](consumer-readiness/README.md), with their two models and the eight decisions that settle them ([EE-437](../../decisions/EE-437.json) to [EE-444](../../decisions/EE-444.json)). Neither is built.

Two pieces of this pull discipline already exist: the canary corpus runs known-good and known-bad cases on every pull request and in the nightly health run (walking-skeleton cases), and Naive consumes Daedalus only through its pin in `company/daedalus.json` (EE-368).
