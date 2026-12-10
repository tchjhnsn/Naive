// Tests the pure signing of an act (signing.ts) and the rules that judge one (identity.ts): a signature verifies only
// for the act it was made over, the key id is the key, an act's input is its digest, and judgeSigned names each way a
// signed act fails to stand.
//
//   node packages/naive/src/core/signing-test.ts

import { actDigest, actOf, canonical, inputDigest, keyIdOf, newKeyPair, parseSigned, signAct, verifyAct } from "./signing.ts";
import { judgeSigned, mustSign, type IdentityFacts } from "./identity.ts";
import type { SigningKey } from "../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const at = "2026-12-08T12:00:00.000Z", now = Date.parse(at);
const k = newKeyPair(), other = newKeyPair();
const id = keyIdOf(k.publicKey);
const act = actOf({ business: "v", route: "goals/g1", action: "write", input: { b: 1, a: 2 }, holder: { kind: "person", id: "p1" }, at });
const signed = signAct(act, k.privateKeyPem, k.publicKey);

expect("canonical JSON sorts keys, so the same input is the same digest", canonical({ b: 1, a: 2 }) === canonical({ a: 2, b: 1 }) && inputDigest({ b: 1, a: 2 }) === act.input);
expect("no input is a null digest", inputDigest(undefined) === null && inputDigest(null) === null);
expect("a key id is key- and 16 hex of the public key's hash", /^key-[0-9a-f]{16}$/.test(id) && id !== keyIdOf(other.publicKey));
const again = actOf({ business: "v", route: "goals/g1", action: "write", input: { b: 1, a: 2 }, holder: { kind: "person", id: "p1" }, at });
expect("an act carries a nonce, so two acts at one moment differ", again.nonce !== act.nonce && actDigest(act) !== actDigest(again));
expect("a signature verifies under its own key", verifyAct(signed, k.publicKey) && signed.key === id);
expect("and not under another key", !verifyAct(signed, other.publicKey));
expect("an act changed after signing does not verify", !verifyAct({ ...signed, act: { ...act, route: "goals/g2" } }, k.publicKey));
expect("verifyAct answers false on garbage rather than throwing", verifyAct({ ...signed, sig: "!!" }, "not a key") === false);
expect("parseSigned refuses what is not a signed act", parseSigned({ act }).ok === false && parseSigned(signed).ok === true);

const key = (status: SigningKey["status"], extra: Partial<SigningKey> = {}): SigningKey => ({ id, holder: { kind: "person", id: "p1" }, alg: "ed25519", public_key: k.publicKey, status, proposed_at: at, ...extra });
const facts = (keys: SigningKey[]): IdentityFacts => ({ business: "v", keys, people: ["p1", "p2"], roots: ["p1"] });
const call: { route: string; action: string; input: unknown; holder: { kind: "person" | "worker"; id: string } } = { route: "goals/g1", action: "write", input: { a: 2, b: 1 }, holder: { kind: "person", id: "p1" } };
const rule = (f: IdentityFacts, raw: unknown, c = call, n = now): string => { const j = judgeSigned(f, raw, c, n); return j.ok === false ? j.rule : "ok"; };

expect("an act signed by an active key its holder holds stands", rule(facts([key("active")]), signed) === "ok");
expect("one for another business is a mismatch", rule({ ...facts([key("active")]), business: "w" }, signed) === "identity-mismatch");
expect("one for another route is a mismatch", rule(facts([key("active")]), signed, { ...call, route: "goals/g2" }) === "identity-mismatch");
expect("one for another input is a mismatch", rule(facts([key("active")]), signed, { ...call, input: { a: 3 } }) === "identity-mismatch");
expect("one for another holder is a mismatch", rule(facts([key("active")]), signed, { ...call, holder: { kind: "person", id: "p2" } }) === "identity-mismatch");
expect("a key the business does not have is unknown", rule(facts([]), signed) === "identity-unknown-key");
expect("a key held by someone else is the wrong holder", rule(facts([key("active", { holder: { kind: "person", id: "p2" } })]), signed) === "identity-wrong-holder");
expect("a forged signature is a bad signature", rule(facts([key("active")]), { ...signed, sig: signAct(act, other.privateKeyPem, other.publicKey).sig }) === "identity-bad-signature");
expect("a revoked key no longer signs", rule(facts([key("revoked")]), signed) === "identity-revoked-key");
expect("an expired key no longer signs", rule(facts([key("expired")]), signed) === "identity-expired");
expect("the last active person key still signs after its expires time", rule(facts([key("active", { expires: "2020-01-01T00:00:00.000Z" })]), signed) === "ok");
const otherKey: SigningKey = { id: keyIdOf(other.publicKey), holder: { kind: "person", id: "p2" }, alg: "ed25519", public_key: other.publicKey, status: "active", proposed_at: at, activated: { by: id, person: "p1", at } };
expect("a key past its expires does not sign once another person key is active", rule(facts([key("active", { expires: "2020-01-01T00:00:00.000Z" }), otherKey]), signed) === "identity-expired");
expect("a proposed key does not sign another route", rule(facts([key("proposed")]), signed) === "identity-inactive-key");
expect("an act more than five minutes off the clock is stale", rule(facts([key("active")]), signed, call, now + 6 * 60 * 1000) === "identity-stale");
expect("a person must sign once any person key is active, and not before", mustSign(facts([key("active")]), call.holder) && !mustSign(facts([key("proposed")]), call.holder));
expect("a worker must sign once it holds an active key", mustSign(facts([key("active", { holder: { kind: "worker", id: "w1" } })]), { kind: "worker", id: "w1" }) && !mustSign(facts([]), { kind: "worker", id: "w1" }));

console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
