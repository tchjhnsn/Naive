// A signing key as a node kind (docs/design/SIGNED_IDENTITY_2026-12-08.md, EE-300): one public key a person or a
// digital worker signs its acts with, on the one machine every node kind runs
// (packages/naive/src/platform/graph/machine.ts). The table is the statechart TLC checked in
// docs/design/models/identity/SigningKey.tla, whose rules are BootstrapOnlyByRoot, ActivatedByAPerson, NeverReopens
// and ActsSignedByHolder.
//
//   signingKeyAdmission(stored, input, actor, facts)   pass or refuse: the door's decision on one write
//   statusOf("active")                                "active"; a word the kind does not know gives null
//
// Four states and an absent one. A key is `proposed` once it is written for its holder, `active` once a person
// activated it, and `revoked` or `expired` for good. Expiring is the clock's event (a timer, fired as the clock
// whoever runs `naive keys expire`), and only once business time has passed the key's `expires`. Anyone may propose a key for a holder, because a public key alone grants
// nothing. Activating and revoking are a person's acts, refused for an agent rather than held, because an active key
// is what makes a signature count (`grants-reach`). Three guards, each one a TLC bug path when it is left out:
//
//   vouched    the activation is signed by an active key the activating person holds, or it is the business's first
//              person key and the delegation root activates their own key signing with it (bootstrap)
//   keep-last  the last active person key is never revoked, so person acts never go unsigned again
//   keep-last-expiry  nor does the clock expire it: it keeps signing, reported past its expiry, until a person
//              activates its successor (ExpiryKeepsLast in the model)
//   the lock   the router re-reads the keys under .naive/identity.lock before it admits a key write, so two revokes
//              never both pass on what each read (router.ts, the signing-key block)
//
// The fields a key is (its id, holder, algorithm, public key, when it was proposed and when it expires) never change
// once written: a new key is a new record.

import type { Actor, EventSpec, Instant, KindId, Move, NodeKind, NodeState, Parsed, RegisteredKind } from "../../platform/graph/machine.ts";
import { describe, nodeId } from "../../platform/graph/machine.ts";
import type { Admission, Where } from "../../platform/graph/admit.ts";
import { admit, registerDecoder, registerReader } from "../../platform/graph/admit.ts";
import { Effect } from "effect";
import { activePersonKeys, currentSigned, KEY_STATUSES, pastDue, readIdentity, type IdentityFacts, type KeyStatus } from "../../core/identity.ts";
import { nowIso } from "../../platform/clock.ts";
import type { SignedAct } from "../../core/signing.ts";

const KIND = "signing-key" as KindId;
const NO_CLOCK = "" as Instant;

export const STATUSES = KEY_STATUSES;
export type SigningKeyState = "absent" | KeyStatus;
export const EVENTS = ["propose", "activate", "revoke", "expire"] as const;
export type SigningKeyEvent = typeof EVENTS[number];

export const statusOf = (word: unknown): KeyStatus | null =>
  (typeof word === "string" && (STATUSES as readonly string[]).includes(word) ? word as KeyStatus : null);

/** What an activation carries. The door fills it from the keys it read under the lock and the call's signed act. */
export interface ActivatePayload {
  readonly id: string;
  readonly holder: string;
  readonly holder_kind: "person" | "worker";
  /** The key the activation was signed with, or null for an unsigned act. */
  readonly signed_by: string | null;
  /** Whether that key is active now and held by the person who acts. */
  readonly signer_vouches: boolean;
  /** Whether no person key is active now. */
  readonly no_person_key: boolean;
  /** Whether the person who acts holds the delegation's root role. */
  readonly actor_is_root: boolean;
  readonly actor: string;
}
export interface RevokePayload { readonly id: string; readonly last: boolean }
/** What an expiry carries: whether business time has passed the key's expires, and whether it is the last active person key. */
export interface ExpirePayload { readonly id: string; readonly due: boolean; readonly last: boolean }
type Empty = Record<string, never>;
export type SigningKeyEvents = { propose: { readonly id: string }; activate: ActivatePayload; revoke: RevokePayload; expire: ExpirePayload };

const asIs = <P,>(): ((raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const personAct = <P,>(why: string): EventSpec<P> =>
  ({ class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: "grants-reach", why, parse: asIs<P>() });
const payload = <P,>(raw: unknown): Partial<P> => (raw !== null && typeof raw === "object" ? raw as Partial<P> : {});

export const signingKey: NodeKind<SigningKeyState, Empty, SigningKeyEvents> = {
  id: KIND,
  source: "events",
  states: {
    absent: { stage: "absent" },
    proposed: { stage: "proposed" },
    active: { stage: "done" },
    revoked: { stage: "gone", absorbing: true },
    expired: { stage: "gone", absorbing: true },
  },
  initial: { s: "absent", data: {} },
  events: {
    propose: { class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may propose a signing key for a holder; activating it is a person's signed act", parse: asIs() },
    activate: personAct("only a person activates signing key {id}, signing with an active key they hold (naive keys activate {id} --by <person>)"),
    revoke: personAct("only a person revokes signing key {id}, and a revoked key stays revoked: make a new one (naive keys new)"),
    expire: { class: "timer", by: { who: "system", id: "clock" }, agent: "refuse", refuse_rule: "wrong-party", why: "signing key {id} expires when business time passes its expires field (naive keys expire)", parse: asIs() },
  },
  moves: [
    { from: "absent", on: "propose", to: "proposed" },
    { from: "proposed", on: "activate", to: "active", when: ["vouched"] },
    { from: "proposed", on: "revoke", to: "revoked" },
    { from: "active", on: "revoke", to: "revoked", when: ["keep-last"] },
    { from: "proposed", on: "expire", to: "expired", when: ["due"] },
    { from: "active", on: "expire", to: "expired", when: ["due", "keep-last-expiry"] },
  ],
  guards: {
    vouched: ({ payload: raw }) => {
      const p = payload<ActivatePayload>(raw);
      if (p.signer_vouches === true) return null;
      if (p.signed_by === p.id && p.no_person_key === true && p.actor_is_root === true && p.holder_kind === "person" && p.holder === p.actor) return null;
      if (p.no_person_key === true) return `the business has no active person key yet, so only the delegation root activates the first one, their own, signing with it (naive keys bootstrap ${String(p.id)} --by <root>)`;
      return `${String(p.id)} is activated by a person signing with an active key they hold${p.signed_by ? `; ${p.signed_by} is not one` : ", and this act is unsigned"}`;
    },
    "keep-last": ({ payload: raw }) => (payload<RevokePayload>(raw).last === true
      ? `${String(payload<RevokePayload>(raw).id)} is the business's last active person key, so revoking it would let person acts go unsigned again: activate another person key first`
      : null),
    due: ({ payload: raw }) => (payload<ExpirePayload>(raw).due === true ? null : `${String(payload<ExpirePayload>(raw).id)} has not reached its expiry, so the clock does not expire it`),
    "keep-last-expiry": ({ payload: raw }) => (payload<ExpirePayload>(raw).last === true
      ? `${String(payload<ExpirePayload>(raw).id)} is the business's last active person key, so it keeps signing past its expiry until a person activates its successor (naive keys new, then naive keys activate)`
      : null),
  },
  stored: {
    record: "signing-key",
    read: (record: unknown) => {
      const s = record !== null && typeof record === "object" ? statusOf((record as Record<string, unknown>)["status"]) : null;
      return s === null ? null : { s, data: {} };
    },
    write: (state: NodeState<SigningKeyState, Empty>): Readonly<Record<string, unknown>> => ({ status: state.s }),
  },
};

export const REGISTERED: readonly RegisteredKind[] = [describe(signingKey)];
const KINDS = new Map(REGISTERED.map((k) => [k.id, k]));

const froms = (m: Move<SigningKeyState, SigningKeyEvents>): readonly SigningKeyState[] => (Array.isArray(m.from) ? m.from : [m.from as SigningKeyState]);
export function eventBetween(from: SigningKeyState, to: SigningKeyState): SigningKeyEvent | null {
  const hit = signingKey.moves.find((m) => froms(m).includes(from) && (m.to === "same" ? from : m.to) === to);
  return hit ? hit.on : null;
}

const FIXED = ["id", "holder", "alg", "public_key", "proposed_at", "expires"] as const;
const CLOCK: Actor = { kind: "system", id: "clock" } as Actor;
const refused = (rule: string, why: string): Admission => ({ then: "refuse", rule, why, run: null });
const obj = (x: unknown): Record<string, unknown> | null => (x !== null && typeof x === "object" && !Array.isArray(x) ? x as Record<string, unknown> : null);
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** What the door measures a key write against: the business's keys as read under the lock, the business time it read them at, and the call's signed act. */
export type KeyFacts = { readonly identity: IdentityFacts; readonly signed: SignedAct | null; readonly now: string };

/**
 * Admits one write of a signing key: the fixed fields stay as they were, the status moves only along the table,
 * and an activation or a revocation names the person and the key that signed it, as the call's signed act says.
 */
export function signingKeyAdmission(stored: unknown, input: unknown, actor: Actor, facts: KeyFacts): Admission {
  const before = obj(stored), after = obj(input);
  if (!after) return refused("no-event", "a signing key is an object");
  const name = typeof after["id"] === "string" ? after["id"] : "the key";
  const from: SigningKeyState = before ? statusOf(before["status"]) ?? "absent" : "absent";
  if (before && statusOf(before["status"]) === null) return refused("no-event", `${name} holds a status the signing-key kind does not know (${STATUSES.join(", ")})`);
  const to = statusOf(after["status"]);
  if (to === null) return refused("no-event", `${name} claims a status that is not one of ${STATUSES.join(", ")}`);
  if (before) for (const f of FIXED) if (!same(before[f], after[f])) return refused("frozen", `${name}'s ${f} never changes once written: a new key is a new record (naive keys new)`);
  if (from === "revoked" || from === "expired") return same(before, after) ? { then: "pass", events: [] } : refused("no-row", `${name} was ${from} and stays ${from}: make a new key (naive keys new)`);
  if (before && same(before["expired"], after["expired"]) === false && to === from) return refused("frozen", `${name}'s expiry is written by the sweep and never after`);
  if (before && same(before["activated"], after["activated"]) === false && to === from) return refused("frozen", `${name}'s activation is written by the activation and never after`);
  if (before && same(before["revoked"], after["revoked"]) === false && to === from) return refused("frozen", `${name}'s revocation is written by the revocation and never after`);
  if (from === to) return { then: "pass", events: [] };
  const event = eventBetween(from, to);
  if (!event) return refused("no-row", from === "absent" ? `a signing key starts proposed: write it with status proposed (naive keys new)` : `a signing key does not go from ${from} to ${to}`);
  const holder = obj(after["holder"]);
  // Who may fire the event is the machine's question (activate and revoke are a person's); this is only the name the record must carry.
  const person = actor.id;
  const signedBy = facts.signed && facts.signed.act.holder.kind === "person" && facts.signed.act.holder.id === person ? facts.signed.key : null;
  const live = activePersonKeys(facts.identity);
  let eventPayload: unknown = { id: name };
  if (event === "activate") {
    const a = obj(after["activated"]);
    const by = signedBy === name ? "bootstrap" : signedBy;
    if (!a || a["person"] !== person || (by !== null && a["by"] !== by)) {
      return refused("activated", `an activation names who activated ${name} and the key they signed with: activated.person ${person || "<person>"}, activated.by ${by ?? "<key>"} (naive keys activate does this)`);
    }
    const signer = signedBy ? facts.identity.keys.find((k) => k.id === signedBy) : undefined;
    eventPayload = {
      id: name, holder: String(holder?.["id"] ?? ""), holder_kind: holder?.["kind"] === "worker" ? "worker" : "person",
      signed_by: signedBy, signer_vouches: !!signer && signer.id !== name && signer.status === "active" && signer.holder.kind === "person" && signer.holder.id === person,
      no_person_key: live.length === 0, actor_is_root: facts.identity.roots.includes(person), actor: person,
    } satisfies ActivatePayload;
  }
  if (event === "revoke") {
    const r = obj(after["revoked"]);
    if (!r || r["person"] !== person || (signedBy !== null && r["by"] !== signedBy)) {
      return refused("revoked", `a revocation names who revoked ${name}, why, and the key they signed with when they signed (naive keys revoke does this)`);
    }
    // Read under the lock: a key revoked while this call waited no longer signs anything, its own revocation included.
    const signer = signedBy ? facts.identity.keys.find((k) => k.id === signedBy) : undefined;
    if (signedBy && signer?.status !== "active") return refused("identity-revoked-key", `${signedBy} is no longer active, so it does not sign the revocation of ${name}: sign with an active key`);
    eventPayload = { id: name, last: from === "active" && holder?.["kind"] === "person" && live.length === 1 && live[0]!.id === name } satisfies RevokePayload;
  }
  if (event === "expire") {
    const x = obj(after["expired"]);
    if (!x || typeof x["at"] !== "string") return refused("expired", `an expiry names when the sweep moved ${name}: expired.at (naive keys expire does this)`);
    const key = facts.identity.keys.find((k) => k.id === name);
    const nowMs = Date.parse(facts.now);
    eventPayload = { id: name, due: !!key && pastDue(key, nowMs), last: from === "active" && holder?.["kind"] === "person" && live.length === 1 && live[0]!.id === name } satisfies ExpirePayload;
  }
  const node = nodeId(KIND, name);
  // A timer is the clock's event whoever ran the command, as a worker's expiry is.
  return admit({ intents: [{ node, kind: event, payload: eventPayload }], states: new Map([[node, { s: from, data: {}, causes: [] }]]),
    actor: event === "expire" ? CLOCK : actor, at: NO_CLOCK, override: null, unverified_counts: true }, KINDS);
}

// The door's registry: the router reads the facts with this reader under the identity lock, then decodes the write.
registerReader("signing-key", (dir) => Effect.map(readIdentity(dir), (identity) => ({ identity, now: nowIso() })));
registerDecoder("signing-key", (before, after, actor, where: Where) => {
  const read = where.facts as { identity: IdentityFacts; now: string };
  return signingKeyAdmission(before, after, actor, { identity: read.identity, now: read.now, signed: currentSigned() });
});
