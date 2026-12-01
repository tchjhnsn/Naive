// Record generator for a container catalog (EE-280), packages/naive/src/roles/<role>/containers.json. A catalog is
// framework data the layout role owns, so the generator adds one container kind to a catalog the file holds now, with
// an id unique in it. It is a change to the framework (a pull request), not a venture route. layout.ts beside the
// catalog checks the result against the marketing matrix (catalogProblems).
import { join } from "node:path";
import { cli, drop, questions, readJson, repo, schemaOf, validate } from "./generate.ts";
import type { ContainerCatalog } from "../../records/types/records.d.ts";

export const record = "container-catalog";
export const ROLE = "web-and-digital-interface-designer";
type Kind = ContainerCatalog["kinds"][number];
export const describe = () => ({ record, ask: [{ field: "role", required: false, type: "string", says: `the role folder whose containers.json takes the kind (default ${ROLE})` }, ...questions(schemaOf(record).properties.kinds.items, "kinds[].")],
  derived: { role: `${ROLE} unless given; a kind already in the catalog is refused` } });

export function draft(a: Partial<Kind> & { role?: string }, { root = repo }: { root?: string } = {}) {
  if (!a.id || !a.landmark || !a.layout || !a.says || !a.slots?.length) return { ok: false, record, errors: ["a container kind needs its component name (id), its landmark, its layout, what it is for (says) and at least one slot"] };
  const file = `packages/naive/src/roles/${a.role ?? ROLE}/containers.json`;
  const now = readJson(join(root, file)) as ContainerCatalog | null;
  if (!now) return { ok: false, record, errors: [`${file} is missing`] };
  if (now.kinds.some((k) => k.id === a.id)) return { ok: false, record, errors: [`the catalog already has a kind ${a.id}`] };
  const kind = drop({ id: a.id, landmark: a.landmark, layout: a.layout, says: a.says, holds: a.holds, slots: a.slots }) as Kind;
  const rec = { ...now, kinds: [...now.kinds, kind] };
  const v = validate(record, rec);
  return { ok: v.ok, record, file, draft: rec, added: a.id, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
