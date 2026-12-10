// Who is acting (M-18, like cookies in a Server Action) and access on every read (F-5). Every action
// through the router carries who is acting, a person or an agent, and in which team-plan role. The
// router checks it before anything else, on every call: the actor is a person or an agent, an agent
// never acts in a role a person holds, and a venture can refuse role ids its team plan does not list
// (naive.config.json acting.unknown_roles). Each answer carries `acting` back. When who is acting
// changes between two calls on one interface, or the role's entry in the team plan changes, the next
// answer carries `acting_changed` with the routes the new identity may reach: the re-render.
//
// Access (P-27) is checked again at the record: a list read returns only the items the role may read,
// so a role allowed one product never sees the others. Credentials never enter here; connectors keep
// them, and the platform's stay in platform/ (EE-041).

import { AsyncLocalStorage } from "node:async_hooks";
import { createHash } from "node:crypto";
import { globsOf, mayReadItem, mayReadSome, roleOf, teamPlan } from "../platform/access.ts";
import { configFor } from "../engine/naive-config.ts";
import type { Answer, CallArgs, RunEffect } from "./router.ts";
import { withSigned } from "../core/identity.ts";
import { identityOfCall } from "./identity.ts";

export { mayReadItem, mayReadSome };

// The signal projector (signal library design, "Records people own and records the projector owns"). A record type
// with `writer: "projection"` in the data model is written only by the projector, and the projector is code: an
// agent whose role is `projector` and whose call carries this symbol. A symbol never survives JSON, so no CLI flag,
// MCP tool, HTTP body or environment variable can claim it, and the role id `projector` is refused on any call that
// does not carry it. Only the router's own code holds it (the signal pull, router/orchestration/signals.ts, calls asProjector). Nothing
// below the router imports this file, so engine code cannot reach it either.
export const PROJECTOR: unique symbol = Symbol("naive.projector");
export const PROJECTOR_ID = "projector";
/** A router call made as the signal projector. Only the router's orchestration code calls this. */
export const asProjector = <T extends object>(args: T): T & { actor: "agent"; actor_id: typeof PROJECTOR_ID; [PROJECTOR]: true } => ({ ...args, actor: "agent", actor_id: PROJECTOR_ID, [PROJECTOR]: true });
/** Whether a call carries the projector's symbol. */
export const isProjector = (a: { [PROJECTOR]?: boolean } | null | undefined): boolean => !!a && a[PROJECTOR] === true;

/** Checks who is acting on a venture. Returns { ok, who: { kind, role, known, occupant } } or { ok: false, error }. */
/** Who is acting, as actingOf answers it. */
export type Who = { kind: string; role: string | null; known?: boolean; occupant?: string; projector?: boolean };
type Acting = { ok: true; who: Who; error?: undefined } | { ok: false; error: string; who?: Who };

export function actingOf(dir: string | null, kind: string, roleId: string | null | undefined): Acting {
  const who: Who = { kind, role: roleId ?? null };
  // The public reader (field visibility): what a public component may read; reads only, in no role.
  if (kind === "public") return roleId ? { ok: false, error: "the public reader acts in no role", who } : { ok: true, who };
  if (kind !== "agent" && kind !== "person") return { ok: false, error: `the actor is a person or an agent, not ${kind}`, who };
  if (!dir || !roleId) return { ok: true, who };
  const plan = teamPlan(dir);
  if (!plan) return { ok: true, who };
  const role = (plan.roles ?? []).find((r: { id: string }) => r.id === roleId);
  if (!role) {
    let mode = "allow";
    try { mode = configFor(dir).acting?.unknown_roles ?? "allow"; } catch {}
    if (mode === "refuse") return { ok: false, error: `${roleId} is not a role in the team plan, and naive.config.json refuses unknown roles (acting.unknown_roles)`, who };
    return { ok: true, who: { ...who, known: false } };
  }
  if (kind === "agent" && role.occupant === "person") return { ok: false, error: `${roleId} is a person's role in the team plan: an agent may not act in it`, who };
  return { ok: true, who: { ...who, known: true, occupant: role.occupant } };
}

/** A fingerprint of who is acting: kind, role and the role's team-plan entry, so a changed entry counts as a change. */
export function fingerprint(dir: string | null, who: Who): string {
  return createHash("sha256").update(JSON.stringify({ kind: who.kind, role: who.role, entry: dir && who.role ? roleOf(dir, who.role) : null })).digest("hex");
}

/** The routes an identity may reach: globs to read and write. */
export function reach(dir: string | null, roleId: string | null | undefined): { read: string[]; write: string[] } {
  const g = dir && roleId ? globsOf(dir, roleId) : null;
  return g ?? { read: ["**"], write: ["**"] };
}

/** The id of a collection item from its file, given the collection's file patterns (products/*.json). */
export function itemId(patterns: string[], path: string): string {
  for (const g of patterns) {
    if (!g.includes("*")) continue;
    const m = path.match(new RegExp("^" + g.split("*").map((s) => s.replace(/[.+^${}()|[\]\\]/g, "\\$&")).join("([^/]*)") + "$"));
    if (m) return m[1];
  }
  return path;
}

const nested = new AsyncLocalStorage<boolean>();
const last = new Map<string, { fp: string; acting: { kind: string; role: string | null } }>();

/**
 * Runs one router action with who is acting checked first and carried on the answer. inner is the
 * router's own call; findDir finds a venture folder. Calls the router makes inside another call
 * (a view's read, the overview's slots) are checked too, but only the outer call tracks changes.
 */
export async function actingCall(a: CallArgs, inner: (a: CallArgs) => Answer | Promise<Answer>, findDir: (venture: string, workspace?: string) => string | null, run?: RunEffect): Promise<Answer> {
  const kind = a.actor ?? "agent", role = a.actor_id ?? process.env.MENTURA_ACTOR_ID;
  let dir: string | null = null;
  try { dir = a.venture ? findDir(a.venture, a.workspace) : null; } catch {}
  const projector = isProjector(a);
  // The projector is Naive's code, not a team-plan role: it skips the plan, and nobody else may name it.
  const check: Acting = projector
    ? kind === "agent" && role === PROJECTOR_ID ? { ok: true, who: { kind, role, projector: true } } : { ok: false, error: "the projector acts as an agent with actor_id projector (asProjector)" }
    : role === PROJECTOR_ID ? { ok: false, error: "projector is the signal projector's id, and only Naive's own code acts as it: a person or another agent may not claim it from the CLI, MCP, the HTTP API or MENTURA_ACTOR_ID" }
    : actingOf(dir, kind, role);
  const acting = { kind, role: role ?? null };
  if (!check.ok) return { ok: false, error: check.error, acting };
  if (nested.getStore()) return { ...(await inner(a)), acting };
  // Identity hook (packages/naive/src/router/identity.ts): who the outer call is for is proven by a signature when the
  // business requires one, and the signed act rides down to every provenance line the call writes.
  if (dir && run && !projector) {
    const id = await run(identityOfCall(dir, a));
    if (id.ok === false) return { ok: false, error: id.error, gate_rule: id.rule, refused_by: "signed identity", acting };
    if (id.signed) {
      const signedCall = id.call;
      return withSigned(id.signed, () => actingInner(signedCall, inner, dir, check.who, acting, role));
    }
  }
  return actingInner(a, inner, dir, check.who, acting, role);
}

function actingInner(a: CallArgs, inner: (a: CallArgs) => Answer | Promise<Answer>, dir: string | null, who: Who, acting: { kind: string; role: string | null }, role: string | undefined): Promise<Answer> {
  let changed: { from: { kind: string; role: string | null }; to: { kind: string; role: string | null }; may: { read: string[]; write: string[] } } | null = null;
  if (dir) {
    const key = `${dir}\0${a.via ?? "router"}`, fp = fingerprint(dir, who), prev = last.get(key);
    if (prev && prev.fp !== fp) changed = { from: prev.acting, to: acting, may: reach(dir, role) };
    last.set(key, { fp, acting });
  }
  return Promise.resolve(nested.run(true, () => inner(a))).then((r) => ({ ...r, acting, ...(changed ? { acting_changed: changed } : {}) }));
}
