// A signed act (docs/design/SIGNED_IDENTITY_2026-12-08.md): the statement a caller signs for one router action, and
// the Ed25519 arithmetic that signs and checks it. Pure: no file, no clock and no model, so a client of the HTTP API
// builds the same bytes the router checks.
//
//   actOf({ business, route, action, input, holder, at, nonce })   the act a caller signs
//   actBytes(act)                                                   the canonical bytes: keys sorted, no space
//   actDigest(act)                                                  the sha256 of those bytes, hex: what the nonce ledger keeps
//   signAct(act, privateKeyPem, publicKey)                          { act, key, alg, sig }
//   verifyAct(signed, publicKey)                                    whether sig is the key's signature of the act
//   keyIdOf(publicKey)                                              key- and the first 16 hex of the sha256 of the key
//   newKeyPair()                                                    { publicKey (base64 SPKI DER), privateKeyPem }
//
// The act names the input by its sha256, so a signed act never carries a record's words twice and a body that
// changes after it was signed no longer matches. It names who it is for, so a key a person holds never signs for
// another name, and a nonce and a time, so the router can refuse it twice and refuse it late.

import { createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, verify } from "node:crypto";
import { sha256, sorted } from "./line-hash.ts";

export const ALG = "ed25519";
/** The version of the act's shape; a router refuses one it does not know. */
export const ACT_VERSION = 1;

/** Who an act is for: a person of the business, or a digital worker. */
export type Holder = { readonly kind: "person" | "worker"; readonly id: string };
/** The statement one signature covers. */
export type Act = {
  readonly v: number;
  readonly business: string;
  readonly route: string;
  readonly action: string;
  /** The sha256 of the input's canonical JSON, or null when the action has none. */
  readonly input: string | null;
  readonly holder: Holder;
  readonly at: string;
  readonly nonce: string;
};
/** An act with its signature, as a call and a provenance line carry it. */
export type SignedAct = { readonly act: Act; readonly key: string; readonly alg: typeof ALG; readonly sig: string };

/** Canonical JSON: keys sorted at every depth, no white space. Two writers of one value write one string. */
export const canonical = (x: unknown): string => JSON.stringify(sorted(x === undefined ? null : x));

/** The sha256 of an input, as an act names it; null for none. */
export const inputDigest = (input: unknown): string | null => (input === undefined || input === null ? null : sha256(canonical(input)));

/** The act a caller signs for one action. `nonce` defaults to 16 random bytes. */
export function actOf(a: { business: string; route: string; action: string; input?: unknown; holder: Holder; at: string; nonce?: string }): Act {
  return { v: ACT_VERSION, business: a.business, route: a.route, action: a.action, input: inputDigest(a.input), holder: { kind: a.holder.kind, id: a.holder.id }, at: a.at, nonce: a.nonce ?? randomBytes(16).toString("hex") };
}

export const actBytes = (act: Act): Buffer => Buffer.from(canonical(act), "utf8");
export const actDigest = (act: Act): string => sha256(actBytes(act));

const publicKeyObject = (publicKey: string) => createPublicKey({ key: Buffer.from(publicKey, "base64"), format: "der", type: "spki" });

/** The id a public key is filed under: key- and the first 16 hex characters of the sha256 of its DER bytes. */
export const keyIdOf = (publicKey: string): string => `key-${sha256(Buffer.from(publicKey, "base64")).slice(0, 16)}`;

/** A new Ed25519 key pair: the public key as base64 SPKI DER, the private key as PKCS#8 PEM. */
export function newKeyPair(): { publicKey: string; privateKeyPem: string } {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return { publicKey: publicKey.export({ format: "der", type: "spki" }).toString("base64"), privateKeyPem: privateKey.export({ format: "pem", type: "pkcs8" }).toString() };
}

/** Signs an act with a private key whose public half is publicKey. */
export function signAct(act: Act, privateKeyPem: string, publicKey: string): SignedAct {
  const sig = sign(null, actBytes(act), createPrivateKey(privateKeyPem)).toString("base64");
  return { act, key: keyIdOf(publicKey), alg: ALG, sig };
}

/** Whether a signed act is the given public key's signature. A malformed key or signature is false, never a throw. */
export function verifyAct(signed: SignedAct, publicKey: string): boolean {
  if (signed.alg !== ALG || keyIdOf(publicKey) !== signed.key) return false;
  try { return verify(null, actBytes(signed.act), publicKeyObject(publicKey), Buffer.from(signed.sig, "base64")); }
  catch { return false; }
}

/** The shape of a signed act read from untrusted JSON (a header, a provenance line), or the reason it is not one. */
export function parseSigned(x: unknown): { ok: true; signed: SignedAct } | { ok: false; why: string } {
  if (x === null || typeof x !== "object") return { ok: false, why: "a signed act is an object" };
  const s = x as Record<string, unknown>, a = s["act"] as Record<string, unknown> | undefined;
  const str = (v: unknown): v is string => typeof v === "string" && v.length > 0;
  if (!a || typeof a !== "object") return { ok: false, why: "a signed act carries its act" };
  if (a["v"] !== ACT_VERSION) return { ok: false, why: `a signed act is version ${ACT_VERSION}` };
  const h = a["holder"] as Record<string, unknown> | undefined;
  if (!h || (h["kind"] !== "person" && h["kind"] !== "worker") || !str(h["id"])) return { ok: false, why: "a signed act names its holder, a person or a worker" };
  if (!str(a["business"]) || !str(a["route"]) || !str(a["action"]) || !str(a["at"]) || !str(a["nonce"]) || !(a["input"] === null || str(a["input"]))) return { ok: false, why: "a signed act names its business, route, action, input digest, time and nonce" };
  if (s["alg"] !== ALG || !str(s["key"]) || !str(s["sig"])) return { ok: false, why: `a signed act names its key and an ${ALG} signature` };
  return { ok: true, signed: x as SignedAct };
}
