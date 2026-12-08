// The identity hook of the router's door (docs/design/SIGNED_IDENTITY_2026-12-08.md): before an action runs, who it is
// for is proven by a signature when the business requires one, and the signed act rides down to every provenance line
// the action writes (withSigned in packages/naive/src/core/identity.ts).
//
//   holderOf(call)              the person or worker a call acts for, or null when it names neither
//   identityOfCall(dir, call)   Effect: { ok, signed, call } or { ok: false, error, rule }
//
// In order: a read is never signed; a call that carries a signed act (`signature`, from the HTTP API's
// x-naive-signature header or a client that signed it) has it judged; a call that carries none is signed here when
// this laptop or the host's signer holds a key the business has for its holder; then a call that must be signed and
// is not is refused, naming `naive keys`. A bad signature is refused whether or not the business requires one. A
// signed act is taken once (takeAct), so the same bytes sent twice are a replay.

import { Effect } from "effect";
import { bootstrapKey, judgeSigned, mustSign, readIdentity, takeAct, type IdentityFacts } from "../core/identity.ts";
import type { IoError } from "../core/effect/errors.ts";
import { actOf, type Holder, type SignedAct } from "../core/signing.ts";
import { nowIso, nowMs } from "../platform/clock.ts";
import { signer } from "../platform/key-store.ts";
import type { CallArgs } from "./router.ts";

/** The actions that change nothing, which no signature stands behind. */
export const READ_ACTIONS: ReadonlySet<string> = new Set(["read", "view", "layout", "navigate", "head", "template"]);

/**
 * The person or worker a call acts for. A person is named by --by (provenance.agent.id or actor_id), else
 * MENTURA_PERSON. An agent is a worker holder when the business keeps a signing key for its id, which is the only
 * case its act can be signed, so no other agent is a holder.
 */
export function holderOf(a: CallArgs, facts: IdentityFacts | null): Holder | null {
  if (a.actor === "person") {
    const id = (typeof a.provenance?.agent?.id === "string" && a.provenance.agent.id) || a.actor_id || process.env.MENTURA_PERSON || process.env.MENTURA_ACTOR_ID;
    return id ? { kind: "person", id } : null;
  }
  const role = a.actor_id ?? process.env.MENTURA_ACTOR_ID;
  return role && facts?.keys.some((k) => k.holder.kind === "worker" && k.holder.id === role) ? { kind: "worker", id: role } : null;
}

export type Identified = { ok: true; signed: SignedAct | null; call: CallArgs } | { ok: false; error: string; rule: string };

/** Who the call is for, proven when it must be, with the call as it runs: a signed person call names its person. */
export const identityOfCall = Effect.fnUntraced(function* (dir: string, a: CallArgs): Effect.fn.Return<Identified, IoError, "naive/VentureFs"> {
  if (READ_ACTIONS.has(a.action) || a.actor === "public") return { ok: true, signed: null, call: a };
  if (a.actor !== "person" && !a.signature && !(a.actor_id ?? process.env.MENTURA_ACTOR_ID)) return { ok: true, signed: null, call: a };
  const facts: IdentityFacts = yield* readIdentity(dir);
  const holder = holderOf(a, facts);
  if (!holder && !a.signature) return { ok: true, signed: null, call: a };
  const now = nowMs();
  let raw: unknown = a.signature ?? null;
  if (raw === null && holder) {
    const own = bootstrapKey(facts, a.route, a.action);
    const keys = facts.keys.filter((k) => k.holder.kind === holder.kind && k.holder.id === holder.id && (k.status === "active" || k.id === own)).map((k) => k.id);
    if (keys.length) raw = yield* signer(actOf({ business: facts.business, route: a.route, action: a.action, input: a.input, holder, at: nowIso() }), keys);
  }
  if (raw === null) {
    if (holder && mustSign(facts, holder)) {
      const who = holder.kind === "person" ? `person ${holder.id}` : `worker ${holder.id}`;
      return { ok: false, rule: "identity-unsigned", error: `${facts.business} requires a signed act for ${who}, and this ${a.action} on ${a.route} carries none: sign it with a key ${holder.id} holds (naive keys list shows them; naive keys new makes one)` };
    }
    return { ok: true, signed: null, call: a };
  }
  if (!holder) return { ok: false, rule: "identity-mismatch", error: "a signed act names a person or a worker, and this call acts for neither" };
  const judged = judgeSigned(facts, raw, { route: a.route, action: a.action, input: a.input, holder }, now);
  if (judged.ok === false) return { ok: false, rule: judged.rule, error: judged.why };
  const taken = yield* takeAct(dir, judged.signed, now);
  if (taken.ok === false) return { ok: false, rule: "identity-replay", error: taken.why };
  const call: CallArgs = holder.kind === "person" ? { ...a, provenance: { ...a.provenance, agent: { ...a.provenance?.agent, id: holder.id } } } : a;
  return { ok: true, signed: judged.signed, call };
});
