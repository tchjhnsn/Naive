#!/usr/bin/env node
// `naive keys` (docs/design/SIGNED_IDENTITY_2026-12-08.md): the signing keys a person or a digital worker signs its
// acts with. The private key is made here and filed only in this laptop's key store (packages/naive/src/platform/key-store.ts,
// mode 0600 outside the business folder); the business keeps the public key as a record at governance/keys/<id>.json,
// written through the router, so the signing-key kind (packages/naive/src/engine/kinds/signing-key.ts), the identity
// lock and the provenance line all apply.
//
//   node packages/naive/src/router/orchestration/keys.ts <venture dir> list [--json]
//   node packages/naive/src/router/orchestration/keys.ts <venture dir> new (--by <person> | --worker <id> --by <person>) [--label <text>]
//   node packages/naive/src/router/orchestration/keys.ts <venture dir> bootstrap <key> --by <root person>
//   node packages/naive/src/router/orchestration/keys.ts <venture dir> activate <key> --by <person>
//   node packages/naive/src/router/orchestration/keys.ts <venture dir> revoke <key> --by <person> --why <text>
//   node packages/naive/src/router/orchestration/keys.ts <venture dir> sweep --by <person>
//
// new proposes a key: anyone may, because a public key alone grants nothing. bootstrap activates the business's first
// person key, the root's own, signed with that key. activate and revoke are a person's acts signed with an active key
// that person holds on this laptop, which this command picks and names in the record before it signs, so the act it
// signs is the write it sends. A revocation while no person key is active needs no signature.

import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { Refused, type NaiveError } from "../../core/effect/errors.ts";
import type { VentureServices } from "../../core/effect/runtime.ts";
import { runVenture } from "../../core/effect/run.ts";
import { activePersonKeys, KEYS, readIdentity } from "../../core/identity.ts";
import { actOf, newKeyPair, type Holder, type SignedAct } from "../../core/signing.ts";
import { nowIso } from "../../platform/clock.ts";
import { heldKeys, saveKey, signWith } from "../../platform/key-store.ts";
import { draft as draftSigningKey } from "../../engine/generators/signing-key.ts";
import type { SigningKey } from "../../records/types/records.d.ts";
import { callEffect, type CallArgs } from "../router.ts";

const ventureId = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<string, NaiveError, VentureServices> {
  return (yield* readIdentity(dir)).business;
});

const refuse = (rule: string, message: string, hint?: string) => new Refused({ rule, message, ...(hint ? { hint } : {}) });

/** One write of a key record as `by`, signed by `signed` when given. Refused answers become a tagged Refused. */
const writeKey = Effect.fnUntraced(function* (dir: string, rec: SigningKey, by: string, signed: SignedAct | null, note: string): Effect.fn.Return<unknown, NaiveError, VentureServices> {
  const args: CallArgs = {
    venture: yield* ventureId(dir), workspace: dir, route: `${KEYS}/${rec.id}`, action: "write", input: rec, actor: "person", via: "cli",
    provenance: { note, agent: { id: by } }, ...(signed ? { signature: signed } : {}),
  };
  const answer = yield* callEffect(args);
  if (!answer.ok) return yield* refuse(String((answer as { gate_rule?: string }).gate_rule ?? "keys"), String(answer.error ?? "the key write was refused"));
  return answer.result;
});

/** Signs the write of `rec` as person `by` with `key`, which this laptop must hold. */
const signKeyWrite = Effect.fnUntraced(function* (dir: string, rec: SigningKey, by: string, key: string): Effect.fn.Return<SignedAct, NaiveError, VentureServices> {
  const holder: Holder = { kind: "person", id: by };
  const act = actOf({ business: yield* ventureId(dir), route: `${KEYS}/${rec.id}`, action: "write", input: rec, holder, at: nowIso() });
  const signed = yield* signWith(act, [key]);
  if (!signed) return yield* refuse("identity-unsigned", `this laptop does not hold ${key}'s private key, so it cannot sign as ${by}`, "naive keys list shows which keys this laptop holds");
  return signed;
});

/** A signature with this key still counts at `now`: no expiry, an expiry that does not parse, or an expiry still ahead.
 *  `judgeSigned` refuses a parsed expiry at or before the act, so this is the same line. */
const stillSigns = (k: SigningKey, now: number): boolean => {
  if (!k.expires) return true;
  const at = Date.parse(k.expires);
  if (!Number.isFinite(at) || !Number.isFinite(now)) return true;
  return now < at;
};

/** The active person key `by` holds that this laptop can sign with, or null.
 *  A key whose time has passed is not chosen while another key of theirs still counts, because the sweep
 *  signs the expiry write and `judgeSigned` refuses that signature. The last active person key of the
 *  business is the exception `judgeSigned` already gives, so a sweep can still sign when that is all that is left. */
const signerFor = Effect.fnUntraced(function* (dir: string, by: string): Effect.fn.Return<string | null, NaiveError, VentureServices> {
  const facts = yield* readIdentity(dir);
  const held = new Set(yield* heldKeys());
  const people = activePersonKeys(facts);
  const mine = people.filter((k) => k.holder.id === by && held.has(k.id));
  const live = mine.filter((k) => stillSigns(k, Date.parse(nowIso())));
  if (live[0]) return live[0].id;
  const only = mine.length === 1 ? mine[0] : undefined;
  if (only && people.length === 1 && people[0].id === only.id) return only.id;
  return null;
});

const keyOf = Effect.fnUntraced(function* (dir: string, id: string): Effect.fn.Return<SigningKey, NaiveError, VentureServices> {
  const k = (yield* readIdentity(dir)).keys.find((x) => x.id === id);
  if (!k) return yield* refuse("identity-unknown-key", `${id} is no signing key of this business (${KEYS})`, "naive keys list");
  return k;
});

export type KeyRow = { id: string; holder: string; status: string; label: string | null; held_here: boolean };

export type SweepRow = { id: string; expired: boolean; why: string };

/** Expires every key whose expires time has passed, except the last active person key, which stays so the unsigned door never opens. */
export const sweep = Effect.fnUntraced(function* (dir: string, by: string): Effect.fn.Return<SweepRow[], NaiveError, VentureServices> {
  if (!by) return yield* refuse("keys-by", "naive keys sweep names the person who runs it: --by <person>");
  const facts = yield* readIdentity(dir);
  const now = Date.parse(nowIso());
  const due = facts.keys.filter((k) => (k.status === "active" || k.status === "proposed") && k.expires !== undefined && Date.parse(k.expires) <= now)
    .slice().sort((a, b) => (a.expires! < b.expires! ? -1 : a.expires! > b.expires! ? 1 : 0));
  if (!due.length) return [];
  const signer = yield* signerFor(dir, by);
  if ((yield* readIdentity(dir)).keys.some((k) => k.status === "active" && k.holder.kind === "person") && !signer) {
    return yield* refuse("identity-unsigned", `${by} holds no active key on this laptop to sign the sweep with`, "naive keys list shows which keys this laptop holds");
  }
  const people = new Set(facts.keys.filter((k) => k.status === "active" && k.holder.kind === "person").map((k) => k.id));
  const rows: SweepRow[] = [];
  for (const k of due) {
    const last = k.status === "active" && k.holder.kind === "person" && people.size === 1 && people.has(k.id);
    if (last) { rows.push({ id: k.id, expired: false, why: "it is the last active person key, so expiring it would let person acts go unsigned again" }); continue; }
    const next: SigningKey = { ...k, status: "expired" };
    yield* writeKey(dir, next, by, signer ? yield* signKeyWrite(dir, next, by, signer) : null, `naive keys sweep: the clock expired ${k.id} at ${k.expires}`);
    people.delete(k.id);
    rows.push({ id: k.id, expired: true, why: `expired at ${k.expires}` });
  }
  return rows;
});

export const list = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<KeyRow[], NaiveError, VentureServices> {
  const facts = yield* readIdentity(dir);
  const held = new Set(yield* heldKeys());
  return facts.keys.map((k) => ({ id: k.id, holder: `${k.holder.kind} ${k.holder.id}`, status: k.status, label: k.label ?? null, held_here: held.has(k.id) }));
});

/** Makes a key pair, proposes its public key for the holder, and files the private key in this laptop's store. */
export const create = Effect.fnUntraced(function* (dir: string, o: { by: string; worker?: string; label?: string; expires?: string }): Effect.fn.Return<{ id: string; holder: Holder; stored: string }, NaiveError, VentureServices> {
  if (!o.by) return yield* refuse("keys-by", "naive keys new names the person who proposes it: --by <person>");
  const holder: Holder = o.worker ? { kind: "worker", id: o.worker } : { kind: "person", id: o.by };
  const pair = newKeyPair();
  const drafted = draftSigningKey({ holder, public_key: pair.publicKey, proposed_at: nowIso(), ...(o.label ? { label: o.label } : {}), ...(o.expires ? { expires: o.expires } : {}) });
  if (!drafted.ok || !drafted.draft) return yield* refuse("keys-schema", (drafted.errors ?? []).join("; ") || "the key record does not match its schema");
  yield* writeKey(dir, drafted.draft, o.by, null, `naive keys new: ${o.by} proposed ${drafted.draft.id} for ${holder.kind} ${holder.id}`);
  const saved = yield* saveKey({ holder, publicKey: pair.publicKey, privateKeyPem: pair.privateKeyPem });
  return { id: saved.id, holder, stored: saved.where };
});

/** The root's first person key, activated by the root signing with it while no person key is active. */
export const bootstrap = Effect.fnUntraced(function* (dir: string, id: string, by: string): Effect.fn.Return<{ id: string; activated: string }, NaiveError, VentureServices> {
  const k = yield* keyOf(dir, id);
  const at = nowIso();
  const next: SigningKey = { ...k, status: "active", activated: { by: "bootstrap", person: by, at } };
  yield* writeKey(dir, next, by, yield* signKeyWrite(dir, next, by, id), `naive keys bootstrap: ${by} activated ${id}, the business's first person key`);
  return { id, activated: at };
});

/** Activates a proposed key, signed by an active key `by` holds on this laptop. */
export const activate = Effect.fnUntraced(function* (dir: string, id: string, by: string): Effect.fn.Return<{ id: string; signed_by: string }, NaiveError, VentureServices> {
  const k = yield* keyOf(dir, id);
  const signer = yield* signerFor(dir, by);
  if (!signer) return yield* refuse("identity-unsigned", `${by} holds no active key on this laptop to sign the activation of ${id} with`, `the business's first person key is bootstrapped instead: naive keys bootstrap ${id} --by <root>`);
  const next: SigningKey = { ...k, status: "active", activated: { by: signer, person: by, at: nowIso() } };
  yield* writeKey(dir, next, by, yield* signKeyWrite(dir, next, by, signer), `naive keys activate: ${by} activated ${id}, signing with ${signer}`);
  return { id, signed_by: signer };
});

/** Revokes a key for good, signed by an active key `by` holds when the business has one. */
export const revoke = Effect.fnUntraced(function* (dir: string, id: string, by: string, why: string): Effect.fn.Return<{ id: string; signed_by: string | null }, NaiveError, VentureServices> {
  if (!why.trim()) return yield* refuse("keys-why", "a revocation says why: --why <text>");
  const k = yield* keyOf(dir, id);
  const signer = yield* signerFor(dir, by);
  const next: SigningKey = { ...k, status: "revoked", revoked: { ...(signer ? { by: signer } : {}), person: by, at: nowIso(), why } };
  yield* writeKey(dir, next, by, signer ? yield* signKeyWrite(dir, next, by, signer) : null, `naive keys revoke: ${by} revoked ${id}: ${why}`);
  return { id, signed_by: signer };
});

const flag = (args: readonly string[], name: string): string | undefined => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};

/** The command line's program: what it prints, as one Effect. */
export const main = Effect.fnUntraced(function* (dir: string, args: readonly string[]): Effect.fn.Return<string, NaiveError, VentureServices> {
  const [cmd = "list", id = ""] = args;
  const by = flag(args, "--by") ?? "";
  if (cmd === "list") {
    const rows = yield* list(dir);
    if (args.includes("--json")) return JSON.stringify(rows, null, 2);
    return rows.length ? rows.map((r) => `${r.id}  ${r.status.padEnd(8)}  ${r.holder}${r.label ? `  (${r.label})` : ""}${r.held_here ? "  held here" : ""}`).join("\n") : "no signing keys yet: naive keys new --by <person>";
  }
  if (cmd === "new") {
    const worker = flag(args, "--worker"), label = flag(args, "--label"), expires = flag(args, "--expires");
    const made = yield* create(dir, { by, ...(worker ? { worker } : {}), ...(label ? { label } : {}), ...(expires ? { expires } : {}) });
    return `proposed ${made.id} for ${made.holder.kind} ${made.holder.id}; the private key is in ${made.stored}\nnext: naive keys ${made.holder.kind === "person" ? "bootstrap (the first person key, by the root) or activate" : "activate"} ${made.id} --by <person>`;
  }
  if (cmd === "bootstrap") { const r = yield* bootstrap(dir, id, by); return `activated ${r.id} at ${r.activated}: from now on every person act in this business is signed`; }
  if (cmd === "activate") { const r = yield* activate(dir, id, by); return `activated ${r.id}, signed with ${r.signed_by}`; }
  if (cmd === "revoke") { const r = yield* revoke(dir, id, by, flag(args, "--why") ?? ""); return `revoked ${r.id}${r.signed_by ? `, signed with ${r.signed_by}` : ""}`; }
  if (cmd === "sweep") {
    const rows = yield* sweep(dir, by);
    if (args.includes("--json")) return JSON.stringify(rows, null, 2);
    return rows.length ? rows.map((r) => `${r.expired ? "expired" : "kept"}  ${r.id}: ${r.why}`).join("\n") : "no signing key has reached its expires time";
  }
  return yield* refuse("keys-usage", `naive keys ${cmd} is not a command`, "naive keys list | new | bootstrap | activate | revoke | sweep");
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [dir = ".", ...args] = process.argv.slice(2);
  void runVenture(dir, main(dir, args)).then((out) => { if (out !== undefined) console.log(out); });
}
