# The reference library as an app: companies and key people, one index, queryable

Design only; nothing here is built. Written 2026-12-03 for Torian, who decided on 2026-12-03:

- One app that the companies plug into, not a data room generated per company.
- An index of every company and every key person.
- The data is queryable.
- Build the import, index and queries in Naive. The screens are built in Mentura3's `web/` (Torian, 2026-12-03, so they don't wait on Naive's website work); Mentura3 is to be private. The query index is SQLite on the machine for now; Postgres on Neon comes later, when the app is hosted and Torian opens the account.
- First companies: NVIDIA, SpaceX and Anthropic. Willamette and Debellation stay as the depth examples.

It builds on `docs/design/OBSERVED_VENTURES_2026-11-26.md`. That design names the watched companies the **reference library**, keeps them in Dogfood's private `library/` with Git as the source of truth, and treats Neon as a derived copy. This design keeps all of that and adds the app.

## 1. What already exists

| Need | What exists | Where |
|---|---|---|
| The data | Every public filing, its text, XBRL figures and codebook labels per company | Dogfood `library/datasets/ventures/full-records/businesses/<id>/` (T005) |
| A contract for handing it to Naive | Record packs: strategy records valid against Naive's element homes, with provenance and unknowns, read by a private eval loader in Naive | Dogfood `docs/design/NAIVE_RECORDS_CONTRACT_2026-12-02.md`; exporter T006 (merged in Dogfood #118 and #129) |
| One register of organizations and people | `party` record, names only, `member_of` for people | `packages/naive/src/records/party.schema.json` |
| A GitHub-style app with two rails and a sidebar per tab | `/workspace`, with data tables and saved views | `site/app/workspace/`, `site/components/workspace/` |
| A local API with row and schema endpoints | `naive openapi`, `GET /openapi.json` | `packages/naive/src/interfaces/api/server.ts`, `openapi.ts` |
| Person titles as sourced claims, a reviewer role, venture edges in the library | F3 observed claim, `reference-library-reviewer`, `library/graph/edges/` | `docs/design/OBSERVED_VENTURES_2026-11-26.md` (design) |
| The layout | The Willamette folder: 13 functions on rail 1, kinds on rail 2, documents in the sidebar, filings with marked passages, gaps | the published Willamette folder (prototype) |

What's missing: documents and other functions in the packs, an importer, an index to query, a person across companies, and a company view in the app.

## 2. The data path

```
Dogfood dataset            T006 exporter          one reader in Naive (packages/naive/src/library/)
facts, documents,   ->     record pack     ->     readPack(dir)  ->  eval loader (the contract's, unchanged role)
measures, events                                                ->  naive library import  ->  $NAIVE_LIBRARY/<id>/ (observed venture, Git)
                                                                                           ->  naive library index   ->  $NAIVE_LIBRARY/.naive/library.sqlite
```

**Inputs today.** T006 reads the shared tables at the top of `library/datasets/ventures/` (`facts/strategy.csv`, `documents.csv`, `measures.csv`, `events.csv` and the forecast tables), so it covers Debellation and Willamette, and strategy only. T005 companies live in `full-records/businesses/<id>/`. Contract addition C3 below points T006 at those folders too.

**Contract additions** (Dogfood, `NAIVE_RECORDS_CONTRACT_2026-12-02.md`; one PR, L1):

- **C1, documents.** A pack gains `documents.jsonl`: one line per stored document with its id, form, filed date, period, kind of filing, SEC URL, SHA-256 and the path of its text inside the Dogfood dataset. The text itself stays in Dogfood; the index reads it from there at index time, through the same environment variable. Without C1 there is nothing for the document table, the full-text search or the reader.
- **C2, kind.** Every record and document line carries `kind`: `guide`, `assessment`, `register`, `ledger` or `source`. A fixed table in the contract derives it from the element and the fact's `plan_or_actual` field (already a dataset column; the pack adds it to `pack-provenance.jsonl`) or, for an event, its status. Examples: E2 mission → guide; E24 threats → assessment; E1 profile → register; a measure or an achieved event → ledger; a filing → source. No model call.
- **C3, T005 folders.** T006 also reads `full-records/businesses/<id>/` (its `documents.csv`, `measures.csv` and fact tables), so NVIDIA, SpaceX and Anthropic get packs. Today those folders hold documents, filings and measures but no fact tables yet, so their first packs carry documents and measures with every strategy home listed as unknown; the strategy records arrive once T005's `codebook` and `review` stages land. Finance facts and measures, external relationships and events come through where their homes exist in Naive. A function with no Naive home yet is reported as an unknown with reason `not_yet_collected`, and the app shows it as a gap.
- **C4, people as title claims.** Officers, directors, insiders and founders arrive as **proposed F3 `title` claims** in the observed-claim shape of `OBSERVED_VENTURES_2026-11-26.md` (N6, F3): person, title, source, `origin`, `observed_on` and `review_by` (`observed_on` plus 12 months), not as a new people field. Each person is a `party` of kind person in that venture.

**One reader in Naive.** The contract already gives Naive a private eval loader that reads a pack directory named at run time. This design does not add a second reader: `readPack(dir)` in `packages/naive/src/library/` is the loader the contract calls for (not on main yet; L3 builds it), and `naive library import` is a second caller of it. Paths come only from environment variables (`NAIVE_RECORD_PACKS` for packs, `NAIVE_LIBRARY` for the reference library, which is Dogfood's `library/`), never from a committed path, so `check-evals.ts` keeps refusing Dogfood paths in public exemplars. The decision record the contract already owes (an EE entry) covers both callers: the loader for evals, the import for the reference library.

**Import.** `naive library import` writes a pack into `$NAIVE_LIBRARY/<id>/` as an observed venture (mode `observed`, owner null) through the router, every field citing its fact id. Claims arrive as proposed; a person with the `reference-library-reviewer` role accepts them, as the observed-ventures design says. Re-importing a newer pack amends records and keeps their history.

**Index.** `naive library index` rebuilds `$NAIVE_LIBRARY/.naive/library.sqlite` with Node's built-in `node:sqlite` (the client Naive's durable workflows already use, `core/effect/node-sqlite.ts`), so no new dependency. The index is derived: never edited, gitignored, and deleting it loses nothing.

## 3. The index

SQLite with FTS5 full-text search: free, one file, and enough for a handful of companies.

| Table | One row per | From |
|---|---|---|
| `companies` | observed venture: id, name, CIK, NAICS, status, filings span | `venture.json`, E1 records |
| `people` | cross-company person (section 4) | `library/graph/people/` |
| `roles` | accepted title claim: person, company, title, from, to, source, `review_by` | F3 title claims, accepted only |
| `documents` | stored document: company, form, filed, period, kind, URL, SHA-256 | C1 |
| `facts` | record field: company, function, element, kind, value, quote, document, date held, review status | records and their provenance |
| `measures` | figure: company, concept, period, value, unit, source | measures |
| `events` | event: company, kind, date, description, source | events |
| `unknowns` | gap: company, function, element, reason code | `unknowns.json` |
| `fts` | searchable text of record values, quotes and document passages | the above plus C1 text |

The Postgres version on Neon later takes the same tables, so the API doesn't change when it moves.

## 4. Key people

- **Who counts.** Officers and directors named in a 10-K (Part III) or proxy statement (DEF 14A); insiders reporting on Forms 3, 4 and 5; founders and related persons named in Form C and Form D. All are public EDGAR filings.
- **Rules (A3 and F3 of the observed-ventures design).** Public-role facts only. Each title is an F3 claim with a public source, an `origin` other than `derived`, and `review_by` at 12 months, accepted by the `reference-library-reviewer`. A claim past `review_by` shows as stale and drops out of current roles until it is reviewed again. Party records stay names only.
- **One person across companies.** Party records are per venture (`check-ventures.ts`), so a director of NVIDIA and of another watched company is two party files. The cross-company person is a small record in the reference library, beside the venture edges the observed-ventures design already puts there: `library/graph/people/<id>.json`, holding the person's name and the list of `{ venture, party }` it joins. An uncertain match is written to `library/graph/people/candidates.jsonl` as `possibly_same`, and only the reviewer turns it into a person record; nothing is merged on a guess. This needs a schema (`library-person.schema.json`) and a check; both are in L3.

## 5. Queries

- **REST.** The new routes go into `interfaces/api/server.ts`'s fixed list, beside `GET /openapi.json`, and `openapi.ts` describes them in the same document:
  - `GET /library/search?q=` for full-text search, with filters for company, function, kind and years;
  - `GET /library/companies` and `GET /library/companies/{id}`;
  - `GET /library/companies/{id}/facts?function=&kind=&element=&from=&to=`;
  - `GET /library/companies/{id}/measures?concept=`, `/events` and `/unknowns`;
  - `GET /library/people` and `GET /library/people/{id}` (roles across companies).
- **MCP** (Naive's main interface), following the `mentura_*` naming: `mentura_library_search`, `mentura_library_facts` and `mentura_library_person`, the same queries as tools, so any agent can ask the library.
- **Saved views** over the index, the existing view-definition mechanism: for example "every company's stated threats since 2020" or "directors who sit on two boards".
- Every answer carries its source: the document and the quoted passage, or the reason a value is unknown.

## 6. The app

The screens live in Mentura3's `web/` (Torian, 2026-12-03), at routes under `/library`. They read the reference library at run time through Naive's library API (L5) and never commit company or people data into Mentura3; that data stays in Dogfood. They follow the workspace's two-rail layout:

- `/library`: the index, with Companies (name, industry, filings span, coverage per function), People (name, roles, companies) and one search box over both.
- `/library/<company>/<function>`: the Willamette layout. Rail 1 is the 13 functions plus Source documents, rail 2 the kinds in that function, the sidebar its documents with coverage and "Not in the filings". A function with nothing in it shows as a gap, not hidden.
- `/library/<company>/<function>/<doc>`: the document. Statements carry source chips; a filing opens in full with every codebook passage marked and tagged.
- `/library/people/<id>`: a person's roles across companies, each with its source.

Accessibility carries over from the prototype: labelled navigation for each rail and the sidebar, kind toggles as pressed buttons, focus moved to the page on navigation and announced, a skip link.

## 7. Build plan

| PR | Repo | What | Proof |
|---|---|---|---|
| L1 | Dogfood | Contract additions C1 to C4; T006 emits them and reads the T005 folders | `check_export.py` passes on Willamette's pack, and on NVIDIA's once its `review` stage has merged (before that its pack is documents and measures only) |
| L2 | Dogfood | People extraction into proposed title claims: officers and directors from 10-K and DEF 14A, reporting owners from Forms 3, 4 and 5, related persons from Form C and D | Checked against EDGAR's own reporting-owner data for NVIDIA |
| L3 | Naive | `packages/naive/src/library/`: `readPack`, the eval loader on it, `naive library import`, `library-person.schema.json` and its check, and the EE decision record | Round trip: import Willamette, export it again, compare; the eval loader still passes its tests |
| L4 | Naive | `naive library index` builds `$NAIVE_LIBRARY/.naive/library.sqlite` with FTS5 | Row counts match the reference library; rebuilding gives the same rows |
| L5 | Naive | REST routes in `server.ts` and `openapi.ts`, plus the three `mentura_library_*` MCP tools | Route tests; `naive openapi` lists them |
| L6 | Mentura3 | `web/` `/library`: index, company view, document reader, person page, reading Naive's library API at run time; no company or people data committed (Torian, 2026-12-03) | Playwright at desktop and phone widths; keyboard pass |

L1 and L2 go to Cursor under T005 and T006. L3 to L5 go to pstack workers in Naive, in order, and touch no `site/` code. L6 goes to Mentura3 once L5 serves the API, so nothing waits on Naive's website work. Willamette is the first import, because its records are already reviewed, then NVIDIA once it clears T005 review.

## 8. Decided, deferred, open

- Decided (Torian, 2026-12-03): one app; build in Naive; SQLite now; three companies first.
- Deferred: Neon (needs an account; Torian decides when hosting starts). Refresh as new filings arrive (the observed-ventures design's feature 7 covers it).
- Open, my recommendation in brackets: whether Debellation and Willamette appear in the same index as the large companies [yes, so the depth examples and the large companies are queried the same way].
