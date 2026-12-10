# Idea generator: building an idea step by step

Date: 2026-11-30. A design, decided with Torian on 2026-11-30 as EE-278. The plan below says what is built in what order. Built since: the NAICS reference (item 1); the idea profile and its slot engine (item 5, after EE-279 made onboarding conversation-first, so a slot is empty, unconfirmed or confirmed rather than the form-first states below), the `naive idea` commands (item 6), the judge reading the closed-answer slots (part of item 7), and seeding `venture.json` industry and ambition on resolve (part of item 9). The rest is not built.

## Goal

A person who wants to start a business but has only a rough idea, or none, is walked through building one. They start with the industry and narrow it down ("farming", then "fruit farming", then "avocados"). Then they choose a place ("near Austin"), what they will sell, who will buy it, and who is on the team. They can follow the steps in order or jump to any step at any time. At each step the generator suggests options drawn from public data, and the person picks. The result is one structured idea the person owns. When they are ready, it becomes a business through the existing `naive capture resolve` step (EE-271).

In user interfaces the word is "business", never "venture".

## Principles and the choices they changed

- **Standards first (EE-014).** Each component uses a published classification: NAICS for industry, NAPCS for offerings, ISO 3166-2, Census CBSA and FIPS for places, O*NET for skills, and the St. Gallen catalog for business models. We considered GICS for industry and rejected it, because it classifies public companies and has no codes for small farms or local services.
- **Only a person decides (EE-058).** A suggestion is never a pick. Agents suggest and derive. Only the person picks.
- **No single score (EE-050).** A suggestion shows counts with their source and year, for example "Texas: 2,140 establishments under 1113 in 2022 (County Business Patterns)". It never shows "92% good idea".
- **Fail closed, and say so.** A value nobody picked and no source supports reads `unknown`, never a guess.
- **One idea, owned by the person (EE-114).** The idea text stays word for word. The structured answers sit beside it and never rewrite it.

## Domain design

### The components

There are fourteen components. Eleven are asked and three are derived.

| # | Component | Asked or derived | Standard | Example |
|---|---|---|---|---|
| 1 | Idea in your own words | asked, optional | none (verbatim text) | "regenerative avocados near Austin" |
| 2 | Industry | asked | NAICS 2022, any level from 2 to 6 digits | 11, then 111, then 1113, then 111339 |
| 3 | Practice or method | asked, optional | named certifications where they exist (USDA Organic, Regenerative Organic Certified), else a sourced plain term | regenerative |
| 4 | Offering | asked, one or more, one marked primary | NAPCS 2022 | avocados; broiler chickens; eggs |
| 5 | Place | asked | ISO 3166-1 and 3166-2, Census CBSA, FIPS county, optional radius | US, then US-TX, then CBSA 12420 |
| 6 | Customer | asked | `customer_type` of the market record (business, consumer, government, mixed) plus a segment | households; restaurants |
| 7 | Problem | asked, may be marked a guess | Naive's problem tree (EE-219) | "local avocados are scarce and expensive" |
| 8 | Business model | asked, optional | St. Gallen block ids in `vocab/business-models.json` (EE-268) | subscription; direct selling |
| 9 | Team | asked | people of the workspace, O*NET occupations, hours per week | two people, 20 hours each |
| 10 | Resources and limits | asked | plain fields: money in US dollars, assets, licences held, month income is needed by | $15,000; 5 acres |
| 11 | Ambition | asked | the `ambition-tier` framework's tiers (hobby, survival, lifestyle, managed growth, aggressive growth) | lifestyle |
| 12 | Competition and size | derived | Census County Business Patterns (establishments by NAICS and county or CBSA); USDA Census of Agriculture for NAICS 11 | 2 farms in the Austin metro |
| 13 | Rules and risk | derived | agent research, each claim cited and checked (EE-260) | Texas poultry processing exemption |
| 14 | Industry profile | derived | the cells of `industry-anatomy` (EE-157) | capital intensity: medium, estimated |

Three things that look like one "niche" are kept apart. A deeper NAICS level says what kind of production it is. A practice says how the work is done, across many codes. An offering says what is sold. "Regenerative chicken and mixed crops near Austin" is NAICS 1123 (or a mixed farm), practice regenerative, offerings broilers, eggs and vegetables, and place CBSA 12420. Following the Census rule, the primary offering by expected revenue sets the industry code.

### How the components map to Naive

```mermaid
flowchart LR
  subgraph Idea["people/&lt;person&gt;/ideas/&lt;id&gt;"]
    T[1 idea text]
    P[idea profile: 2 to 11 asked, 12 to 14 derived]
  end
  P -->|2, 14| IND[industries/primary.json]
  P -->|5, 6, 12| MKT[markets/primary.json]
  P -->|4, 8| PROD[products/*.json]
  P -->|7| PROB[foundation/problem.json]
  P -->|9| PEOPLE[people/people.json]
  P -->|10| CAP[Venture Anatomy: capital]
  P -->|11| GOAL[goal of kind scale]
  P -->|13| RISK[Venture Anatomy: risk]
  P -->|2| VJ[venture.json industry]
  IND & MKT & PROD & CAP & RISK --> VAM[Venture Anatomy Matrix]
```

Before the business exists, everything is on the idea. Resolving the idea seeds the business's records, listed under Implementation.

### State of each component

Each asked component is a slot with its own state. Derived components have a separate machine.

```mermaid
stateDiagram-v2
  [*] --> empty
  empty --> suggested: agent or code offers options
  empty --> picked: person picks
  suggested --> picked: person picks
  empty --> implied: person picks a child (a leaf fills its ancestors)
  suggested --> implied: person picks a child
  implied --> picked: person confirms or changes it
  picked --> picked: person changes it
  picked --> empty: person clears it
```

- Only a person moves a slot to `picked`.
- `implied` never overwrites `picked`. Picking avocados (111339) fills 1113, 111 and 11 as implied. If the person had already picked 112 (animal production), the conflict is shown and the person chooses. Nothing is overwritten silently.
- A place works the same way. Picking CBSA 12420 implies US-TX and US.

```mermaid
stateDiagram-v2
  [*] --> unknown
  unknown --> estimated: agent derives it with a cited source
  estimated --> stale: an asked slot it depends on changes, or its source year is superseded
  stale --> estimated: derived again
  estimated --> known: a person confirms it with evidence
```

A derived value carries its source and year, and becomes stale when industry, place or offering changes.

### The idea as a whole

```mermaid
stateDiagram-v2
  [*] --> open
  open --> ready: minimum set picked (industry, place, offering or problem)
  ready --> open: a required slot cleared
  ready --> resolved: person runs naive capture resolve
  open --> shelved: person shelves it
  shelved --> open
  resolved --> [*]
```

`open`, `shelved` and resolved (`in-venture`) are the idea's existing statuses. `ready` is computed and never stored.

### Suggestions

At each step the generator suggests options. Every suggestion names where it came from.

- **Industry.** The children of the current code, ordered by establishment count in the chosen place (County Business Patterns), or national when no place is picked yet. From free text, an agent proposes candidate codes, and code checks each one against the NAICS list before it is shown.
- **Offering.** The NAPCS items an agent proposes for the chosen industry, each checked against the NAPCS list. We do not assume a NAPCS-to-NAICS mapping exists. Where none is found, the person is told.
- **Place.** The states, metros and counties with the most or fewest establishments under the chosen code, so the person sees where it is crowded and where it is open.
- **Practice and business model.** Matched from the catalogs by the judge (EE-252), with a "none fits" option.
- **Competition and size.** Counts, never a verdict.

With no network, no judge, or no consent, the generator still works from the reference lists alone, and says what it could not suggest.

## System design

- **Reference data in the repository**, each imported by a script that writes the same bytes on a rerun, like `scripts/import-pcf.ts` and `scripts/import-onet.ts`:
  - NAICS 2022 codes and titles (US Census Bureau, public domain).
  - NAPCS 2022 codes and titles (US Census Bureau, public domain).
  - Places: US states as ISO 3166-2 codes, CBSA and county delineations (OMB and Census, public domain). Other countries are not covered at first.
  - A practices vocabulary (`vocab/practices.json`): each term with its certifying body or source, and coined only when no standard name exists.
- **Live data through a connector**, never fetched in the idea's own code path: County Business Patterns and USDA Quick Stats through a `public-data` hook, cached with the source year. In hosted mode the host registers the hook (as for `judge`). Without it, the counts are holes.
- **The idea profile record.** A new record type, `idea-profile`, at `people/<person>/ideas/<id>.profile.json` beside the idea. Each slot holds its value, state, who set it and when, and for derived slots the source and year. It is written through `writeRecordEffect` with the workspace as its folder, with a provenance line, as `naive capture resolve` does, because the router serves no workspace-level record.
- **The engine.** It has pure functions, each with a test: `fillAncestors(code)`, `slotTransition(state, event)`, `readiness(profile)`, `suggestionsFor(slot, profile, refs, counts)`. File reads and writes are Effect programs over `VentureFs` (EE-125).
- **Interfaces.** The CLI comes first: `naive idea new`, `naive idea show <id>`, `naive idea set <id> <slot> <value> --by <person>`, `naive idea suggest <id> <slot>`, `naive idea clear <id> <slot>`. The MCP server and HTTP API expose the same commands, so any app (Mentura, or a merged product) renders the steps. The screens are not designed here. Their text is drafted as records first, per the text-first rule.
- **Resolve.** `naive capture resolve` reads the profile when there is one, and seeds the new business with every picked slot as described below.

## Implementation plan

Each item is one pull request with its tests.

1. **NAICS reference.** Import script, `naics.json`, and `check-naics.ts` for hierarchy, levels and titles.
2. **NAPCS reference.** The same pattern.
3. **Places reference.** US states, CBSAs and counties, with `check-places.ts`.
4. **Practices vocabulary**, checked against its sources.
5. **`idea-profile` schema and the pure engine.** Slot statechart, ancestor fill, readiness, and a Lean model in `packages/naive/lean/Naive/IdeaSlots.lean` proving that only a person picks and that implied never overwrites picked, with generated cases checked by `lake build`.
6. **CLI commands** over the engine, with provenance.
7. **Suggestions from reference data only** (no network): hierarchy children, catalog matches through the judge.
8. **The `public-data` hook** with a County Business Patterns connector and a stand-in for tests. Counts are added to suggestions and derived slots.
9. **Resolve seeding.** `venture.json` `industry`, `industries/primary.json` `naics`, `markets/primary.json` (customer type and counts as estimated cells), a product card per offering, `foundation/problem.json` marked as a hypothesis, team members, the scale goal, and one target-architecture part per picked slot (EE-266).
10. **MCP and API routes** for the same commands.

Rules and risk (component 13) and the USDA connector follow once item 8 has proven the hook.

## Not built after this plan

- Places outside the United States.
- A NAPCS-to-NAICS mapping, unless a published one is found.
- A machine-readable source of licensing rules by state and industry. Rules come from agent research with citations.
- The screens themselves.

## Decided with Torian

The three questions this design left open were settled on 2026-11-30 (EE-278), each as proposed:

1. **Ready to start.** "Start this business" appears once an industry at any level, a place at country level or finer, and either one offering or a problem are picked. Everything else can be filled in later.
2. **Picks on resolve.** Each slot the person picked becomes an accepted target-architecture part, because they already chose it. Derived values stay estimates until someone confirms them with evidence.
3. **Rules and risk in the first version.** Agent research with checked citations (EE-260), shown as estimates.
