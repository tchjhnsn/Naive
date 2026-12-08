// The ceiling a permission configuration sits under, and the door the router asks about one (EE-308). The kind
// itself (packages/naive/src/engine/kinds/permission.ts) holds the table and judges authority; this module measures
// one write against the business's delegation and the role's own derived reach, and hands the measurement to it.
//
//   reachCheck(stored, input, ceiling)  // { wider, beyond, added, unknown, why }, what the ceiling leaves out
//   ceilingErrors(record, ceiling)      // the sentences check-delegation.ts prints for a record at rest
//   readPermission(dir, role)           // one role's permission record, read fresh
//   readPermissions(dir)                // every permission record a business keeps, and every file that did not read
//   rightsOf(dir, role)                 // { source, from, rights }: what the role may decide, and where it says so
//   toolingOf(dir, role)               // { source, from, connections }: which connections the role may use
//   rightOf(dir, role, class)           // the right in force over one class, or null
//   rightErrors(right, ceiling)         // the sentences one decision right is wrong about, for both callers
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
// Decision rights are configuration too (EE-309). What a role may do with a decision class is one of the four levels
// of governance/decision-rights.json, and `rightsOf` is the one place every caller asks for it: the role's active
// permission record when it names its rights, else the framework's default, which for `<function>-agent` is the rows
// of packages/naive/src/functions/<function>/decisions.json. A function's matrix is the classes that function's work
// raises, with the framework's default level and approver for its agent; a business never writes its rights there,
// and a role it has written no record for is ruled on exactly as it was. `rightErrors` is the rule both are held to,
// so the framework's defaults and a business's records cannot drift apart: a one-way door is always escalate, a
// recommend-approve right names its approver, and that approver holds a live grant of the class reaching the root.
// The rights readers are Effect programs over VentureFs like the others, and `rightErrors` is pure.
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

import { Effect } from "effect";
import { join } from "node:path";
import { type IoError, ParseError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { FUNCTIONS, grantBacked, liveGrant, scopeWithin, ventureFile } from "../core/venture-paths.ts";
import { narrowWrites } from "../platform/access.ts";
import { statusOf, type ReachCheck } from "./kinds/permission.ts";
import { capErrors, readConnections, toolsOf, type ConnectionFacts, type RoleTools } from "./role-tools.ts";
import type { Delegation, Permission } from "../records/types/records.d.ts";

const naiveRoot = new URL("../../../..", import.meta.url).pathname;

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
  /**
   * The tooling half (EE-311): the sentences a record's connection ids are wrong about, measured against the role's
   * declared tools and the business's connections, which the caller reads (`readToolFacts` below) and hands over as
   * `toolCapFrom(...)`. Passed in, as `reachOf` is, so the measurements stay pure.
   */
  readonly toolCap: (role: string, asks: readonly string[]) => readonly string[];
}
/** What a record at rest is measured against: the delegation half of the ceiling, and the tooling half. */
export type DelegationCeiling = Pick<Ceiling, "delegation" | "today" | "toolCap">;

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
 * has no matrix. A matrix that does not parse fails with ParseError and is never read as no rights. `root` names a
 * copy of the repository, as check-functions.ts --root does.
 */
export const matrixRights = Effect.fnUntraced(function* (fn: string, root: string = naiveRoot): Effect.fn.Return<Right[] | null, IoError | ParseError, "naive/VentureFs"> {
  const path = join(root, "packages/naive/src/functions", fn, "decisions.json");
  const read = yield* Effect.result(readJson(path));
  if (read._tag === "Failure") {
    if (read.failure._tag === "NotFound") return null;
    return yield* read.failure;
  }
  const rows = read.success !== null && typeof read.success === "object" ? (read.success as { rows?: unknown }).rows : undefined;
  if (!Array.isArray(rows)) return yield* new ParseError({ path, cause: "a decision matrix has a rows list" });
  return rows.map(matrixRight).filter((r): r is Right => r !== null);
});

/**
 * The decision rights a role's permission record gives it, or null when the business has none for that role, the
 * record is not active, or it names no rights at all. An empty list is a role configured to decide nothing, which is
 * not the same as a record that leaves the field out, so the one falls through to the default and the other does not.
 */
export const permissionRights = Effect.fnUntraced(function* (dir: string | null | undefined, role: string): Effect.fn.Return<Right[] | null, IoError | ParseError, "naive/VentureFs"> {
  const rec = yield* readPermission(dir, role);
  if (!rec || rec.status !== "active" || !Array.isArray(rec.decision_rights)) return null;
  return rec.decision_rights.map((r) => ({ class: r.class, level: r.level, approver: r.approver ?? null }));
});

/**
 * The decision rights in force over a role: its active permission record's when it names them, else the framework's
 * default for the function it is the agent of, else none. This is the one reader, so a business that writes no
 * permission record is ruled on exactly as it was and one that writes a record is ruled on by its record.
 */
export const rightsOf = Effect.fnUntraced(function* (dir: string | null | undefined, role: string, opts: { root?: string } = {}): Effect.fn.Return<Rights, IoError | ParseError, "naive/VentureFs"> {
  const configured = yield* permissionRights(dir, role);
  if (configured) return { source: "permission", from: `${PERMISSIONS}/${role}`, rights: configured };
  const fn = functionOfRole(role);
  const rows = fn ? yield* matrixRights(fn, opts.root ?? naiveRoot) : null;
  if (fn && rows) return { source: "function", from: `packages/naive/src/functions/${fn}/decisions.json`, rights: rows };
  return { source: "none", from: null, rights: [] };
});

/** The right in force over one class for one role, or null when the role holds none over it. */
export const rightOf = (dir: string | null | undefined, role: string, cls: string, opts: { root?: string } = {}) =>
  Effect.map(rightsOf(dir, role, opts), (r) => r.rights.find((x) => x.class === cls) ?? null);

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
export const toolingOf = Effect.fnUntraced(function* (dir: string | null | undefined, role: string): Effect.fn.Return<Tooling, IoError | ParseError, "naive/VentureFs"> {
  const rec = yield* readPermission(dir, role);
  const named = rec?.status === "active" && Array.isArray(rec.tooling?.connections) ? rec.tooling.connections : null;
  return named ? { source: "permission", from: `${PERMISSIONS}/${role}`, connections: named } : { source: "none", from: null, connections: null };
});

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
 * row that says recommend is reported as recommend-approve: there is one vocabulary for a level, the register's. Pure.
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
export const toolingAsks = (record: unknown): string[] => {
  const t = record !== null && typeof record === "object" ? (record as Record<string, unknown>)["tooling"] : null;
  const c = t !== null && typeof t === "object" ? (t as Record<string, unknown>)["connections"] : null;
  return Array.isArray(c) ? c.filter((x): x is string => typeof x === "string") : [];
};

/** What the tooling half of a ceiling is measured with (EE-311): the role's declared tools and the business's connections. */
export interface ToolFacts {
  readonly tools: RoleTools;
  readonly connections: readonly ConnectionFacts[];
}

/**
 * The facts one role's tooling is measured with, read from the business: the role's declared tools through `toolsOf`,
 * which falls back to the role's function module, and the business's connections. A caller reads them at its own
 * edge (the router through the reader workers.ts registers, check-delegation.ts in its run), so the measurements
 * stay pure.
 */
export const readToolFacts = Effect.fnUntraced(function* (dir: string | null | undefined, role: string): Effect.fn.Return<ToolFacts, IoError | ParseError, "naive/VentureFs"> {
  return { tools: yield* toolsOf(role, dir), connections: yield* readConnections(dir) };
});

/**
 * A ceiling's `toolCap` over facts already read: a connection the business does not have, and one whose cluster the
 * role's own declared tools do not name. `factsOf` gives the facts read for a role, or null when nothing was read for
 * it, which fails closed: a record that names a connection nobody could measure is refused, never passed. Pure.
 */
export const toolCapFrom = (factsOf: (role: string) => ToolFacts | null) => (role: string, asks: readonly string[]): string[] => {
  if (!asks.length) return [];
  const facts = factsOf(role);
  if (!facts) return [`tooling names ${asks.join(", ")}, and ${role}'s tools and this business's connections were not read, so nothing measures it`];
  return capErrors(role, asks, facts.tools, facts.connections);
};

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
  // The tooling's own ceiling (EE-311): the role's declared tools. It rides in its own field, because the door
  // refuses it in every status and not only on an activate or an allow: a business narrows what a role reaches and
  // never hands it a tool the role never said it needed, so no person's answer makes one admissible.
  const tools = ceiling.toolCap(role, toolingAsks(input));
  const added = stored === null || stored === undefined ? [] : narrowWrites(asks, globs(stored)).wider;
  return { wider, beyond: classes, tooling: tools, added, unknown: false, why: null };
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
export function ceilingErrors(record: Permission, ceiling: DelegationCeiling, { classes }: { classes?: ReadonlySet<string> } = {}): string[] {
  const out: string[] = [];
  const at = `${PERMISSIONS}/${record.id}`;
  if (record.role !== record.id) out.push(`${at}: governs ${record.role}, so its id and file name are ${record.role}`);
  if (statusOf(record) === null) out.push(`${at}: names a status the permission kind does not know`);
  for (const g of record.grants ?? []) {
    const why = grantError(ceiling.delegation, record.role, g, ceiling.today);
    if (why) out.push(`${at}: ${why}`);
  }
  const d = ceiling.delegation;
  const personOnly = new Set([...(d?.one_way_doors ?? []), ...(d?.never_redelegated ?? [])]);
  const rc: RightCeiling = { role: record.role, delegation: d, today: ceiling.today, where: "governance/delegation.json", personOnly, ...(classes ? { classes } : {}) };
  const seen = new Set<string>();
  for (const r of record.decision_rights ?? []) {
    if (seen.has(r.class)) out.push(`${at}: class ${r.class} has two decision rights`);
    seen.add(r.class);
    for (const why of rightErrors({ class: r.class, level: r.level, approver: r.approver ?? null }, rc)) out.push(`${at}: ${why}`);
  }
  for (const why of ceiling.toolCap(record.role, toolingAsks(record))) out.push(`${at}: ${why}`);
  if (record.status === "widening" && !record.widening) out.push(`${at}: is widening and names no security-loosening decision`);
  return out;
}
