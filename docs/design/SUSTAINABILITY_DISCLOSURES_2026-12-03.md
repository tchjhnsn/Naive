# Sustainability disclosures

Date: 2026-12-03. Decision: EE-297. Status: the catalog, the disclosure record type, the check and one example are built; the rest is listed under Not built.

Torian asked on 2026-12-03 for the standards Naive lacks to be built, sustainability reporting among them. The goal of this unit: a business that must report on sustainability points its records at the standard disclosures, so an answer says which requirement it meets and which records it is drawn from.

## What it is

Read by Aristotle's four causes.

- **Material.** Ids and titles from four published frameworks (IFRS S1, IFRS S2, the GRI Standards and the GHG Protocol), Naive's own one-line summaries, and the business's own records: spend, suppliers, processes.
- **Formal.** A catalog of entries in a tree (framework, standard or core content area, disclosure or scope category), and a disclosure record that names one entry, one period, a measure or a narrative, and the records it cites.
- **Efficient.** The capabilities agent drafts a disclosure in the 13.10.2 workflow from records the business keeps; an agent's write is held for a person, because a published figure is a public commitment (class `public-commitment`).
- **Final.** The founder can answer a customer questionnaire, an investor or a regulator with figures that point at the exact requirement and at the records behind them, and anyone can check both.

## The data shape

The catalog, `packages/naive/src/functions/capabilities/sustainability-disclosures.json`, record type `sustainability-catalog`:

```json
{
  "version": "2026-12-03",
  "frameworks": [{ "id": "gri", "title": "GRI Standards", "issuer": "...", "edition": "2021 ...", "source": "gri-2021-standards" }],
  "entries": [
    { "id": "gri-305", "framework": "gri", "code": "GRI 305", "title": "Emissions 2016", "summary": "..." },
    { "id": "gri-305-1", "framework": "gri", "code": "305-1", "title": "Direct (Scope 1) GHG emissions", "summary": "...", "parent": "gri-305" }
  ]
}
```

It holds 116 entries: IFRS S1 (5: the standard and its four core content areas), IFRS S2 (13: the four areas, paragraph 29(a) to 29(g) and the targets), GRI (80: GRI 1, GRI 2 with 2-1 to 2-30, GRI 3 with 3-1 to 3-3, the 32 topic standards from 201 to 418, and the disclosures of 302 and 305) and the GHG Protocol (18: scopes 1, 2 and 3 and the 15 scope 3 categories).

A disclosure, `capabilities/sustainability/<id>.json`, record type `sustainability-disclosure`:

```json
{
  "id": "ghg-scope-2-2026",
  "disclosure": "ghg-scope-2",
  "period": { "start": "2026-01-01", "end": "2026-12-31" },
  "measure": { "value": 0, "unit": "t{CO2e}" },
  "narrative": "...",
  "method": "...",
  "cites": ["finance/spend/website-host", "finance/spend/video-calls"]
}
```

The unit is a case-sensitive UCUM code, as `evidence.schema.json` already uses for a measured value; an annotation in braces names what is counted, so tonnes of CO2 equivalent are `t{CO2e}`. A record needs a measure or a narrative, and at least one cite, because a figure no record backs is not reported (the manage-sustainability skill's rule).

```mermaid
flowchart LR
  ref["references.json<br/>issb-2023-ifrs-s1, issb-2023-ifrs-s2,<br/>gri-2021-standards, ghg-protocol-*"]
  fw["catalog frameworks"]
  en["catalog entries<br/>(tree by parent)"]
  d["sustainability-disclosure<br/>capabilities/sustainability/&lt;id&gt;.json"]
  recs["the business's records<br/>finance/spend, supply-chain/suppliers, ..."]
  chk["check-sustainability.ts"]
  ref -->|source| fw
  fw -->|framework| en
  d -->|disclosure| en
  d -->|cites| recs
  chk -. checks .-> fw
  chk -. checks .-> en
  chk -. checks .-> d
```

## Which function owns it

Capabilities. APQC's Process Classification Framework 8.0 files sustainability under 13.0 Develop and Manage Business Capabilities: 13.10 Manage sustainability, with 13.10.1.1.1 Define sustainability disclosure requirements and 13.10.2.3 Perform sustainability reporting. The capabilities module already runs both 13.10 processes (`workflows/13-10-1-develop-sustainability-capability.json`, `workflows/13-10-2-manage-sustainability-capability.json`) with the `manage-sustainability` skill, which already names the GHG Protocol, GRI and IFRS S1 and S2. Risk and compliance (11.0) has regulatory compliance but no sustainability element, and external relationships (12.0) has investor and public relations but no reporting of sustainability; a regulation that requires a disclosure is still risk and compliance's obligation record, which the disclosure can cite.

## The check

`node packages/naive/src/checks/check-sustainability.ts [<workspace or venture dir>] [--json]`. With no folder it checks the catalog: the schema, a reference source for each framework, ids listed once, each entry's framework present and its parent an earlier entry of the same framework. With a folder it also checks every venture's disclosures: the schema, the id the file's name, the entry present, the period in order and every cite a record the business holds (a route or a path, resolved as the citation check resolves one, `fileOf` in `packages/naive/src/engine/citations.ts`). The rules are pure (`catalogErrors`, `disclosureErrors`), and `check-sustainability-test.ts` breaks each.

## Licences

Naive stores ids, numbers, titles and its own summaries, and never a standard's text.

- IFRS S1 and IFRS S2 are copyright of the IFRS Foundation, which restricts reproduction. Paragraph locators and short titles name the requirement; the reader reads the standard on the IFRS Foundation's site.
- The GRI Standards are free to download and use for reporting, and copyright of GRI. Disclosure numbers and titles are what every GRI content index already prints.
- The GHG Protocol standards are free to download and copyright of WRI and WBCSD. The three scopes and the 15 scope 3 categories are named by number and title.

The paragraph ranges for the core content areas were read from the standards' structure; paragraph 29 of IFRS S2 was confirmed against the ISSB's published guidance on 2026-12-03, and the rest should be confirmed against the text before a business relies on them.

## Not built

- Assurance of a disclosure, calculating emissions (scope 2 location and market methods, scope 3 estimation from spend), and filing a report anywhere.
- The disclosures of the GRI topic standards other than 302 and 305, the GRI sector standards, GRI 101 Biodiversity 2024 and GRI 102 and 103, the ISSB's industry-based guidance (SASB) and the ISSB's 2025 amendments to IFRS S2, the EU ESRS.
- A UCUM parser: the unit is held to the schema's string, as `evidence.schema.json` holds its unit.
- A document kind that renders a GRI content index or an IFRS S2 report from the disclosures.
