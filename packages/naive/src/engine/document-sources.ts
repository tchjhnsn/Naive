// One document to record resolver (EE-218, EE-282): which records a document section reads. Every caller that asks
// that question asks it here, so the render, the artifact lint, the Obsidian read-back, the element graph and
// check-documents cannot disagree about what a section reads.
//
//   sourceOf(section, kind)          what one section reads: the logical path, whether it gathers several records,
//                                    and whether that path is the document's own passages
//   reads(from, path)                whether one logical path in a business is a record that `from` reads
//   readsOf(from, paths)             the paths of a set that `from` reads, in the order given
//   recordPaths(records)             each venture record type with its paths, the shape recordTypesOf takes
//   recordTypesOf(from, types)       the venture record types in the data model that `from` reads
//   kindRecordTypes(catalog, types)  the record types each document kind's sections read, by kind id
//   passagePath(kind)                where a document's own passages live
//   gathered(path)                   whether a file a `*` found is one of the records, not a summary beside them
//
// A section's `from` is a logical path relative to the business folder, with `*` standing for one file name inside a
// folder (`offers/*.json`), which is the data model's own glob. A written section and a hole read no record of the
// business: their words are the document's own passages at `documents/<kind>.md` (EE-282), which `sourceOf` gives as
// the path they read, so one rule covers every section.
//
// A record type is matched by reading the `from` as a sample path and testing each of the record type's venture paths
// against it, the convention `pathKind` in packages/naive/src/records/index.ts uses: `instance/` ahead of it, so a
// type whose paths start with `instance/**/` matches a nested business too. A `*` in the `from` stands for a file
// name, so the sample puts a name there.
//
// Everything here is pure. Reading a business's files is the caller's: packages/naive/src/engine/render-document.ts
// lists a folder and asks `readsOf` which of its names the section reads. Turning a section into a `binds` edge of
// the venture graph is not built.

import { globRegExp, readDataModel, venturePaths, VENTURE_PREFIX } from "../records/index.ts";
import type { DataModel, DocumentCatalog } from "../records/types/records.d.ts";

/** One section of a document kind, as packages/naive/src/functions/documents.json holds it. */
export type Section = DocumentCatalog["kinds"][number]["sections"][number];

const byString = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Where a document's own passages live (EE-282): its written sections and the holes a person filled, as a logical
 * path. It is Markdown that reads as the document's prose, each written section under its heading with the section id
 * in an HTML comment a reader never sees (`passagesMarkdown` in packages/naive/src/engine/documents.ts).
 */
export const passagePath = (kindId: string): string => `documents/${kindId}.md`;

/**
 * Whether a record a `from` gathers with `*` is one of the records and not a summary beside them: a `*` never matches
 * a file whose name starts with `_` (money/_summary.json sits beside the accounts and is not one of them). Pure.
 */
export const gathered = (path: string): boolean => !/(^|\/)_[^/]*$/.test(path);

/** What one section reads: the logical path, whether it gathers several records, and whether it is the passages. */
export type Source = {
  readonly from: string;
  /** True when the path holds a `*`, so it gathers every record beside the ones it names. */
  readonly gathers: boolean;
  /** True when the path is the document's own passages (a written section or a hole), not a record of the business. */
  readonly passage: boolean;
};

/**
 * What one section reads, or null when it reads nothing: a bound section its `from`, and a written section or a hole
 * the document's own passages. Pure.
 */
export function sourceOf(s: Pick<Section, "from" | "hole" | "write">, kindId: string): Source | null {
  if (s.hole !== undefined || s.write !== undefined) return { from: passagePath(kindId), gathers: false, passage: true };
  if (s.from === undefined) return null;
  return { from: s.from, gathers: s.from.includes("*"), passage: false };
}

/** Whether one logical path in a business is a record that `from` reads. Pure. */
export function reads(from: string, path: string): boolean {
  return globRegExp(from).test(path) && (!from.includes("*") || gathered(path));
}

/** The paths of a set that `from` reads, in the order given. Pure. */
export function readsOf(from: string, paths: Iterable<string>): string[] {
  return [...paths].filter((p) => reads(from, p));
}

/** A venture record type and its paths inside a business folder, the shape `recordTypesOf` reads. */
export type RecordPaths = { readonly id: string; readonly paths: readonly string[] };

/** Each venture record type of the data model with its paths. A type with no venture path is left out. */
export function recordPaths(records: DataModel["records"] = readDataModel().records): RecordPaths[] {
  return records.flatMap((r) => {
    const paths = venturePaths(r);
    return paths.length ? [{ id: r.id, paths }] : [];
  });
}

/** The venture record types that `from` reads, sorted. A path no record type names reads none. Pure. */
export function recordTypesOf(from: string, types: readonly RecordPaths[] = recordPaths()): string[] {
  const sample = `instance/${from.replace(/\*/g, "_")}`;
  return types.filter((t) => t.paths.some((p) => globRegExp(VENTURE_PREFIX + p).test(sample))).map((t) => t.id).sort(byString);
}

/**
 * The record types each document kind's sections read, by kind id: the element graph's view of a document (EE-188).
 * A section that reads no record of the business, such as a hole, adds none. Pure.
 */
export function kindRecordTypes(c: Pick<DocumentCatalog, "kinds">, types: readonly RecordPaths[] = recordPaths()): Record<string, string[]> {
  return Object.fromEntries(c.kinds.map((k) =>
    [k.id, [...new Set(k.sections.flatMap((s) => (s.from === undefined ? [] : recordTypesOf(s.from, types))))].sort(byString)]));
}
