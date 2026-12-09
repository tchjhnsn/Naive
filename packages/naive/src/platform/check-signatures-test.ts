// Tests the pure per-line rules of signed identity at rest (check-signatures.ts): which lines had to be signed, what a
// kept signature says, and unsignedWhy, the one reading run proof and phase proof hold a line to.
//
//   node packages/naive/src/platform/check-signatures-test.ts

import type { Entry } from "../core/provenance.ts";
import { actOf, keyIdOf, newKeyPair, signAct } from "../core/signing.ts";
import type { SigningKey } from "../records/types/records.d.ts";
import { lineSignature, mustHaveSigned, signatureProblems, unsignedWhy } from "./check-signatures.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const p = newKeyPair(), w = newKeyPair();
const pid = keyIdOf(p.publicKey), wid = keyIdOf(w.publicKey);
const keys: SigningKey[] = [
  { id: pid, holder: { kind: "person", id: "p1" }, alg: "ed25519", public_key: p.publicKey, status: "active", proposed_at: "2026-12-08T09:00:00.000Z", activated: { at: "2026-12-08T10:00:00.000Z", person: "p1" } } as SigningKey,
  { id: wid, holder: { kind: "worker", id: "w1" }, alg: "ed25519", public_key: w.publicKey, status: "revoked", proposed_at: "2026-12-08T09:00:00.000Z", activated: { at: "2026-12-08T11:00:00.000Z", person: "p1" }, revoked: { at: "2026-12-08T13:00:00.000Z", person: "p1", why: "ended" } } as SigningKey,
];
const line = (at: string, agent: Entry["agent"], extra: Record<string, unknown> = {}): Entry => ({ at, entity: "goals/g1.json", route: "goals/g1", activity: "write", agent, ...extra } as Entry);
const person = { kind: "person", via: "cli", id: "p1" } as Entry["agent"];
const worker = { kind: "agent", via: "cli", id: "w1" } as Entry["agent"];
const signedBy = (at: string, holder: { kind: "person" | "worker"; id: string }, k = p) => signAct(actOf({ business: "v", route: "goals/g1", action: "write", input: { a: 1 }, holder, at }), k.privateKeyPem, k.publicKey);

expect("a person line before the first activation never had to be signed", !mustHaveSigned(line("2026-12-08T09:30:00.000Z", person), keys));
expect("a person line after it had to be", mustHaveSigned(line("2026-12-08T10:30:00.000Z", person), keys));
expect("venture.json, which no route claims, never had to be", !mustHaveSigned({ ...line("2026-12-08T10:30:00.000Z", person), entity: "venture.json" }, keys));
expect("a worker line had to be signed only while its key was active",
  !mustHaveSigned(line("2026-12-08T10:30:00.000Z", worker), keys) && mustHaveSigned(line("2026-12-08T12:00:00.000Z", worker), keys) && !mustHaveSigned(line("2026-12-08T14:00:00.000Z", worker), keys));
expect("an agent line with no key never had to be", !mustHaveSigned(line("2026-12-08T12:00:00.000Z", { kind: "agent", via: "cli", id: "strategy-agent" } as Entry["agent"]), keys));

const at = "2026-12-08T10:30:00.000Z";
const good = line(at, person, { signature: signedBy(at, { kind: "person", id: "p1" }) });
expect("a line signed by its holder's active key stands", unsignedWhy(good, keys, "v") === null && lineSignature(good, keys, "v").signed);
expect("an unsigned person line after activation does not", /no signature/.test(unsignedWhy(line(at, person), keys, "v") ?? ""));
expect("a line signed for another holder does not", /signed for p2|held by person p1, not p2/.test(unsignedWhy(line(at, person, { signature: signedBy(at, { kind: "person", id: "p2" }) }), keys, "v") ?? ""));
const early = "2026-12-08T09:30:00.000Z";
expect("an act signed before its key was activated does not", /before it was activated/.test(unsignedWhy(line(early, person, { signature: signedBy(early, { kind: "person", id: "p1" }) }), keys, "v") ?? ""));
const late = "2026-12-08T14:00:00.000Z";
expect("an act signed after its key was revoked does not", /after it was revoked/.test(unsignedWhy(line(late, worker, { signature: signedBy(late, { kind: "worker", id: "w1" }, w) }), keys, "v") ?? ""));
expect("a signature for another business does not", /business v, not x|not x/.test(unsignedWhy(good, keys, "x") ?? ""));
const timed: SigningKey[] = [{ ...keys[0]!, expires: "2026-12-08T12:00:00.000Z" } as SigningKey];
const past = "2026-12-08T12:30:00.000Z";
const pastLine = line(past, person, { signature: signedBy(past, { kind: "person", id: "p1" }) });
expect("the last person key keeps signing past its expiry (keep-last-expiry)", unsignedWhy(pastLine, timed, "v") === null);
const q = newKeyPair();
const second = { id: keyIdOf(q.publicKey), holder: { kind: "person", id: "p2" }, alg: "ed25519", public_key: q.publicKey, status: "active", proposed_at: "2026-12-08T09:00:00.000Z", activated: { at: "2026-12-08T11:00:00.000Z", person: "p1" } } as SigningKey;
expect("but not once another person key within its expiry is active", /after it expired/.test(unsignedWhy(pastLine, [...timed, second], "v") ?? ""));
const report = signatureProblems([good, line(at, person)], keys, "v");
expect("signatureProblems counts one signed line and warns on the unsigned one", report.signed === 1 && report.unsigned_after === 1 && report.errors.length === 0, report);

if (failed) { console.error(`\ncheck-signatures: ${failed} failed`); process.exit(1); }
console.log("\ncheck-signatures: all passed");
