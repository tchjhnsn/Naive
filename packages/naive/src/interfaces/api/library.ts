// The reference library's endpoints (EE-285): read-only queries over the
// index the import writes (packages/naive/src/engine/library/). The library folder is NAIVE_LIBRARY_DIR; with none
// set, or no index in it, every endpoint answers 404 saying so, so a deployed API without a library serves nothing.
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
import type { DatabaseSync } from "node:sqlite";
import { companies, documentText, hasIndex, loadCompany, openIndex, people, search } from "../../engine/library/index-db.ts";
import { dataRoom, renderDocument } from "../../engine/library/data-room.ts";

const KINDS = new Set(["company", "person", "fact", "measure", "document"]);

/** The library folder this process serves, or null when none is set or it holds no index. */
export function libraryDir(): string | null {
  const dir = process.env.NAIVE_LIBRARY_DIR;
  return dir && hasIndex(resolve(dir)) ? resolve(dir) : null;
}

function withDb<T>(fn: (db: DatabaseSync) => T): T {
  const db = openIndex(libraryDir() as string, { readOnly: true });
  try { return fn(db); } finally { db.close(); }
}

const notFound = (error: string): [number, unknown] => [404, { ok: false, error }];

/** Answers a GET under /library, or null when the path is not one of the library's. */
export function libraryRoute(path: string, query: URLSearchParams): [number, unknown] | null {
  if (path !== "/library" && !path.startsWith("/library/")) return null;
  if (!libraryDir()) return notFound("no reference library: set NAIVE_LIBRARY_DIR to a folder `naive library import` wrote");
  if (path === "/library/companies") return [200, { ok: true, result: withDb(companies) }];
  if (path === "/library/people") return [200, { ok: true, result: withDb((db) => people(db)) }];
  if (path === "/library/search") {
    const q = query.get("q") ?? "";
    const kind = query.get("kind") ?? undefined;
    if (kind && !KINDS.has(kind)) return [422, { ok: false, error: `kind is one of ${[...KINDS].join(", ")}` }];
    const limit = Number(query.get("limit") ?? 30);
    return [200, { ok: true, result: withDb((db) => search(db, q, { kind, company: query.get("company") ?? undefined, limit: Number.isFinite(limit) ? limit : 30 })) }];
  }
  let m = path.match(/^\/library\/people\/([a-z0-9-]+)$/);
  if (m) { const p = withDb((db) => people(db, m?.[1])); return p.length ? [200, { ok: true, result: p[0] }] : notFound(`no person ${m[1]}`); }
  m = path.match(/^\/library\/companies\/([a-z0-9-]+)(?:\/(documents|texts|measures)(?:\/([A-Za-z0-9._-]+))?)?$/);
  if (!m) return notFound(`no endpoint GET ${path}`);
  const [, id, part, ref] = m;
  return withDb((db): [number, unknown] => {
    if (part === "texts") {
      const t = ref ? documentText(db, id, ref) : null;
      return t ? [200, { ok: true, result: t }] : notFound(`no document ${ref ?? ""} for ${id}`);
    }
    const src = loadCompany(db, id);
    if (!src) return notFound(`no company ${id}`);
    if (!part) return [200, { ok: true, result: dataRoom(src) }];
    if (part === "documents") {
      const doc = ref ? renderDocument(src, ref) : null;
      return doc ? [200, { ok: true, result: doc }] : notFound(`no document ${ref ?? ""} in ${id}'s data room`);
    }
    if (ref) return notFound(`no endpoint GET ${path}`);
    const concept = query.get("concept");
    if (!concept) return [422, { ok: false, error: "name the concept, such as ?concept=us-gaap:Revenues" }];
    return [200, { ok: true, result: src.measures.filter((x) => x.concept === concept) }];
  });
}
