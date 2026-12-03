# Product classification

Date: 2026-12-03. Decision: EE-293. Builds on EE-278 (the NAICS reference) and EE-014 (standards first).

Torian on 2026-12-03 asked for the standards Naive lacks, one of them a classification of products and services. venture.json already says what industry a business is in, by NAICS. Nothing said what a business sells.

## What it is

- **Material cause.** The North American Product Classification System 2022 (NAPCS), published by Statistics Canada, the US Census Bureau and INEGI, in the US Census Bureau's files. It is a work of the US government and in the public domain. Naive stores codes and titles only, no definitions.
- **Formal cause.** Six levels, each a fixed number of digits: section (2), subsection (3), division (5), group (7), subgroup (9) and trilateral product (11). A code's parent is its first digits at the level above, so 51301010102 (Published applications software) has 513010101, 5130101, 51301, 513 and 51 above it. The digit lengths are read from the codes Census publishes; Census's own table of levels sits on a web page that refused the fetch.
- **Efficient cause.** `scripts/import-napcs.ts` reads Census's workbook as published and writes the reference. Nobody adds a code by hand.
- **Final cause.** A product card and a service offer say what they are in a standard's words, so a later step can compare a business's offerings with its industry, group businesses that sell the same thing, and fill the idea generator's offering slot (EE-278, plan item 2).

NAICS classifies a business by how it produces. NAPCS classifies what it sells, goods and services alike. The two are companions, made by the same three agencies.

## The data shape

The reference, `packages/naive/src/functions/napcs.json` (record type `napcs`, `packages/naive/src/records/napcs.schema.json`):

```json
{
  "version": "2022",
  "source": "census-napcs-2022-trilateral-concordance",
  "note": "...",
  "levels": [6],
  "codes": [
    {"code": "51301010102", "title": "Published applications software", "level": 6}
  ]
}
```

`levels` says which levels the file holds. A code's parent must be in the file only when the parent's level is held, so a file of the trilateral products alone is whole, and the upper levels can be added later without changing the shape.

The classification on a product card (`product.schema.json`) and a service offer (`service-offer.schema.json`), one part schema, `packages/naive/src/records/product-classification.schema.json`:

```json
"classification": { "system": "napcs", "code": "51301010102", "label": "Published applications software" }
```

It is the shape venture.json uses for its NAICS industry, `{system, code, label}`, with `napcs` the only system. The field is optional.

```mermaid
flowchart LR
  census["Census concordance workbook<br/>(trilateral products to 2022 collection codes)"] -->|scripts/import-napcs.ts| ref["functions/napcs.json<br/>levels [6], 1,072 codes"]
  ref -->|check-napcs.ts| refcheck["schema, source, unique codes,<br/>levels, parents at held levels"]
  ref --- helpers["engine/napcs.ts<br/>levelOf, parentOf, ancestorsOf, childrenOf"]
  venture["venture.json<br/>industry {system: naics}"]
  product["products/&lt;id&gt;.json<br/>classification {system: napcs}"] -->|check-napcs.ts &lt;dir&gt;| lookup["code is in the reference"]
  offer["service-delivery/offers/&lt;id&gt;.json<br/>classification {system: napcs}"] -->|check-napcs.ts &lt;dir&gt;| lookup
  lookup --> ref
```

## The source, and why only one level

Census publishes the NAPCS structure on its web pages at census.gov/naics/napcs. From this container those pages answered 403 with a challenge page, so the section to subgroup titles could not be read. Census also publishes, on www2.census.gov, a concordance of 2022 NAPCS trilateral products to the 2022 Economic Census collection codes. That workbook was fetched: its second sheet lists 1,072 trilateral products with their titles, over 3,528 rows, one per collection line, with a product repeated on each of its lines (marked PT) and seven collection lines marked NA because no trilateral product holds them. The importer keeps each product once and skips the NA rows.

So the reference holds level 6 alone. A trilateral product with no 2022 collection line would be missing from it, if one exists; the workbook cannot say. The 10-digit Economic Census collection codes are a Census collection list built on NAPCS, not NAPCS itself, and are not kept.

## Checks

`node packages/naive/src/checks/check-napcs.ts [<dir>] [--json]` fails on a schema error, a source that is not a reference id, a repeated code, a level that disagrees with the code or that `levels` does not list, and a missing parent at a held level. Given a folder, it reads every venture below it and fails each product card's and service offer's classification code the reference lacks, and warns on a label that is not the code's title. `naive check` runs it. It decides no term: it compares codes and strings, so it is a plain check under the EE-095 guard.

## Built

- The reference, its schema, generator, importer and check, with tests that break each rule on copies and prove a rerun writes the same bytes.
- The pure hierarchy helpers in `packages/naive/src/engine/napcs.ts`.
- `classification` on a product card and a service offer, with the example coaching product, its monthly offer and the relay CLI classified.

## Not built

- The section, subsection, division, group and subgroup titles.
- Reading the idea profile's offering slot into a NAPCS code.
- A NAPCS to NAICS mapping. Census publishes none that this design relies on.
- UNSPSC, the procurement classification.
- Moving the xlsx reader `scripts/import-naics.ts` and `scripts/import-napcs.ts` both carry into one shared module.
