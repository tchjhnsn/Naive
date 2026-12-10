// The audience catalog (EE-303) as a route, documents/audiences: who a document is written for, and the document kinds
// written for each audience.
//
//   node packages/naive/src/engine/audiences.ts [<business dir>] [--json]
//
// It reads packages/naive/src/functions/audiences.json and the document catalog, and writes nothing. The business folder
// the router passes is not read: the catalog is the framework's, and check-audience.ts holds it to the enum.
import { join } from "node:path";
import { Effect } from "effect";
import { readJson } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import type { AudienceCatalog, DocumentCatalog } from "../records/types/records.d.ts";

const root = new URL("../../../..", import.meta.url).pathname;
export const CATALOG = "packages/naive/src/functions/audiences.json";
export const DOCUMENTS = "packages/naive/src/functions/documents.json";

export type AudienceEntry = AudienceCatalog["audiences"][number] & { document_kinds: string[] };

/** Each audience of the catalog with the document kinds whose audience names it, in catalog order. Pure. */
export function audiencesWithKinds(cat: AudienceCatalog, docs: DocumentCatalog): AudienceEntry[] {
  return cat.audiences.map((a) => ({ ...a, document_kinds: docs.kinds.filter((k) => k.audience.includes(a.id)).map((k) => k.id) }));
}

/** The catalog as the route answers it. */
export const readAudiences = Effect.fnUntraced(function* (repo: string = root) {
  const cat = (yield* readJson(join(repo, CATALOG))) as AudienceCatalog;
  const docs = (yield* readJson(join(repo, DOCUMENTS))) as DocumentCatalog;
  return { audiences: audiencesWithKinds(cat, docs) };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const json = process.argv.includes("--json");
  await runMain(Effect.map(readAudiences(), ({ audiences }) => {
    if (json) { console.log(JSON.stringify({ audiences }, null, 2)); return; }
    for (const a of audiences) console.log(`${a.id.padEnd(14)} ${a.title}: ${a.needs} (at most ${a.max_visibility}; ${a.document_kinds.length} document kinds)`);
  }));
}
