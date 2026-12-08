// A function agent's write reach, derived from Naive's own data, and the router's rule over it. function-spec.ts
// builds its spec's writes from functionWrites here, so the spec and the rule the router applies are one list.
//
//   functionWrites("finance")              // ["decisions/*", "operations/handoff/*", "finance/budget/*", ..., "money/*"]
//   functionOfAgent("finance-agent")       // "finance"; null for a lead, a researcher or any other role
//   reachRefusal({ role, route, table })   // a refusal naming the agent, the route and its patterns, or null
//
// A digital worker (EE-235) is the same rule with a narrower list, a status and an expiry. Its id is the role it acts
// as, `<role stem>-worker-<slug>` (or `<function>-specialist-<slug>` for a worker migrated from a temporary specialist,
// EE-213), and its reach is its record (<venture>/operations/workers/<id>.json) narrowed on every write to its role's
// reach and its deployer's, so it is never wider than either whatever the record says. Once the record is missing, it
// is not active, or its expiry has passed, the reach is gone and every write by it is refused.
//
//   workerOfAgent("finance-worker-dunning")   // { stem: "finance", slug: "dunning", function: "finance" }; null otherwise
//   roleReach("finance-agent", dir)           // the globs a role may write when deployed, or null for one never deployed
//   deployerReach("growth-lead", dir)         // the globs a deployer may give: a lead's whole portfolio; null for a person
//   workerReach(record, dir, now)             // { writes, gone } after both narrowings, and the element's routes (EE-302)
//   intersectWrites(left, right)              // the narrower glob of each pair one list contains of the other
//
// A worker's memory (EE-277, operations/workers/<id>/memory.json, route operations/worker-memory/[id]) is its own: the
// worker writes it whenever it has reach, whatever its role and its record's globs, and every other agent is refused,
// another worker, a function agent and a lead included (rule worker-memory). A person is never checked here, so a
// person writes any worker's memory.
//
//   memoryRoute("data-worker-x")               // "operations/worker-memory/data-worker-x"
//   memoryOwner("operations/worker-memory/x")  // "x"; null for any other route
//
// A business may configure a role's reach instead of taking the derivation (EE-308): one permission record per role
// at it/permissions/<role>.json, and while it is active its writes are the role's reach, read fresh on every write.
// A role with no record, or whose record is drafted, widening or superseded, keeps the derivation, so a business
// that writes none of these behaves as it did. `derivedReach` is the derivation on its own, which is the ceiling a
// record is held to: packages/naive/src/engine/permissions.ts measures a write against it. The record is read by
// that module's Effect program, run through the one bridge below, so a record that is not JSON throws instead of
// reading as no configuration, which would hand the role the wider reach it derives.
//
//   permissionWrites("it-agent", dir)         // the globs its active permission record gives it, or null for none
//   derivedReach("it-agent", dir)             // the reach the role derives with no permission record

import { existsSync, readFileSync } from "node:fs";
import { Effect } from "effect";
import { runSync } from "../../core/effect/run.ts";
import type { VentureServices } from "../../core/effect/runtime.ts";
import { readDataModel } from "../../records/index.ts";
import { routes } from "../../records/routes/routes.ts";
import { PLANS, narrowWrites, routeGlob, within } from "../../platform/access.ts";
import { catalog } from "../departments.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { elementWork, shippedGraph } from "../element-graph.ts";
import { reachOf } from "../kinds/worker.ts";
import { reachOf as permissionReach } from "../kinds/permission.ts";
import { PERMISSIONS, readPermission } from "../permissions.ts";
import { isPersonRole, loadRoles } from "../../roles/roles.ts";
import type { DataModel, Worker } from "../../records/types/records.d.ts";
import { nowIso } from "../../platform/clock.ts";

const cache = new Map<string, string[]>();

/**
 * The one place this module runs an effect. The reads it needs are Effect programs (EE-125) and the reach rules
 * that ask for them are still synchronous, so each goes through here until they are effects too. A read that fails,
 * such as a permission record that is not JSON, throws its tagged error rather than reading as nothing.
 */
const sync = <A, E>(effect: Effect.Effect<A, E, VentureServices>): A => runSync(effect);

/**
 * The function id an acting role is the function agent of: the role is `<function>-agent` for a function that
 * departments.json lists. Anything else (a person's role, a lead, a researcher, the chief of staff, plain agent) is
 * null.
 */
export function functionOfAgent(role: string | undefined | null): string | null {
  if (typeof role !== "string" || !role.endsWith("-agent")) return null;
  const fn = role.slice(0, -"-agent".length);
  return catalog().some((d) => d.id === fn) ? fn : null;
}

/**
 * The write globs of one function's agent: decisions/* (to raise a question), operations/handoff/* (to hand work to
 * another function, as its workflows do; the handoff claim rules then limit who edits it) plus every concrete write route of a
 * record type the data model gives this function, [id] as *, minus any route whose files include a team-plan file
 * (PLANS) and any route only the signal projector writes (writer projection, which writerRule refuses to every other
 * actor). The record type's function, not the folder its file sits in, decides. Derived once per process.
 */
export function functionWrites(fn: string, dir?: string | null): string[] {
  const configured = permissionWrites(`${fn}-agent`, dir);
  if (configured) return configured;
  const hit = cache.get(fn);
  if (hit) return hit;
  const model: DataModel = readDataModel();
  const mine = new Set(model.records.filter((r) => r.function === fn).map((r) => r.id));
  const all: { route: string; record?: string; actions?: string[]; files?: string[]; writer?: string }[] = routes();
  const owned = all.filter((r) => r.actions?.includes("write") && r.files?.length && r.record && mine.has(r.record)
    && r.writer !== "projection" && !r.files.some((f) => PLANS.includes(f)));
  // Deduplicated: a function that owns the handoff record type would otherwise list operations/handoff/* twice.
  const writes = [...new Set(["decisions/*", "operations/handoff/*", ...[...new Set(owned.map((r) => r.route.replace("[id]", "*")))].sort()])];
  cache.set(fn, writes);
  return writes;
}

/** Where a venture keeps its digital workers (EE-235). */
export const WORKERS = "operations/workers";

// Where a business keeps its permission configurations, and how one is read, belong to the framework's own module
// for them (../permissions.ts, EE-308), so the ceiling can be measured without reaching into the agents.
export { PERMISSIONS, readPermission };

/**
 * The globs a role's permission configuration gives it, or null when the business has none for that role. Only an
 * active record gives a reach (reachOf in packages/naive/src/engine/kinds/permission.ts); a drafted, widening or
 * superseded one gives null, so the role falls back to the reach it derives.
 */
export function permissionWrites(role: string, dir?: string | null): string[] | null {
  const rec = sync(readPermission(dir, role));
  if (!rec || rec.status !== "active") return null;
  return permissionReach(rec.status, rec.writes);
}

/** The route base of a worker's own memory (EE-277); its file is operations/workers/<id>/memory.json. */
export const MEMORY = "operations/worker-memory";
/** The route of one worker's memory. */
export const memoryRoute = (id: string): string => `${MEMORY}/${id}`;
/** The worker whose memory a route is, or null when the route is not a worker's memory. */
export const memoryOwner = (route: string): string | null => (route.startsWith(`${MEMORY}/`) && route.length > MEMORY.length + 1 ? route.slice(MEMORY.length + 1) : null);

/**
 * The stem, slug and function a worker id names: `<stem>-worker-<slug>`, or `<stem>-specialist-<slug>` for a worker
 * migrated from a temporary specialist. The function is the stem when it is a function departments.json lists (a
 * worker deployed as `<function>-agent`), else null. Anything else, a function agent included, is null.
 */
export function workerOfAgent(role: string | undefined | null): { stem: string; slug: string; function: string | null } | null {
  if (typeof role !== "string") return null;
  const m = /^([a-z][a-z0-9-]*?)-(?:worker|specialist)-([a-z0-9-]+)$/.exec(role);
  if (!m) return null;
  const [, stem, slug] = m;
  return { stem, slug, function: catalog().some((d) => d.id === stem) ? stem : null };
}

// Glob containment is route arithmetic, so it sits beside routeGlob in packages/naive/src/platform/access.ts, where
// the framework can read it without reaching into the agents. Re-exported here for the callers that always had it.
export { narrowWrites, within };

/**
 * The globs both lists match, keeping the narrower of each pair one contains. A glob neither contains is left out.
 * Pure. A worker's element (EE-302) is intersected with its record's globs this way, so the narrower set holds.
 */
export function intersectWrites(left: readonly string[], right: readonly string[]): string[] {
  const out = new Set<string>();
  for (const a of left) for (const b of right) {
    if (within(a, b)) out.add(a);
    else if (within(b, a)) out.add(b);
  }
  return [...out].sort();
}

/** A workflow route pattern as a write glob: `[id]` is one segment, the same spelling `functionWrites` uses. */
const asGlob = (route: string): string => route.replaceAll("[id]", "*");
/** The shipped element graph, once per process. The read goes through VentureFs. */
const graph = () => sync(shippedGraph());

/** A lead's own reach: its lead plan, decisions and handoffs (packages/naive/src/engine/agents/lead-spec.ts). */
const leadOwn = (id: string): string[] => [`operations/lead/${id}`, "decisions/*", "operations/handoff/*"];
const union = (lists: readonly (readonly string[])[]): string[] => [...new Set(lists.flat())];
const isFunction = (id: string | undefined): id is string => !!id && catalog().some((d) => d.id === id);

/**
 * The globs a role derives when it is deployed, with no permission configuration read: a function agent, or a role
 * serving one function, its function's reach; a lead its own plan, decisions and handoffs; and a merged role the
 * union of its parents'. A person role, a researcher, an unknown role and a role whose function is all with no
 * portfolio have none to give: null, so a worker of it is refused. The venture's own roles overlay the library, so a
 * temporary role a lead wrote counts. This is the ceiling a permission record is held to (EE-308).
 */
export function derivedReach(role: string, dir?: string | null, seen: ReadonlySet<string> = new Set()): string[] | null {
  const fn = functionOfAgent(role);
  if (fn) return functionWrites(fn);
  if (seen.has(role)) return null;
  const r = loadRoles(dir ?? undefined).get(role);
  if (!r || isPersonRole(r)) return null;
  if (r.merged_from?.length) {
    const parents = r.merged_from.map((p) => derivedReach(p, dir, new Set([...seen, role])));
    return parents.every((p): p is string[] => p !== null) ? union(parents as string[][]) : null;
  }
  if (r.portfolio?.length) return leadOwn(r.id);
  return isFunction(r.function) ? functionWrites(r.function) : null;
}

/**
 * The globs a role may write when it is deployed: the ones its active permission configuration names (EE-308), else
 * the ones it derives. A business that writes no permission record keeps the derivation it had.
 */
export function roleReach(role: string, dir?: string | null, seen: ReadonlySet<string> = new Set()): string[] | null {
  return permissionWrites(role, dir) ?? derivedReach(role, dir, seen);
}

/** The functions a lead's portfolio names, or null when the role is not a lead. */
export function portfolioOf(id: string, dir?: string | null): string[] | null {
  const r = loadRoles(dir ?? undefined).get(id);
  return r?.portfolio?.length && !isPersonRole(r) ? r.portfolio.filter(isFunction) : null;
}

/** The functions whose connections a worker of this role may reach as tools: a function agent its own function, a
 *  lead every function of its portfolio, and any other role none. policyFor in runtime-policy.ts reads the list. */
export function toolFunctionsOf(role: string, dir?: string | null): string[] {
  const fn = functionOfAgent(role);
  return fn ? [fn] : portfolioOf(role, dir) ?? [];
}

/**
 * The globs a deployer may give a worker: a function agent its own reach, a lead its whole portfolio (every function
 * it plans for, with its own plan, decisions and handoffs), any other agent role its role's reach, and a worker none,
 * so no worker deploys another. A person's name, or a person role, is null: a person is bounded only by the role.
 */
export function deployerReach(by: string, dir?: string | null): string[] | null {
  if (workerOfAgent(by)) return [];
  const fn = functionOfAgent(by);
  if (fn) return functionWrites(fn, dir);
  const r = loadRoles(dir ?? undefined).get(by);
  if (!r) return by.endsWith("-agent") || by.endsWith("-researcher") || by.endsWith("-lead") ? [] : null;
  if (isPersonRole(r)) return null;
  const portfolio = portfolioOf(by, dir);
  if (portfolio) return union([leadOwn(r.id), ...portfolio.map((f) => functionWrites(f, dir))]);
  return roleReach(by, dir) ?? [];
}

/**
 * A worker's reach at `now`: its record's globs that its role's reach and its deployer's still cover, and why the
 * reach is gone when it is. A worker that names an element (EE-302) writes only the routes the element graph says
 * that element's steps write, intersected with those globs, and the narrower set holds. A worker with no element
 * keeps the reach its role and its record already give it. Only an active worker has reach (reachOf in
 * packages/naive/src/engine/kinds/worker.ts).
 */
export function workerReach(rec: Worker, dir: string | null | undefined, now: string): { writes: string[]; gone: string | null } {
  const role = roleReach(rec.role, dir);
  if (role === null) return { writes: [], gone: `its role ${rec.role} is not one an agent is deployed as` };
  const bound = deployerReach(rec.deployed_by, dir);
  const inRole = narrowWrites(rec.writes, role).writes;
  let writes = bound === null ? inRole : narrowWrites(inRole, bound).writes;
  let elementMissing: string | null = null;
  if (rec.element) {
    const work = elementWork(graph(), rec.element);
    if (!work) elementMissing = `its element ${rec.element} is not an element the graph carries`;
    else writes = intersectWrites(writes, work.routes.map(asGlob));
  }
  const gone = rec.status === "proposed" ? "it is proposed and waits for a person to activate it"
    : rec.status === "suspended" ? "it is suspended until a person resumes it"
      : rec.status === "ended" ? `it has ended${rec.ended_how ? ` (${rec.ended_how})` : ""}`
        : elementMissing ? elementMissing
          : rec.expires && Date.parse(rec.expires) <= Date.parse(now) ? `it expired on ${rec.expires}`
            : writes.length === 0 ? (rec.element
              ? `none of the routes its element ${rec.element}'s steps write sit inside both ${rec.role}'s reach and ${rec.deployed_by}'s`
              : `none of its write globs is inside both ${rec.role}'s reach and ${rec.deployed_by}'s`) : null;
  return { writes: gone ? [] : reachOf(rec.status, writes), gone };
}

/** One venture's record for a worker, or null when it has none. Read fresh, so an ended one is seen at once. */
export function readWorker(dir: string | null | undefined, id: string): Worker | null {
  if (!dir) return null;
  const file = ventureFile(dir, `${WORKERS}/${id}.json`);
  if (!existsSync(file)) return null;
  const rec: Worker = JSON.parse(readFileSync(file, "utf8"));
  return rec.id === id ? rec : null;
}

/**
 * The router's reach rule: a write by a function agent (role `<function>-agent`) lands only on a route one of its
 * write globs matches, the concrete route or its route-table pattern with [id] as *. A write by a digital worker
 * (EE-235) lands only on a route its record's globs match that its role's reach and its deployer's cover too, and only
 * while it is active and unexpired. A worker that names an element (EE-302) is narrower still: the route must be one
 * that element's steps write. A worker's memory (EE-277) is written by that worker alone among agents: any other
 * acting agent is refused (rule worker-memory). Every other role, a person and the projector are not checked here.
 * Returns a refusal or null.
 */
export function reachRefusal({ role, route, table, dir, now }: { role?: string | null; route: string; table?: string; dir?: string | null; now?: string }): { then: "refuse"; rule: string; source: string; matched: string[]; why: string; writes: string[] } | null {
  const pattern = table ? table.replace(/\[id\]/g, "*") : null;
  const matches = (writes: readonly string[]) => writes.some((g) => routeGlob(g).test(route) || g === pattern);
  const owner = memoryOwner(route);
  if (owner !== null && role !== owner) return { then: "refuse", rule: "worker-memory", source: "digital worker memory", matched: ["worker-memory"], writes: [],
    why: `${role ?? "this agent"} may not write ${route}: a worker's memory is its own, written only by ${owner} while it is active and by a person; hand what ${owner} should remember to a person, or to ${owner} as a handoff` };
  const fn = functionOfAgent(role);
  if (fn) {
    const writes = functionWrites(fn, dir);
    if (matches(writes)) return null;
    return { then: "refuse", rule: "agent-reach", source: "function agent", matched: ["agent-reach"], writes,
      why: `${role} may not write ${route}: a function agent writes only its reach (decisions, handoffs and the routes of the record types the data model gives ${fn}), which is ${writes.join(", ")}; hand the change to the function that owns ${route} through a handoff, or a person writes it` };
  }
  if (!workerOfAgent(role)) return null;
  const refuse = (why: string, writes: string[] = []) => ({ then: "refuse" as const, rule: "worker-reach", source: "digital worker", matched: ["worker-reach"], writes, why });
  const rec = readWorker(dir, role as string);
  if (!rec) return refuse(`${role} may not write ${route}: a digital worker writes only the reach its deployment record gives it, and ${dir ? `this venture has no ${WORKERS}/${role}.json` : "no venture folder was given to read it from"}; deploy one with naive workers deploy or naive agent spawn, or a person writes it`);
  const { writes, gone } = workerReach(rec, dir, now ?? nowIso());
  if (gone) return refuse(`${role} may not write ${route}: its reach is gone because ${gone}; a person activates it or deploys a new worker, or a person writes it`);
  // Its own memory (EE-277) is beside its record's globs: a worker with reach always writes it.
  if (owner === role || matches(writes)) return null;
  return refuse(`${role} may not write ${route}: the worker ${role} of ${rec.role} writes only ${writes.join(", ")}, the reach its deployment gives it inside its role's and ${rec.deployed_by}'s; hand the change back to ${rec.deployed_by}, or a person writes it`, writes);
}
