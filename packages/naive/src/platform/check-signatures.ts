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
import { identitySince, keptSignatureErrors, readIdentity } from "../core/identity.ts";
import { entriesEffect, type Entry } from "../core/provenance.ts";
import type { SigningKey } from "../records/types/records.d.ts";

export type SignatureReport = { errors: string[]; warnings: string[]; signed: number; unsigned_after: number; since: string | null };

export { identitySince };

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
    for (const problem of keptSignatureErrors(line, keys, business)) errors.push(`${where}: ${problem}`);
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
