#!/usr/bin/env node
// Signed identity at rest (docs/design/SIGNED_IDENTITY_2026-12-08.md): the router judges a signed act before the action
// runs and keeps it on every provenance line the action writes, inside the line's hash; this check reads the log back
// and judges each kept act again against the business's signing keys, so a line edited or forged after the fact fails
// here even when its chain was rebuilt.
//
//   node packages/naive/src/platform/check-signatures.ts <venture dir> [--json]
//
// It fails on a kept signature that does not parse, names a key the business does not have, a key whose id is not its
// public key, a holder that is not the key's or not the line's agent, a route that is not the line's, a signature that
// does not verify, and an act signed while its key was not active (before its activation, or after its revocation,
// save the key's own bootstrap and revocation), and an act signed past its key's expiry while another person key
// within its expiry was active (the last person key keeps signing past its expiry, keep-last-expiry). It warns, and does not fail, on each person line written after the
// business's first person key was activated that carries no signature: those are writes that skip the router
// (packages/naive/src/platform/direct-writes.json), which signed identity does not reach yet.

import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import type { IoError, ParseError } from "../core/effect/errors.ts";
import { NodeFs } from "../core/effect/fs.ts";
import { KEYS, readIdentity } from "../core/identity.ts";
import { entriesEffect, type Entry } from "../core/provenance.ts";
import { keyIdOf, parseSigned, verifyAct } from "../core/signing.ts";
import type { SigningKey } from "../records/types/records.d.ts";

export type SignatureReport = { errors: string[]; warnings: string[]; signed: number; unsigned_after: number; since: string | null };

const t = (iso: string | undefined): number => (iso ? Date.parse(iso) : NaN);

/** The moment person acts had to be signed: the earliest activation of a person key, or null when none ever was. */
export function identitySince(keys: readonly SigningKey[]): string | null {
  const at = keys.filter((k) => k.holder.kind === "person" && k.activated?.at).map((k) => k.activated!.at).sort();
  return at[0] ?? null;
}

/** Whether a key was signing at a moment: activated by then, and neither revoked nor expired by then. Pure. */
const liveAt = (k: SigningKey, at: number): boolean => t(k.activated?.at) <= at && !(k.revoked && t(k.revoked.at) <= at) && !(k.expired && t(k.expired.at) <= at);
/** Whether a person key past its expiry was the business's last person key at a moment, so it still signed (keep-last-expiry). Pure. */
export const lastAt = (keys: readonly SigningKey[], key: SigningKey, at: number): boolean =>
  key.holder.kind === "person" && !keys.some((k) => k.id !== key.id && k.holder.kind === "person" && liveAt(k, at) && !(k.expires && t(k.expires) <= at));

/** Whether a line had to carry a signature that stands: a person line once a person key was active, a worker line while that worker held an active key. Pure. */
export function mustHaveSigned(line: Entry, keys: readonly SigningKey[]): boolean {
  if (line.entity === "venture.json") return false;
  const kind = line.agent?.kind, id = line.agent?.id, at = t(line.at);
  if (kind === "person") { const since = identitySince(keys); return since !== null && line.at >= since; }
  return keys.some((k) => k.holder.kind === "worker" && k.holder.id === id && liveAt(k, at));
}

/** What one line's kept signature says: whether it carries one, and every problem with it. Pure. */
export function lineSignature(line: Entry, keys: readonly SigningKey[], business: string): { signed: boolean; problems: string[] } {
  const raw = (line as Entry & { signature?: unknown }).signature;
  if (raw === undefined) return { signed: false, problems: [] };
  const problems: string[] = [];
  const p = parseSigned(raw);
  if (p.ok === false) return { signed: true, problems: [`its signature does not parse: ${p.why}`] };
  const { act } = p.signed;
  const key = keys.find((k) => k.id === p.signed.key);
  if (!key) return { signed: true, problems: [`signed with ${p.signed.key}, which is no signing key of the business (${KEYS})`] };
  if (keyIdOf(key.public_key) !== key.id) return { signed: true, problems: [`${key.id} does not hold the key its id names`] };
  if (act.business !== business) problems.push(`the act was signed for business ${act.business}, not ${business}`);
  if (key.holder.kind !== act.holder.kind || key.holder.id !== act.holder.id) problems.push(`${key.id} is held by ${key.holder.kind} ${key.holder.id}, not ${act.holder.id}`);
  if (line.agent?.id !== act.holder.id) problems.push(`the line names ${line.agent?.id ?? "nobody"}, but the act was signed for ${act.holder.id}`);
  if (line.route && act.route !== line.route) problems.push(`the act was signed for ${act.route}, but the line is on ${line.route}`);
  if (!verifyAct(p.signed, key.public_key)) return { signed: true, problems: [...problems, `the signature is not ${key.id}'s`] };
  const own = act.route === `${KEYS}/${key.id}`;
  const at = t(act.at);
  if (!own && !(t(key.activated?.at) <= at)) problems.push(`signed with ${key.id} at ${act.at}, before it was activated${key.activated ? ` (${key.activated.at})` : ""}`);
  if (!own && key.revoked && at >= t(key.revoked.at)) problems.push(`signed with ${key.id} at ${act.at}, after it was revoked (${key.revoked.at})`);
  if (!own && key.expires && at >= t(key.expires) && !lastAt(keys, key, at)) problems.push(`signed with ${key.id} at ${act.at}, after it expired (${key.expires}), while another person key within its expiry was active`);
  return { signed: true, problems };
}

/**
 * Why a line does not stand as a signed act, or null when it does or never had to be signed: a signature with a
 * problem, or no signature on a line that had to carry one. Pure; run proof and phase proof read a line through it.
 */
export function unsignedWhy(line: Entry, keys: readonly SigningKey[], business: string): string | null {
  const s = lineSignature(line, keys, business);
  if (s.problems.length) return s.problems[0]!;
  if (!s.signed && mustHaveSigned(line, keys)) return `${line.agent?.kind ?? "the writer"} ${line.agent?.id ?? ""} wrote it at ${line.at} with no signature, after its acts had to be signed`.replace("  ", " ");
  return null;
}

/** Every problem with the signatures the log keeps. Pure, over the log's lines and the business's keys. */
export function signatureProblems(lines: readonly Entry[], keys: readonly SigningKey[], business: string): SignatureReport {
  const errors: string[] = [], warnings: string[] = [];
  const since = identitySince(keys);
  let signed = 0, unsignedAfter = 0;
  for (const [i, line] of lines.entries()) {
    const where = `provenance line ${i + 1} (${line.entity})`;
    const s = lineSignature(line, keys, business);
    if (!s.signed) {
      if (since && line.agent?.kind === "person" && mustHaveSigned(line, keys)) {
        unsignedAfter++;
        warnings.push(`${where}: a person line written ${line.at}, after person acts had to be signed (${since}), carries no signature: it was written outside the router`);
      }
      continue;
    }
    signed++;
    for (const e of s.problems) errors.push(`${where}: ${e}`);
  }
  return { errors, warnings, signed, unsigned_after: unsignedAfter, since };
}

/** Reads the business's log and keys, and judges every kept signature. */
export const checkSignatures = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<SignatureReport, IoError | ParseError, "naive/VentureFs"> {
  const facts = yield* readIdentity(dir);
  return signatureProblems(yield* entriesEffect(dir), facts.keys, facts.business);
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) { console.error("usage: node packages/naive/src/platform/check-signatures.ts <venture dir> [--json]"); process.exit(2); }
  const report = Effect.runSync(Effect.provide(checkSignatures(dir), NodeFs));
  if (process.argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else {
    for (const w of report.warnings) console.warn(`warning: ${w}`);
    for (const e of report.errors) console.error(e);
    console.log(`${report.errors.length ? "FAIL" : "pass"}  ${report.signed} signed lines${report.since ? `, person acts signed since ${report.since}` : ", no person key activated yet"}${report.unsigned_after ? `, ${report.unsigned_after} unsigned person lines written outside the router` : ""}`);
  }
  process.exit(report.errors.length ? 1 : 0);
}
