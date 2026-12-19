# Purpose and context

Up: [Daedalus](../README.md)

Daedalus is the general architecture framework and build kit used to design, verify and ship software and physical systems ([EE-359](../../../decisions/EE-359.json), [EE-392](../../../decisions/EE-392.json)). This view defines who uses Daedalus, what sits outside its boundary, how Daedalus bootstraps itself through pinned releases ([EE-368](../../../decisions/EE-368.json)), and how its names and boundaries stay separate from the Naive platform ([EE-353](../../../decisions/EE-353.json), [EE-361](../../../decisions/EE-361.json)).

| Field | Value |
|---|---|
| Viewpoint ([ISO/IEC/IEEE 42010](ref:iso-iec-ieee-42010)) | Context and metamodel boundary, with Effect and extension-bundle bindings in the white box |
| Layer (MOF) | M2, metamodel |
| Platform (MDA, relative) | Independent of the Naive platform; black box independent of the Effect platform; white box specific to the Effect platform, git release pins and `packages/daedalus` |
| Stage ([ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288)) | operation (repository pin, placement boundary and Naive extension definition are built); architecture definition for external repository publishing and full per-PR bootstrapping |
| Verification method | analysis: [models/extension](../models/extension/README.md) (TLC holds in 16 distinct states; 2 bug configs break), [models/inherit](../models/inherit/README.md) (TLC holds in 95 distinct states; 3 bug configs break) and [models/consumer](../models/consumer/README.md) (TLC holds in 26 distinct states; 3 bug configs break); test: `check-extensions.ts` and `placement.ts` |
| Evidence | [Extension.tla](../models/extension/Extension.tla), [Inherit.tla](../models/inherit/Inherit.tla), [Consumer.tla](../models/consumer/Consumer.tla), [`company/daedalus.json`](../../../../company/daedalus.json), [`packages/daedalus/src/extension.ts`](../../../../packages/daedalus/src/extension.ts) |
| Encoded as schema | yes (`Pin` in [`release.ts`](../../../../packages/daedalus/src/testing/release.ts), `DAEDALUS` via `Extension.make` in [`extension.ts`](../../../../packages/daedalus/src/extension.ts)) |
| Implemented | mostly built (`company/daedalus.json`, `packages/daedalus/src/extension.ts`, `packages/daedalus/scripts/check-extensions.ts`, `packages/daedalus/src/placement.ts`). Per-PR bootstrapping from a `>=0.3.0` tag and external repository package publishing are not built |
| Sources | [EE-353](../../../decisions/EE-353.json), [EE-358](../../../decisions/EE-358.json), [EE-359](../../../decisions/EE-359.json), [EE-361](../../../decisions/EE-361.json), [EE-368](../../../decisions/EE-368.json), [EE-392](../../../decisions/EE-392.json), [EE-406](../../../decisions/EE-406.json), [EE-420](../../../decisions/EE-420.json), [EE-451](../../../decisions/EE-451.json), [EE-452](../../../decisions/EE-452.json) |
| Fold pass | rewritten 2026-12-19 to the 13 sections of [EE-406](../../../decisions/EE-406.json) from the earlier summary; Torian approved its recommendations on 2026-12-19 at 11:32Z, recorded as EE-451 and EE-452 |
| Serves | FD1 (stateful objects on one graph), FD2 (work as Effect programs) and FD3 (only a person decides), [the architecture drivers view](../../A0-architecture-drivers/README.md) |

## Stakeholders and concerns

- **Torian (founder and owner).** Daedalus must stay a distinct build kit with clear naming, never conflated with the monorepo or the Naive platform, and must never approve its own rule changes without a pinned prior release.
- **Our own repositories.** Each repository needs one pinned Daedalus release (`company/daedalus.json`) that it upgrades in its own pull request so builds stay deterministic and decoupled from unreleased kit edits.
- **Software-building businesses on the Naive platform.** A business box must be able to switch the Daedalus build-method extension on or off per box through Naive's extension SDK without the Naive platform core importing Daedalus.
- **Agents that build and write specs.** Agents need unambiguous boundaries on what Daedalus checks (designs, decisions, specs, claims, roadmap) versus what external compilers and caches do, and must never cross the boundary into approving work.

## Context

This view establishes the outer system boundary for Daedalus within the one master design ([EE-359](../../../decisions/EE-359.json)). It separates three consumer classes from three non-goals, enforces the bootstrapping rule across releases ([EE-368](../../../decisions/EE-368.json)), and fixes the package and naming boundaries.

```mermaid
flowchart LR
  repos["Our own repositories"]
  biz["Software business on Naive (per box)"]
  agents["Builder and spec-writer agents"]
  daedalus["Daedalus build kit (pinned release)"]
  sdk["Naive extension SDK (Bundled port)"]
  compilers["Compilers and build caches (Bazel, Buck2, Pants)"]
  person["Person (Torian / reviewer)"]

  repos -- "pins daedalus-vX.Y.Z in company/daedalus.json" --> daedalus
  biz -- "enables build-method extension via" --> sdk
  sdk -- "registers DAEDALUS" --> daedalus
  agents -- "guided and checked by" --> daedalus
  daedalus -- "never replaces" --> compilers
  person -- "approves upgrades and decisions" --> daedalus
```

### What Daedalus is not

- **Not a compiler or build cache.** Bazel, Buck2 and Pants compile and cache artifacts. Daedalus checks the build method: designs on `main`, the five-step pass, decisions, specs, claims and the roadmap.
- **Not a second master design.** Daedalus is one partition of the single master design ([EE-359](../../../decisions/EE-359.json)).
- **Not the extension SDK.** The extension SDK belongs to the Naive platform ([SDKs and variation points, section 6](../../A5-sdks-and-variation-points/README.md#6-the-extension-sdk)), and Daedalus consumes it as a bundled extension.

### Names

- **Daedalus** names the build kit only; it no longer names the monorepo ([EE-359](../../../decisions/EE-359.json) narrowed [EE-358](../../../decisions/EE-358.json)).
- **The monorepo** has no code name yet ([EE-361](../../../decisions/EE-361.json)).
- **Not information engineering.** Daedalus is never called "[information engineering](ref:martin-1989-information-engineering)", because that term already names James Martin's database method ([EE-392](../../../decisions/EE-392.json)).

## Black box

### Purpose

Give every consumer (our repositories, software-building Naive businesses and agents) one clearly bounded architecture framework and build kit, consumed strictly through pinned releases or the Naive platform's extension boundary, where a prior release checks the kit itself so no check approves its own change.

### Function

- **Consumer onboarding (repositories).** A repository declares its Daedalus version in `company/daedalus.json` and upgrades in a dedicated pull request ([EE-368](../../../decisions/EE-368.json)).
- **Consumer onboarding (Naive business boxes).** A Naive business switches the `daedalus` extension on per box through the extension SDK, registering Daedalus's kinds, checks and programs without modifying the Naive platform core ([EE-353](../../../decisions/EE-353.json), [EE-420](../../../decisions/EE-420.json)).
- **Agent constraint enforcement.** Daedalus exposes deterministic checks and specs that guide agents and reject non-conforming changes; agents never judge whether work is good.
- **Self-checking bootstrap.** The previous released Daedalus tag checks Daedalus's own design and code, just as Rust compiles each compiler with the prior released compiler ([EE-368](../../../decisions/EE-368.json)).

### Authority

| Action | Who may perform it | Guard |
|---|---|---|
| Upgrade a repository's Daedalus pin | Human reviewer merges a dedicated upgrade pull request | `company/daedalus.json` schema and inheritance rules ([testing and releases](../testing-and-releases/README.md)) |
| Enable or disable the Daedalus extension on a box | Box owner or authorized operator | Box extension gate ([Extension.tla](../models/extension/Extension.tla)) |
| Change Daedalus's name, scope or non-goals | Torian (person only) | Decision record ([EE-359](../../../decisions/EE-359.json), [EE-361](../../../decisions/EE-361.json), [EE-392](../../../decisions/EE-392.json)) |
| Declare work acceptable or merge a check change | Person (or verifier + auto-merge on rules a person set) | Bootstrapping rule: a branch check never approves itself |

### Behavior

- **Bootstrapping invariant.** Every check run against Daedalus's own repository executes the previous released tag named in `company/daedalus.json`, never the branch's own modified check code. Today only the scheduled health run enforces this fully; per-PR checks still fall back to the branch while the pin sits at `0.1.0`.
- **One-way dependency between the Naive platform core and the kit.** The Naive platform core never imports Daedalus. Daedalus imports the core's extension SDK and registers itself at the composition root ([EE-420](../../../decisions/EE-420.json)).
- **Box isolation.** Turning the Daedalus extension off on one Naive box rejects Daedalus events on that box immediately without affecting other boxes ([Extension.tla](../models/extension/Extension.tla)).
- **Pull-only scope expansion.** A new Daedalus capability is added only when a named consumer requests it, preventing Daedalus from drifting into a compiler, cache or speculative toolset ([Consumer.tla](../models/consumer/Consumer.tla)).

### Structure

| Artifact | Location / Form | Role |
|---|---|---|
| Consumer pin | `company/daedalus.json` | Names the immutable released tag (`daedalus-v<version>`) a repository runs |
| Extension manifest | `DAEDALUS` in `packages/daedalus/src/extension.ts` | Declares Daedalus's id, version, Naive platform range, kinds, checks and programs for Naive boxes |
| Bundle composition root | `packages/daedalus/scripts/check-extensions.ts` | Registers `DAEDALUS` with Naive's `Bundled` port and verifies install rules E1 to E4 |
| Package placement boundary | `packages/daedalus/src/placement.ts` | Enforces that `packages/daedalus` stays one bounded package declared in the master design |

### Derivation

- **Active kit version** for a repository is derived from `company/daedalus.json` and the repository's git tags (`tagOf` in `release.ts`).
- **Bootstrap mode** (`release` vs `branch` fallback) is derived from the pin version compared against each check's `since` version (`kitRun` in `kit.ts`).
- **Box extension eligibility** is derived from the box's enabled extension set and the extension's declared Naive platform version range (`>=0.6.0`).

### Effects

- Reads `company/daedalus.json` to select the pinned Daedalus tag for CI and health runs.
- Registers Daedalus's kinds (`KINDS`), checks (`placement`) and programs (`plan`, `scaffold`) into Naive's extension registry when bundled.
- Rejects orphan or misplaced folders outside declared views via `placement.ts`.

### Observation

- Every CI and health run prints the resolved kit version and whether each check ran from the pinned `release` or fell back to `branch`.
- `check-extensions.ts` exits 0 when `DAEDALUS` satisfies install rules E1 to E4 and exits non-zero with the violated rule otherwise.
- `placement.ts` reports orphan or misplaced folders and their owning shrink-only baseline entries.

## White box

### Purpose

Bind Daedalus's consumer contract, extension manifest, bootstrapping pin and placement boundary to concrete TypeScript modules in `packages/daedalus` and vendored Effect primitives so no boundary remains prose-only. Binding: `packages/daedalus/src/extension.ts`, `packages/daedalus/scripts/check-extensions.ts`, `packages/daedalus/src/testing/release.ts`.

### Function

The extension definition `DAEDALUS` is constructed with `Extension.make` in `packages/daedalus/src/extension.ts` and registered into Naive's `Bundled` port in `packages/daedalus/scripts/check-extensions.ts` using Effect `Layer` composition, while repository pinning is decoded with `Pin` in `packages/daedalus/src/testing/release.ts`. Binding: `packages/daedalus/src/extension.ts`, `packages/daedalus/scripts/check-extensions.ts`, `packages/daedalus/src/testing/release.ts`, `tools/repos/effect/packages/effect/src/Layer.ts`.

### Authority

Core-to-kit isolation is enforced statically by dependency rules and at composition time by `checkExtensions` (rules E1 to E4), while repository pin upgrades are gated by `preflight.ts` and code review. Binding: `packages/naive/src/engine/kinds/extension-install-check.ts`, `packages/daedalus/scripts/check-extensions.ts`, `packages/daedalus/scripts/preflight.ts`.

### Behavior

Box-level extension gating and migration safety are specified by `Extension.tla` and wired through Naive's graph kind registry `register`; release-pin inheritance and bootstrap provenance are implemented by `kitRun` in `kit.ts` and verified by `Inherit.tla`. Binding: `docs/master/daedalus/models/extension/Extension.tla`, `docs/master/daedalus/models/inherit/Inherit.tla`, `packages/naive/src/platform/graph/machine.ts`, `packages/daedalus/src/testing/kit.ts`.

### Structure

The package layout keeps Daedalus self-contained under `packages/daedalus` (extension manifest in `src/extension.ts`, kinds in `src/kinds.ts`, placement check in `src/placement.ts`, release pin in `src/testing/release.ts`, bundle check in `packages/daedalus/scripts/check-extensions.ts`) and decodes its pin schema with Effect `Schema`. Binding: `packages/daedalus/src/extension.ts`, `packages/daedalus/src/kinds.ts`, `packages/daedalus/src/placement.ts`, `tools/repos/effect/packages/effect/src/Schema.ts`.

### Derivation

Pin parsing (`Pin`), tag formatting (`tagOf`) and check provenance (`kitRun`) are pure functions; package placement derives every folder's status from the filesystem walk and view declarations without a hand-kept registry. Binding: `packages/daedalus/src/testing/release.ts`, `packages/daedalus/src/testing/kit.ts`, `packages/daedalus/src/placement.ts`.

### Effects

Filesystem reads for `company/daedalus.json`, extension bundle checks and placement walks execute as Effect programs with injected `NodeFs` and `Context` services through `runMain`. Binding: `tools/repos/effect/packages/effect/src/Effect.ts`, `tools/repos/effect/packages/effect/src/Context.ts`, `packages/naive/src/core/effect/fs.ts`, `packages/naive/src/core/effect/run.ts`.

### Observation

`check-extensions.ts`, `placement.ts` and `kit.ts` emit structured exit codes and diagnostic lines naming the exact rule, folder or provenance reason (`release` vs `branch`). Binding: `packages/daedalus/scripts/check-extensions.ts`, `packages/daedalus/src/placement.ts`, `packages/daedalus/src/testing/kit.ts`.

## Relationships

| Neighbor view | Direction | Contract |
|---|---|---|
| [Testing and releases](../testing-and-releases/README.md) | uses | Supplies the pinned release tag, canary corpus, health run and inheritance rules that enforce the bootstrapping rule |
| [Groundwork and who runs it](../groundwork-and-who-runs-it/README.md) | defines order for | Places Daedalus's organizational project-enabling groundwork ahead of individual ideas |
| [Consumer readiness](../consumer-readiness/README.md) | governs | Enforces named first consumer and real-use readiness so Daedalus stays pull-driven |
| [SDKs and variation points](../../A5-sdks-and-variation-points/README.md#6-the-extension-sdk) | consumed by Daedalus | Defines Naive's extension SDK (`Extension.make`, `Bundled` port) that Daedalus plugs into |
| [The build method in Effect](../../D14-the-build-method-in-effect/README.md) | binds | Binds Daedalus's extension kinds and checks onto the Naive platform |

## Runtime view

### A repository bootstraps a check change through the prior release

1. A builder opens a pull request modifying a Daedalus check inside `packages/daedalus`.
2. CI reads `company/daedalus.json` and resolves the pinned prior release tag `daedalus-vX.Y.Z`.
3. CI checks out `daedalus-vX.Y.Z` into a temporary worktree and runs the prior release's checks against the pull request's tree.
4. Once `company/daedalus.json` is pinned at `>=0.3.0`, no branch-modified check can approve its own change; until then, checks newer than `0.1.0` print a `branch` fallback reason.
5. After the change merges and a new release tag `daedalus-vX.Y.(Z+1)` is cut, a separate upgrade pull request bumps `company/daedalus.json` so future changes are checked by the new release.

### A Naive business enables the Daedalus extension on one box

1. The Naive platform boots with `daedalusBundle` registered through the core's `Bundled` port (`check-extensions.ts`), without the core importing `packages/daedalus`.
2. `checkExtensions` verifies rules E1 to E4 (valid id, semver, Naive platform compatibility `>=0.6.0`, non-colliding qualified names).
3. A business box enables the `daedalus` extension; Naive registers Daedalus's kinds and allows Daedalus events on that box.
4. Another box with the extension disabled rejects Daedalus events at the gate (`Extension.tla`).

## Models

This view is verified by three existing TLC-checked [TLA+](ref:tla-plus) models that govern its three consumer boundaries:

| Model | Path | States (design.cfg) | Bug configs that break |
|---|---|---|---|
| Extension | [models/extension/Extension.tla](../models/extension/Extension.tla) | 16 distinct states (`Safe`) | `nomigrate.cfg` (5 steps), `nogate.cfg` (1 step) |
| Inherit | [models/inherit/Inherit.tla](../models/inherit/Inherit.tla) | 95 distinct states (`MainStaysGreen`, `PinOnlyChangesInUpgrade`, `ListNeverGrowsOutsideUpgrade`) | `branch.cfg`, `nolist.cfg`, `freegrow.cfg` |
| Consumer | [models/consumer/Consumer.tla](../models/consumer/Consumer.tla) | 26 distinct states (`PulledNotPushed`, `UnusedIsFlagged`, `NeverFlagsUsed`, `NoDanglingUse`) | `push.cfg`, `noflag.cfg`, `unguarded.cfg` |

## Quality

Quality attributes follow [ISO/IEC 25010](ref:iso-iec-25010):

- **Functional suitability (appropriateness).** Clear non-goals keep Daedalus focused on architecture and build-method checks rather than duplicating compilers or build caches.
- **Compatibility (co-existence and modularity).** The one-way `Bundled` port dependency guarantees the Naive platform core builds and runs with zero compile-time imports from Daedalus.
- **Reliability (fault tolerance).** The bootstrapping rule prevents a defective check edit from approving itself and turning silent on `main`.
- **Maintainability (modularity and analyzability).** Every consumer repository pins one [SemVer](ref:semver) tag in `company/daedalus.json`, and `placement.ts` prevents undocumented folder sprawl.

## Standards

| Standard | How this view uses it |
|---|---|
| [ISO/IEC/IEEE 42010](ref:iso-iec-ieee-42010) | Defines this page as a context and boundary view within the single master architecture description |
| [ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288) | Supplies the system life cycle context and stage classification |
| [ISO/IEC 25010](ref:iso-iec-25010) | Supplies the quality characteristics in the Quality section |
| [SemVer](ref:semver) | Governs `company/daedalus.json` release pins and the `DAEDALUS` extension version and Naive platform range |
| [TLA+](ref:tla-plus) | Formal verification of `Extension.tla`, `Inherit.tla` and `Consumer.tla` under TLC |

## Decisions

| Decision | What it settles for this view | Enforcer |
|---|---|---|
| [EE-353](../../../decisions/EE-353.json) | Software-building businesses on Naive enable Daedalus per box through the Naive platform's one extension SDK | `packages/daedalus/src/extension.ts` |
| [EE-359](../../../decisions/EE-359.json) | Daedalus names the build kit only (narrowing [EE-358](../../../decisions/EE-358.json)) and sits as one partition of the one master design | `packages/daedalus/src/placement.ts` |
| [EE-361](../../../decisions/EE-361.json) | The monorepo has no code name yet; org move, rename and infrastructure moves are separate jobs | repository root |
| [EE-368](../../../decisions/EE-368.json) | Each repository pins a released Daedalus in `company/daedalus.json` and upgrades in its own PR; the prior release checks Daedalus itself | `company/daedalus.json`, `packages/daedalus/src/testing/kit.ts` |
| [EE-392](../../../decisions/EE-392.json) | Daedalus is a general architecture framework plus build kit, never called "[information engineering](ref:martin-1989-information-engineering)" | `docs/master/daedalus/README.md` |
| [EE-420](../../../decisions/EE-420.json) | The build kit registers `DAEDALUS` with the core's `Bundled` port at the composition root; core never imports kit | `packages/daedalus/scripts/check-extensions.ts` |
| [EE-451](../../../decisions/EE-451.json) | Per-PR bootstrapping is enforced from pinned release tags: once `company/daedalus.json` is upgraded to a `>=0.3.0` release in its own upgrade PR, CI rejects any check fallback to the branch under test unless the check's `since` version is strictly newer than the pin | `needs-judgment` until the `>=0.3.0` pin and the strict bootstrap provenance gate are built |
| [EE-452](../../../decisions/EE-452.json) | Internal repositories keep pinning Daedalus through git tag worktrees (`daedalus-v<version>`); publishing `packages/daedalus` to a public registry waits until a first external repository is named as a consumer, and [EE-449](../../../decisions/EE-449.json) sets how that publish then happens | `needs-judgment` until the published package workflow is built |

Torian approved these two decisions on 2026-12-19 at 11:32Z, on the recommendations in pull request #989.

## Gap table

| # | State | Answer |
|---|---|---|
| 1 | answered | Repository upgrades happen through a dedicated pin-bump PR (`Inherit.tla`); extension upgrades require a migration when dropping a state (`Extension.tla`) |
| 2 | answered | Consumer repositories pin only a tag in `company/daedalus.json` and keep their own shrink-only lists; Naive boxes store their own enabled-extension state ([Black box: Structure](#structure)) |
| 3 | answered | Repository checks start on PR or health schedule; box extension activation starts when a box owner enables `daedalus` ([Black box: Authority](#authority)) |
| 4 | answered | If `company/daedalus.json` is older than a check's `since` version, `kitRun` falls back explicitly to the branch and prints why ([Black box: Behavior](#behavior)) |
| 5 | answered | If an upgrade PR is not opened or reviewed, the consumer stays safely on its pinned release with green `main` (`Inherit.tla`) |
| 6 | answered | Duplicate pin-bump or extension-enable operations are idempotent on the same version and box ([Black box: Behavior](#behavior)) |
| 7 | answered | A broken check edit cannot approve itself once per-PR bootstrapping runs from a `>=0.3.0` tag; meanwhile the scheduled health run tests the released tag ([Black box: Behavior](#behavior)) |
| 8 | answered | Scope creep is bounded by explicit non-goals (no compiler or build cache) and the named first consumer rule (`Consumer.tla`) |
| 9 | open | Naming the monorepo (EE-361) and publishing Daedalus to an external registry (EE-368) are externally visible and hard to reverse; neither is built |
| 10 | answered | Multiple repositories pin independently via their own `company/daedalus.json`, and Naive boxes toggle the extension independently ([Black box: Behavior](#behavior)) |
| 11 | answered | Cancelling an upgrade PR or failing `checkExtensions` leaves the existing pin or box state untouched ([Black box: Authority](#authority)) |
| 12 | answered | Authority per action is fixed in [Black box: Authority](#authority): people approve pins, names and decisions; code enforces checks and box gates; agents never decide |

## Open work

1. **Complete per-PR bootstrapping past `0.1.0`.** Upgrade `company/daedalus.json` once a `>=0.3.0` tag carries the kit pin fix so per-PR checks on Daedalus's own repository run from the prior release rather than falling back to the branch. Not built (tracked under [testing and releases](../testing-and-releases/README.md)).
2. **Published package for external repositories.** Package and publish `packages/daedalus` with immutable versions so repositories outside this monorepo can pin it without git tag worktrees. Not built (EE-368).
3. **Monorepo code name.** Choose a name for the monorepo separate from Daedalus if and when a person decides one is needed (EE-361).

### Folded out of this view

Nothing was deleted from the prior summary: all four original sections (Who uses Daedalus, What Daedalus is not, The bootstrapping rule, Names) are preserved and expanded into the 13 sections of [EE-406](../../../decisions/EE-406.json).
