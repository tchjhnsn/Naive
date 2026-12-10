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
// save the key's own bootstrap and revocation). It warns, and does not fail, on each person line written after the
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

/** Every problem with the signatures the log keeps. Pure, over the log's lines and the business's keys. */
export function signatureProblems(lines: readonly Entry[], keys: readonly SigningKey[], business: string): SignatureReport {
  const errors: string[] = [], warnings: string[] = [];
  const since = identitySince(keys);
  let signed = 0, unsignedAfter = 0;
  for (const [i, line] of lines.entries()) {
    const where = `provenance line ${i + 1} (${line.entity})`;
    const raw = (line as Entry & { signature?: unknown }).signature;
    if (raw === undefined) {
      if (since && line.agent?.kind === "person" && line.at >= since && line.entity !== "venture.json") {
        unsignedAfter++;
        warnings.push(`${where}: a person line written ${line.at}, after person acts had to be signed (${since}), carries no signature: it was written outside the router`);
      }
      continue;
    }
    signed++;
    const p = parseSigned(raw);
    if (p.ok === false) { errors.push(`${where}: its signature does not parse: ${p.why}`); continue; }
    const { act } = p.signed;
    const key = keys.find((k) => k.id === p.signed.key);
    if (!key) { errors.push(`${where}: signed with ${p.signed.key}, which is no signing key of the business (${KEYS})`); continue; }
    if (keyIdOf(key.public_key) !== key.id) { errors.push(`${where}: ${key.id} does not hold the key its id names`); continue; }
    if (act.business !== business) errors.push(`${where}: the act was signed for business ${act.business}, not ${business}`);
    if (key.holder.kind !== act.holder.kind || key.holder.id !== act.holder.id) errors.push(`${where}: ${key.id} is held by ${key.holder.kind} ${key.holder.id}, not ${act.holder.id}`);
    if (line.agent?.id !== act.holder.id) errors.push(`${where}: the line names ${line.agent?.id ?? "nobody"}, but the act was signed for ${act.holder.id}`);
    if (line.route && act.route !== line.route) errors.push(`${where}: the act was signed for ${act.route}, but the line is on ${line.route}`);
    if (!verifyAct(p.signed, key.public_key)) { errors.push(`${where}: the signature is not ${key.id}'s`); continue; }
    const own = act.route === `${KEYS}/${key.id}`;
    const at = t(act.at);
    if (!own && !(t(key.activated?.at) <= at)) errors.push(`${where}: signed with ${key.id} at ${act.at}, before it was activated${key.activated ? ` (${key.activated.at})` : ""}`);
    if (!own && key.revoked && at >= t(key.revoked.at)) errors.push(`${where}: signed with ${key.id} at ${act.at}, after it was revoked (${key.revoked.at})`);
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
