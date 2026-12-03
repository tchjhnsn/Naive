# The reference library as an app: companies and key people, one index, queryable

Design only; nothing here is built. Written 2026-12-03 for Torian, who decided on 2026-12-03:

- One app that the companies plug into, not a data room generated per company.
- An index of every company and every key person.
- The data is queryable.
- Build it in Naive. The query index is SQLite on the machine for now; Postgres on Neon comes later, when the app is hosted and Torian opens the account.
- First companies: NVIDIA, SpaceX and Anthropic. Willamette and Debellation stay as the depth examples.

It builds on `docs/design/OBSERVED_VENTURES_2026-11-26.md`. That design names the watched companies the **reference library**, keeps them in Dogfood's private `library/` with Git as the source of truth, and treats Neon as a derived copy. This design keeps all of that and adds the app.

## 1. What already exists

| Need | What exists | Where |
|---|---|---|
| The data | Every public filing, its text, XBRL figures and codebook labels per company | Dogfood `library/datasets/ventures/full-records/businesses/<id>/` (T005) |
| A contract for handing it to Naive | Record packs: records valid against Naive's element homes, with provenance and unknowns | Dogfood `docs/design/NAIVE_RECORDS_CONTRACT_2026-12-02.md`; exporter T006 |
| One register of organizations and people | `party` record, names only, `member_of` for people | `packages/naive/src/records/party.schema.json` |
| A GitHub-style app with two rails and a sidebar per tab | `/workspace`, with data tables and saved views | `site/app/workspace/`, `site/components/workspace/` |
| A local API with row and schema endpoints | `naive openapi`, `GET /openapi.json` | `packages/naive/src/interfaces/api/` |
| The layout | The Willamette folder: 13 functions on rail 1, kinds on rail 2, documents in the sidebar, filings with marked passages, gaps | the published Willamette folder (prototype) |

What's missing: an importer from record packs, an index to query, people as data, and a company view in the app.

## 2. The data path

```
Dogfood full-records/<id>/  ->  T006 record pack  ->  naive library import  ->  Dogfood library/<id>/ (observed venture, Git)
                                                                               ->  naive library index  ->  library.sqlite (derived)
                                                                                                              -> API, MCP, /workspace/library
```

1. **Record pack (Dogfood).** T006 already writes the facts, measures, events, provenance and unknowns. Two additions to the contract:
   - `kind` on every document and fact: `guide`, `assessment`, `register`, `ledger` or `source`. A fixed table in the contract derives it from the element and the tense, for example E2 mission → guide, E24 threats → assessment, E1 profile → register, a measure or an achieved event → ledger, a filing → source. No model call.
   - `roles`: person, organization, title, from, to, and the source document for each public role (section 4).
2. **Import (Naive).** `naive library import <pack>` writes the pack as an observed venture in the reference library (mode `observed`, owner null), through the router, every field citing its fact id. Re-importing a newer pack amends the records and leaves the history intact.
3. **Index (Naive).** `naive library index` rebuilds `library.sqlite` from the reference library. The index is derived: it is never edited, it is gitignored, and deleting it loses nothing.

## 3. The index

SQLite with FTS5 full-text search: free, a single file, and enough for a handful of companies.

| Table | One row per |
|---|---|
| `companies` | company: id, name, CIK, NAICS, status, filings span |
| `people` | person: id, name |
| `roles` | public role: person, company, title, from, to, source |
| `documents` | stored document: company, form, filed, period, kind, URL, SHA-256 |
| `facts` | fact: company, function, element, kind, tense, value, quote, document, date held, review status |
| `measures` | figure: company, concept, period, value, unit, source |
| `events` | event: company, kind, date, description, source |
| `unknowns` | gap: company, function, element, reason code |
| `fts` | searchable text of facts, quotes and document passages |

The Postgres version on Neon later takes the same tables, so the API doesn't change when it moves.

## 4. Key people

- **Who counts.** Officers and directors named in a 10-K (Part III) or proxy statement (DEF 14A); insiders reporting on Forms 3, 4 and 5; founders and related persons named in Form C and Form D. All are public EDGAR filings.
- **Rules (A3 of the observed-ventures design).** Public-role facts only, each one sourced, reviewed every 12 months, no LinkedIn scraping. The party record stays names only: no email, phone or address.
- **One person, one record.** The same person across companies (a director on two boards) is one party with two roles. People are matched on name plus company plus role dates. An uncertain match stays as two records with a `possibly_same` note for a person to settle; nothing is merged on a guess.

## 5. Queries

- **REST**, generated into the existing OpenAPI document:
  - `GET /library/search?q=` for full-text search, with filters for company, function, kind and years;
  - `GET /library/companies` and `GET /library/companies/{id}`;
  - `GET /library/companies/{id}/facts?function=&kind=&element=&from=&to=`;
  - `GET /library/companies/{id}/measures?concept=`, `/events` and `/unknowns`;
  - `GET /library/people` and `GET /library/people/{id}` (roles across companies).
- **MCP** (Naive's main interface): `library.search`, `library.facts` and `library.person`, the same queries as tools, so any agent can ask the library.
- **Saved views** over the index, the existing view-definition mechanism: for example "every company's stated threats since 2020" or "directors who sit on two boards".
- Every answer carries its source: the document and the quoted passage, or the reason a value is unknown.

## 6. The app

New routes under `/workspace/library`, built with the workspace's components:

- `/workspace/library`: the index, with Companies (name, industry, filings span, coverage per function), People (name, roles, companies) and one search box over both.
- `/workspace/library/<company>/<function>`: the Willamette layout. Rail 1 is the 13 functions plus Source documents, rail 2 the kinds in that function, the sidebar its documents with coverage and "Not in the filings". A function with nothing in it shows as a gap, not hidden.
- `/workspace/library/<company>/<function>/<doc>`: the document. Statements carry source chips; a filing opens in full with every codebook passage marked and tagged.
- `/workspace/library/people/<id>`: a person's roles across companies, each with its source.

Accessibility carries over from the prototype: labelled navigation for each rail and the sidebar, kind toggles as pressed buttons, focus moved to the page on navigation and announced, a skip link.

## 7. Build plan

| PR | Repo | What | Proof |
|---|---|---|---|
| L1 | Dogfood | Contract: `kind` table and `roles` in record packs; T006 emits them | `check_export.py` passes on Willamette and NVIDIA packs |
| L2 | Dogfood | People extraction: officers and directors from 10-K and DEF 14A, reporting owners from Forms 3, 4 and 5, related persons from Form C and D | Check against EDGAR's own reporting-owner data for NVIDIA |
| L3 | Naive | `naive library import` writes a pack as an observed venture through the router | Round trip: import Willamette, export it again, compare |
| L4 | Naive | `naive library index` builds `library.sqlite` with FTS5 | Row counts match the reference library; rebuild gives the same file |
| L5 | Naive | REST routes in OpenAPI, plus the three MCP tools | Route tests; `naive openapi` lists them |
| L6 | Naive | `/workspace/library`: index, company view, document reader, person page | Playwright at desktop and phone widths; keyboard pass |

L1 and L2 go to Cursor under T005 and T006. L3 to L6 go to pstack workers in Naive. Willamette is the first import, because its records are already reviewed, then NVIDIA once it clears T005 review.

## 8. Decided, deferred, open

- Decided (Torian, 2026-12-03): one app; build in Naive; SQLite now; three companies first.
- Deferred: Neon (needs an account; Torian decides when hosting starts). Refresh as new filings arrive (the observed-ventures design's feature 7 covers it).
- Open, my recommendation in brackets: whether Debellation and Willamette appear in the same index as the large companies [yes, so the depth examples and the large companies are queried the same way].
