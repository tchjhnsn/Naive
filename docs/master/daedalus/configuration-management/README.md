# Configuration management

Up: [Daedalus](../README.md)

Configuration management keeps every controlled item of a repository bound to one authoritative source, generates structured inventories from that source, and asserts that authored prose and package metadata never drift from reality. This view homes the [ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288) configuration management process (clause 6.3.5) and is a required Daedalus capability referenced by [The architecture standard](../architecture-standard/README.md) for any complete architecture.

| Field | Value |
|---|---|
| Viewpoint ([ISO/IEC/IEEE 42010](ref:iso-iec-ieee-42010)) | Metamodel and operational control, Daedalus's configuration discipline |
| Layer (MOF) | M2, metamodel, with repository-level operational rules |
| Platform (MDA, relative) | Independent of the Naive platform; software CI binding targets Node and TypeScript on the Effect platform |
| Stage ([ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288)) | architecture definition |
| Verification method | analysis: [model/ConfigItem.tla](./model/ConfigItem.tla), TLC 1.7.4, one holding config and two breaking; automated view-section, view-header, design-docs, gap-table, citations, and coverage checks; inspection by Torian |
| Evidence | [model](./model/ConfigItem.tla), [design.cfg](./model/design.cfg), [drift.cfg](./model/drift.cfg), [dupsource.cfg](./model/dupsource.cfg), [daedalus.manifest.json](../../../../daedalus.manifest.json), [check-config-manifest.ts](../../../../packages/daedalus/src/checks/check-config-manifest.ts), [check-generated-blocks.ts](../../../../packages/daedalus/src/checks/check-generated-blocks.ts), [check-docs-claims.ts](../../../../packages/daedalus/src/checks/check-docs-claims.ts), [doc-pins.ts](../../../../packages/daedalus/src/checks/doc-pins.ts) |
| Encoded as schema | partial: `DaedalusManifest` Effect Schema (`check-config-manifest.ts`), doc claim pins, and shrink-only baseline schemas exist; the configuration item registry record (`EE-465`) is not built |
| Implemented | partial: canonical manifest (`daedalus.manifest.json`), manifest and package/plugin metadata validator (`check-config-manifest.ts`), marker-based inventory generator and drift check (`check-generated-blocks.ts`), widened 9-root and operational-doc path checking (`check-docs-claims.ts`), line-hash pinning (`doc-pins.ts`), and release pinning (`company/daedalus.json`) are built; the single-source registry check (`EE-465`) is not built |
| Sources | Torian's four approved Configuration management decisions (2026-12-19), [EE-368](../../../decisions/EE-368.json), [EE-371](../../../decisions/EE-371.json), [EE-408](../../../decisions/EE-408.json), [EE-409](../../../decisions/EE-409.json), [EE-416](../../../decisions/EE-416.json), [EE-465](../../../decisions/EE-465.json), [EE-466](../../../decisions/EE-466.json), [EE-471](../../../decisions/EE-471.json), [EE-472](../../../decisions/EE-472.json), [EE-473](../../../decisions/EE-473.json); [ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288) clause 6.3.5, [EIA-649](ref:eia-649), [ISO 10007](ref:iso-10007) |
| Fold pass | drafted to the full 13-section standard on 2026-12-19; Torian approved its three recommendations on pull request #1076 on 2026-12-19, with the manifest path changed to `daedalus.manifest.json` at the repo root, recorded as EE-471 to EE-473 |
| Serves | every repository that pins a Daedalus release, and every view governed by [The architecture standard](../architecture-standard/README.md) |

## Stakeholders and concerns

- **Torian (owner and decision authority).** Needs repository identity, package structure, plugin manifests, and operational docs to stay truthful automatically, with zero new waiver lists hiding drift.
- **Builders and coding agents.** Rely on operational docs (`AGENTS.md`, `BUILDERS.md`, `SPEC-WRITERS.md`, `packages/daedalus/work-instructions/`, and READMEs) to locate scripts, schemas, and packages without hitting stale paths.
- **Spec writers.** Need one authoritative source for slow-changing repository identity and top-level structure so inventories are never copy-pasted by hand.
- **Outside consumers pinning a Daedalus release.** Need checks to read each consumer's canonical manifest so any repository pinning Daedalus gets the same drift and referential-integrity guarantees ([EE-371](../../../decisions/EE-371.json)).
- **Independent verifiers.** Need fast, deterministic CI checks that run on docs-only pull requests without running the full test suite.

## Context

Configuration management runs inside Daedalus as a deterministic program ([EE-408](../../../decisions/EE-408.json), [ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288) clause 6.3.5). It reads one canonical manifest for slow-changing identity and top-level structure, generates structured inventory blocks from that manifest and the filesystem, and asserts that package metadata and authored prose agree with both. High-churn per-PR files (decisions, debt entries, build records, source files) remain decentralized.

```mermaid
flowchart LR
  manifest["Canonical manifest (identity + top-level structure)"]
  fs["Repository filesystem (packages, roots, files)"]
  gen["Inventory generator (marker blocks)"]
  meta["Metadata validator (package.json, plugin.json)"]
  prose["Referential integrity check (backticked paths + links)"]
  docs["Operational docs + READMEs"]
  ci["Hard CI gate (zero new waiver lists)"]

  manifest --> gen
  fs --> gen
  gen -- "diff marker blocks" --> docs
  gen --> ci

  manifest --> meta
  fs --> meta
  meta --> ci

  fs --> prose
  docs --> prose
  prose --> ci
```

## Black box

| Aspect | Contract |
|---|---|
| Purpose | Bind every registered configuration item to one authoritative source, keep structured inventories mechanically fresh, and prevent broken path or metadata references in operational docs and manifests without adding new waiver lists. |
| Function | Validate the canonical manifest, regenerate or diff marked inventory blocks, validate `package.json` and `plugin.json` metadata against the manifest and filesystem, verify backticked paths across all nine top-level roots and operational docs, and enforce single authoritative source for registered items. |
| Authority | Deterministic Daedalus program under [EE-408](../../../decisions/EE-408.json). Code decides pass or fail; only a person may change manifest identity, allowed top-level folders, or check rules. No agent may add a waiver entry. |
| Behavior | On every pull request (including docs-only), CI runs manifest, inventory-drift, metadata, and prose-reference checks. Any mismatch fails CI until the source, generated block, metadata, or prose is fixed. |
| Structure | Four controlled surfaces: (1) canonical repository manifest (slow-changing identity and top-level structure only), (2) marker-bounded generated inventory blocks, (3) `package.json` and `plugin.json` metadata, and (4) operational prose (`packages/daedalus/work-instructions/`, `BUILDERS.md`, `SPEC-WRITERS.md`, `AGENTS.md`, READMEs) plus backticked paths across all nine roots. |
| Derivation | Generated inventory blocks derive purely from the canonical manifest and filesystem; `package.json` and `plugin.json` identity fields validate against the manifest; backticked paths resolve against the live tree. |
| Effects | Check mode is read-only. Explicit generator mode (`--fix`) rewrites only bytes strictly inside declared inventory marker blocks in tracked Markdown files. |
| Observation | Deterministic exit code, JSON findings (`file`, `line`, `rule`, `claim`, `expected`), and unified diff on inventory drift. |

## White box

| Aspect | Realization and binding |
|---|---|
| Purpose | Realizes [ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288) clause 6.3.5 and [EIA-649](ref:eia-649) as a required capability of [The architecture standard](../architecture-standard/README.md). Binding: [check-config-manifest.ts](../../../../packages/daedalus/src/checks/check-config-manifest.ts), [check-generated-blocks.ts](../../../../packages/daedalus/src/checks/check-generated-blocks.ts), [check-docs-claims.ts](../../../../packages/daedalus/src/checks/check-docs-claims.ts), and [doc-pins.ts](../../../../packages/daedalus/src/checks/doc-pins.ts). |
| Function | [check-docs-claims.ts](../../../../packages/daedalus/src/checks/check-docs-claims.ts) checks all nine roots and operational docs; [check-config-manifest.ts](../../../../packages/daedalus/src/checks/check-config-manifest.ts) validates `daedalus.manifest.json`, `allowedTopLevelFolders`, and `package.json`/`plugin.json` metadata; [check-generated-blocks.ts](../../../../packages/daedalus/src/checks/check-generated-blocks.ts) generates and drift-checks marker-bounded inventory blocks. |
| Authority | Registered in [preflight.ts](../../../../packages/daedalus/scripts/preflight.ts) as required hard CI checks with no waiver file. Rule and manifest-schema decisions stay with a person via [check-decisions.ts](../../../../packages/daedalus/src/checks/check-decisions.ts). |
| Behavior | Transitions follow [ConfigItem.tla](./model/ConfigItem.tla): a manifest revision invalidates generated inventories and metadata until regenerated and revalidated; any broken prose path invalidates CI until repaired. |
| Structure | Canonical manifest Effect Schema (`DaedalusManifest` in [check-config-manifest.ts](../../../../packages/daedalus/src/checks/check-config-manifest.ts)), configuration item manifest per [EE-465](../../../decisions/EE-465.json) (not built), pin lockfile [doc-claims.lock.json](../../../../doc-claims.lock.json), and release pin [company/daedalus.json](../../../../company/daedalus.json). |
| Derivation | Pure TypeScript functions in [check-generated-blocks.ts](../../../../packages/daedalus/src/checks/check-generated-blocks.ts) read [daedalus.manifest.json](../../../../daedalus.manifest.json) and the filesystem via Effect `VentureFs` ([fs.ts](../../../../packages/naive/src/core/effect/fs.ts)) and emit deterministic sorted Markdown blocks. |
| Effects | Check entrypoints run read-only via [run.ts](../../../../packages/naive/src/core/effect/run.ts); [`generate-blocks.ts`](../../../../packages/daedalus/scripts/generate-blocks.ts) mutates only marker-bounded spans via [fs.ts](../../../../packages/naive/src/core/effect/fs.ts) and never edits prose outside markers. |
| Observation | Structured findings emitted by [preflight.ts](../../../../packages/daedalus/scripts/preflight.ts) and [check-docs-claims.ts](../../../../packages/daedalus/src/checks/check-docs-claims.ts) (`file:line: claim: why` and `--json`), to be assigned permanent ids in [the rule registry](../rule-registry/README.md) (not built). |

### Canonical manifest scope

The canonical manifest holds only slow-changing identity and top-level structure. High-churn per-PR files (`docs/decisions/`, `docs/debt/not-built/`, `docs/master/daedalus/builds/`, source modules) stay decentralized so parallel pull requests never contend on one manifest.

| Field | What it governs | Example in this repository |
|---|---|---|
| `owner` | GitHub organization or user | `MGNMTY` |
| `repo` | Canonical repository name | `Naive` |
| `canonicalUrl` | Canonical HTTPS URL | `https://github.com/MGNMTY/Naive` |
| `visibility` | Repository visibility (`public` or `private`) | `private` |
| `packages` | Package names and folder-to-package mapping | `packages/naive` -> `naive-framework`, `packages/daedalus` -> Daedalus kit |
| `plugin` | Plugin and marketplace URLs and manifest paths | `.claude-plugin/plugin.json`, `packages/naive/src/interfaces/plugin-mcp.json` |
| `allowedTopLevelFolders` | Permitted top-level folders in repo root | `.claude`, `.claude-plugin`, `.github`, `company`, `docs`, `packages`, `scripts`, `tools` |

The canonical manifest lives at [daedalus.manifest.json](../../../../daedalus.manifest.json) at the repo root ([EE-471](../../../decisions/EE-471.json)), not under `company/`, because `company/` is Naive's own company folder and not every Daedalus-managed repository has it. It is validated by [check-config-manifest.ts](../../../../packages/daedalus/src/checks/check-config-manifest.ts).

Live generated package inventory (derived from `daedalus.manifest.json` by `check-generated-blocks.ts`):

<!-- generated:repo-packages start -->
| Package | Path | Description |
|---|---|---|
| `create-venture` | `packages/create-venture` | CLI scaffolder for creating a new Naive venture. |
| `daedalus` | `packages/daedalus` | Daedalus, the build kit: the build-method extension, architecture graph, and configuration checks. |
| `naive-framework` | `.` (`packages/naive`) | Naive, the venture development framework: conventions, routes, records, checks, and agent interface. |
| `naive-site` | `company/site` | Naive marketing pages and templates (Next.js / Nextra). |
<!-- generated:repo-packages end -->

### Core rule: generate the inventory, assert the prose

1. **Generate the inventory.** Tables enumerating packages, top-level folders, CLI commands, plugin skills, or standard views sit inside explicit start/end markers and are generated deterministically from the canonical manifest and filesystem. CI regenerates each block in memory and fails on any byte difference.
2. **Assert the prose.** Authored narrative, work instructions, and rationale are guarded by referential integrity checks: every relative Markdown link must resolve, every pinned code claim (`doc-pins.ts`) must match its confirmed hash, and every backticked path must exist on disk (or say `not built` with an owner in `docs/debt/not-built/`, or use `<placeholder>` syntax).

The marker-based inventory generator and CI drift check live in [check-generated-blocks.ts](../../../../packages/daedalus/src/checks/check-generated-blocks.ts). Generated blocks are delimited by `<!-- generated:<block-id> start -->` and `<!-- generated:<block-id> end -->` ([EE-472](../../../decisions/EE-472.json)).

### Hard CI checks with no new waiver lists

1. **Manifest and top-level folder check.** [check-config-manifest.ts](../../../../packages/daedalus/src/checks/check-config-manifest.ts) validates `daedalus.manifest.json` and fails if any unexpected top-level folder exists outside `allowedTopLevelFolders` (ignoring `.gitignore` outputs like `dist/` and `node_modules/`).
2. **`package.json` and `plugin.json` metadata validation.** [check-config-manifest.ts](../../../../packages/daedalus/src/checks/check-config-manifest.ts) validates root and workspace `package.json` files and `.claude-plugin/plugin.json` (plus `plugin-mcp.json`) against the canonical manifest and filesystem: repository URL, owner, package name, version alignment, `bin`, `exports`, `files`, `skills`, and `mcpServers` paths.
3. **All-root backticked path check.** [check-docs-claims.ts](../../../../packages/daedalus/src/checks/check-docs-claims.ts) verifies backticked paths across all nine top-level roots: `scripts/`, `tools/`, `company/`, `.github/`, `packages/`, `docs/`, `schema/`, `interface/`, and `purpose/`. <!-- claim-ok: root prefixes checked by REPO_DIRS -->
4. **Operational doc coverage.** [check-docs-claims.ts](../../../../packages/daedalus/src/checks/check-docs-claims.ts) scans `packages/daedalus/work-instructions/`, `BUILDERS.md`, `SPEC-WRITERS.md`, `AGENTS.md`, `CLAUDE.md`, and every `README.md` and `SKILL.md` (excluding `tools/repos/` and `dist/`), with zero new waiver lists; only tracked `not built` entries and `<placeholder>` tokens stay allowed ([EE-473](../../../decisions/EE-473.json)).

### Single authoritative source per configuration item

Under [EE-465](../../../decisions/EE-465.json), [EIA-649](ref:eia-649), and [ISO 10007](ref:iso-10007), every registered configuration item has exactly one authoritative source. Derived copies (generated inventory blocks, compiled `dist/`) declare their derivation. The registry starts with explicitly registered items (canonical manifest, standard tables, baselines, kind contracts) and widens gradually. The single-source check is not built.

### Element variability (under Structure)

Following [EE-466](../../../decisions/EE-466.json):

- **Fixed across all consumers:** single-authoritative-source invariant, "generate the inventory, assert the prose", zero new waiver lists, and fast hard CI checks on docs-only pull requests.
- **Variable per consumer (via its canonical manifest):** `owner`, `repo`, `canonicalUrl`, `visibility`, `packages`, optional `plugin` paths, `allowedTopLevelFolders`, and extra operational doc paths.

### Lifecycle (model checked)

```mermaid
stateDiagram-v2
  [*] --> Pending: RegisterManifest(s)
  Pending --> Passed: RunCI (inventory fresh & metadata valid & prose valid)
  Pending --> Failed: RunCI (drift or stale metadata or broken prose)
  Passed --> Pending: UpdateManifest (invalidates inventory & metadata)
  Passed --> Pending: BreakProseReference
  Failed --> Pending: RegenerateInventory / AlignMetadata / RepairProseReference
```

## Relationships

- **part-of:** Daedalus ([Daedalus partition](../README.md)).
- **uses:** [The architecture standard](../architecture-standard/README.md) (references Configuration management as a required capability), [Groundwork and who runs it](../groundwork-and-who-runs-it/README.md) (allocates 15288 clause 6.3.5 to Daedalus under [EE-408](../../../decisions/EE-408.json)), [The rule registry](../rule-registry/README.md) (rule ids), [Standards coverage](../standards-coverage/README.md) (homes `iso15288:2023/6.3.5` here), and [Testing and releases](../testing-and-releases/README.md) (release pin discipline).
- **realizes:** White box realizes black box via `check-docs-claims.ts`, `doc-pins.ts`, and the planned manifest, generator, and metadata checks.
- **allocation:** Allocated to `packages/daedalus/src/checks/` (`check-config-manifest.ts`, `check-generated-blocks.ts`, `check-docs-claims.ts`) and run by `test.ts`, `packages/daedalus/scripts/quick-check.ts`, and `.github/workflows/test.yml`.
- **satisfy / verify / refine / derive ([SysML v2](ref:sysml-v2)):** Consumer repositories satisfy this view; [ConfigItem.tla](./model/ConfigItem.tla) verifies its invariants at design level; `check-docs-claims.ts` and the planned checks verify it in CI.

## Runtime view

### Flow 1: Updating repository structure or package identity

1. A person approves a change to identity, package mapping, plugin URL, or `allowedTopLevelFolders` and edits the canonical manifest.
2. The author runs the inventory generator (`--fix`), deterministically rewriting only marker-bounded blocks in tracked Markdown files.
3. The author aligns `package.json` and `.claude-plugin/plugin.json` metadata with the manifest and filesystem.
4. CI runs manifest, inventory-drift, metadata, and all-root prose checks; all exit 0 (`ciState = "passed"`).

### Flow 2: Editing operational docs or READMEs

1. An author edits `AGENTS.md`, `BUILDERS.md`, `SPEC-WRITERS.md`, `packages/daedalus/work-instructions/`, or a `README.md`.
2. Fast docs-only CI runs `check-docs-claims.ts` across all nine top-level roots listed in [Hard CI checks](#hard-ci-checks-with-no-new-waiver-lists), relative links, and pinned code claims.
3. If every reference resolves (or says `not built` with a `docs/debt/not-built/` entry), CI exits 0.

### Failure scenario 1: Inventory drift or stale metadata passes CI (`drift.cfg`)

In [drift.cfg](./model/drift.cfg), `RequireFreshCI = FALSE` simulates CI passing without checking drift or metadata. TLC produces a 4-state counterexample violating `CleanMergeImpliesConsistent`: `Init -> RegisterManifest(s1) -> UpdateManifest (manifestRev = 2, inventoryRev = 1, metadataValid = FALSE) -> RunCI (ciState = "passed")`. With `RequireFreshCI = TRUE` ([design.cfg](./model/design.cfg)), `RunCI` transitions to `"failed"` until `RegenerateInventory` and `AlignMetadata` restore consistency.

### Failure scenario 2: Second authoritative source claimed (`dupsource.cfg`)

In [dupsource.cfg](./model/dupsource.cfg), `SingleSource = FALSE` allows two files to claim authority for one registered item. TLC produces a 3-state counterexample violating `SingleAuthoritativeSource`: `Init -> RegisterManifest(s1) -> ClaimSecondSource(s2) (authoritative = {s1, s2})`.

## Models

Verified by analysis using [TLA+](ref:tla-plus) (TLC 1.7.4 via `node packages/daedalus/scripts/tla.ts`):

| Model / config | Purpose | Result | States |
|---|---|---|---|
| [ConfigItem.tla](./model/ConfigItem.tla) + [design.cfg](./model/design.cfg) | Holding config: `RequireFreshCI = TRUE`, `SingleSource = TRUE` | holds (0 errors) | 105 generated, 41 distinct |
| [ConfigItem.tla](./model/ConfigItem.tla) + [drift.cfg](./model/drift.cfg) | Bug config: `RequireFreshCI = FALSE` | breaks `CleanMergeImpliesConsistent` | 4-state counterexample |
| [ConfigItem.tla](./model/ConfigItem.tla) + [dupsource.cfg](./model/dupsource.cfg) | Bug config: `SingleSource = FALSE` | breaks `SingleAuthoritativeSource` | 3-state counterexample |

## Quality

Measured against [ISO/IEC 25010](ref:iso-iec-25010):

- **Functional correctness:** zero false positives and zero new waiver lists; parser bugs are fixed in check code, never ignored.
- **Performance efficiency:** pure local filesystem and JSON/Markdown checks completing in under 2 seconds on docs-only pull requests.
- **Maintainability:** low merge contention because high-churn per-PR files stay outside the canonical manifest.
- **Portability:** repository-specific identity, packages, and top-level folders come from each consumer's canonical manifest.

## Standards

- [ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288) clause 6.3.5 (Configuration management process), homed in `packages/daedalus/src/standard/coverage/iso-iec-ieee-15288.json`.
- [EIA-649](ref:eia-649): identification, change control, status accounting, audit, and single authoritative source.
- [ISO 10007](ref:iso-10007): configuration management guidelines and versioned item auditability.
- [ISO/IEC/IEEE 42010](ref:iso-iec-ieee-42010): viewpoint and view structure.
- [ISO/IEC/IEEE 29148](ref:iso-iec-ieee-29148): traceability and referential integrity across docs and code.
- [ISO/IEC 25010](ref:iso-iec-25010): quality model for check correctness, speed, maintainability, and portability.
- [JSON Schema](ref:json-schema): structural validation of canonical, package, and plugin manifests.
- [SysML v2](ref:sysml-v2): satisfy, verify, refine, and derive relationships.
- [TLA+](ref:tla-plus): formal verification of `ConfigItem.tla`.

## Decisions

| Decision | What it settles | Enforcer |
|---|---|---|
| [EE-368](../../../decisions/EE-368.json) | Consumer repositories pin Daedalus via `company/daedalus.json` | `packages/daedalus/src/testing/release.ts` |
| [EE-371](../../../decisions/EE-371.json) | Every consumer meets Daedalus's standard by pinning a release | `packages/daedalus/src/testing/release.ts` |
| [EE-408](../../../decisions/EE-408.json) | Allocates 15288 clause 6.3.5 to deterministic Daedalus programs | `packages/daedalus/src/checks/check-decisions.ts` |
| [EE-409](../../../decisions/EE-409.json) | Shrink-only baseline discipline (no new waiver lists here) | `packages/daedalus/scripts/preflight-baselines.ts` |
| [EE-416](../../../decisions/EE-416.json) | Context size budgets for `AGENTS.md`, view READMEs, and skills | `packages/daedalus/src/checks/check-context-budgets.ts` |
| [EE-465](../../../decisions/EE-465.json) | Single-source check tracks only explicitly registered configuration items | `needs-judgment` until built |
| [EE-466](../../../decisions/EE-466.json) | Element variability lives under Structure inside White box | `needs-judgment` until built |
| [EE-471](../../../decisions/EE-471.json) | The canonical repository manifest is `daedalus.manifest.json` at the repo root, not under `company/` | `packages/daedalus/src/checks/check-config-manifest.ts` |
| [EE-472](../../../decisions/EE-472.json) | Generated inventory blocks are delimited by `<!-- generated:<block-id> start -->` and `<!-- generated:<block-id> end -->` | `packages/daedalus/src/checks/check-generated-blocks.ts` |
| [EE-473](../../../decisions/EE-473.json) | The enabling build fixes every existing broken path in newly scanned operational docs, with zero new waiver lists | `packages/daedalus/src/checks/check-docs-claims.ts` |

Torian's four approved design decisions (2026-12-19): (1) dedicated `Configuration management` view homing 15288 clause 6.3.5 and referenced by `The architecture standard`; (2) canonical manifest covers slow-changing identity and top-level structure only while high-churn per-PR files stay decentralized; (3) core rule "Generate the inventory, assert the prose"; (4) hard CI checks with no new waiver lists covering `package.json`/`plugin.json`, all nine roots, and operational docs. Torian approved this view's three remaining recommendations on pull request #1076 on 2026-12-19, changing the manifest path to `daedalus.manifest.json` at the repo root, recorded as [EE-471](../../../decisions/EE-471.json) to [EE-473](../../../decisions/EE-473.json). No open question remains in this view.

## Gap table

| # | State | Answer |
|---|---|---|
| 1 | answered | Manifest schema or rule changes while PRs are live: [Runtime view](#flow-1-updating-repository-structure-or-package-identity) updates manifest, marker blocks, and metadata atomically; open PRs rebase and re-run CI |
| 2 | answered | Referenced file, package, or folder moves or is deleted: [ConfigItem.tla](./model/ConfigItem.tla) marks inventory stale or `proseValid = FALSE` and CI fails until regenerated or repaired |
| 3 | answered | What starts it, and can it start itself: CI triggers checks on every PR via [preflight.ts](../../../../packages/daedalus/scripts/preflight.ts); `--fix` generation runs only when explicitly invoked |
| 4 | answered | Missing input (manifest, `plugin.json` target, or unclosed marker): [Hard CI checks](#hard-ci-checks-with-no-new-waiver-lists) fail immediately with exit 1 |
| 5 | not applicable | Person or outside party answers late or never: checks are purely deterministic local/CI programs with no human wait step ([EE-408](../../../decisions/EE-408.json)) |
| 6 | answered | Same event arrives twice: [White box](#white-box) uses pure sorted derivation so re-running `--fix` produces zero diff and re-running checks is idempotent |
| 7 | answered | Check answer is wrong (false positive or missed drift): [Quality](#quality) forbids waivers; parser bugs are caught by canary tests and fixed in check code |
| 8 | answered | Cost and time bounds: [Quality](#quality) caps checks to local filesystem and JSON/Markdown parsing under 2 seconds on docs-only PRs |
| 9 | answered | What leaves the box and cannot be undone: check mode is read-only; `--fix` edits only marker spans in git-tracked files, reversible via git |
| 10 | answered | Two PRs run at once: [Canonical manifest scope](#canonical-manifest-scope) keeps high-churn per-PR files decentralized so parallel PRs do not contend; simultaneous manifest edits serialize in the merge queue |
| 11 | answered | Package, skill, or folder retired part way: removing it from the manifest fails metadata and all-root path checks in [ConfigItem.tla](./model/ConfigItem.tla) until all references are removed |
| 12 | answered | Who may act and who decides: [Authority](#black-box) assigns check execution to Daedalus ([EE-408](../../../decisions/EE-408.json)) and manifest identity or rule changes to a person |

### Concept families

| Concept family | Standard or literature | Status | What it adds or warns about |
|---|---|---|---|
| Configuration management | [ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288) 6.3.5, [EIA-649](ref:eia-649), [ISO 10007](ref:iso-10007) | modeled | Adds identification, change control, status accounting, audit, and single source; warns against centralizing high-churn files |
| Literate / generated docs and drift detection | Knuth (literate programming), marker-delimited codegen | modeled | Adds "generate the inventory, assert the prose"; warns against mixing hand-edited prose inside generated markers |
| Referential integrity and traceability | [ISO/IEC/IEEE 29148](ref:iso-iec-ieee-29148), relational referential integrity | ad hoc | Existing `check-docs-claims.ts` covers only five roots and skips operational docs; widening closes the gap while warning against fragile regex heuristics |
| Metadata schema validation | [JSON Schema](ref:json-schema), Effect Schema | missing | Cross-validates `package.json` and `plugin.json` against canonical identity and disk paths; warns that syntax-only checks miss broken targets |
| Baseline and waiver governance | [EE-409](../../../decisions/EE-409.json) shrink-only baselines | modeled | Warns that new waiver lists create permanent drift debt; this view enforces hard CI checks with zero new waiver lists |

### Gap findings

| Gap | Question it leaves open | Step | Evidence | Proposed action |
|---|---|---|---|---|
| Canonical manifest path | Where does the manifest live (under `company/` or at the root)? | Step 2 | `company/` is Naive's own company folder and not every Daedalus-managed repository has it | model (settled by [EE-471](../../../decisions/EE-471.json): `daedalus.manifest.json` at the repo root) |
| Inventory marker syntax | What delimiter marks generated inventory blocks? | Step 7 | No marker convention exists in `packages/daedalus/src/checks/` yet | model (settled by [EE-472](../../../decisions/EE-472.json): `<!-- generated:<block-id> start/end -->`) |
| Day-one cleanup of operational docs | How are existing broken paths in newly scanned docs handled with zero waiver lists? | Step 7 | `check-docs-claims.ts` currently skips `work-instructions/`, `BUILDERS.md`, `SPEC-WRITERS.md`, `AGENTS.md` | model (settled by [EE-473](../../../decisions/EE-473.json): fix all broken paths in the enabling PR) |
| Package/plugin cross-validation | `package.json` and `.claude-plugin/plugin.json` are not checked against canonical identity or disk | Step 7 | Root `package.json` and `.claude-plugin/plugin.json` inspected 2026-12-19 | model (open build #3) |

Single gap to close next: build the explicit configuration-item single-source registry check ([EE-465](../../../decisions/EE-465.json)).

## Open work

1. **Single-source configuration item registry check (not built):** Enforce [EE-465](../../../decisions/EE-465.json) across explicitly registered configuration items so no second file claims authority for a registered item.
