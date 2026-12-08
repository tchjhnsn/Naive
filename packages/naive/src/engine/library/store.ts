// The reference library's store (EE-285): the one port the import, `naive library`, the /library endpoints and the
// MCP tools reach the index through. A store keeps one row set per company and answers the queries the data room and
// search are built from. `SqliteLibrary` in ./index-db.ts is the one implementation today, on node:sqlite with FTS5;
// a Postgres store would be one more layer of this service (not built: it needs a driver, which is a new dependency,
// and a database). Callers ask for `LibraryStore` and never name the database.

import { Context, type Effect } from "effect";
import type { IoError } from "../../core/effect/errors.ts";
import type { Citation, ObservedSource, SourceDocument } from "./source.ts";

/** How a company is written: where its filing texts sit, whether to index them, and the folder it came from. */
export interface WriteOptions { textsRoot?: string; withTexts?: boolean; source?: string }

/** One company read back in the shape the data room is built from, with the folder its texts sit under. */
export type StoredCompany = ObservedSource & { textsRoot: string };

/** One company in the list: who it is and how much the store holds for it. */
export interface CompanyRow { id: string; name: string; tickers: string; naics: string; naicsTitle: string; region: string; firstFiled: string; lastFiled: string; filings: number; documents: number; measures: number; facts: number; people: number }

/** One person in a public role, with every company and role, each citing its filing. */
export interface PersonRow { id: string; name: string; roles: { company: string; companyName: string; role: string; since: string; mentions: number; cite: Citation | null }[] }

/** One search hit: what kind of thing matched, its company, the id it is read back by, and the matched passage. */
export interface Hit { kind: string; company: string; companyName: string; ref: string; title: string; snippet: string }

/** What a search may narrow to. */
export interface SearchOptions { kind?: string; company?: string; limit?: number }

/** Where a company was imported from and whether its texts were indexed, so a rebuild imports it the same way. */
export interface SourceRow { id: string; source: string; texts: boolean }

export type LibraryStoreShape = {
  /** Replaces one company with what its source holds now, and returns the counts written. */
  readonly writeCompany: (src: ObservedSource, opts?: WriteOptions) => Effect.Effect<Record<string, number>, IoError>;
  /** One company, or null when it was never imported. */
  readonly loadCompany: (id: string) => Effect.Effect<StoredCompany | null, IoError>;
  /** Every company, by name. */
  readonly companies: () => Effect.Effect<CompanyRow[], IoError>;
  /** People in public roles across companies, or the one person with this id. */
  readonly people: (id?: string) => Effect.Effect<PersonRow[], IoError>;
  /** Full-text search over companies, people, statements, measure names and filing texts, best match first. */
  readonly search: (q: string, opts?: SearchOptions) => Effect.Effect<Hit[], IoError>;
  /** A stored filing and its text, or null when the company or the document is not in the store. */
  readonly documentText: (company: string, id: string) => Effect.Effect<{ document: SourceDocument; text: string } | null, IoError>;
  /** Where each company came from, for a rebuild. */
  readonly sources: () => Effect.Effect<SourceRow[], IoError>;
};

/** The library's store. Yield it inside an Effect: `const store = yield* LibraryStore`. */
export const LibraryStore = Context.Service<"naive/LibraryStore", LibraryStoreShape>("naive/LibraryStore");
