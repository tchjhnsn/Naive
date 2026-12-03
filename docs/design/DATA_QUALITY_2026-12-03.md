# Data quality by ISO/IEC 25012

Date: 2026-12-03. Decision: EE-294. One unit of the standards program Torian asked for on 2026-12-03 ("we need to build all of these"): a data quality standard, so the quality of a business's records means the same thing in Naive as in the ventures dataset and anywhere else the standard is used.

## The problem

Naive already judges records many ways: schemas validate them, provenance proves who wrote their bytes, freshness says whether they are stale, the gap reads which values evidence backs, and the cross-file checks find references that do not resolve. Each one answers its own question in its own words, and none of them adds up to a statement of how good a business's data is. Another system that judges data quality, such as a dataset of ventures, has no way to compare its numbers with Naive's.

## What it is (the four causes)

- **Material**: the records a business already holds, and the facts Naive already keeps about them (schemas, the provenance log, the blob store, the freshness profiles, the cross-file checks). Nothing new is recorded.
- **Formal**: the data quality model of ISO/IEC 25012:2008, 15 characteristics under two points of view, and measures in the form ISO/IEC 25024:2015 gives them: a ratio of the items that meet a condition to the items in scope, from 0 to 1.
- **Efficient**: `packages/naive/src/engine/data-quality.ts`, which gathers the facts with an Effect and computes every measure with pure functions, run by `naive quality` or the route `system/quality`.
- **Final**: one number per characteristic, per record type and for the business, that a person can act on and another system can compare, with every characteristic Naive cannot measure named as not built.

## The data shape

The model is data, `packages/naive/src/functions/it/data-quality.json` (record type `data-quality-model`, `packages/naive/src/records/data-quality-model.schema.json`, function it): the standard's reference id, the measures standard's reference id, and the 15 characteristics. Each characteristic is the standard's id and name, its point of view (`inherent`, `inherent-and-system-dependent` or `system-dependent`), a one-line meaning in Naive's own words (the standard's text is not copied), and a measure: either `built`, with its unit (record or field), the condition an item meets and the code it reads, or `not-built`, with why.

The report, per business:

```
{ venture, standard, measures_standard,
  measures:  [{ id, name, unit, counts }],            the built ones
  not_built: [{ id, name, point_of_view, why }],
  business:  { records, ratios: { <measure>: { a, b, x } }, with_blob, agent_confidence },
  types:     [{ type, records, ratios, holes, with_blob, agent_confidence }],
  records:   [{ file, type, fails: [<measure>], findings }] }
```

`a` items meet the condition out of `b` in scope, and `x = a / b`, or null when nothing is in scope. A business's ratio is the sum of every type's items over the sum of every type's scope, so a record type with one record weighs as one record.

## The measures

| Characteristic | Point of view | Unit | Counts | Reads |
|---|---|---|---|---|
| Accuracy | inherent | record | cites a supporting evidence item, or its bytes are those of its last provenance line and a person wrote it | `gap.ts` (`supporting`, `personBacked`, EE-267) |
| Completeness | inherent | field | a top-level field its schema declares is filled; a field no record of the type fills is a hole | the schemas, `check-records.ts` (`governing`) |
| Consistency | inherent | record | no cross-file check reports it, among the types they read | `check-derivation.ts`, `check-authorship.ts` |
| Credibility | inherent | record | the last line that set its bytes names a person; agents' confidence is reported beside it | the provenance log |
| Currentness | inherent | record | the freshness profiles judge it fresh | `freshness.ts` |
| Compliance | both | record | valid against its schema | `check-records.ts` |
| Traceability | both | record | its bytes are its last provenance line's, proven or adopted; blob-backed ones are counted beside it | `phase-proof.ts` (`proofOfFile`), the blob store |

Not built: accessibility, confidentiality, efficiency, precision, understandability, availability, portability and recoverability. The model says why for each: Naive keeps no fact a ratio could be computed from (who needs a record, a read that failed, a restore after a failure), or a gate exists without a measure (`check-private.ts` for confidentiality, the premise lint's ambiguity rate for understandability).

A record is a JSON file whose logical path a venture record type of the data model governs, the rule `check-records.ts` uses. `venture.json` is governed but no route writes it, so it is never in the provenance log and counts against accuracy and traceability. That is what the log says, so the report shows it.

```mermaid
flowchart LR
  subgraph Kept["What Naive already keeps"]
    S[schemas]
    P[provenance.jsonl]
    B[.naive/blobs]
    F[freshness profiles]
    X[cross-file checks]
  end
  M[(data-quality.json<br/>ISO/IEC 25012 model)]
  G["qualityFacts (Effect)"]
  Q["qualityReport (pure)"]
  S & P & B & F & X --> G
  G -->|RecordFacts per record| Q
  M --> Q
  Q --> T["per record type"]
  Q --> V["per business"]
  Q --> N["not built, with why"]
  C[check-data-quality.ts] -.holds.-> M
  C -.to.-> Q
```

## What is built

- The model and its schema, data-model entry, generator (`packages/naive/src/engine/generators/data-quality-model.ts`, which sets one characteristic's measure and never adds a characteristic) and the references `iso-iec-25012-2008` (adopted) and `iso-iec-25024-2015` (adapted) in the operations layer.
- `node packages/naive/src/checks/check-data-quality.ts`: the model holds the standard's 15 characteristics once each under their own point of view, its references resolve, and the measures it marks built are exactly the ones the engine computes.
- `naive quality [--json]` (`node packages/naive/src/engine/data-quality.ts <venture dir> [--json]`) and the command route `system/quality`. It reads only.
- `node packages/naive/src/engine/data-quality-test.ts`.

## What is not built

- The eight characteristics above.
- Consistency over every record type: only the derivation chain and authorship are read, because `check-ventures.ts` and the other cross-file checks run as scripts and expose no function that returns their findings.
- Accuracy per field: a record's evidence backs every field in it, as the gap reads a baseline.
- A threshold, a gate or a trend over time: the report states the numbers and nothing acts on them.
- An export of the numbers to the ventures dataset in its own format.
