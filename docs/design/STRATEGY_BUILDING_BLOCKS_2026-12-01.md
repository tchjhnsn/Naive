# Strategy building blocks

Date: 2026-12-01. Decision: EE-283. Builds on EE-282 (documents are the surface, records their parts).

Torian, reading the strategy records: "I don't even find a record for the business mission or business vision, the actual building blocks for the document." He asked for the essential documents of each function, the essential elements extracted from them, and the five-step algorithm run on Naive. He approved the Strategy result on 2026-12-01.

## The rule

Every element of a function's essential documents has exactly one home: one record type and the fields of it that hold the element, named in business words. Evidence (validation scores, bets, pre-registrations, interviews) sits beside the elements and cites them. It never stores them.

Each function keeps its documents and elements in `packages/naive/src/functions/<function>/elements.json` (record type `document-elements`). `node packages/naive/src/checks/check-elements.ts` fails when a home is not a record type, names a field the schema lacks, or is the home of two elements, when a document names an element the registry lacks or a kind the catalog lacks, and when no document uses an element.

```mermaid
flowchart LR
  subgraph Documents
    D1[Business plan]
    D2[Executive summary]
    D3[Business model canvas]
    D4[Strategic plan]
    D5[Annual plan and OKRs]
    D6[SWOT]
    D7[Competitive analysis]
    D8[Market analysis]
  end
  subgraph Registry["functions/strategy/elements.json"]
    E[29 elements, one home each]
  end
  subgraph Records["foundation/ records"]
    R1[venture.json]
    R2[mission]
    R3[vision]
    R4[values]
    R5[icp]
    R6[problem]
    R7[value-proposition]
    R8[market-analysis]
    R9[competitors]
    R10[business-model]
    R11[swot]
    R12[goals]
    R13[initiatives]
  end
  Evidence[Validation scores, bets, pre-registrations] -. cite .-> Records
  Documents --> Registry --> Records
```

## The eight documents

| Id | Document | Catalog kind | Elements |
|---|---|---|---|
| D1 | Business plan (SBA traditional order) | `business-plan` | E1 to E29 |
| D2 | Executive summary | `one-pager` | E1, E2, E5, E6, E8, E9, E13, E14, E28 |
| D3 | Business model canvas | none yet | E5, E8, E14 to E20 |
| D4 | Strategic plan | `strategic-plan` | E2 to E4, E21 to E25, E27 to E29 |
| D5 | Annual plan and OKRs | none yet | E26 to E29 |
| D6 | SWOT analysis | `swot` | E21 to E24 |
| D7 | Competitive analysis | `competitive-analysis` | E7, E8, E12, E13 |
| D8 | Market analysis | none yet | E5, E9 to E12 |

Out of strategy: the contingency plan moves to risk and compliance as the continuity plan, the decision memo becomes a shared kind, and the stakeholder requirements specification moves to products.

## The thirteen records

| Record | Path | Elements | Status |
|---|---|---|---|
| Business profile | `venture.json` | E1 (name, location, form), E11 (industry) | gains `location` |
| Mission | `foundation/mission.json` | E2 | new |
| Vision | `foundation/vision.json` | E3 | new, takes the telos's statement, end state and horizon |
| Values | `foundation/values.json` | E4 | new, `will_not` takes `constraints.must_not` and `core.must_not` |
| Customer profiles | `foundation/icp/<id>.json` | E5 | unchanged |
| Customer problem | `foundation/problem.json` | E6, E7 | renamed and moved out of validation later |
| Value proposition | `foundation/value-proposition.json` | E8, E13 | new, `advantage` takes `core.competence` and `core.unfair_advantage` |
| Market analysis | `foundation/market-analysis.json` | E9, E10 | new, sizes are anatomy cells with evidence |
| Competitors | `competitors/<id>.json` | E12 | unchanged |
| Business model | `foundation/business-model.json` | E14 to E20 | new, cost structure names a budget |
| SWOT | `foundation/swot.json` | E21 to E24 | new, each item cites records |
| Goals | `foundation/goals/<id>.json` | E25, E26, E29 | gains `cycle` |
| Strategic initiatives | `foundation/initiatives/<id>.json` | E27, E28 | new, milestones take the telos's exit criteria |

## The five steps

1. **Question every requirement.** The 29 elements come from the eight documents, not from the records Naive already had.
2. **Delete.** The telos, exit criteria and constraints are absorbed by vision, goals, initiatives and values. The duplicates (two `must_not` fields, two advantage fields, the industry in two places, measures on the telos and on goals) each keep one home.
3. **Simplify.** Requirement moves to products and alignment to governance. The nine validation records, bets and pre-registrations move to an evidence area and cite the elements. Idea-map and idea-graph are archived as business records, and the person-level ideas stay. Target-architecture is archived once the gap check and the phase gate read the vision and business model.
4. **Accelerate.** The registry and its check make every document section name one field, so a missing record shows as a hole at once.
5. **Automate last.** Documents regenerate on change, and a `naive upgrade` migration moves existing businesses.

## What this pull request builds, and what follows

Built here: the decision, the registry and its check, the eight record types with their schemas, generators, routes and data-model entries, `location` on venture.json and `cycle` on a goal.

Not built yet, each in its own pull request:

1. The Steadfast example records for the new types.
2. Remapping the catalog's strategy kinds onto the registry, adding the business model canvas, annual plan and market analysis kinds, and holding every section to a registry field.
3. The moves and the `naive upgrade` migration, which folds telos, exit criteria, constraints and the `core` fields into the new records.
4. The archives, after the gates read the new records.

Predicted add-backs: a short phase-gate list, and product-level target parts for software businesses.
