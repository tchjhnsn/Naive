// Record generator for a signing key (docs/design/SIGNED_IDENTITY_2026-12-08.md). The holder and the public key are
// asked; the id is derived from the key (keyIdOf), so a record can never claim a key it is not, and every draft is
// proposed: activating one is a person's signed act, never a draft's field. The private key is never an answer and
// never in the draft. The draft goes to the write chain for governance/keys/<id>.json.
import { cli, drop, questions, schemaOf, validate } from "./generate.ts";
import { keyIdOf } from "../../core/signing.ts";
import { nowIso } from "../../platform/clock.ts";
import type { SigningKey } from "../../records/types/records.d.ts";

export const record = "signing-key";

export type Answers = { holder?: SigningKey["holder"]; public_key?: string; label?: string; proposed_at?: string; expires?: string };
const DERIVED = ["id", "alg", "status", "activated", "revoked", "expired", "proposed_at"];
export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q: { field: string }) => !DERIVED.includes(q.field)),
  derived: { id: "key- and the first 16 hex of the sha256 of the public key", alg: "ed25519", status: "proposed", proposed_at: "now unless given" } });

export function draft(a: Answers) {
  if (!a.holder?.kind || !a.holder.id || !a.public_key) return { ok: false, record, errors: ["a signing key needs its holder (a person or a worker) and its public key"] };
  let id: string;
  try { id = keyIdOf(a.public_key); } catch { return { ok: false, record, errors: ["public_key is not a base64 key"] }; }
  const rec = drop({ id, holder: { kind: a.holder.kind, id: a.holder.id }, alg: "ed25519" as const, public_key: a.public_key, label: a.label, status: "proposed" as const,
    proposed_at: a.proposed_at ?? nowIso(), expires: a.expires }) as SigningKey;
  const v = validate(record, rec);
  return { ok: v.ok, record, route: `governance/keys/${id}`, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
