# library

Up: [engine](../README.md)

## What this is

The reference library (EE-285): observed companies built from public filings, imported once into one folder and queried there, so a data room is a view over an index and never a folder generated per company. A business arrives as a dataset folder (a full-records business folder from the ventures dataset today), its organization lands as a party record, and its filings, XBRL measures, coded facts and people in public roles land as rows of the library's store: one SQLite file today, `library.sqlite`, with FTS5 full-text search over company names, people, quoted statements, measure names and the text of annual reports, quarterly reports, current reports, press releases, prospectuses and proxies. The data room organizes what the index holds by Naive's 13 functions, each document labelled Register, Ledger, Guide, Assessment or Source, every value citing the filing it came from and every missing document shown as a gap. The library folder is the caller's `--to` and is never inside this repository.

## Where things are

| Path | Holds |
|---|---|
| [`source.ts`](./source.ts) | `readSource(dir)`, an Effect over `VentureFs` that reads a business folder (manifest, SEC submissions, documents, filings, measures, and facts, external relationships and people when the dataset has written them) into one shape, whichever column names the dataset version used; `parseCsv` (RFC 4180). |
| [`store.ts`](./store.ts) | The port: `LibraryStore`, an Effect service with `writeCompany`, `loadCompany`, `companies`, `people`, `search`, `documentText` and `sources`, each failing with `IoError`. The import, the CLI, the `/library` endpoints and the MCP tools reach the index only through it. |
| [`import.ts`](./import.ts) | `importBusiness(to, dir, { texts })`, an Effect: writes the organization and each person as `parties/<id>.json` through `writeRecordEffect`, then replaces that company in whichever `LibraryStore` is provided. |
| [`index-db.ts`](./index-db.ts) | `SqliteLibrary(dir, { readOnly })`, the one implementation of the port, on `node:sqlite`: a layer that opens `library.sqlite` when a program starts and closes it when the program ends, and fails `NotFound` when read from a folder with no index. Every query is a fixed statement with bound parameters, and a search's words are quoted terms, stemmed like the index, the last one also a prefix. |
| [`data-room.json`](./data-room.json) | The data room's catalog: the five kinds, the 13 functions and each document with its function, kind, builder and gap text. |
| [`data-room.ts`](./data-room.ts) | `dataRoom(src)` (overview, functions, gaps) and `renderDocument(src, id)`. Statements take each fiscal year filed in XBRL, else the quarters a newly listed company has filed so far, and say which. |
| [`cli.ts`](./cli.ts) | `naive library import`, `index`, `companies`, `search`, `room`, `doc` and `people`, each one Effect program run on the SQLite store. |
| [`library-test.ts`](../../interfaces/tests/library-test.ts) | The test, on a small business folder it writes; it sits with the interface tests because it also calls the `/library` endpoints. |

## Run and test

- `naive library import <business dir>... --to <library dir> [--texts]` imports businesses; `--texts` also indexes the text of their filings. Re-importing a business replaces it and nothing else.
- `naive library index --to <library dir>` rebuilds `library.sqlite` from the folder each company was imported from.
- `naive library search "<words>" [--kind company|person|fact|measure|document] [--company <id>]`, `naive library room <id>`, `naive library doc <id> <document>`, `naive library companies` and `naive library people [<id>]` query it, with `--json` for the answer as JSON. The folder is `--to`, else `NAIVE_LIBRARY_DIR`.
- `node packages/naive/src/interfaces/tests/library-test.ts` tests the parser, the import, search, the data room and the `/library` endpoints.

## How it connects

- Called by: `naive library` in [`interfaces/cli/naive.ts`](../../interfaces/cli/naive.ts), the `/library` endpoints in [`interfaces/api/library.ts`](../../interfaces/api/library.ts) and the MCP tools `mentura_library_search`, `mentura_library_facts` and `mentura_library_person` in [`interfaces/mcp/server.ts`](../../interfaces/mcp/server.ts).
- Calls: `writeRecordEffect` in [`store/record-write.ts`](../../store/record-write.ts) and the business clock in [`platform/clock.ts`](../../platform/clock.ts).
- Records: `parties/<id>.json` (route `parties/[id]`) in the library folder.

## Not built

- No venture record is written per company, and that is by design: `venture.json` needs a phase and, past discovery, a core promise, a full-records folder codes neither, and the import does not invent them.
- Reading a record pack (the dataset's T006 packs, which carry a `venture.json` and the strategy records with their provenance): the pack's format is defined in the dataset's repository and not here, so only full-records folders are read.
- Screens over the library: they belong to an app over the `/library` endpoints (Mentura, now part of Reflect), and this repository builds none.
- A Postgres store, such as one on Neon: it would be one more layer of `LibraryStore`, and it needs a database driver, which is a new dependency, and a database.
