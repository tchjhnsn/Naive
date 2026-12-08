// The ceiling a permission configuration sits under, and the door the router asks about one (EE-308). The kind
// itself (packages/naive/src/engine/kinds/permission.ts) holds the table and judges authority; this module measures
// one write against the business's delegation and the role's own derived reach, and hands the measurement to it.
//
//   reachCheck(stored, input, ceiling)  // { wider, beyond, added, unknown, why }, what the ceiling leaves out
//   ceilingErrors(record, ceiling)      // the sentences check-delegation.ts prints for a record at rest
//   readPermission(dir, role)           // one role's permission record, read fresh
//   readPermissions(dir)                // every permission record a business keeps, and every file that did not read
//
// The two measurements are pure: the ceiling arrives as an argument, so neither reads a file or the clock. Both
// readers are Effect programs over VentureFs (EE-125), so a caller runs them at its own edge and a test provides
// MemoryFs. The other half of the ceiling, the business's delegation, is read by `readVentureDelegation` in
// packages/naive/src/core/delegation.ts, which binds by the record's own rules in venture-paths.ts, and inside layer A, where the
// write path can read it. A record or a delegation that does not read is never read as nothing there either.
//
// The router does not measure anything itself: the door in packages/naive/src/platform/graph/admit.ts hands the
// business folder and that business's delegation to the decoder that packages/naive/src/engine/agents/workers.ts
// registers, and that decoder calls `reachCheck` and then the kind. So a write is admitted in one place, the layers
// stay the right way round and the door does no I/O.
// This module is the framework (layer B) and the role's own derivation is the agents (layer D), so the derivation
// arrives as `reachOf` in the ceiling rather than by an import, the way runtime-policy.ts takes a role's reach.
//
// Two ceilings, both the founder's. The write globs may not pass the reach the role derives with no permission
// record (`derivedReach` in agents/reach.ts), so a record never hands a role a route its function does not own. The
// decision classes may not pass the grants governance/delegation.json makes to that role: each class is backed by a
// live grant to the role, in a scope at least as wide and ending no later, and never a one-way door. A role whose
// derived reach cannot be read, because nothing is ever deployed as it, is unknown: the record is not activated and
// no widening is allowed, which is the fail-closed half.
//
// Not built: a command that drafts, activates or widens a record, so a person's write through the router does it;
// the decision rights the record carries, which are still read from each function's decisions.json until K5 of the
// plugin setup build plan moves them; and the tooling it carries, which K7 owns.

import { Effect } from "effect";
import { join } from "node:path";
import { type IoError, ParseError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { liveGrant, scopeWithin, ventureFile } from "../core/venture-paths.ts";
import { narrowWrites } from "../platform/access.ts";
import { statusOf, type ReachCheck } from "./kinds/permission.ts";
import type { Delegation, Permission } from "../records/types/records.d.ts";

/** Where a business keeps one permission configuration per role (EE-308). */
export const PERMISSIONS = "it/permissions";

/**
 * The reach a role has with no permission configuration, which is the ceiling a configuration narrows. It is
 * `derivedReach` in packages/naive/src/engine/agents/reach.ts, passed in rather than imported, because that module
 * is the agents (layer D) and this one is the framework (layer B). Null says the role derives no reach at all.
 */
export type ReachOf = (role: string) => string[] | null;

/**
 * The ceiling one write or one record at rest is measured against, read by the caller: the reach the role derives,
 * the business's delegation (null when it keeps none) and the day the grants are judged live on. The measurements
 * below take it, so they are pure.
 */
export interface Ceiling {
  readonly reachOf: ReachOf;
  readonly delegation: Delegation | null;
  readonly today: string;
}
/** What a record at rest is measured against: the delegation half of the ceiling. */
export type DelegationCeiling = Pick<Ceiling, "delegation" | "today">;

/** The globs a record asks for, read from untrusted bytes. */
const globs = (record: unknown): string[] => {
  const w = record !== null && typeof record === "object" ? (record as Record<string, unknown>)["writes"] : null;
  return Array.isArray(w) ? w.filter((x): x is string => typeof x === "string") : [];
};
/** The role a record governs, read from untrusted bytes. */
export const roleOf = (record: unknown): string => {
  if (record === null || typeof record !== "object") return "";
  const r = record as Record<string, unknown>;
  return typeof r["role"] === "string" ? r["role"] : typeof r["id"] === "string" ? r["id"] : "";
};

/**
 * One role's permission record, read fresh, or null when the business keeps none for that role. A file that does
 * not parse fails with ParseError and is never read as no permission: a corrupt record would otherwise hand the
 * role the wider reach it derives.
 */
export const readPermission = Effect.fnUntraced(function* (dir: string | null | undefined, role: string): Effect.fn.Return<Permission | null, IoError | ParseError, "naive/VentureFs"> {
  if (!dir || !/^[a-z0-9][a-z0-9-]*$/.test(role)) return null;
  const path = ventureFile(dir, `${PERMISSIONS}/${role}.json`);
  const read = yield* Effect.result(readJson(path));
  if (read._tag === "Failure") {
    if (read.failure._tag === "NotFound") return null;
    return yield* read.failure;
  }
  // The parse boundary: a body that is not an object is a file that does not read, not a business with no record.
  if (read.success === null || typeof read.success !== "object") return yield* new ParseError({ path, cause: "a permission configuration is an object" });
  const rec = read.success as Permission;
  return rec.role === role || rec.id === role ? rec : null;
});

/** Every permission record a business keeps, and one sentence per file that did not read. */
export interface PermissionRecords {
  readonly records: readonly Permission[];
  /** A file that is not the JSON it should be, reported and never dropped: `it/permissions/<role>.json: <why>`. */
  readonly unreadable: readonly string[];
}

/**
 * Every permission record a business keeps, by role. A missing folder is none. A file that does not read is listed
 * in `unreadable` with its reason, so the caller reports it instead of ruling on a business whose records it could
 * not all read.
 */
export const readPermissions = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<PermissionRecords, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const folder = ventureFile(dir, PERMISSIONS);
  if (!(yield* fs.exists(folder))) return { records: [], unreadable: [] };
  const records: Permission[] = [];
  const unreadable: string[] = [];
  for (const f of (yield* fs.list(folder)).filter((x) => x.endsWith(".json")).sort()) {
    const read = yield* Effect.result(readJson(join(folder, f)));
    if (read._tag === "Failure") unreadable.push(`${PERMISSIONS}/${f}: ${read.failure.message}`);
    else records.push(read.success as Permission);
  }
  return { records: records.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)), unreadable };
});

/**
 * Why one grant a permission record claims is not backed by the business's delegation, or null when it is. The
 * delegation is the ceiling: a class the founder did not hand to this role is not a class the role holds. Pure.
 */
export function grantError(d: Delegation | null, role: string, grant: NonNullable<Permission["grants"]>[number], today: string): string | null {
  if ((d?.one_way_doors ?? []).includes(grant.class)) return `${grant.class} is a one-way door and stays with ${d?.root ?? "the founder"}`;
  if (!d) return `${grant.class} rests on no grant, because this business keeps no governance/delegation.json`;
  const scope = grant.scope ?? "venture";
  const held = d.grants.filter((g) => g.to === role && g.classes.includes(grant.class) && liveGrant(g, today)
    && scopeWithin(scope, g.scope) && (grant.expires === undefined || grant.expires === null ? g.expires == null : g.expires == null || grant.expires <= g.expires));
  if (!held.length) return `${grant.class} over ${scope} rests on no live grant to ${role} in governance/delegation.json that is at least this wide and ends no later`;
  if (grant.grant && !held.some((g) => g.id === grant.grant)) return `${grant.class} names grant ${grant.grant}, which is not a live grant of that class to ${role}`;
  return null;
}

/**
 * What one write of a permission record asks for that its ceiling does not cover. `wider` is the globs outside the
 * reach the ceiling's `reachOf` gives the role, `beyond` is one sentence per grant the delegation does not back,
 * `added` is the globs this write adds to the ones the stored record already covered, measured with the same glob
 * containment the router uses, and `unknown` says the role derives no reach at all, which fails closed. Pure.
 */
export function reachCheck(stored: unknown, input: unknown, ceiling: Ceiling): ReachCheck {
  const role = roleOf(input) || roleOf(stored);
  if (!role) return { wider: [], added: [], unknown: true, why: "a permission configuration names the role it governs" };
  const derived = ceiling.reachOf(role);
  if (derived === null) {
    return { wider: [], added: [], unknown: true, why: `${role} is not a role anything is deployed as, so it has no reach a permission configuration could narrow` };
  }
  const asks = globs(input);
  const wider = narrowWrites(asks, derived).wider;
  const grants = (input !== null && typeof input === "object" && Array.isArray((input as Record<string, unknown>)["grants"])
    ? (input as { grants: NonNullable<Permission["grants"]> }).grants : []);
  const classes = grants.map((g) => grantError(ceiling.delegation, role, g, ceiling.today)).filter((e): e is string => e !== null);
  const added = stored === null || stored === undefined ? [] : narrowWrites(asks, globs(stored)).wider;
  return { wider, beyond: classes, added, unknown: false, why: null };
}

/**
 * Every sentence a permission record at rest is wrong about, for check-delegation.ts. It reads the record as it
 * stands, so a drafted one is checked too: a record nobody could activate is a defect, not a draft. Pure.
 *
 * This is the delegation half of the ceiling, and the structure: a class the founder did not grant the role, a one-
 * way door, a scope or an expiry wider than the grant, an id that is not the role, a status the kind does not know,
 * and a widening record that names no decision. The write globs are measured against the role's derived reach at
 * the door, where `reachCheck` is called with that derivation (packages/naive/src/engine/agents/workers.ts), so a
 * record wider than the role's own reach is never activated.
 */
export function ceilingErrors(record: Permission, ceiling: DelegationCeiling): string[] {
  const out: string[] = [];
  const at = `${PERMISSIONS}/${record.id}`;
  if (record.role !== record.id) out.push(`${at}: governs ${record.role}, so its id and file name are ${record.role}`);
  if (statusOf(record) === null) out.push(`${at}: names a status the permission kind does not know`);
  for (const g of record.grants ?? []) {
    const why = grantError(ceiling.delegation, record.role, g, ceiling.today);
    if (why) out.push(`${at}: ${why}`);
  }
  if (record.status === "widening" && !record.widening) out.push(`${at}: is widening and names no security-loosening decision`);
  return out;
}
