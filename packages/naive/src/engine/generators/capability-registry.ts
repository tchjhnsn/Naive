// Record generator for the capability registry, packages/naive/src/engine/capabilities.json. The registry is
// framework data, so the generator adds one capability to what the file holds now. It is a change to the framework (a
// pull request), not a venture route: a capability exists because a subphase unlocks it, so the phase module that
// names it in `unlocks` is changed in the same pull request, and packages/naive/src/checks/check-capabilities.ts
// holds the two to each other.
import { join } from "node:path";
import { cli, drop, questions, readJson, repo, schemaOf, slug, validate } from "./generate.ts";
import type { CapabilityRegistry } from "../../records/types/records.d.ts";

export const record = "capability-registry";
export const FILE = "packages/naive/src/engine/capabilities.json";
type Capability = CapabilityRegistry["capabilities"][number];

export const describe = () => ({ record, ask: questions(schemaOf(record).properties.capabilities.items, "capabilities[]."),
  derived: { id: "a slug of the title unless given; a capability already in the registry is refused", routes: "empty unless given, which locks nothing and then needs a note", workflows: "empty unless given" } });

export function draft(a: Partial<Capability>, { root = repo }: { root?: string } = {}) {
  if (!a.title || !a.what) return { ok: false, record, errors: ["a capability needs a title and one sentence saying what the venture may do once it is open"] };
  const now = readJson(join(root, FILE)) as CapabilityRegistry | null;
  if (!now) return { ok: false, record, errors: [`${FILE} is missing`] };
  const id = slug(a.id ?? a.title);
  if (now.capabilities.some((c) => c.id === id)) return { ok: false, record, errors: [`the registry already has a capability ${id}`] };
  const routes = a.routes ?? [], workflows = a.workflows ?? [];
  // A capability that locks nothing yet says so, which is the rule check-capabilities.ts holds it to.
  if (!routes.length && !workflows.length && !a.note) return { ok: false, record, errors: [`${id} covers no route and no workflow, so it needs a note saying what it waits for`] };
  const capability = drop({ id, title: a.title, what: a.what, routes, workflows, requires: a.requires, note: a.note }) as Capability;
  const rec = { ...now, capabilities: [...now.capabilities, capability] };
  const v = validate(record, rec);
  return { ok: v.ok, record, file: FILE, draft: rec, added: id, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
