// Record generator for the catalog of standards (EE-099, EE-150). Each standard is one file,
// packages/naive/src/terms/standards/<id>.json, in the framework, so the generator drafts one new file with an id that
// no file has yet. It is a change to the framework (a pull request), not a venture route. A standard not yet confirmed
// at its url (checked null) must say why in note, and an adopted or mapped one must name a noun or record type that
// uses it, as packages/naive/src/terms/standards-test.ts requires (S5 and S4).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { cli, drop, questions, repo, schemaOf, slug, validate } from "./generate.ts";
import type { Standard } from "../../records/types/records.d.ts";

export const record = "standard";
export const DIR = "packages/naive/src/terms/standards";
export const describe = () => ({ record, ask: questions(schemaOf(record)),
  derived: { id: "a slug of the name unless given; a standard already in the catalog is refused", checked: "null unless given", used_by: "no nouns or record types unless given", gaps: "none unless given" } });

export function draft(a: Partial<Standard>, { root = repo }: { root?: string } = {}) {
  if (!a.name || !a.issuer || !a.url || !a.status || !a.copyright || !a.uses) {
    return { ok: false, record, errors: ["a standard needs a name, issuer, url, status, copyright and what we use it for"] };
  }
  const checked = a.checked ?? null;
  if (checked === null && !a.note) return { ok: false, record, errors: ["a standard not yet confirmed at its url (checked null) says why in note"] };
  const used = a.used_by ?? { nouns: [], record_types: [] };
  if ((a.status === "adopted" || a.status === "mapped") && !(used.nouns?.length || used.record_types?.length)) {
    return { ok: false, record, errors: [`an ${a.status} standard names at least one noun or record type that uses it (used_by)`] };
  }
  const id = slug(a.id ?? a.name);
  const file = `${DIR}/${id}.json`;
  if (existsSync(join(root, file))) return { ok: false, record, errors: [`the catalog already has a standard ${id}`] };
  const rec = drop({ id, name: a.name, issuer: a.issuer, identifier: a.identifier, version: a.version, url: a.url, status: a.status,
    checked, copyright: a.copyright, uses: a.uses, used_by: used, gaps: a.gaps ?? [], note: a.note }) as Standard;
  const v = validate(record, rec);
  return { ok: v.ok, record, file, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
