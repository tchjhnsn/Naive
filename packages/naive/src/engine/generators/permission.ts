// Record generator for a permission configuration (EE-099, EE-306). The agent asks for the role and the write globs
// it should have, and anything else the record carries. The generator fills the two fields it may: the id, which is
// the role, and the status, which is drafted, because only a person activates a record (the permission kind in
// ../kinds/permission.ts). It never fills writes, grants or decision rights: what a role may do is not guessed, and
// the ceiling is checked against the business's delegation when the record is written. The draft goes to the write
// chain for it/permissions/<role>.json.
import { cli, drop, questions, schemaOf, slug, validate } from "./generate.ts";
import type { Permission } from "../../records/types/records.d.ts";

export const record = "permission";
const DERIVED = ["id", "status"];
export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q: { field: string }) => !DERIVED.includes(q.field)),
  derived: { id: "the role", status: "drafted, because only a person activates a permission record" } });

export function draft(a: Partial<Permission>) {
  if (!a.role || !Array.isArray(a.writes)) {
    return { ok: false, record, errors: ["a permission configuration needs the role it governs and its writes (an empty list is a role that writes nothing)"] };
  }
  const id = slug(a.role);
  const rec = drop({ id, role: id, status: "drafted", writes: a.writes, grants: a.grants, decision_rights: a.decision_rights,
    tooling: a.tooling, supersedes: a.supersedes, note: a.note }) as Permission;
  const v = validate(record, rec);
  return { ok: v.ok, record, route: `it/permissions/${id}`, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
