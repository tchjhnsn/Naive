# terms

Up: [src](../README.md)

## What this is

The definitions behind the node kinds: what a word in the graph means, admitted through one pipeline and never by assertion.

The EE-095 term engine: every term is admitted through one pipeline with a valid test, cross-runs and the Lean theorems it names. Also the ontology (the canonical nouns), the catalog of ontologies, the catalog of outside standards and Naive's operating rules. Nothing symbolic bypasses it (`bypass-guard-test.ts`).

The ontology has seven top categories, each mapped to a BFO class: information artifact, party, capacity, process, characteristic, material object and place. A product is a role (a capacity) that a thing bears, so one thing can be a product and a supply at once; what kind of thing bears it (software, a material object, a service) picks the framework that builds it. No noun sits under material object or place yet, and role records (who bears which role, in what context, for how long) are not built.

## Where things are

| Path | Holds |
|---|---|
| [`admit.ts`](./admit.ts) | Admit every term through the same pipeline: a valid test, the cross-runs and the Lean theorems it names (Torian, 2026-10-31). |
| [`authorship.ts`](./authorship.ts) | The process that writes a record (EE-193). `authorFromProcess` reads `MENTURA_ACTOR`, `MENTURA_ACTOR_ID`, `MENTURA_MODEL`, `MENTURA_SESSION` and `MENTURA_HARNESS`. It does not copy a subject in as the author, and it ignores a command claim. |
| [`authorship-test.ts`](./authorship-test.ts) | An agent plus `--name "Ada Lovelace"` writes `people/founders/ada-lovelace.json` and a provenance line of kind agent id `research-agent`. `phase --override` with `MENTURA_ACTOR=agent` leaves the phase put and writes no person line. A person, `MENTURA_ACTOR=person` and `MENTURA_ACTOR_ID=torian`, may override and the line names torian. |
| [`admitted.json`](./admitted.json) | The admitted terms, written by `admit.ts`. |
| [`bypass-guard-test.ts`](./bypass-guard-test.ts) | Fails the suite when a symbolic check bypasses the EE-095 term engine and the Lean proofs. Plain checks, such as `check-phases.ts` (schema shape, references to routes and workflows, subphase ids, parallel groups and their joins, and arithmetic on weights) and `check-traces.ts` (hash chains and links) and `check-timeline.ts` (provenance decode, hash chains and one sequence number used once) and `check-write-scope.ts` (path prefixes) and `check-detectors.ts` (ledger chains, references and arithmetic) `check-signals.ts` (schema shape, field owners and reducers, content hashes, paths and references) and `check-recipes.ts` (chains, references, budget counts and renders compared again) and `check-patterns.ts` (block references, symmetric conflicts, matrix slots and reference ids, EE-268) and `check-target.ts` (slots, links, adopted blocks, nesting and who accepted, EE-266) and `check-authority.ts` (code text for a refusal call or an actor-kind comparison outside the door, EE-300) and `check-naics.ts` (unique codes, levels by digits and parents present, EE-278) and `check-elements.ts` (element homes against the record schemas, one home per field, documents naming known elements and kinds, EE-283) and `check-capabilities.ts` (capability ids held both ways against the phase data, route patterns matched against the route table, workflows that are files, P6 of the subphases build plan) and `check-anatomy.ts` (parts, profiles and, with `--complete`, cell grades through `grade` and `complete`, EE-302) and `check-not-built.ts` (the lines of the living docs that hold a literal phrase, hashed and matched against the ledger `docs/debt/not-built.json`, V4 of the debt program) and `check-audience.ts` (the audience catalog held to the id enum, an artifact's audience inside its kind, and a private or sensitive field kept off a document written outside the team, EE-303), are registered with a reason. |
| [`catalog-test.ts`](./catalog-test.ts) | Checks the catalog of ontologies (N-050). |
| [`conduct.ts`](./conduct.ts) | `judgeConduct` reads a venture record's `mode` (EE-193). Absence passes as unknown. `observed` and `run` are judged by the conduct terms. Any other present value is illegal. `ventureObserved` is that judgment for the people lint. |
| [`engine-test.ts`](./engine-test.ts) | Tests the term engine, including the cross-run that confirms the four data labels are pairwise disjoint. |
| [`evals.ts`](./evals.ts) | Builds the facts for one eval item and runs held-out-item and person-label (EE-198). |
| [`evals-test.ts`](./evals-test.ts) | A held-out id in an exemplar does not pass, and a label an agent set does not pass. A null label passes, and so does a person's label. |
| [`engine.ts`](./engine.ts) | The term engine (EE-095; Torian, 2026-10-31). |
| [`fixtures/`](./fixtures) | Fixtures for the membership gate's tests. |
| [`fixtures.ts`](./fixtures.ts) | Real arrangements, run beside the generated cases. |
| [`gen-concepts-test.ts`](./gen-concepts-test.ts) | Regenerates the Lean ontology concepts from small fixtures and checks what packages/naive/src/terms/gen-concepts.ts does. Its arrays carry explicit types, so the type check of the whole repository does not depend on the order tsc reads files in. |
| [`gen-concepts.ts`](./gen-concepts.ts) | Writes one Lean `Concept` per noun in packages/naive/src/terms/ontology.json to packages/naive/lean/Naive/Generated/Ontology.lean. |
| [`labels.ts`](./labels.ts) | Judges one record's facts as sourced, estimated, synthetic or gold (EE-191). |
| [`labels-test.ts`](./labels-test.ts) | A generated record under a venture passes no label, an accepted record from an observed venture is not gold, and a record with a source and a method is estimated. |
| [`lean-agreement.ts`](./lean-agreement.ts) | Reads the Lean proofs and the admitted terms and lists where they disagree (`disagreements`, `readLean`). It ships in the package, so an app such as Mentura's reconcile runner imports it. |
| [`lean-agreement-test.ts`](./lean-agreement-test.ts) | Runs `lean-agreement.ts` as a test: fails the suite when the term engine and the Lean proofs disagree about which terms and theorems exist. |
| [`levels.ts`](./levels.ts) | The levels terms are defined at, each with its facts and a seeded case generator. The detector and trial levels hold the signal detection terms. The reception level (one signal arriving at one listener) holds the signal library terms; its signals and listeners come from pools, so one signal reaches many listeners. The experiment, plan and settlement levels hold the autoresearch terms. The authorship level holds faithful author, and `authorshipCases` is its generator. The conduct level holds observed venture and run venture (EE-193). The maker and org levels hold open maker, named maker, org link, known join and workspace owner. The data level holds sourced, estimated, synthetic, gold, held-out-item and person-label. `dataCases` draws the six label flags and the eval flags on their own, so each property passes and fails. The source level holds allowed-source. `sourceCases` draws hostDenied and loggedOff on their own. |
| [`makers.ts`](./makers.ts) | Open maker, named maker and org link (EE-193). `judgeMaker`, `judgeOrg`, `makerFacts`, `orgFacts` and `reportingCycle` read facts, not labels. The theorems are in [`../../lean/Naive/Org.lean`](../../lean/Naive/Org.lean). |
| [`ontology-catalog.json`](./ontology-catalog.json) | The catalog of ontologies, one scope per function (N-050). |
| [`standards/`](./standards/README.md) | The catalog of outside standards, one record per standard: status, users and gaps (EE-150). |
| [`standards-test.ts`](./standards-test.ts) | Checks the catalog of standards: ids, the nouns and record types named, and status (EE-150). |
| [`ontology-gate-test.ts`](./ontology-gate-test.ts) | Behavior of the membership gate. |
| [`ontology-gate.ts`](./ontology-gate.ts) | The membership gate (the first gate of the handoff pipeline). |
| [`ontology-metamodel-test.ts`](./ontology-metamodel-test.ts) | Behavior of the ontology metamodel (N-048). |
| [`ontology.json`](./ontology.json) | The canonical nouns (EE-014). `team` is the operations-level noun for a long-lived group with one topology, a mission and a bounded context it owns, broader `party`, after Team Topologies and Evans (EE-276). `scope level` is the system-level noun for how far a setting, a rule or a record reaches, one of global, project and local, after ISO/IEC 22123-1's tenant and the cloud resource hierarchy (EE-264, [`../core/scope.ts`](../core/README.md)); it names no admitted EE-095 term, so it carries no `term`. The lead agents design proposes `handoff claim` (a kind of process), `capability cluster` and `connection` (function it), `spend register` (function finance), `access matrix`, `seam` (a seam detector compares two functions' records), and `lead`, `portfolio` and `lead plan`, all status proposed. EE-264 proposes `version scope` (function products): the cut of a product's vision that one version ships, after release scope in release planning (ISO/IEC/IEEE 24765:2017 release), versioned by Semantic Versioning 2.0.0. The makers design (EE-265 to EE-271, `docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md`) adds `maker` beside founder, `target architecture`, `baseline architecture` and `gap` after TOGAF 10, `concept of operations` after ISO/IEC/IEEE 29148, and `building block` and `pattern catalog`, all status proposed. What each of those nouns names in the code today: `target architecture` is the record type of that name, at `foundation/target` ([`../engine/target.ts`](../engine/README.md)); `pattern catalog` is `pattern-catalog` ([`packages/naive/library/patterns/`](../../library/patterns/README.md)), and a `building block` is one entry of such a catalog rather than a record of its own; `concept of operations` is one part of a target architecture, the part that links the telos; `gap` is a node kind read on each call ([`../engine/kinds/gap.ts`](../engine/kinds/README.md)), and `baseline architecture` is the reading behind it, so neither is stored; and `maker` names a person, whom `people/people.json` and the founder records already hold. |
| [`ontology.md`](./ontology.md) | The readable form of `ontology.json`. |

A retired noun carries a `retired_pattern`, the regular expression `check-nouns.ts` searches the schema, the design docs, Product Anatomy, AGENTS.md and the READMEs for. It names the use that was retired and not the word in every context: `stage` was retired for the old formation stages, so its pattern is `"stage"\s*:\s*"(hobby|venture|company)"` and not every `stage` key, because a state of a record's `transitions` block carries one (EE-305).
| [`operating-rules-test.ts`](./operating-rules-test.ts) | The operating-rules module, including the chief of staff's role in the role library (`packages/naive/src/roles/chief-of-staff/role.json`). |
| [`operating-rules.json`](./operating-rules.json) | Naive's default operating rules, which a venture can override. |
| [`operating-rules.ts`](./operating-rules.ts) | Naive's operating rules, as a module a venture can override. |
| [`sources.ts`](./sources.ts) | Builds the facts for one source write and runs allowed-source (EE-192). A denied host or a logged-in fetch is refused here, and nowhere else. |
| [`relations.ts`](./relations.ts) | The typed relations an idea record may state (S2-PR9). Every relation name is kebab-case (`builds-on`, `appends-to`, `derives-from`); `packages/naive/src/engine/rename-relations.ts` renames the old snake_case values in existing idea records. |
| [`terms.ts`](./terms.ts) | The admitted and proposed terms. Faithful author (`faithful-author`, level authorship) cites `unconfirmed_not_author`, `subject_not_author` and `claim_not_author` in [`Authorship.lean`](../../lean/Naive/Authorship.lean). Observed venture and run venture (EE-193) cite [`Conduct.lean`](../../lean/Naive/Conduct.lean). Open maker, named maker, org link, known join and workspace owner cite [`Org.lean`](../../lean/Naive/Org.lean). The signal detection terms (detector, trial, hit, miss, false-alarm, correct-rejection) cite the theorems in [`Detection.lean`](../../lean/Naive/Detection.lean). The signal library terms (signal, listener, reception, salient-reception, noise) cite the theorems in [`Signals.lean`](../../lean/Naive/Signals.lean). Signal reads only a signal's facts and listener only a listener's; salient reception and noise read the pair, and `engine-test.ts` shows that no property of a signal alone defines noise: some generated signals are noise at one reception and salient at another. The autoresearch terms (experiment, kept-experiment, discarded-experiment, eval-plan, settled-record) cite the theorems in [`Recipes.lean`](../../lean/Naive/Recipes.lean); settled-record reads no agent claim, and `engine-test.ts` shows that adding agent claims changes no verdict. The data labels (sourced-record, estimated-record, synthetic-record, gold-record) cite the theorems in [`Labels.lean`](../../lean/Naive/Labels.lean). Gold needs a person's acceptance and one of our own ventures. A synthetic record sits under no venture. No property reads the declared label. The term allowed-source cites `denied_host_never_allowed` in [`Sources.lean`](../../lean/Naive/Sources.lean). The eval terms held-out-item and person-label cite `held_out_disjoint_exemplar` and `agent_label_never_passes` in [`Evals.lean`](../../lean/Naive/Evals.lean). person-label states that a label is non-null only when a person set it. |
| [`upper-test.ts`](./upper-test.ts) | Checks the upper ontology (N-049) through the EE-095 term engine. |

## Data labels

```mermaid
flowchart TD
  facts[Six facts on the record]
  facts --> gold[Gold when a person accepted it from one of our own ventures and it was not generated]
  facts --> sourced[Sourced when it names a source, names no method, was not generated, and is not gold]
  facts --> estimated[Estimated when it names a source and a method, was not generated, and is not gold]
  facts --> synthetic[Synthetic when it was generated and sits under no venture]
```

`judgeLabel` in [`labels.ts`](./labels.ts) runs the four terms. It returns the one label that passes, none when none pass, or illegal when more than one passes. The Lean theorems say the last case does not occur.

`pcf-citation` (EE-199) judges one APQC citation. It passes when the element id is in `pcf.json`, the cited name is that element's name, and the cited version is that file's version. [`../checks/check-citations.ts`](../checks/check-citations.ts) runs it on every `departments.json` category and every ontology standard that names APQC PCF. The theorem `citation_needs_element` says an unknown element id does not pass. `check-pcf.ts` and `check-tools.ts` still compare ids as plain checks. EE-199 records that as debt.

## Eval items

```mermaid
flowchart TD
  item[Eval item facts]
  item --> held[Held-out when the split is held-out and the id is in no exemplar and no prompt fixture]
  item --> person[Person label when the label is null or labelled_by names a person]
```

`judgeHeldOut` and `judgePersonLabel` in [`evals.ts`](./evals.ts) run the two terms. A label an agent set fails person-label. An id that appears in an exemplar fails held-out-item.

## Run and test

- `node packages/naive/src/terms/admit.ts` regenerates the admitted terms.
- `node packages/naive/src/terms/engine-test.ts` tests the engine.
- `node packages/naive/src/terms/labels-test.ts` tests the data labels.
- `node packages/naive/src/terms/evals-test.ts` tests held-out-item and person-label.
- `node packages/naive/src/terms/bypass-guard-test.ts` fails when a symbolic check does not reach the engine. See the bypass guard below.
- `node packages/naive/src/terms/lean-agreement-test.ts` fails when a term cites a theorem no `.lean` file declares, or a Lean concept has no admitted term.
- `node packages/naive/src/terms/gen-concepts.ts --check` fails when the generated Lean concepts are stale.
- `node test.ts` runs all of them.

The operating-rules loader and the ontology gate check a module or a handoff against its schema with [`packages/naive/src/records/validate.ts`](../records/README.md). The loader has the merged module in memory, so it calls `validateValue` and writes no file; the gate is given a handoff's path, so it calls `validateFile`. A checker that cannot run is still a tool error, never a verdict; the tests prove it with a validator that has no schemas (`useValidator`).

## Effect

This unit is written with Effect (EE-125), and `packages/naive/src/checks/effect-foundation.json` holds no count for any file in it. A function that reads a file (`readOperatingRules` and `operatingRulesFor`, `arrangementFixtures`, `readLean`, the gate's `loadNouns` and `decidePackage`) is an `Effect.fn` that reaches files through `VentureFs` ([`../core/effect/fs.ts`](../core/effect/README.md)) and fails with a tagged error from [`../core/effect/errors.ts`](../core/effect/README.md), never a thrown `Error`. Each module's `if (import.meta.url === ...)` block is its one entry point: it runs the Effect with `runMain` and prints with `out` and `err` from [`../core/effect/print.ts`](../core/effect/README.md). The tests are edges, so they call in with `runSync` and stay plain.

The conversion was made by the codemods in [`scripts/effect-codemods/`](../../../../scripts/effect-codemods/README.md), with this unit and `packages/naive/src/checks/check-nouns.ts`, the one caller of the gate outside it, as the pilot. The engine itself (`engine.ts`, `terms.ts`, `levels.ts`, `labels.ts`, `makers.ts`, `conduct.ts`, `sources.ts`, `evals.ts`) is pure and stays plain: it reads no file and fails with no error. So are the operating-rules checks over a module already in memory (`moduleProblems`, `applyOverlay`), which read no file either.

## The bypass guard

A symbolic check decides membership (does this thing fall under a term), relation (how two terms relate) or label (which term names this thing). Every symbolic check must reach EE-095: import [`engine.ts`](./engine.ts) at run time, run [`admit.ts`](./admit.ts), or name a Lean theorem that a file in [`../../lean/Naive/`](../../lean/README.md) declares. `bypass-guard-test.ts` scans the five units `packages/naive/src/platform/`, `engine/`, `checks/`, `terms/` and `records/` for every `check-*` file and every file whose name holds `gate`, and fails when one is not in its `REGISTRY`, so a new check cannot slip past by being left out. A file in another unit may be registered too, and is then held to the same wiring.

Each registry entry is one of three kinds, and the entry carries the reason, so the file is the list:

- `symbolic`: it decides a term and must reach the engine. `check-citations.ts` and `check-evals.ts` are two.
- `not-symbolic`: it decides shape, references, hashes, arithmetic, graph structure or access, so no term is decided. Most checks are here, the gates and rubrics included. `check-authorship.ts` is one: it parses a licence against the identifier sets of the committed SPDX release and matches each contributor against fixed sets, the CRediT enum, the venture's people and the known roles, which is grammar and set membership (EE-264).
- `unwired`: it decides a term and does not reach the engine yet. This is reviewed debt, printed on every run, and the list only shrinks. `check-governance.ts` and `check-people.ts` are the two left, both deciding who is a founder from a label.

The guard is a tripwire on the wiring. It does not prove that an import of the engine is used for the decision, or that a named theorem proves what the check does.

## Time

Code here reads business time from the one clock, `packages/naive/src/platform/clock.ts` (`now`, `nowMs`, `nowIso`), so `NAIVE_NOW` pins it for a simulation or a test, and reads `wallClock()` only for elapsed time, timeouts, lock staleness and unique names (EE-281). `node packages/naive/src/checks/check-clock.ts` fails on a direct read of the system clock.
