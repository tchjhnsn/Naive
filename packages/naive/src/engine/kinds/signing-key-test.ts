// Tests the signing-key kind (signing-key.ts) over every state, event and actor, and its door: the rules of
// docs/design/models/identity/SigningKey.tla (BootstrapOnlyByRoot, ActivatedByAPerson, NeverReopens), each guard as
// the TLC bug path that leaving it out produced, and the fields a key is never changing.
//
//   node packages/naive/src/engine/kinds/signing-key-test.ts

import { kindProblems } from "../../platform/graph/machine.ts";
import type { Instant, StepCtx } from "../../platform/graph/machine.ts";
import { actorOf } from "../../platform/graph/admit.ts";
import { actOf, keyIdOf, newKeyPair, signAct, type SignedAct } from "../../core/signing.ts";
import type { IdentityFacts } from "../../core/identity.ts";
import type { SigningKey } from "../../records/types/records.d.ts";
import { EVENTS, REGISTERED, STATUSES, eventBetween, signingKey, signingKeyAdmission, statusOf } from "./signing-key.ts";
import type { SigningKeyEvent, SigningKeyState } from "./signing-key.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const at = "2026-12-08T00:00:00Z" as Instant;
const described = REGISTERED[0]!;
const STATES: readonly SigningKeyState[] = ["absent", ...STATUSES];
const ACTORS = ["person", "agent", "system"] as const;
type Who = typeof ACTORS[number];
const ctxOf = (who: Who): StepCtx => ({
  actor: who === "system" ? { kind: "system", id: "clock" } : actorOf(who, who === "person" ? "p1" : "some-agent"),
  at, depends: () => [], override: null, party: () => false, admitted: false,
});
const OPEN = { signer_vouches: true, last: false };
const step = (from: SigningKeyState, event: SigningKeyEvent, who: Who, payload: unknown = { id: "k", ...OPEN }) => {
  const out = described.stepRaw({ s: from, data: signingKey.initial.data, causes: [] }, event, payload, ctxOf(who));
  return { to: out.to.s as SigningKeyState, moved: out.moved, held: out.held, why: out.refused?.why ?? null };
};
const all = STATES.flatMap((s) => EVENTS.flatMap((e) => ACTORS.map((a) => ({ s, e, a, r: step(s, e, a) }))));

expect("the table breaks none of the machine's rules", kindProblems(new Map([[described.id, described]])).length === 0, kindProblems(new Map([[described.id, described]])));
expect("the machine is total: every state, event and actor gives a state", all.length === 60 && all.every((x) => STATES.includes(x.r.to)));
expect("revoked and expired are absorbing (NeverReopens)", all.filter((x) => x.s === "revoked" || x.s === "expired").every((x) => !x.r.moved));
expect("a key is born only by propose, and starts proposed", all.filter((x) => x.s === "absent" && x.r.moved).every((x) => x.e === "propose" && x.r.to === "proposed"));
expect("only a person activates a key (ActivatedByAPerson)", all.filter((x) => x.e === "activate" && x.r.moved).every((x) => x.a === "person" && x.s === "proposed"));
expect("an agent's activation, revocation or expiry is refused, never held", all.filter((x) => x.a === "agent" && x.e !== "propose").every((x) => !x.r.moved && !x.r.held));
expect("anyone may propose a key, an agent included, because a public key alone grants nothing", ACTORS.every((a) => step("absent", "propose", a).to === "proposed"));
expect("statusOf knows the four words and nothing else", statusOf("active") === "active" && statusOf("enabled") === null);
expect("eventBetween names the one event between two statuses", eventBetween("proposed", "active") === "activate" && eventBetween("active", "proposed") === null);

const unvouched = step("proposed", "activate", "person", { id: "k2", holder: "p2", holder_kind: "person", signed_by: null, signer_vouches: false, no_person_key: false, actor_is_root: false, actor: "p1" });
expect("vouched: an unsigned activation while a person key is active is refused", !unvouched.moved && /unsigned/.test(unvouched.why ?? ""), unvouched);
const notRoot = step("proposed", "activate", "person", { id: "k1", holder: "p1", holder_kind: "person", signed_by: "k1", signer_vouches: false, no_person_key: true, actor_is_root: false, actor: "p1" });
expect("vouched: a non-root bootstrapping the first person key is refused (the NoRootGuard bug path)", !notRoot.moved && /delegation root/.test(notRoot.why ?? ""), notRoot);
const boot = step("proposed", "activate", "person", { id: "k1", holder: "p1", holder_kind: "person", signed_by: "k1", signer_vouches: false, no_person_key: true, actor_is_root: true, actor: "p1" });
expect("vouched: the root bootstraps their own key signed with it", boot.moved && boot.to === "active", boot);
const someoneElses = step("proposed", "activate", "person", { id: "k1", holder: "p2", holder_kind: "person", signed_by: "k1", signer_vouches: false, no_person_key: true, actor_is_root: true, actor: "p1" });
expect("vouched: the root cannot bootstrap a key someone else holds", !someoneElses.moved, someoneElses);
const lastOne = step("active", "revoke", "person", { id: "k1", last: true });
expect("keep-last: the last active person key is never revoked (the NoKeepLast bug path)", !lastOne.moved && /last active person key/.test(lastOne.why ?? ""), lastOne);

const exp = (payload: { due: boolean; last: boolean }, from: SigningKeyState = "active", who: Who = "system") => step(from, "expire", who, { id: "k1", ...payload });
expect("only the clock expires a key: a person's expiry is refused too", !exp({ due: true, last: false }, "active", "person").moved && exp({ due: true, last: false }).to === "expired");
expect("due: nothing expires a key before its time (ExpiredOnlyWhenDue)", !exp({ due: false, last: false }).moved && !exp({ due: false, last: false }, "proposed").moved);
const keptLast = exp({ due: true, last: true });
expect("keep-last-expiry: the clock never expires the last active person key (the NoExpiryKeepsLast bug path)", !keptLast.moved && /keeps signing past its expiry/.test(keptLast.why ?? ""), keptLast);
expect("a proposed key past its expiry expires whatever is active", exp({ due: true, last: true }, "proposed").to === "expired");

// The door, with real keys: what it reads from the records and the signed act.
const pair = (holder: string) => { const p = newKeyPair(); return { ...p, id: keyIdOf(p.publicKey), holder }; };
const k1 = pair("p1"), k2 = pair("p2");
const rec = (k: typeof k1, status: SigningKey["status"], extra: Partial<SigningKey> = {}): SigningKey =>
  ({ id: k.id, holder: { kind: "person", id: k.holder }, alg: "ed25519", public_key: k.publicKey, status, proposed_at: at, ...extra });
const facts = (keys: SigningKey[]): IdentityFacts => ({ business: "v", keys, people: ["p1", "p2"], roots: ["p1"] });
const signed = (k: typeof k1, input: unknown): SignedAct =>
  signAct(actOf({ business: "v", route: `governance/keys/${k.id}`, action: "write", input, holder: { kind: "person", id: k.holder }, at }), k.privateKeyPem, k.publicKey);
const p1 = actorOf("person", "p1"), p2 = actorOf("person", "p2"), agent = actorOf("agent", "it-agent");

const bootRec = rec(k1, "active", { activated: { by: "bootstrap", person: "p1", at } });
const bootDoor = signingKeyAdmission(rec(k1, "proposed"), bootRec, p1, { identity: facts([rec(k1, "proposed")]), signed: signed(k1, bootRec), now: at });
expect("the door admits the root's bootstrap signed with the key itself", bootDoor.then === "pass", bootDoor);
const p2Boot = rec(k2, "active", { activated: { by: "bootstrap", person: "p2", at } });
const p2Door = signingKeyAdmission(rec(k2, "proposed"), p2Boot, p2, { identity: facts([rec(k2, "proposed")]), signed: signed(k2, p2Boot), now: at });
expect("the door refuses a bootstrap by a person who is not the root", p2Door.then !== "pass", p2Door);
const act2 = rec(k2, "active", { activated: { by: k1.id, person: "p1", at } });
const live = [bootRec, rec(k2, "proposed")];
const actDoor = signingKeyAdmission(rec(k2, "proposed"), act2, p1, { identity: facts(live), signed: signed(k1, act2), now: at });
expect("the door admits p1 activating p2's key, signed with p1's active key", actDoor.then === "pass", actDoor);
const unsignedDoor = signingKeyAdmission(rec(k2, "proposed"), { ...act2, activated: { person: "p1", at } }, p1, { identity: facts(live), signed: null, now: at });
expect("the door refuses an unsigned activation once a person key is active", unsignedDoor.then !== "pass", unsignedDoor);
const agentDoor = signingKeyAdmission(rec(k2, "proposed"), act2, agent, { identity: facts(live), signed: null, now: at });
expect("the door refuses an agent's activation", agentDoor.then === "refuse", agentDoor);
const frozen = signingKeyAdmission(bootRec, { ...bootRec, public_key: k2.publicKey }, p1, { identity: facts(live), signed: null, now: at });
expect("a key's public key never changes once written", frozen.then === "refuse" && /never changes/.test(frozen.why), frozen);
const both = [bootRec, act2];
const rev1 = rec(k1, "revoked", { activated: bootRec.activated!, revoked: { by: k2.id, person: "p2", at, why: "lost" } });
const revoked2 = rec(k2, "revoked", { activated: act2.activated!, revoked: { by: k2.id, person: "p2", at, why: "rotating" } });
const raceDoor = signingKeyAdmission(bootRec, rev1, p2, { identity: facts([bootRec, revoked2]), signed: signed(k2, rev1), now: at });
expect("under the lock a revocation signed with a key revoked meanwhile is refused (the NoLock bug path)", raceDoor.then === "refuse", raceDoor);
const okRev = signingKeyAdmission(bootRec, rev1, p2, { identity: facts(both), signed: signed(k2, rev1), now: at });
expect("p2 revokes p1's key while two person keys are active, signed with p2's key", okRev.then === "pass", okRev);
const reopen = signingKeyAdmission(rev1, { ...rev1, status: "active" }, p1, { identity: facts(both), signed: null, now: at });
expect("a revoked key is never active again", reopen.then === "refuse", reopen);

// The door's expiry, with real keys: the clock's event whoever runs the sweep, only past the key's expires, and never
// for the business's last active person key.
const timed = rec(k2, "active", { activated: act2.activated!, expires: "2026-12-07T00:00:00.000Z" });
const swept = { ...timed, status: "expired" as const, expired: { at } };
const sweepDoor = signingKeyAdmission(timed, swept, agent, { identity: facts([bootRec, timed]), signed: null, now: at });
expect("the sweep expires a key past its expiry, as the clock, even run by an agent", sweepDoor.then === "pass", sweepDoor);
const early = signingKeyAdmission(timed, swept, agent, { identity: facts([bootRec, timed]), signed: null, now: "2026-12-06T00:00:00Z" });
expect("the door refuses an expiry before the key's time", early.then === "refuse", early);
const lastTimed = rec(k1, "active", { activated: bootRec.activated!, expires: "2026-12-07T00:00:00.000Z" });
const lastDoor = signingKeyAdmission(lastTimed, { ...lastTimed, status: "expired", expired: { at } }, agent, { identity: facts([lastTimed]), signed: null, now: at });
expect("the door keeps the last active person key past its expiry", lastDoor.then === "refuse" && /keeps signing/.test(lastDoor.why), lastDoor);
const stretched = signingKeyAdmission(timed, { ...timed, expires: "2027-12-07T00:00:00.000Z" }, p1, { identity: facts([bootRec, timed]), signed: null, now: at });
expect("a key's expiry never changes once written: a later one is a new key", stretched.then === "refuse" && /never changes/.test(stretched.why), stretched);
const revived = signingKeyAdmission(swept, { ...swept, status: "active" }, p1, { identity: facts([bootRec, swept]), signed: null, now: at });
expect("an expired key is never active again", revived.then === "refuse", revived);

console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
