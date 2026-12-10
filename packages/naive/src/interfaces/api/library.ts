// The reference library's endpoints (EE-285): read-only queries over the
// store the import writes (packages/naive/src/engine/library/), reached only through the LibraryStore port. The library
// folder is NAIVE_LIBRARY_DIR; with none set, or no index in it, every endpoint answers 404 saying so, so a deployed API
// without a library serves nothing.
//
//   GET /library/companies                          every company in the index
//   GET /library/companies/<id>                     the company's data room: overview, the 13 functions, gaps
//   GET /library/companies/<id>/documents/<doc>     one document of the data room, its blocks with citations
//   GET /library/companies/<id>/texts/<document>    a stored filing's text, for a citation to open at its quote
//   GET /library/companies/<id>/measures?concept=   every reported value of one XBRL concept
//   GET /library/search?q=&kind=&company=&limit=    full-text search over companies, people, statements, measures, filings
//   GET /library/people                             people in public roles, across companies
//   GET /library/people/<id>                        one person and every role they hold

import { resolve } from "node:path";
import { Effect } from "effect";
import type { IoError } from "../../core/effect/errors.ts";
import { SqliteLibrary } from "../../engine/library/index-db.ts";
import { LibraryStore } from "../../engine/library/store.ts";
import { dataRoom, renderDocument } from "../../engine/library/data-room.ts";

const KINDS = new Set(["company", "person", "fact", "measure", "document"]);
const NO_LIBRARY = "no reference library: set NAIVE_LIBRARY_DIR to a folder `naive library import` wrote";

type Answer = [number, unknown];
const notFound = (error: string): Answer => [404, { ok: false, error }];
const ok = (result: unknown): Answer => [200, { ok: true, result }];

/** Answers a GET under /library from whichever store is provided. Path and query are already known to be the library's. */
export const answer = Effect.fnUntraced(function* (path: string, query: URLSearchParams): Effect.fn.Return<Answer, IoError, "naive/LibraryStore"> {
  const store = yield* LibraryStore;
  if (path === "/library/companies") return ok(yield* store.companies());
  if (path === "/library/people") return ok(yield* store.people());
  if (path === "/library/search") {
    const q = query.get("q") ?? "";
    const kind = query.get("kind") ?? undefined;
    if (kind && !KINDS.has(kind)) return [422, { ok: false, error: `kind is one of ${[...KINDS].join(", ")}` }];
    const limit = Number(query.get("limit") ?? 30);
    return ok(yield* store.search(q, { kind, company: query.get("company") ?? undefined, limit: Number.isFinite(limit) ? limit : 30 }));
  }
  let m = path.match(/^\/library\/people\/([a-z0-9-]+)$/);
  if (m) { const p = yield* store.people(m[1]); return p.length ? ok(p[0]) : notFound(`no person ${m[1]}`); }
  m = path.match(/^\/library\/companies\/([a-z0-9-]+)(?:\/(documents|texts|measures)(?:\/([A-Za-z0-9._-]+))?)?$/);
  if (!m) return notFound(`no endpoint GET ${path}`);
  const [, id, part, ref] = m;
  if (part === "texts") {
    const t = ref ? yield* store.documentText(id, ref) : null;
    return t ? ok(t) : notFound(`no document ${ref ?? ""} for ${id}`);
  }
  const src = yield* store.loadCompany(id);
  if (!src) return notFound(`no company ${id}`);
  if (!part) return ok(dataRoom(src));
  if (part === "documents") {
    const doc = ref ? renderDocument(src, ref) : null;
    return doc ? ok(doc) : notFound(`no document ${ref ?? ""} in ${id}'s data room`);
  }
  if (ref) return notFound(`no endpoint GET ${path}`);
  const concept = query.get("concept");
  if (!concept) return [422, { ok: false, error: "name the concept, such as ?concept=us-gaap:Revenues" }];
  return ok(src.measures.filter((x) => x.concept === concept));
});

/**
 * Answers a GET under /library on the SQLite store in NAIVE_LIBRARY_DIR, or null when the path is not one of the
 * library's. No folder set, or no index in it, is a 404 saying so; a store that cannot be read is a 500.
 */
export const libraryRoute = Effect.fnUntraced(function* (path: string, query: URLSearchParams): Effect.fn.Return<Answer | null, never, "naive/VentureFs"> {
  if (path !== "/library" && !path.startsWith("/library/")) return null;
  const dir = process.env.NAIVE_LIBRARY_DIR;
  if (!dir) return notFound(NO_LIBRARY);
  return yield* answer(path, query).pipe(
    Effect.provide(SqliteLibrary(resolve(dir), { readOnly: true })),
    Effect.catchTag("NotFound", () => Effect.succeed(notFound(NO_LIBRARY))),
    Effect.catchTag("IoError", (e) => Effect.succeed<Answer>([500, { ok: false, error: e.message }])),
  );
});
