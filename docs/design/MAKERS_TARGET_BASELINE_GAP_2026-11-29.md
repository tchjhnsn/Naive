# Makers: target, baseline and gap

Date: 2026-11-29. A design, decided with Torian on 2026-11-29. The plan below is built. What is still not built after it is listed under "Not built after this plan". The decisions are EE-265 to EE-271 in `docs/decisions/decisions.json`.

## Goal

Naive serves makers: anyone who likes making things, whether or not they would call themselves a founder. "Founder" stays as the standard term for a person who starts a business, and "maker" is added beside it. A maker has an idea of the thing they mean to make, and the thing they make often falls short of it. Naive is the means of course correction between the two.

The smallest change that does this names three things Naive already half holds:

- The **target architecture** is the idea, written down: what the maker means the business and its products to be (TOGAF 10, Architecture Development Method, phase B to D; held to ISO/IEC/IEEE 42010:2022 as an architecture description).
- The **baseline architecture** is the thing as made, read only from cited evidence.
- **Gap analysis** compares the two, part by part (TOGAF 10, Gap Analysis technique).

The purpose half of a target comes from ISO/IEC/IEEE 29148:2018: the concept of operations and the stakeholder requirements.

## Standards it uses

| Term | Standard | How Naive holds it |
|---|---|---|
| maker | none; a plain English word, coined only as a role beside founder | ontology noun `maker` (EE-265) |
| target architecture, baseline architecture, gap | TOGAF Standard, 10th Edition (The Open Group, 2022) | ontology nouns, record type `target-architecture`, the gap engine |
| architecture description, view, viewpoint | ISO/IEC/IEEE 42010:2022 | already the Venture Anatomy Matrix's standard (EE-157) |
| concept of operations, stakeholder requirements | ISO/IEC/IEEE 29148:2018 | the target's purpose part links the telos, goals and requirements |
| architecture building block, solution building block, Architecture Repository, Enterprise Continuum | TOGAF 10 | the pattern library (EE-268) |
| business model patterns | St. Gallen Business Model Navigator (Gassmann, Frankenberger and Csik 2014) | our own catalog in our words, each entry pointing to theirs |

ISO and TOGAF texts are copyrighted and cannot be downloaded into the repository. Naive encodes each standard as its own records: nouns in `packages/naive/src/terms/ontology.json` with the standard named, references in the layers' `references.json`, and catalogs written in our own words with a pointer to the source.

## Two shapes considered

**Shape A, a target record beside the matrix.** One record per level, `target-architecture`, holds what the maker means. Each part points at a cell of the Venture Anatomy Matrix (or a row of the Product Anatomy Matrix) or at a record the target links. The baseline is never stored: it is read on demand from the matrix's cells and their evidence. The gap is computed on read.

**Shape B, target values inside each cell.** Each anatomy cell gains a `target` beside its value.

Shape B puts the maker's words into records other functions write, so two writers would share one file, which the one-writer rule forbids. It also scatters the idea over a dozen files, so no one record says what the maker had in mind. Shape A keeps one writer per fact and one place for the idea. **Shape A is chosen.**

## The design

```mermaid
flowchart LR
  idea["captured idea<br/>(founder-idea)"] -- "resolved into" --> biz["business<br/>(venture.json)"]
  conv["conversation with the maker"] --> drafts["agent drafts<br/>(decision candidates)"]
  drafts -- "maker accepts each part" --> T["target architecture<br/>business level"]
  T -- "nests" --> TP["target architecture<br/>product level<br/>(Product Anatomy Matrix rows)"]
  T -. "links, never copies" .-> links["telos, goals,<br/>requirements, bets"]
  lib["pattern library<br/>(building blocks)"] -- "adopted part" --> T
  ev["cited evidence<br/>records, repo, interviews, telemetry"] --> B["baseline architecture<br/>(read on demand)"]
  T --> G{"gap analysis<br/>per part"}
  B --> G
  G -- "part the phase gate names" --> block["blocks the phase<br/>until the maker chooses"]
  G -- "any other part" --> report["reported only"]
  block --> d1["change the thing"]
  block --> d2["change the target,<br/>with a reason"]
```

A gap on a gated part moves through four states:

```mermaid
stateDiagram-v2
  [*] --> met : baseline matches target
  [*] --> open : baseline differs or is unknown
  open --> changing_thing : maker chooses change the thing
  open --> target_changed : maker chooses change the target (reason required)
  changing_thing --> met : evidence now matches
  target_changed --> [*] : the old part is superseded
  met --> open : new evidence differs
```

### 1. The target is drafted by agents and accepted by the maker (EE-266)

The target is `<venture>/foundation/target/business.json` and `<venture>/foundation/target/products/<product>.json`, record type `target-architecture`, route `foundation/target` and `foundation/target/products/[id]`, owned by strategy. Each part has an id, the slot it fills (a sub-matrix and cell of the Venture Anatomy Matrix, a row of the Product Anatomy Matrix, or a linked record), the value the maker means, its origin (`original`, or `adopted` with a building block id), and who accepted it and when. An agent never writes a part as accepted: it proposes parts as candidates on an open decision (EE-211), and only a person's decision writes them. The router refuses an agent's write of `accepted_by`.

### 2. Targets nest, business then product (EE-266)

The business target holds the business parts. Each product has its own target, whose parts are the Product Anatomy Matrix's rows. A product target names its business target as `parent`.

### 3. The baseline comes only from cited evidence (EE-267)

The baseline is computed, never stored. A part's baseline is the slot's current value only when it cites evidence (an `evidence` item on the cell, a provenance-backed record, a repository path, an interview, a telemetry count). A slot with a value and no evidence counts as unknown. A linked record's baseline is its own status: a goal met or missed, a requirement verified, a bet supported or refuted.

### 4. Linked, not copied (EE-266)

Telos, goals, requirements and bets are parts of the target by reference. The part names the record's route and the target holds no copy of its words, so each fact keeps one writer. The Lean Canvas stays a view over the matrix (EE-157).

### 5. A gap blocks only where the phase gate looks (EE-269)

`naive target gap` lists every part as met, open (differs) or open (unknown). An open gap blocks the phase only when its slot reads a record type the current phase gate names as evidence (`packages/naive/src/phases/<phase>/phase.json`). Each blocking gap gets one open decision, `gap-<level>-<part>`, with two candidates: `change-the-thing`, which records the maker's intent to bring the baseline to the target, and `change-the-target`, which patches the part and requires a reason. Only a person decides. A decided `change-the-target` clears the block. A decided `change-the-thing` clears it once the evidence matches. Gaps on other parts are reported only. The statechart above is modelled in Lean (`packages/naive/lean/Naive/Gaps.lean`) with generated cases checked against the TypeScript.

### 6. Functions are opt-in (EE-270)

A business created with no type starts with strategy and products only. The other functions join when need-now suggests them and the maker adds them (EE-048 already holds this rule for types).

### 7. The pattern library (EE-268)

A part can itself come from an exemplar. A building block is a reusable part: TOGAF calls the abstract one an architecture building block and a business's own adopted copy a solution building block. The library is `packages/naive/library/patterns/<catalog>.json`, record type `pattern-catalog`. Each block has an id, a name, the slot it fills, a summary in our own words, what it requires, what it conflicts with, instances (companies that use it, with a source, kept as evidence and never as patterns) and a pointer to the source's own entry. The first catalog is St. Gallen's 55 business model patterns, which replaces the bare slugs in `packages/naive/src/records/vocab/business-models.json`. Agents suggest blocks for a slot. Only the maker adopts one, and the target marks the part `adopted` with the block id. `check-patterns.ts` holds every requires and conflicts to a block that exists, conflicts symmetric, and every slot to the matrix.

### 7a. Borrowed parts matched to original parts (EE-268)

A maker can focus on making and leave the business model empty, or focus on the business model. Neither blocks the other, because functions are opt-in (EE-270) and an empty part blocks only where the phase gate looks (EE-269). When a slot is empty, Naive recommends borrowed parts that fit the parts the maker made up: code short-lists the blocks whose slot is empty and whose `requires` and `conflicts` agree with the target's original parts, and the judge ranks the short list with one Choice over the blocks given the original parts, with a none option. Each recommendation is a candidate on an open decision, so the maker sees why it fits and adopts it or not. Nothing is adopted for them.

### 8. Two doors in (EE-271)

The first door is the one Naive has: a captured idea, refined until it becomes a business. The moment a captured idea becomes a business is marked: `founder-idea` gains `resolved` (the business, when and who), set by `naive capture resolve <idea> --venture <dir> --by <person>`. The second door is for a maker who has already made something: `strategy/second-door`, a workflow that asks "what did you have in mind?" first and drafts the target from the answer, then reads the baseline from what exists and shows the gap.

## Not built after this plan

- Studio visualizations of the target, the baseline and the gap.
- Tracking a maker's orientation (making, business models, or which of the 13 functions they like spending time on), drawing on the founder puzzle. Torian raised it on 2026-11-29 as an idea to flesh out later.
- Catalogs other than St. Gallen's (pricing, channel, product patterns).
- Agents that research instances for a block.
- Site and docs pages for makers. The words wait for Torian's approval, text first.

## Plan

One item per pull request, in order, each on `claude/project-thread-krnwwh` after the last merges.

1. `docs(design)`: this document and decisions EE-265 to EE-271.
2. `feat(terms)`: the nouns `maker`, `target architecture`, `baseline architecture`, `gap`, `building block`, `pattern catalog` and `concept of operations` through the term engine, and the TOGAF 10 reference.
3. `feat(library)`: the `pattern-catalog` record type, the St. Gallen catalog in our own words with pointers, `check-patterns.ts`, and `business-models.json` read from the catalog.
4. `feat(strategy)`: the `target-architecture` record type, its routes, `naive target show|propose|accept`, and the router refusing an agent's acceptance.
5. `feat(engine)`: the baseline and gap engine, `naive target gap`, gap decisions, and the Lean model with generated cases. Built.
6. `feat(phases)`: gated gaps block the phase change. Built.
7. `feat(strategy)`: idea resolution, the second-door workflow, and strategy plus products as the default start. Built.
8. `feat(engine)`: borrowed parts recommended from the original parts (section 7a). Built.
