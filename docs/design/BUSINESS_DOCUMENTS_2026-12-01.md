# Business documents from records

Date: 2026-12-01. Decision: EE-282. Asked by Torian after seeing the Steadfast Coaching example in Obsidian: "what good are the records if they aren't the documents? That was the whole point of the records, that they are the building blocks of the documents."

## The problem

A business folder holds records, and the person running the business prepares documents: a business plan, a marketing plan, a budget, an org chart. Naive's document catalog (EE-218, `packages/naive/src/functions/documents.json`) renders a document from records, but its fifteen kinds are mostly product and engineering documents, a section can only quote a string or a list of strings, and a document is read-only: nothing a person writes in it reaches a record. `naive obsidian` ignores the catalog and writes only the records, so the folder reads as a database.

## The decision

1. **A document is the surface a person works on, and records are what it is made of.** Every passage in a document is a field of a record. An edit to a document is a write to the record behind the passage, through the router, so it meets the gate, the one-writer rule and provenance like any other write: a person's edit lands live, an agent's is held as the gate says.
2. **A section is one of three kinds.** A *bound* section reads a record field (`from`, `field`). A *written* section is prose a person writes that no other record type holds (`write`, the sentence saying what to write). A *hole* names a fact the business needs that no record type holds yet (`hole`, EE-230). A written section and a filled hole are kept in the document's own record, record type `document-passages` at `documents/<kind>.md`, kept as Markdown, so a rebuild never loses them and an edit in chat or in the file lands in one place.
3. **A section shows its records as text, a list or a table.** `as: "table"` with `columns` (each a title and a dotted field) makes one row per record the section's `from` matches, or one row per item of the array at `items` inside each record. A section may read any number of records.
4. **The catalog carries the standard documents of a business**, one or more for each function, laid out after a recognised standard where one exists (the US Small Business Administration's business plan for the business plan).
5. **The Obsidian mirror leads with documents.** Each function folder opens with its documents; the records sit one level down in `Records/`. A document whose records are missing still appears, with each missing record named, so the folder doubles as the list of what to prepare next.
6. **Edits come back.** `naive obsidian <venture> --read --from <folder>` compares each document section in the vault with what the records render, and writes every change through the router as the person: a bound text or list field to its record, a table cell to the record its row names, a written section or a hole to `documents/<kind>.md`. A record note itself stays derived and read-only.

```mermaid
flowchart LR
  subgraph Records["Records (source of truth)"]
    R1[venture.json]
    R2[foundation/problem.json]
    R3[service-delivery/offers/*.json]
    R4[finance/budget/*.json]
    P["documents/business-plan.md<br/>document-passages"]
  end
  C["documents.json<br/>kind: sections bound, written, hole"]
  Render["renderDocument<br/>text, list, table, markers"]
  Doc["Business plan.md<br/>in the vault"]
  Read["naive obsidian --read<br/>diff per section"]
  Router["router call as person<br/>gate, provenance"]
  C --> Render
  R1 & R2 & R3 & R4 & P --> Render
  Render --> Doc
  Doc -- "person edits" --> Read
  Read --> Router
  Router --> R2 & R3 & R4 & P
```

## Prose in Markdown, facts in JSON

Decided by Torian on 2026-12-01: what a person or agent writes as prose is kept as Markdown, and facts stay JSON records that the document shows as text, lists and tables. The passages file reads as the document's own prose: a title, then each written section under its heading in catalog order, with the section id in an HTML comment a reader never sees. Torian added that agents will write most documents and the person mostly reads and edits after, so the measure is how a document reads:

- The reading copy opens with a title block: the business, the date and the status.
- Headings are plain business headings, never field names or record types.
- Each citation is a footnote, so the body reads without paths and every claim can still be checked.
- A missing fact says what is missing in plain words, and one Still to prepare list at the end names every section that waits.

## Section markers

The Obsidian copy of a document wraps each section in HTML comments, which Obsidian hides in reading view, so the read-back knows what each passage is bound to:

```
<!-- naive:section problem -->
## The problem
I stopped training after the kids...
<!-- naive:end -->
```

A table section carries the record path of each row in order (`<!-- naive:rows customers/c-001.json,customers/c-002.json -->`), with `#items/<n>` for a row from an array inside a record.

## Reading edits back

`naive obsidian <venture dir> --read --from <mirror> [--dry-run]` reads every document note in the mirror. Each marked section is compared with the same section rendered from the records now, links and footnote marks aside, so a section nobody touched is left alone. A section that differs becomes a field write: a bound sentence to its field, a table cell to its record's field read against the old value, and a written section or a filled hole to the document's passages. The writes go through the router as the person, one per record, so the gate and provenance apply. Every note is compared with the records as they stood before any write: a note nobody edited never writes its old words over another note's edit, and two notes that change one field to different words are both refused.

```mermaid
flowchart LR
  N[Document note in Obsidian] --> S[Marked sections]
  R[Records now] --> F[Same sections rendered]
  S --> C{Differs?}
  F --> C
  C -- no --> X[Left alone]
  C -- bound --> W[Field write as the person]
  C -- written --> P[documents/kind.md]
  W --> G[Router: gate and provenance]
  P --> G
```

## What is not built

Editing a table row into existence or out of it, reordering, and editing a section that reads several records as text are refused with a reason; the person edits the record note's source record instead. Formats other than Markdown keep the harness adapter's skills (EE-218).
