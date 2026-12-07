// The ceiling a permission configuration sits under, and the door the router asks about one (EE-308). The kind
// itself (packages/naive/src/engine/kinds/permission.ts) holds the table and judges authority; this module measures
// one write against the business's delegation and the role's own derived reach, and hands the measurement to it.
//
//   reachCheck(dir, stored, input, reachOf)  // { wider, beyond, added, unknown, why }, what the ceiling leaves out
//   ceilingErrors(dir, record)               // the sentences check-delegation.ts prints for a record at rest
//   readPermission(dir, role)                // one role's permission record, read fresh
//   readPermissions(dir)                     // every permission record a business keeps
//   rightsOf(dir, role)                      // { source, from, rights }: what the role may decide, and where it says so
//   toolingOf(dir, role)                     // { source, from, connections }: which connections the role may use
//   rightOf(dir, role, class)                // the right in force over one class, or null
//   rightErrors(right, ceiling)              // the sentences one decision right is wrong about, for both callers
//
// The router does not call this module: the door in packages/naive/src/platform/graph/admit.ts hands the business
// folder to the decoder that packages/naive/src/engine/agents/workers.ts registers, and that decoder calls
// `reachCheck` and then the kind. So a write is admitted in one place and the layers stay the right way round.
// This module is the framework (layer B) and the role's own derivation is the agents (layer D), so the derivation
// arrives as `reachOf` from the caller rather than by an import, the way runtime-policy.ts takes a role's reach.
//
// Two ceilings, both the founder's. The write globs may not pass the reach the role derives with no permission
// record (`derivedReach` in agents/reach.ts), so a record never hands a role a route its function does not own. The
// decision classes may not pass the grants governance/delegation.json makes to that role: each class is backed by a
// live grant to the role, in a scope at least as wide and ending no later, and never a one-way door. A role whose
// derived reach cannot be read, because nothing is ever deployed as it, is unknown: the record is not activated and
// no widening is allowed, which is the fail-closed half.
//
// Decision rights are configuration too (EE-309). What a role may do with a decision class is one of the four levels
// of governance/decision-rights.json, and `rightsOf` is the one place every caller asks for it: the role's active
// permission record when it names its rights, else the framework's default, which for `<function>-agent` is the rows
// of packages/naive/src/functions/<function>/decisions.json. A function's matrix is the classes that function's work
// raises, with the framework's default level and approver for its agent; a business never writes its rights there,
// and a role it has written no record for is ruled on exactly as it was. `rightErrors` is the rule both are held to,
// so the framework's defaults and a business's records cannot drift apart: a one-way door is always escalate, a
// recommend-approve right names its approver, and that approver holds a live grant of the class reaching the root.
//
// The tooling is configuration too (EE-311). Which of a business's connections a role may use is `tooling.connections`
// on its active record, and `toolingOf` is the one place every caller asks for it: a worker's sandbox policy names
// those connections and no others, and the agent brief reports which of the role's declared tools they fill. The
// ceiling is the role's own declaration (`toolsOf` in role-tools.ts), measured here beside the write ceiling and the
// delegation, so a business narrows what a role reaches and never hands it a tool the role never said it needed.
//
// Not built: a command that drafts, activates or widens a record, so a person's write through the router does it; and
// the venture-wide class register
// (governance/decision-rights.json), which stays where it is, because it defines the classes and their venture-wide
// level and the gate reads it, while a permission record says what one role may do with them.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { FUNCTIONS, grantBacked, liveGrant, readDelegation, scopeWithin, ventureFile } from "../core/venture-paths.ts";
import { narrowWrites } from "../platform/access.ts";
import { now } from "../platform/clock.ts";
import { statusOf, type ReachCheck } from "./kinds/permission.ts";
import { capErrors, readConnections, toolsOf } from "./role-tools.ts";
import type { Delegation, Permission } from "../records/types/records.d.ts";

const naiveRoot = new URL("../../../..", import.meta.url).pathname;

/** Where a business keeps one permission configuration per role (EE-308). */
export const PERMISSIONS = "it/permissions";

/** One business's permission record for a role, or null when it has none or the file does not parse. Read fresh. */
export function readPermission(dir: string | null | undefined, role: string): Permission | null {
  if (!dir || !/^[a-z0-9][a-z0-9-]*$/.test(role)) return null;
  const file = ventureFile(dir, `${PERMISSIONS}/${role}.json`);
  if (!existsSync(file)) return null;
  try {
    const rec: Permission = JSON.parse(readFileSync(file, "utf8"));
    return rec.role === role || rec.id === role ? rec : null;
  } catch { return null; }
}

/**
 * The reach a role has with no permission configuration, which is the ceiling a configuration narrows. It is
 * `derivedReach` in packages/naive/src/engine/agents/reach.ts, passed in rather than imported, because that module
 * is the agents (layer D) and this one is the framework (layer B). Null says the role derives no reach at all.
 */
export type ReachOf = (role: string) => string[] | null;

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

// ---- Decision rights (EE-309): what a role may do with a class, wherever it is configured.

/** The levels a decision right takes: the four of governance/decision-rights.json, which a permission record shares. */
export const RIGHT_LEVELS = ["decide", "decide-inform", "recommend-approve", "escalate"] as const;
export type RightLevel = typeof RIGHT_LEVELS[number];

/** The three levels a function matrix's row spells, on the four above. A matrix says recommend for recommend-approve. */
export const MATRIX_LEVELS: Readonly<Record<string, RightLevel>> = Object.freeze({ decide: "decide", recommend: "recommend-approve", escalate: "escalate" });

/** What one role may do with one decision class, however it was configured. */
export interface Right {
  readonly class: string;
  readonly level: RightLevel;
  /** The role or person who decides when the level is recommend-approve, else null. */
  readonly approver: string | null;
}

/** Where the rights in force came from: the role's permission record, the framework's default for its function, or nowhere. */
export type RightsSource = "permission" | "function" | "none";
/** The rights in force over a role, with the file that says so (from the Naive root, or a business-relative route). */
export interface Rights {
  readonly source: RightsSource;
  readonly from: string | null;
  readonly rights: readonly Right[];
}

/** The function a role is the agent of, or null: `<function>-agent` for one of the 13 (packages/naive/src/core/venture-paths.ts). */
export const functionOfRole = (role: string): string | null => {
  const fn = /^(.+)-agent$/.exec(role)?.[1] ?? null;
  return fn && (FUNCTIONS as readonly string[]).includes(fn) ? fn : null;
};

/** One matrix row as a right, or null when its level is not one a matrix spells (which its schema already refuses). */
export function matrixRight(row: unknown): Right | null {
  if (row === null || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const level = typeof r["level"] === "string" ? MATRIX_LEVELS[r["level"]] : undefined;
  if (typeof r["class"] !== "string" || !level) return null;
  return { class: r["class"], level, approver: typeof r["approver"] === "string" ? r["approver"] : null };
}

/**
 * The framework's default decision rights for one function's agent: the rows of its decision matrix, which say which
 * classes that function's work raises and, for its agent, the level and approver Naive ships. Null when the module
 * has no matrix or it does not read. `root` names a copy of the repository, as check-functions.ts --root does.
 */
export function matrixRights(fn: string, root: string = naiveRoot): Right[] | null {
  const file = join(root, "packages/naive/src/functions", fn, "decisions.json");
  if (!existsSync(file)) return null;
  try {
    const rows = (JSON.parse(readFileSync(file, "utf8")) as { rows?: unknown }).rows;
    if (!Array.isArray(rows)) return null;
    return rows.map(matrixRight).filter((r): r is Right => r !== null);
  } catch { return null; }
}

/**
 * The decision rights a role's permission record gives it, or null when the business has none for that role, the
 * record is not active, or it names no rights at all. An empty list is a role configured to decide nothing, which is
 * not the same as a record that leaves the field out, so the one falls through to the default and the other does not.
 */
export function permissionRights(dir: string | null | undefined, role: string): Right[] | null {
  const rec = readPermission(dir, role);
  if (!rec || rec.status !== "active" || !Array.isArray(rec.decision_rights)) return null;
  return rec.decision_rights.map((r) => ({ class: r.class, level: r.level, approver: r.approver ?? null }));
}

/**
 * The decision rights in force over a role: its active permission record's when it names them, else the framework's
 * default for the function it is the agent of, else none. This is the one reader, so a business that writes no
 * permission record is ruled on exactly as it was and one that writes a record is ruled on by its record.
 */
export function rightsOf(dir: string | null | undefined, role: string, { root = naiveRoot }: { root?: string } = {}): Rights {
  const configured = permissionRights(dir, role);
  if (configured) return { source: "permission", from: `${PERMISSIONS}/${role}`, rights: configured };
  const fn = functionOfRole(role);
  const rows = fn ? matrixRights(fn, root) : null;
  if (fn && rows) return { source: "function", from: `packages/naive/src/functions/${fn}/decisions.json`, rights: rows };
  return { source: "none", from: null, rights: [] };
}

/** The right in force over one class for one role, or null when the role holds none over it. */
export function rightOf(dir: string | null | undefined, role: string, cls: string, opts: { root?: string } = {}): Right | null {
  return rightsOf(dir, role, opts).rights.find((r) => r.class === cls) ?? null;
}

// ---- Tooling (EE-311): which of a business's connections a role may use.

/** Where the tooling in force came from: the role's active permission record, or nowhere, which narrows nothing. */
export type ToolingSource = "permission" | "none";
/** The connections a role may use, with the record that says so. */
export interface Tooling {
  readonly source: ToolingSource;
  readonly from: string | null;
  /** The connection ids the role may use, or null when no active record names any, which narrows nothing. */
  readonly connections: readonly string[] | null;
}

/**
 * Which of a business's connections a role may use: its active permission record's `tooling.connections` when it
 * names them, else null. Null is not an empty list: a business that configures nothing leaves the role reaching
 * every connected connection its function owns, as it did before this field, while an empty list is a role
 * configured to reach no tool. The same shape `rightsOf` has, for the same reason.
 */
export function toolingOf(dir: string | null | undefined, role: string): Tooling {
  const rec = readPermission(dir, role);
  const named = rec?.status === "active" && Array.isArray(rec.tooling?.connections) ? rec.tooling.connections : null;
  return named ? { source: "permission", from: `${PERMISSIONS}/${role}`, connections: named } : { source: "none", from: null, connections: null };
}

/**
 * What a decision right is measured against. `classes` are the class ids that exist, `personOnly` the one-way doors
 * and never-redelegated classes, `where` the delegation's path as the reader should see it, `scopes` the folders the
 * approver's grants must cover, and `line` the function's line: the ids a recommend-approve right may name beside a
 * role the delegation grants the class to, with how to say them. A context that leaves one out leaves that rule off,
 * which is how a role with no function is held to the ceiling and not to a function's line.
 */
export interface RightCeiling {
  readonly role: string;
  readonly delegation: Delegation | null;
  readonly today: string;
  readonly where: string;
  readonly classes?: ReadonlySet<string>;
  readonly personOnly?: ReadonlySet<string>;
  readonly scopes?: readonly string[];
  readonly line?: { readonly ids: readonly string[]; readonly says: string };
}

/**
 * Every sentence one decision right is wrong about, in the order a reader meets them. Both callers use it: check-
 * functions.ts for the framework's default rights in a function matrix, and `ceilingErrors` for a business's
 * permission record, so the two cannot drift apart. The delegation is the ceiling, and a right that names an
 * approver who cannot approve is a defect wherever it is written. A right's level is the resolved one, so a matrix
 * row that says recommend is reported as recommend-approve: there is one vocabulary for a level, the register's.
 */
export function rightErrors(right: Right, c: RightCeiling): string[] {
  const out: string[] = [];
  const cls = right.class, who = right.approver;
  if (c.classes && !c.classes.has(cls)) out.push(`class ${cls} is not in decision-rights.json`);
  if (c.personOnly?.has(cls) && right.level !== "escalate") {
    out.push(`class ${cls} is a one-way door or never redelegated, so it must be escalate, not ${right.level}`);
  }
  if (right.level === "recommend-approve" && !who) out.push(`class ${cls} is recommend-approve but names no approver`);
  const d = c.delegation;
  if (who && d) {
    const held = d.grants.filter((g) => g.to === who && g.classes.includes(cls) && liveGrant(g, c.today) && grantBacked(d, g, c.today).ok);
    const uncovered = (c.scopes ?? []).filter((f) => !held.some((g) => scopeWithin(f, g.scope)));
    if (!held.length) out.push(`class ${cls} names approver ${who}, who holds no live grant of ${cls} reaching ${d.root} in ${c.where}`);
    else if (uncovered.length) out.push(`class ${cls} names approver ${who}, whose grants of ${cls} do not cover ${uncovered.join(", ")}, where the function's records sit`);
  }
  if (right.level === "recommend-approve" && who && c.line && !c.line.ids.includes(who)
    && !(d?.grants ?? []).some((g) => g.to === who && g.classes.includes(cls) && liveGrant(g, c.today))) {
    out.push(`class ${cls} recommends to ${who}, who is not in this function's line and holds no grant of ${cls}: the approver is ${c.line.says}, or a role delegation.json grants ${cls}`);
  }
  return out;
}

/** The connection ids a record's bytes ask to reach, read from untrusted bytes. */
const toolingAsks = (record: unknown): string[] => {
  const t = record !== null && typeof record === "object" ? (record as Record<string, unknown>)["tooling"] : null;
  const c = t !== null && typeof t === "object" ? (t as Record<string, unknown>)["connections"] : null;
  return Array.isArray(c) ? c.filter((x): x is string => typeof x === "string") : [];
};

/**
 * The sentences a record's tooling is wrong about (EE-311): a connection the business does not have, and one whose
 * cluster the role's own declared tools do not name. The declaration is the ceiling, read through `toolsOf`, which
 * falls back to the role's function module; the business's connections are read fresh, as the delegation is.
 */
export function toolingCap(dir: string | null | undefined, role: string, record: unknown): string[] {
  const asks = toolingAsks(record);
  return asks.length ? capErrors(role, asks, toolsOf(role, dir), readConnections(dir)) : [];
}

/**
 * What one write of a permission record asks for that its ceiling does not cover. `wider` is the globs outside the
 * reach `reachOf` gives the role, `beyond` is one sentence per grant the delegation does not back, `added` is the
 * globs this write adds to the ones the stored record already covered, measured with the same glob containment the
 * router uses, and `unknown` says the role derives no reach at all, which fails closed.
 */
export function reachCheck(dir: string | null | undefined, stored: unknown, input: unknown, reachOf: ReachOf): ReachCheck {
  const role = roleOf(input) || roleOf(stored);
  if (!role) return { wider: [], added: [], unknown: true, why: "a permission configuration names the role it governs" };
  const ceiling = reachOf(role);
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
  // The tooling's own ceiling (EE-311): the role's declared tools. It rides in its own field, because the door
  // refuses it in every status and not only on an activate or an allow: a business narrows what a role reaches and
  // never hands it a tool the role never said it needed, so no person's answer makes one admissible.
  const tools = toolingCap(dir, role, input);
  const added = stored === null || stored === undefined ? [] : narrowWrites(asks, globs(stored)).wider;
  return { wider, beyond: classes, tooling: tools, added, unknown: false, why: null };
}

/**
 * Every sentence a permission record at rest is wrong about, for check-delegation.ts. It reads the record as it
 * stands, so a drafted one is checked too: a record nobody could activate is a defect, not a draft.
 *
 * This is the delegation half of the ceiling, and the structure: a class the founder did not grant the role, a one-
 * way door, a scope or an expiry wider than the grant, an id that is not the role, a status the kind does not know,
 * and a widening record that names no decision. The write globs are measured against the role's derived reach at
 * the door, where `reachCheck` is called with that derivation (packages/naive/src/engine/agents/workers.ts), so a
 * record wider than the role's own reach is never activated.
 *
 * The decision rights the record carries are held to `rightErrors`, the same rule the framework's own default rights
 * in a function matrix are held to (EE-309): a one-way door is always escalate, a recommend-approve right names its
 * approver, and the approver holds a live grant of the class reaching the root. `classes` are the class ids this
 * business has, which check-delegation.ts reads from the template and the business's own register; with none that
 * one rule is off. A role's own level needs no grant of its own, as a function matrix's does not: `grants` above is
 * where a record claims a class, and the rights are the RACI view over it.
 *
 * The tooling it names is held to the role's declared tools (EE-311), the same cap the door measures, so a record
 * that reaches a tool its role never said it needed is reported at rest as well as refused at an activate.
 */
export function ceilingErrors(dir: string, record: Permission, { classes }: { classes?: ReadonlySet<string> } = {}): string[] {
  const out: string[] = [];
  const at = `${PERMISSIONS}/${record.id}`;
  if (record.role !== record.id) out.push(`${at}: governs ${record.role}, so its id and file name are ${record.role}`);
  if (statusOf(record) === null) out.push(`${at}: names a status the permission kind does not know`);
  const today = now().toISOString().slice(0, 10);
  const d = readVentureDelegation(dir);
  for (const g of record.grants ?? []) {
    const why = grantError(d, record.role, g, today);
    if (why) out.push(`${at}: ${why}`);
  }
  const personOnly = new Set([...(d?.one_way_doors ?? []), ...(d?.never_redelegated ?? [])]);
  const ceiling: RightCeiling = { role: record.role, delegation: d, today, where: "governance/delegation.json", personOnly, ...(classes ? { classes } : {}) };
  const seen = new Set<string>();
  for (const r of record.decision_rights ?? []) {
    if (seen.has(r.class)) out.push(`${at}: class ${r.class} has two decision rights`);
    seen.add(r.class);
    for (const why of rightErrors({ class: r.class, level: r.level, approver: r.approver ?? null }, ceiling)) out.push(`${at}: ${why}`);
  }
  for (const why of toolingCap(dir, record.role, record)) out.push(`${at}: ${why}`);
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
