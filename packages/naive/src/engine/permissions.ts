// The ceiling a permission configuration sits under, and the door the router asks about one (EE-306). The kind
// itself (packages/naive/src/engine/kinds/permission.ts) holds the table and judges authority; this module measures
// one write against the business's delegation and the role's own derived reach, and hands the measurement to it.
//
//   reachCheck(dir, stored, input)   // { wider, beyond, added, unknown, why }, what the ceiling leaves out
//   ceilingErrors(dir, record)       // the sentences check-delegation.ts prints for a record at rest
//   readPermissions(dir)             // every permission record a business keeps
//
// The router does not call this module: the door in packages/naive/src/platform/graph/admit.ts hands the business
// folder to the decoder that packages/naive/src/engine/agents/workers.ts registers, and that decoder calls
// `reachCheck` and then the kind. So a write is admitted in one place and the layers stay the right way round.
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

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { liveGrant, readDelegation, scopeWithin, ventureFile } from "../core/venture-paths.ts";
import { now } from "../platform/clock.ts";
import { PERMISSIONS, derivedReach, narrowWrites } from "./agents/reach.ts";
import { statusOf, type ReachCheck } from "./kinds/permission.ts";
import type { Delegation, Permission } from "../records/types/records.d.ts";

export { PERMISSIONS, readPermission } from "./agents/reach.ts";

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

/** A business's delegation record, or null when it keeps none or the file does not read. */
export function readVentureDelegation(dir: string | null | undefined): Delegation | null {
  if (!dir) return null;
  const file = join(ventureFile(dir, "governance"), "delegation.json");
  if (!existsSync(file)) return null;
  try { return readDelegation(file); } catch { return null; }
}

/**
 * Why one grant a permission record claims is not backed by the business's delegation, or null when it is. The
 * delegation is the ceiling: a class the founder did not hand to this role is not a class the role holds.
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
 * role's derived reach, `beyond` is one sentence per grant the delegation does not back, `added` is the globs this
 * write adds to the ones the stored record already covered, measured with the same glob containment the router
 * uses, and `unknown` says the role derives no reach at all, which fails closed.
 */
export function reachCheck(dir: string | null | undefined, stored: unknown, input: unknown): ReachCheck {
  const role = roleOf(input) || roleOf(stored);
  if (!role) return { wider: [], added: [], unknown: true, why: "a permission configuration names the role it governs" };
  const ceiling = derivedReach(role, dir);
  if (ceiling === null) {
    return { wider: [], added: [], unknown: true, why: `${role} is not a role anything is deployed as, so it has no reach a permission configuration could narrow` };
  }
  const asks = globs(input);
  const wider = narrowWrites(asks, ceiling).wider;
  const today = now().toISOString().slice(0, 10);
  const d = readVentureDelegation(dir);
  const grants = (input !== null && typeof input === "object" && Array.isArray((input as Record<string, unknown>)["grants"])
    ? (input as { grants: NonNullable<Permission["grants"]> }).grants : []);
  const classes = grants.map((g) => grantError(d, role, g, today)).filter((e): e is string => e !== null);
  const added = stored === null || stored === undefined ? [] : narrowWrites(asks, globs(stored)).wider;
  return { wider, beyond: classes, added, unknown: false, why: null };
}

/**
 * Every sentence a permission record at rest is wrong about, for check-delegation.ts. It reads the record as it
 * stands, so a drafted one is checked too: a record nobody could activate is a defect, not a draft.
 */
export function ceilingErrors(dir: string, record: Permission): string[] {
  const out: string[] = [];
  const at = `${PERMISSIONS}/${record.id}`;
  if (record.role !== record.id) out.push(`${at}: governs ${record.role}, so its id and file name are ${record.role}`);
  if (statusOf(record) === null) out.push(`${at}: names a status the permission kind does not know`);
  const check = reachCheck(dir, null, record);
  if (check.unknown && check.why) out.push(`${at}: ${check.why}`);
  for (const w of check.wider) out.push(`${at}: ${w} is outside the reach ${record.role} derives, and the delegation is the ceiling`);
  for (const b of check.beyond ?? []) out.push(`${at}: ${b}`);
  if (record.status === "widening" && !record.widening) out.push(`${at}: is widening and names no security-loosening decision`);
  return out;
}

/** Every permission record a business keeps, by role. A missing folder is none, and a file that does not read is skipped. */
export function readPermissions(dir: string): Permission[] {
  const folder = ventureFile(dir, PERMISSIONS);
  if (!existsSync(folder)) return [];
  const out: Permission[] = [];
  for (const f of readdirSync(folder).filter((x) => x.endsWith(".json")).sort()) {
    try { out.push(JSON.parse(readFileSync(join(folder, f), "utf8")) as Permission); } catch { /* a file that does not parse is reported by validate.ts */ }
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
