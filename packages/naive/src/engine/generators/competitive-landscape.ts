// Record generator for what signals say about the competitive field as a whole (signal library design,
// everything-ecosystem docs/design/SIGNAL_LIBRARY_2026-11-06.md). Only the signal projector writes
// competition/landscape.json (writer projection in the data model), so the generator asks a person nothing: it
// drafts the record the projector starts from, from the time of its first salient signal. It is one record, not one
// per competitor, so it names no subject.
import { cli, validate } from "./generate.ts";
import type { CompetitiveLandscape } from "../../records/types/records.d.ts";

export const record = "competitive-landscape";
export const describe = () => ({ record, ask: [{ field: "first_seen", required: true, type: "string", says: "The valid time of its first salient signal" }],
  derived: { last_seen: "first_seen", writer: "the projector only; a person corrects a signal by emitting a superseding one" } });

export function draft(a: Partial<CompetitiveLandscape>) {
  if (!a.first_seen) return { ok: false, record, errors: ["the competitive landscape needs the time of its first salient signal"] };
  const rec: CompetitiveLandscape = { first_seen: a.first_seen, last_seen: a.last_seen ?? a.first_seen };
  const v = validate(record, rec);
  return { ok: v.ok, record, route: "competition/landscape", writer: "projection", draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
