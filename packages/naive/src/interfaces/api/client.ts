// Headers for one signed call to the HTTP API. Pure: the caller already holds the key, and this file
// reads nothing. signatureHeader is the inverse of decodeSignature in server.ts.

import { actOf, canonical, signAct, type Holder, type SignedAct } from "../../core/signing.ts";

/** One router act a client signs. The fields are what actOf takes, so the digest, version and nonce match the router. */
export type ApiCall = {
  readonly business: string;
  readonly route: string;
  readonly action: string;
  readonly input?: unknown;
  readonly holder: Holder;
  readonly at: string;
  readonly nonce?: string;
};

/** The x-naive-signature header: base64 of the canonical JSON of a signed act. */
export function signatureHeader(signed: SignedAct): string {
  return Buffer.from(canonical(signed), "utf8").toString("base64");
}

/** The signed act and the three headers route() already reads. */
export function signApiCall(call: ApiCall, privateKeyPem: string, publicKey: string): { signed: SignedAct; headers: Record<string, string> } {
  const signed = signAct(actOf(call), privateKeyPem, publicKey);
  return {
    signed,
    headers: {
      "x-naive-signature": signatureHeader(signed),
      "x-mentura-actor": call.holder.id,
      "content-type": "application/json",
    },
  };
}
