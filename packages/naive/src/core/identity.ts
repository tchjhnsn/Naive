// Signed identity at the door (docs/design/SIGNED_IDENTITY_2026-12-08.md): which acts must be signed in a business,
// whether a signed act stands, and the signed act the current call carries down to its provenance lines.
//
//   readIdentity(dir)                         Effect: the business's id, its signing keys, its people and who holds the root
//   activePersonKeys(facts)                   the person keys whose signatures count now
//   identitySince(keys)                       when person acts first had to be signed, or null
//   keptSignatureErrors(line, keys, business) why a signature kept on a line does not stand
//   personLineCounts(line, stamp)             why a person's line does not count as proof, or null
//   mustSign(facts, holder)                   whether an act for this holder must be signed: a person once any person key
//                                              is active, a worker once it holds an active key
//   bootstrapKey(facts, route, action)        the key a write may activate unsigned by another key: its own bootstrap
//   judgeSigned(facts, signed, call, nowMs)   pure: the key that stands behind a signed act, or why none does
//   takeAct(dir, signed, nowMs)               Effect: records the act's digest, refusing one already taken (a replay)
//   withSigned(signed, fn) / currentSigned()  the act the running call was signed with, for every line it writes
//
// The rules are pure and take their facts and the clock as arguments, because core reads no clock of its own and the
// door reads the keys once per call. A key's status is read from its record's word, the same three words the
// signing-key kind's table holds (packages/naive/src/engine/kinds/signing-key.ts imports KEY_STATUSES from here).

import { AsyncLocalStorage } from "node:async_hooks";
import { basename, join } from "node:path";
import { Effect } from "effect";
import type { IoError } from "./effect/errors.ts";
import { VentureFs } from "./effect/fs.ts";
import { actDigest, inputDigest, keyIdOf, parseSigned, verifyAct, type Holder, type SignedAct } from "./signing.ts";
import { delegationFile, ventureFile } from "./venture-paths.ts";
import type { SigningKey } from "../records/types/records.d.ts";

/** Where a business keeps its signing keys, as a logical path. */
export const KEYS = "governance/keys";
/** The lock a key write takes from its re-read of the keys until it has written (the model's Lock guard). */
export const IDENTITY_LOCK = ".naive/identity.lock";
/** The digests of the signed acts the business took, so a second one is a replay. */
export const SIGNED_ACTS = ".naive/signed-acts.jsonl";
/** How far a signed act's time may be from the business clock, either way. */
export const WINDOW_MS = 5 * 60 * 1000;
export const KEY_STATUSES = ["proposed", "active", "revoked", "expired"] as const;
export type KeyStatus = typeof KEY_STATUSES[number];

export type IdentityFacts = {
  readonly business: string;
  readonly keys: readonly SigningKey[];
  /** Every person id in people/people.json. */
  readonly people: readonly string[];
  /** The people who hold the delegation's root role: who may bootstrap the first person key. */
  readonly roots: readonly string[];
};

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const parsed = (text: string): unknown => { try { return JSON.parse(text) as unknown; } catch { return null; } };

/** The business's keys, people and root, read from its records. A record that does not parse is left out. */
export const readIdentity = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<IdentityFacts, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const readOr = (file: string) => fs.readText(file).pipe(Effect.map(parsed), Effect.catchTag("NotFound", () => Effect.succeed(null)));
  const venture = yield* readOr(ventureFile(dir, "venture.json"));
  const business = isObj(venture) && typeof venture["id"] === "string" ? venture["id"] : basename(dir);
  const folder = ventureFile(dir, KEYS);
  const keys: SigningKey[] = [];
  for (const name of yield* fs.list(folder)) {
    if (!name.endsWith(".json")) continue;
    const k = yield* readOr(join(folder, name));
    if (isObj(k) && typeof k["id"] === "string" && isObj(k["holder"]) && typeof k["public_key"] === "string") keys.push(k as unknown as SigningKey);
  }
  const ppl = yield* readOr(ventureFile(dir, "people/people.json"));
  const people = isObj(ppl) && Array.isArray(ppl["people"]) ? ppl["people"].filter(isObj) : [];
  const delegation = yield* readOr(delegationFile(dir));
  const rootRole = isObj(delegation) && typeof delegation["root"] === "string" ? delegation["root"] : "founder";
  return {
    business, keys,
    people: people.map((p) => String(p["id"])),
    roots: people.filter((p) => p["role"] === rootRole).map((p) => String(p["id"])),
  };
});

export const activePersonKeys = (facts: IdentityFacts): readonly SigningKey[] => facts.keys.filter((k) => k.status === "active" && k.holder.kind === "person");

/** The moment person acts had to be signed: the earliest activation of a person key, or null when none ever was. */
export function identitySince(keys: readonly SigningKey[]): string | null {
  const at = keys.filter((k) => k.holder.kind === "person" && k.activated?.at).map((k) => k.activated!.at).sort();
  return at[0] ?? null;
}

/** The fields of a provenance line the signature rule reads. A line is trusted to have this shape. */
export type SignedLine = {
  readonly entity: string;
  readonly route?: string;
  readonly at: string;
  readonly agent?: { readonly kind?: string; readonly id?: string };
  readonly signature?: unknown;
};

const atMs = (iso: string | undefined): number => (iso ? Date.parse(iso) : NaN);

/**
 * Why a signature kept on a line does not stand, in the words check-signatures prints after the line's place.
 * A line with no signature has none of these: the requirement to carry one is `personLineCounts`. A parse failure,
 * an unknown key, or a key whose id is not its public key stops the rest, because nothing after it can be judged.
 */
export function keptSignatureErrors(line: SignedLine, keys: readonly SigningKey[], business: string): string[] {
  const raw = line.signature;
  if (raw === undefined) return [];
  const p = parseSigned(raw);
  if (p.ok === false) return [`its signature does not parse: ${p.why}`];
  const { act } = p.signed;
  const key = keys.find((k) => k.id === p.signed.key);
  if (!key) return [`signed with ${p.signed.key}, which is no signing key of the business (${KEYS})`];
  if (keyIdOf(key.public_key) !== key.id) return [`${key.id} does not hold the key its id names`];
  const errors: string[] = [];
  if (act.business !== business) errors.push(`the act was signed for business ${act.business}, not ${business}`);
  if (key.holder.kind !== act.holder.kind || key.holder.id !== act.holder.id) errors.push(`${key.id} is held by ${key.holder.kind} ${key.holder.id}, not ${act.holder.id}`);
  if (line.agent?.id !== act.holder.id) errors.push(`the line names ${line.agent?.id ?? "nobody"}, but the act was signed for ${act.holder.id}`);
  if (line.route && act.route !== line.route) errors.push(`the act was signed for ${act.route}, but the line is on ${line.route}`);
  if (!verifyAct(p.signed, key.public_key)) return [...errors, `the signature is not ${key.id}'s`];
  const own = act.route === `${KEYS}/${key.id}`;
  const at = atMs(act.at);
  if (!own && !(atMs(key.activated?.at) <= at)) errors.push(`signed with ${key.id} at ${act.at}, before it was activated${key.activated ? ` (${key.activated.at})` : ""}`);
  if (!own && key.revoked && at >= atMs(key.revoked.at)) errors.push(`signed with ${key.id} at ${act.at}, after it was revoked (${key.revoked.at})`);
  if (!own && key.expires && at >= atMs(key.expires)) {
    const another = keys.some((k) => k.id !== key.id && k.status === "active" && k.holder.kind === "person" && atMs(k.activated?.at) <= at);
    const stillSole = key.status === "active" && key.holder.kind === "person" && !another;
    if (!stillSole) errors.push(`signed with ${key.id} at ${act.at}, at or after it expired (${key.expires})`);
  }
  return errors;
}

/** What proof reads of a business's keys: the records, and the business id an act must name. */
export type IdentityStamp = { readonly keys: readonly SigningKey[]; readonly business: string };

/**
 * Why a person's provenance line does not count as proof, or null when it does.
 * Before any person key was activated, a person's line counts as it always did. Once one was, the line counts only
 * when the signature it carries verifies under a key that person holds, active at that moment. A signature that does
 * not verify never counts, and a line that is not a person's is not this rule's. With no stamp, nothing is required,
 * which is how a caller that has not read the keys keeps the earlier verdict.
 */
export function personLineCounts(line: SignedLine, stamp: IdentityStamp | undefined): string | null {
  if (!stamp || line.agent?.kind !== "person") return null;
  const errors = keptSignatureErrors(line, stamp.keys, stamp.business);
  if (errors.length) return errors[0] ?? null;
  const since = identitySince(stamp.keys);
  if (since && line.at >= since && line.entity !== "venture.json" && line.signature === undefined) {
    return `a person line written ${line.at}, after person acts had to be signed (${since}), carries no signature`;
  }
  return null;
}

/** Whether an act for this holder must carry a signature that stands (rules 1 and 2 of the design). */
export function mustSign(facts: IdentityFacts, holder: Holder): boolean {
  if (holder.kind === "person") return activePersonKeys(facts).length > 0;
  return facts.keys.some((k) => k.status === "active" && k.holder.kind === "worker" && k.holder.id === holder.id);
}

/** The key a write of `route` would bootstrap: its own record, while no person key is active. Null for any other write. */
export function bootstrapKey(facts: IdentityFacts, route: string, action: string): string | null {
  const m = /^governance\/keys\/(key-[0-9a-f]{16})$/.exec(route);
  return m && action === "write" && activePersonKeys(facts).length === 0 ? m[1]! : null;
}

/** What the router's call was: the act a signature must match. */
export type Call = { readonly route: string; readonly action: string; readonly input: unknown; readonly holder: Holder };
export type Judged = { ok: true; key: SigningKey; signed: SignedAct } | { ok: false; rule: string; why: string };

const no = (rule: string, why: string): Judged => ({ ok: false, rule, why });

/**
 * Whether a signed act stands for this call: it matches the call, its key is the business's and held by the act's
 * holder, the signature verifies, the key is active (or proposed and the call is its own bootstrap) and the act is
 * fresh. Pure; the replay check is `takeAct`, because it writes.
 */
export function judgeSigned(facts: IdentityFacts, raw: unknown, call: Call, nowMs: number): Judged {
  const p = parseSigned(raw);
  if (p.ok === false) return no("identity-malformed", p.why);
  const { act } = p.signed;
  if (act.business !== facts.business) return no("identity-mismatch", `the act was signed for business ${act.business}, not ${facts.business}`);
  if (act.route !== call.route || act.action !== call.action) return no("identity-mismatch", `the act was signed for ${act.route} ${act.action}, not ${call.route} ${call.action}`);
  if (act.input !== inputDigest(call.input)) return no("identity-mismatch", "the input is not the one the act was signed for");
  if (act.holder.kind !== call.holder.kind || act.holder.id !== call.holder.id) return no("identity-mismatch", `the act was signed for ${act.holder.kind} ${act.holder.id}, but the call acts for ${call.holder.kind} ${call.holder.id}`);
  const key = facts.keys.find((k) => k.id === p.signed.key);
  if (!key) return no("identity-unknown-key", `${p.signed.key} is no signing key of ${facts.business} (governance/keys)`);
  if (keyIdOf(key.public_key) !== key.id) return no("identity-unknown-key", `${key.id} does not hold the key its id names`);
  if (key.holder.kind !== act.holder.kind || key.holder.id !== act.holder.id) return no("identity-wrong-holder", `${key.id} is held by ${key.holder.kind} ${key.holder.id}, not ${act.holder.id}`);
  if (!verifyAct(p.signed, key.public_key)) return no("identity-bad-signature", `the signature is not ${key.id}'s`);
  const own = bootstrapKey(facts, call.route, call.action) === key.id;
  if (key.status === "revoked") return no("identity-revoked-key", `${key.id} was revoked${key.revoked ? ` on ${key.revoked.at} by ${key.revoked.person}` : ""}, so its signatures no longer count`);
  if (key.status === "expired") return no("identity-expired", `${key.id} expired${key.expires ? ` at ${key.expires}` : ""}, so its signatures no longer count: make a new key (naive keys new)`);
  const expiresAt = key.expires ? Date.parse(key.expires) : NaN;
  const sole = activePersonKeys(facts).length === 1 && activePersonKeys(facts)[0]?.id === key.id;
  if (Number.isFinite(expiresAt) && Date.parse(act.at) >= expiresAt && !sole) return no("identity-expired", `${key.id} expired at ${key.expires}, so its signatures no longer count: make a new key (naive keys new)`);
  if (key.status !== "active" && !own) return no("identity-inactive-key", `${key.id} is ${key.status}: a person activates it first (naive keys activate ${key.id} --by <person>)`);
  const at = Date.parse(act.at);
  if (!Number.isFinite(at) || Math.abs(at - nowMs) > WINDOW_MS) return no("identity-stale", `the act was signed at ${act.at}, more than five minutes from now: sign it again`);
  return { ok: true, key, signed: p.signed };
}

/**
 * Takes one signed act: refuses it when the business took the same act already, else records its digest. Acts older
 * than twice the window are dropped from the file when it is rewritten, because `judgeSigned` refuses them anyway.
 */
export const takeAct = Effect.fnUntraced(function* (dir: string, signed: SignedAct, nowMs: number): Effect.fn.Return<{ ok: true } | { ok: false; why: string }, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const file = ventureFile(dir, SIGNED_ACTS);
  const digest = actDigest(signed.act);
  const text = yield* fs.readText(file).pipe(Effect.catchTag("NotFound", () => Effect.succeed("")));
  const lines = text.split("\n").filter(Boolean).map(parsed).filter(isObj);
  if (lines.some((l) => l["digest"] === digest)) return { ok: false, why: "this signed act was already taken: a replay is refused, so sign the act again" };
  const line = `${JSON.stringify({ digest, at: signed.act.at, key: signed.key })}\n`;
  const old = (l: Record<string, unknown>) => Date.parse(String(l["at"])) < nowMs - 2 * WINDOW_MS;
  if (lines.length > 500 && lines.some(old)) yield* fs.writeText(file, lines.filter((l) => !old(l)).map((l) => JSON.stringify(l)).join("\n") + "\n" + line);
  else yield* fs.append(file, line);
  return { ok: true };
});

const current = new AsyncLocalStorage<SignedAct | null>();
/** Runs fn with the act the call was signed with, so every provenance line it writes keeps it. */
export const withSigned = <T,>(signed: SignedAct | null, fn: () => T): T => current.run(signed, fn);
/** The signed act of the running call, or null. */
export const currentSigned = (): SignedAct | null => current.getStore() ?? null;
