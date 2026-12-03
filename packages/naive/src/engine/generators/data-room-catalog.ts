// Record generator for the reference library's data room catalog, packages/naive/src/engine/library/data-room.json
// (EE-285). The catalog is framework data, so the generator adds one document to what the file holds now, as a change
// to the framework (a pull request). A document's builder must be one data-room.ts has.
import { join } from "node:path";
import { cli, drop, questions, readJson, repo, schemaOf, slug, validate } from "./generate.ts";
import type { DataRoomCatalog } from "../../records/types/records.d.ts";

export const record = "data-room-catalog";
export const FILE = "packages/naive/src/engine/library/data-room.json";
type Doc = DataRoomCatalog["documents"][number];

export const describe = () => ({ record, ask: questions(schemaOf(record).properties.documents.items, "documents[]."),
  derived: { id: "a slug of the title unless given; a document already in the catalog is refused" } });

export function draft(a: Partial<Doc>, { root = repo }: { root?: string } = {}) {
  if (!a.title || !a.function || !a.kind || !a.build || !a.lede) return { ok: false, record, errors: ["a document needs a title, a function, a kind, a builder and a lede"] };
  const now = readJson(join(root, FILE)) as DataRoomCatalog | null;
  if (!now) return { ok: false, record, errors: [`${FILE} is missing`] };
  const id = slug(a.id ?? a.title);
  if (now.documents.some((d) => d.id === id)) return { ok: false, record, errors: [`the catalog already has a document ${id}`] };
  if (!now.functions.some((f) => f.id === a.function)) return { ok: false, record, errors: [`${a.function} is not one of the catalog's functions`] };
  const doc = drop({ ...a, id }) as Doc;
  const rec = { ...now, documents: [...now.documents, doc] };
  const v = validate(record, rec);
  return { ok: v.ok, record, file: FILE, draft: rec, added: id, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
