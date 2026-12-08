// Record generator for the lifecycle catalog (EE-099, EE-300, EE-305),
// packages/naive/src/records/lifecycles.json: the shared lifecycles a record schema's transitions block extends.
// The catalog is framework data, so a draft is a change to the framework (a pull request) and never a venture route:
// a record type that needs a lifecycle of its own declares its own states, events and rows in its block instead of
// adding one here, and a lifecycle is added only when several record types already share its shape.
import { cli, describeFrom, validate } from "./function-common.ts";
import type { LifecycleCatalog } from "../../records/types/records.d.ts";

export const record = "lifecycle-catalog";
export const file = "packages/naive/src/records/lifecycles.json";
export const describe = () => describeFrom(record, { file });

export function draft(a: Partial<LifecycleCatalog>) {
  const errors: string[] = [];
  if (!a.says) errors.push("a catalog says in one sentence what it holds: says");
  if (!a.lifecycles || !Object.keys(a.lifecycles).length) errors.push("a catalog holds at least one lifecycle, each with its states, events and moves: lifecycles");
  // Every row names states and an event the lifecycle has, which the schema cannot say and the machine would refuse
  // later: a lifecycle is turned into a node kind, where a row from or to a state it lacks is a defect.
  for (const [id, l] of Object.entries(a.lifecycles ?? {})) {
    const states = new Set(Object.keys(l?.states ?? {}));
    const events = new Set(Object.keys(l?.events ?? {}));
    for (const m of l?.moves ?? []) {
      for (const from of Array.isArray(m.from) ? m.from : [m.from]) {
        if (from !== "absent" && !states.has(from)) errors.push(`${id}: a row comes from ${from}, which the lifecycle does not have`);
      }
      if (m.to !== "same" && !states.has(m.to)) errors.push(`${id}: a row goes to ${m.to}, which the lifecycle does not have`);
      if (!events.has(m.on)) errors.push(`${id}: a row is on ${m.on}, which the lifecycle does not have`);
    }
    for (const e of events) if (!(l?.moves ?? []).some((m) => m.on === e)) errors.push(`${id}: the event ${e} has no row, so nothing can fire it`);
  }
  const rec = { says: a.says, lifecycles: a.lifecycles } as LifecycleCatalog;
  const v = validate(record, rec);
  return { ok: v.ok && !errors.length, record, file, draft: rec, errors: [...errors, ...v.errors] };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
