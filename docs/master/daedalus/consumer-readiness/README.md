# Named first consumer, and readiness from real use

Up: [Daedalus](../README.md)

Two rules of the build kit over one derived node. **Named first consumer**: every Daedalus capability names the idea, view or roadmap item that will use it first, through that consumer's own `uses` edge, and a capability nothing points at after N releases is flagged unused. **Readiness counts only real use**: a capability reaches `proven` only when a consumer ran it in real operation and a person signed what it found, so the kit's own tests rank lower. Both serve one goal, that the kit is pulled by its users and never pushed at them. Torian agreed both as design on 2026-12-17 at 10:07Z (cmsg_01TRojivaFzywKqAKrsycdv8FxuPgs7TP7n6v91wmg2enA) and verified the spec behind this view at 22:06Z (cmsg_01TRojivaFzywKqAKrsycdv8HDrGhipGSPHtyV53RF2CTp), settling every open decision on its recommendation. The [candidate checks list](../README.md#candidate-checks) held both rules in two paragraphs and now points here.

| Field | Value |
|---|---|
| Viewpoint ([ISO/IEC/IEEE 42010](ref:iso-iec-ieee-42010)) | Metamodel, Daedalus's standard |
| Layer (MOF) | M2, metamodel |
| Platform (MDA, relative) | Independent of the Effect platform and of the Naive platform |
| Stage ([ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288)) | architecture definition |
| Verification method | analysis: [models/consumer](../models/consumer/README.md) and [models/readiness](../models/readiness/README.md), TLC 1.7.4, eight configs; inspection by Torian of the spec behind it, 2026-12-17 22:06Z |
| Evidence | [Consumer.tla](../models/consumer/Consumer.tla), [Readiness.tla](../models/readiness/Readiness.tla), and the canary cases [`model-consumer.json`](../../../../packages/daedalus/corpus/cases/model-consumer.json) and [`model-readiness.json`](../../../../packages/daedalus/corpus/cases/model-readiness.json) |
| Encoded as schema | no |
| Implemented | not built. What it reads that is built: the placement check, the four derived kinds, the corpus, the health run, the pin, `kitRun` and the view interface check |
| Sources | Torian 2026-12-17 10:07Z and 22:06Z; the design spec; [EE-437](../../../decisions/EE-437.json) to [EE-444](../../../decisions/EE-444.json) |
| Fold pass | new 2026-12-18 from the spec Torian verified 2026-12-17 22:06Z (cmsg_01TRojivaFzywKqAKrsycdv8HDrGhipGSPHtyV53RF2CTp); its own fold pass is not run |
| Serves | FD1 (a stateful thing is a node with a derived state) and FD3 (only a person decides), [A0](../../A0-architecture-drivers/README.md) |

## Stakeholders and concerns

- **Torian.** Nothing the kit writes about itself counts as proof. He sets N, signs each capability's first real finding, and agrees every retirement.
- **An agent working a build.** It reads a rung to know whether it may rely on a capability, so a rung must mean one thing.
- **A consumer that pins a release.** Its own `uses` edges are the only record of what it needs.
- **Whoever keeps the kit small.** A capability nobody asked for is a rule every pinned repository must obey, and the flag is how it leaves.

## Context

A capability lives inside the kit. Everything that gives it a rung lives outside the kit, except its own tests, which is the point of the ladder.

```mermaid
flowchart TB
  subgraph consumers["Consumers, outside the kit"]
    idea["an idea, a view, a roadmap item"]
    repo["another repository that pins a release"]
  end
  subgraph kit["Daedalus, the build kit"]
    cap["capability node, with its derived rung"]
    r1["rule: named first consumer"]
    r2["rule: readiness counts only real use"]
    reg["the rule registry, one id per rule"]
  end
  subgraph evidence["The facts the rung reads"]
    build["a build record with a frozen spec"]
    corpus["corpus coverage and the health run"]
    tag["a release tag"]
    use["use records from a consumer's pipeline"]
    sign["a person's signed acceptance"]
  end
  idea -- "uses, pinned, in its interface.json" --> cap
  repo -- "uses, through its pin" --> cap
  reg --> cap
  cap --> r1
  cap --> r2
  build --> r2
  corpus --> r2
  tag --> r2
  use --> r2
  sign --> r2
  r1 -- "a finding, advisory first" --> corpus
  r2 -- "a rung, read by the plan and the roadmap" --> idea
```

### What exists, and what each rule waits on

| Piece | State today | Needed for |
|---|---|---|
| [The placement check](../../../../packages/daedalus/src/placement.ts) and [the four derived kinds](../../../../packages/daedalus/src/kinds.ts) | built | the shape both rules copy: walk the tree, derive a state from typed facts, fail on what the shrink-only list does not name |
| The corpus, [the health run](../../../../packages/daedalus/src/testing/health.ts), the tag and [our pin](../../../../company/daedalus.json) | built | the `canaried` and `released` rungs, and the issue each finding opens |
| [`kitRun`](../../../../packages/daedalus/src/testing/kit.ts) | built | fact 1 of a real use |
| [The view interface check](../../../../packages/daedalus/src/checks/check-view-interfaces.ts) and `interface.json` | built as a walking skeleton: rules 1, 3, 4 and 5 run, pins against member hashes not built | the `uses` edges the consumer rule inverts |
| The `uses` edge kind | not built: `EdgeKind` in [`machine.ts`](../../../../packages/naive/src/platform/graph/machine.ts) lists fourteen kinds without it, although the [interfaces view](../interfaces/README.md) describes `uses` edges throughout | the edge the rule walks once capability nodes are on the graph |
| The rule registry | not built, item `daedalus-rule-registry` | the names the `uses` edges point at |
| The capability kind, the rules, the use record | not built, this view | everything above `released` |

### The pin, and why the readiness rule waits

A real use must come from the release a consumer's pin names, so the rule can say nothing while our own checks run from the branch under test. `company/daedalus.json` pins 0.1.0, and `kitRun` answers `from: "branch"` for the placement, deletions and canary checks, each of which needs 0.2.0 or later. The tag `daedalus-v0.2.0` exists and **the pin cannot move to it today**: the released 0.2.0 canary loads `scripts/tla.ts` and `scripts/preflight.ts` from the tree under test, and both moved to `packages/daedalus/scripts/` <!-- claim-ok: historical paths in released daedalus-v0.2.0 -->; it reads its own corpus baseline instead of the tree's; and its placement check reads `tools/repos/effect` as orphans. A kit fix and a 0.3.0 release come first, which is why the readiness rule comes after the pin ([EE-444](../../../decisions/EE-444.json)). Until then the ladder's honest answer is that nothing is proven, which is the clearest argument for finishing the pin work.

## Black box: the provided and required face of each aspect

The element is the two rules together with the capability node they read, because neither rule is usable without the node and the node has no other purpose. The faces are in the design order of [EE-375](../../../decisions/EE-375.json).

| Aspect | Provided face | Required face |
|---|---|---|
| Purpose | two goals another part may weigh, `pulled-not-pushed` and `proven-means-used`, and any capability's rung as a weight a plan or an item may read | the goal of roadmap item `daedalus-rule-registry`, which owns both rules, and of `daedalus-ci-pin`, without which fact 1 of a real use reads false for every run |
| Function | outputs: the register, every member with its sort, rung, consumers and releases since, and the findings `unused <member>` and `readiness <member> <rung>`. Inputs: a repository root, a release tag, a forge repository. Controls: N, the ladder, the list. Mechanisms: git, the check-run API, the pinned release | one id per rule from the rule registry, the resolved `uses` edges of every consumer from the view interface check, each capability's corpus coverage from the testing phase, and the tags from the release workflow |
| Authority | none. Nothing here takes an event, so nobody may send one. Every state is derived, and a derived state has no sender | three acts only a person performs, each recorded as a message id: setting N and any threshold, signing the finding of a first real use, and retiring a flagged capability through a five-step delete. The [authority view](../../B12-authority-and-threat-model/README.md) decides who that person is |
| Behavior | two state sets another part may pin: the seven rungs `unasked`, `asked`, `specified`, `built`, `canaried`, `released` and `proven`, and the five consumer stages `none`, `asked`, `built`, `released` and `gone`. No events | the request lifecycle of the [interfaces view](../interfaces/README.md); the check kind's `registered`, `required` and `failing`, read and never changed; and a build record's merge, from [Build readiness](../../D11-build-readiness/README.md) |
| Structure | the node id `daedalus:capability/<sort>/<name>`, with `sort` one of rule, kind, program or standard. The use record `use/<capability>/<consumer>/<run>`, written through the router by whichever pipeline ran the capability. The register as JSON | records it reads and never writes: each consumer's `interface.json`, the [build records](../../builds/daedalus-consumer-readiness-view.json), the corpus, `company/daedalus.json` and a roadmap item's acceptance field. One file it owns, the shrink-only list of unused capabilities (not built) |
| Derivation | three pure functions, each breakable on a copy in a test: `rung(facts)`, `counts(use, facts)` and `unused(caps, n)`, and the derived register | the member hash from the interfaces work, which versions a capability so a consumer's pin can go stale. It is not built, and until it is, a `uses` edge pins nothing and both rules read its presence alone |
| Effects | one, and it is the health run's rather than the rule's: an issue per finding. The rule writes only its exit code, and under `--fix` a shorter list. Running it twice changes nothing | the forge through `gh api`, as [`github.ts`](../../../../packages/daedalus/src/testing/github.ts) already calls it, and `VentureFs` and `NaiveProcess` for the tree and for git. No service beyond those |
| Observation | the span `daedalus.capabilities`, with member, sort, rung, consumers, releases-since and counted-uses. One line per finding on stdout, and the register under `--json` | the clock, read only through [`clock.ts`](../../../../packages/naive/src/platform/clock.ts), and the release timeline from tags, the only time this element reads |

## White box: how each face is met

### Purpose

Two goals, one sentence each: a capability exists because something named asked for it, and the kit may call a capability proven only when something outside the kit leaned on it. Binding: [the purpose and context view](../purpose-and-context/README.md).

### Function

One program answers both rules, because they read the same facts off the same node and splitting them would walk the tree twice. It takes a repository root, prints one line per finding and the whole register under `--json`, and lowers its shrink-only list under `--fix`. Its file and CLI entry are not built. Binding: [`placement.ts`](../../../../packages/daedalus/src/placement.ts), the check whose shape it copies argument for argument.

### Authority

Nothing here takes an event, so its authority is none, as the derived kinds' authority is none. The three acts that are a person's are checked by form alone, an EE id or a message id resolved no further. Binding: [`wellFormedAgreement` in the preflight](../../../../packages/daedalus/scripts/preflight.ts).

### Behavior

Both state sets are derived on every read. Neither is a statechart with events, because no event reaches a derived node: the facts move and the state follows. The two models are the behavior, and `LadderOrdered` is the rule that a rung never skips the ones below it. Binding: [the readiness model](../models/readiness/Readiness.tla).

### Structure

A capability is a published member of Daedalus's provided interface. Four sorts cover everything the kit offers today.

| Sort | Node id | Where its name comes from |
|---|---|---|
| rule | `daedalus:capability/rule/placement` | the rule registry, one id per rule, which roadmap item `daedalus-rule-registry` builds (not built) |
| kind | `daedalus:capability/kind/module` | the `id` of each derived kind in [`kinds.ts`](../../../../packages/daedalus/src/kinds.ts) |
| program | `daedalus:capability/program/plan` | the `programs` list of `DAEDALUS` in [`extension.ts`](../../../../packages/daedalus/src/extension.ts) |
| standard | `daedalus:capability/standard/view-sections` | the encoded standard in `packages/daedalus/src/standard/`, which is not built |

The node carries no stored state. Binding: [`kinds.ts`](../../../../packages/daedalus/src/kinds.ts), whose `moduleState` derives a module's state from four booleans the same way.

### Derivation

**The consumer set.** A consumer declares what it needs in its own `interface.json`, as a `uses` entry pointed at a published member or at the interface request it filed for a member that does not exist yet. The rule inverts those edges. The producer declares nothing, so the kit cannot name its own consumer: the name lives in a file the kit does not write.

`unused(caps, n)` is one filter: a capability with no consumer, released, and sitting through N releases or more. It is the placement check's orphan rule inverted.

**The rung.** The rung is the last gate the capability passes, so the ladder is ordered by construction.

| Rung | What must be true | Readiness level of the master roadmap |
|---|---|---|
| `unasked` | nothing | below 1 |
| `asked` | an interface request from a named consumer, with status requested or approved | 1 to 2 |
| `specified` | a build record on main with a frozen spec and acceptance tests that failed at the skeleton commit | 3, the plan's **designed** |
| `built` | its acceptance tests pass on main | 4, which the plan does not name |
| `canaried` | a known-good and a known-bad case in the corpus, and the last health run saw it fire on a seeded bad input on main | 5 to 6, the plan's **built** at 5 |
| `released` | a release tag carries it, so a consumer's pin can reach it | 6. It is there, and nothing has leaned on it |
| `proven` | at least one use in real operation, and a person's message id accepting that use's finding as sound | 7, the plan's **used by a named consumer** |

The plan's levels run 1 to 9, with 3 designed, 5 built, 7 used by a named consumer and 9 dogfooded ([EE-418](../../../decisions/EE-418.json), [`plan.json`](../../roadmap/plan.json)). Both scales read the same facts, the table above is the whole mapping, and three things follow. The plan's level 5, built, is this ladder's `canaried` and not its `built`, because the plan's word means a capability's own evidence is complete while the rung `built` is its tests alone. The plan's level 7 is `proven`, and `released` sits below it because nothing has leaned on it; the Daedalus phase 1 exit row asks for more than the rung, namely a counted use from a consumer other than this repository, and that filter over the register is not built. The plan's level 9, dogfooded, is no rung of one capability: it says of a whole release that every capability it carries is at `proven`, and reading it off the register is not built.

```ts
export function rung(f: CapabilityFacts): Rung {
  if (f.consumers.length === 0) return "unasked";
  if (!f.specified) return "asked";
  if (!f.tests) return "specified";
  if (!f.canary) return "built";
  if (f.released === null) return "canaried";
  const real = f.realUses.filter((u) => counts(u, f));
  return real.length > 0 && f.accepted !== null ? "proven" : "released";
}
```

**What real operation means.** A use of a capability is in real operation when a run of it satisfies all four facts below. A run that misses any one of them is a test run. Test runs are facts and they are read, and they lift a capability no higher than `canaried`.

| # | Fact | How code reads it |
|---|---|---|
| 1 | **Provenance.** The kit ran from the release tag the consumer's pin names, not from the branch under test | `kitRun` in [`kit.ts`](../../../../packages/daedalus/src/testing/kit.ts) answers it purely, as `from: "release"` or `from: "branch"`, with the reason when it is the branch |
| 2 | **Subject.** It ran against a consumer's own repository at a commit of it, not a corpus case or a seeded input | the runner writes the subject, and the corpus runner writes `corpus-case/<id>` in its own git worktree |
| 3 | **Consequence.** The verdict was a required status check on a pull request that merged at that head, or the run blocked it | the check-run API, read as [`github.ts`](../../../../packages/daedalus/src/testing/github.ts) reads issues |
| 4 | **Consumer.** The consumer is a node with a `uses` edge at this capability, and it is not Daedalus itself | the inverted `uses` edges of the consumer rule, and an identity test against the kit's own module |

No fact is a label somebody types. The kit cannot be wrong about which commit it runs, the corpus runner cannot write a repository subject without ceasing to be the corpus runner, a run whose result changed nothing is a rehearsal whatever it is called, and the kit cannot be its own consumer.

```ts
/** Pure. Four facts, no model, no person's word. */
export function counts(u: RealUse, f: CapabilityFacts): boolean {
  return u.from !== null && u.from === f.released               // 1, from the pinned release
    && u.subject.kind === "repository"                          // 2, a consumer's own tree
    && u.run.required && u.run.merged                           // 3, it gated a merge
    && u.consumer !== "daedalus" && f.consumers.includes(u.consumer); // 4, a declared consumer that is not the kit
}
```

Fact 1 is not written twice: `u.from` comes from `kitRun(...).from` when the record is written, so the one place that decides where a check came from stays `kit.ts`.

### Effects

The health run opens one issue per finding and comments on the open issue rather than filing a second, and a retirement deletes files through a five-step entry a person agreed. The rules themselves write only an exit code and a shorter list. Binding: [`health.ts`](../../../../packages/daedalus/src/testing/health.ts).

### Observation

The register under `--json` names, for every capability, which fact was missing, so a low rung always says why, and a missing fact gives a lower rung and never a higher one. Binding: [`github.ts`](../../../../packages/daedalus/src/testing/github.ts), whose findings the health run turns into issues.

## Relationships

| From | Edge | To | What it means |
|---|---|---|---|
| a consumer: an idea, a view, a roadmap item or another repository | `uses`, pinned | a capability member | the one declaration of a need, owned by the consumer. The edge kind is not built |
| this view | realizes | roadmap item `daedalus-rule-registry` | the item that owns both rules and is their first consumer ([EE-444](../../../decisions/EE-444.json)) |
| the readiness rule | requires | `daedalus-ci-pin` and the pin upgrade past 0.1.0 | fact 1 reads false for every run until our own checks run from a release |
| a phase's exit row of the master roadmap | reads | a capability's rung | the mapping above. Reading an exit row off the register is not built |

## Runtime view

### A capability is born from a request and climbs to released

Trigger: a design needs a rule Daedalus does not have. Every step is a change on main and nobody waits on a person.

```mermaid
sequenceDiagram
  participant D as the consuming design PR
  participant J as Daedalus interface.json
  participant C as the corpus and health run
  participant R as the release workflow
  participant K as capability node rule/subsystem
  D->>J: file request R7, status requested
  D->>D: its own interface.json declares uses Daedalus#R7
  Note over K: unasked to asked, one consumer
  D->>D: freeze the spec; its tests fail at the skeleton commit
  Note over K: asked to specified, then built when they pass on main
  D->>C: add a known-good and a known-bad case
  C->>C: the nightly health run seeds a bad input and the rule fires
  Note over K: built to canaried
  R->>R: the version is bumped and a release tag is cut
  Note over K: canaried to released, and the consumer rule is quiet
```

That is as far as the kit's own work can take a capability. The walk is the design path of [consumer/design.cfg](../models/consumer/design.cfg) and [readiness/design.cfg](../models/readiness/design.cfg), and both hold.

### A consumer's pipeline proves it

Trigger: the consumer moves its pin to the release that carries the capability. Its pipeline checks that tag out and runs the capability against its own tree, and the run writes one use record: from the tag, subject a repository at a commit, a required status, merged. `counts()` reads all four facts as true, so there is one counted use and the rung is still `released`, waiting on a signature. The health run puts a card in front of Torian with that first finding, and his acceptance by message id lifts the rung to `proven`.

A check can fire on real input and still be wrong, so code holds the rung at `released` until the record of that judgment exists, and code never makes the judgment. With that guard off, [readiness/noaccept.cfg](../models/readiness/noaccept.cfg) breaks `ProvenNeedsPerson` in six steps: a real use lifts the capability to proven with nobody's signature on the finding.

### Failure: the corpus counts as use

The bug path of [readiness/testsprove.cfg](../models/readiness/testsprove.cfg). Somebody widens the rung so the canary corpus counts, on the ground that the corpus is a real run against a real checkout. A capability climbs the normal path to `released`, the nightly corpus run exercises it as it exercises everything, its first finding is against Daedalus's own tree, Torian reads that finding and signs it because it is correct, and the rung reads `proven`. End state: a capability no consumer has ever run, from a release no consumer has ever pinned, is published as proven, and an agent working a build relies on it. Every fact behind the rung is true and the rung is the lie. The design refuses it at fact 2, because the corpus runner writes `corpus-case/<id>` as its subject and there is no label to get wrong.

The other five bug paths are walked step by step in [the build method in Effect](../../D14-the-build-method-in-effect/README.md), which is where this repository reads its models.

## Models

| Model | Configs | What TLC found |
|---|---|---|
| [models/consumer](../models/consumer/README.md) | design.cfg, push.cfg, noflag.cfg, unguarded.cfg | design.cfg holds in 26 distinct states from 68 generated, depth 9. Each other config turns off one rule and breaks one invariant |
| [models/readiness](../models/readiness/README.md) | design.cfg, testsprove.cfg, branchrun.cfg, noaccept.cfg | design.cfg holds in 37 distinct states from 80 generated, depth 11. `LadderOrdered` holds in all four |

Every config is a canary case, so a change that widens a rule fails the canary first: [`model-consumer.json`](../../../../packages/daedalus/corpus/cases/model-consumer.json) and [`model-readiness.json`](../../../../packages/daedalus/corpus/cases/model-readiness.json). What the models leave out is in each model's README and in row 2 of the gap table.

## Quality

Read against [ISO/IEC 25010](ref:iso-iec-25010).

| Characteristic | What this element promises | How it is checked |
|---|---|---|
| Functional correctness | a rung is the last gate passed, and the flag never lands on a capability a consumer uses | `NeverFlagsUsed` and `LadderOrdered`, in every config of both models |
| Reliability | the rule that says what is mature may not rest on its own tests, and nothing it reads is stored, so nothing goes stale | the four bug configs, each a known-bad canary case |
| Maintainability | three pure functions over typed facts, each breakable on a copy in a test | the build's acceptance tests, which are not built |
| Performance and security | it reads what the placement check already reads, and writes nothing but its exit code and a shorter list | gap table rows 8 and 9 |

## Standards

- **[NASA's technology readiness levels](ref:nasa-2017-technology-readiness-levels)**, nine with a software description each. Taken: an ordered ladder whose level is the last gate passed; the relevant against operational environment distinction, which is the whole point of the ladder; and the reason the top rung needs a signature, because level 9 asks for documented operational results. Not taken: nine levels, because the repository holds six distinguishable fact sets above `unasked`.
- **[ISO 16290:2013](ref:iso-16290)**, the readiness levels and their criteria of assessment. Taken: a level has conditions to be met rather than a score. Not taken: its text, which is paid while this repository is public, so only the id, the title and our own definitions are stored.
- **Manufacturing readiness levels**, ten, correlated to the nine TRLs. Taken: the separation of how ready a thing is from how ready the process that makes it is. Cited as a parallel and not adopted.
- **You aren't gonna need it**, from [Extreme Programming](ref:beck-1999-extreme-programming-explained). Taken whole: foreseeing a need is allowed, and it has to be written down as somebody else's request.
- **[Team Topologies](ref:team-topologies)** and the thinnest viable kit a stream team pulls from. Taken: build only what the current stage needs, which the unused flag keeps true. The words pull and push are Torian's framing and not theirs.
- **[Consumer-driven contracts](ref:pact-provider-verification-results)**, from Pact. Taken: a provider publishes what a consumer asked for, and the verification record belongs to the pair, which is what the use record is. Not taken: the verification matrix, because it counts real runs and not replayed recordings.

Each source linked above has a catalog record, held to the copyright rule of [EE-403](../../../decisions/EE-403.json); the manufacturing readiness levels have none yet. See [standards coverage](../standards-coverage/README.md).

## Decisions

- [EE-437](../../../decisions/EE-437.json): the capability node and the consumer-owned `uses` edge. The kit carries no first-consumer field, and both rules are one program.
- [EE-438](../../../decisions/EE-438.json): seven rungs, derived on every read, and the mapping onto the master roadmap's readiness levels.
- [EE-439](../../../decisions/EE-439.json): what real operation means, the four facts of `counts`, with provenance from `kitRun`.
- [EE-440](../../../decisions/EE-440.json): the one rung a person lifts, and the other two acts that are a person's.
- [EE-441](../../../decisions/EE-441.json): N is three releases, both rules open advisory, and the readiness rule never fails a build.
- [EE-442](../../../decisions/EE-442.json): what counts as a consumer, and that the register is derived with nothing committed.
- [EE-443](../../../decisions/EE-443.json): `uses` becomes an edge kind rather than a reuse of `cites`.
- [EE-444](../../../decisions/EE-444.json): the order of work, the pin first and then the readiness rule, and the first consumer of both rules.

It rests on [EE-354](../../../decisions/EE-354.json) (every stateful thing is a node), [EE-392](../../../decisions/EE-392.json) (what Daedalus is), [EE-368](../../../decisions/EE-368.json) and [EE-371](../../../decisions/EE-371.json) (Naive consumes the kit only through its pin), [EE-374](../../../decisions/EE-374.json) to [EE-379](../../../decisions/EE-379.json) (the interface contract), [EE-409](../../../decisions/EE-409.json) (shrink-only baselines) and [EE-418](../../../decisions/EE-418.json) (the master roadmap).

## Gap table

The 12 questions of [EE-341](../../../decisions/EE-341.json), HAZOP guide words applied to this design.

| # | State | Answer |
|---|---|---|
| 1 | answered | The definition changes while an instance is live: the ladder and N ship in a release, and a consumer sees whichever release its pin names (EE-368). The rung is derived on every read, so a changed ladder re-derives every capability at once, and the upgrade pull request admits each new failure |
| 2 | open | Something it read changes: a consumer drops its `uses` edge, a release is yanked, a canary case is deleted. The consumer model has the drop and the flag returns. A rung that falls when a fact falls is **not built** in the readiness model; the intended answer is that it falls, and that a fall on main is a finding |
| 3 | answered | What starts it, and can it start itself: it runs on every pull request, in the health run and by hand, and starts nothing. Fact 4 and the consumer rule both refuse Daedalus as its own consumer |
| 4 | answered | An input is missing: a missing fact always gives a lower rung, because the rung is the last gate passed. No `interface.json` means `unasked`, no release `canaried`, no use record `released`, and the register names the missing fact |
| 5 | answered | A person answers late or never: the signature never comes and the capability sits at `released`. Nothing blocks and nothing times out. The card that puts the unsigned first finding in front of its owner is **not built** |
| 6 | answered | The same event arrives twice: a use record is keyed by the check-run id, and `rung` and `unused` are pure functions of a set, so a repeat changes nothing |
| 7 | answered | An answer is wrong: `NeverFlagsUsed` and `TestsRankLower` are the invariants, each with a bug config and a known-bad corpus case, and the health run catches a rule that stopped firing |
| 8 | answered | What bounds its cost and time: git's file list, each consumer's `interface.json`, the corpus coverage and the tags, no other file contents, no model, and one paged check-run call per capability, which is the cost |
| 9 | answered | What leaves the box: the health run's issue, and a retirement's deletion through a five-step entry a person agreed. Neither is the rule's own write |
| 10 | answered | Two of it run at once: it is a pure function of one tree at one commit, so two heads get two answers and the merge re-derives. The only written state is a shrink-only list, and the only write to it lowers it |
| 11 | answered | It is retired part way: retirement is guarded by the flag and `NoDanglingUse` is the invariant, with unguarded.cfg the path when the guard is off. Carrying it out is a five-step delete, acceptance test the deletions check |
| 12 | answered | Who may act on it: nobody sends an event, because every state is derived. A person decides three things, each recorded as a message id, as the Authority face names |

## Open work

Five builds, each a skeleton with frozen tests a check can decide. None is built, and each line is owned by `F-master` in [the not-built ledger](../../../debt/not-built/) until its build is planned.

1. **The kit fix and the 0.3.0 release.** The 0.2.0 canary loads two moved scripts from the tree under test, reads its own corpus baseline, and reads `tools/repos/effect` as orphans, so the pin cannot move to it. Acceptance: a canary run from the tag judges this tree with this tree's lists. Not built, roadmap item `daedalus-release-migrations`.
2. **The pin upgrade past 0.1.0.** Its own pull request, moving `company/daedalus.json` to the fixed release and admitting each new failure to the shrink-only lists in the same change. Acceptance: `kitRun` answers `from: "release"` for the placement, deletions and canary checks. Not built, roadmap item `daedalus-ci-pin`.
3. **The capability kind and the two pure rules.** `rung`, `counts` and `unused` over `CapabilityFacts`. Acceptance: a test that breaks each rule on a copy and replays every bug path of both models. Not built, roadmap item `daedalus-rule-registry`.
4. **The consumer rule over the resolved `uses` edges.** It inverts what the view interface check reads, flags a capability with no consumer after N releases, and opens one health-run issue per finding. Acceptance: a corpus case per finding and a seeded tree holding one unused capability. Not built, roadmap item `daedalus-rule-registry`.
5. **The use record and the readiness rule.** The record written through the router by whichever pipeline ran the capability, with `from` from `kitRun`, and the rung in the register. It comes after build 2, because until the pin moves every run reads as a branch run. Not built, roadmap item `daedalus-rule-registry`.

Two gaps have no build yet. A rung that falls when a fact falls is not built, which is row 2 above. Reading a phase's exit row off the register is not built.
