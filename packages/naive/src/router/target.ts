// The acceptance rule of a target architecture, at the router (EE-266, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md
// section 1). Every write of foundation/target and foundation/target/products/<product> passes through here, after
// the schema and before the gate, so an agent's write that sets or changes a part's accepted_by or accepted_at, or
// changes a part a person accepted, is refused outright and never waits as a draft a person might accept by mistake.
//
// The rule itself is pure and lives in packages/naive/src/engine/target-parts.ts. This file reads the stored record
// through the store and names the version it read as the write's base, so nothing lands between the check and the
// write. It never calls a model.

import { Effect } from "effect";
import type { IoError } from "../core/effect/errors.ts";
import { targetWriteRefusal } from "../engine/target-parts.ts";
import { readItem } from "./write-effects.ts";
import type { Store } from "./router.ts";
import type { TargetArchitecture } from "../records/types/records.d.ts";

type TargetWrite = { store: Store; file: string; input: Partial<TargetArchitecture>; person: boolean };
type Ruled = { ok: false; error: string; gate_rule: "target-acceptance" } | { ok: true; base: string | null };

/** The rule for one router write of a target. { ok: false, error } when refused, else { ok: true, base }. */
export const targetWriteRuleEffect = Effect.fnUntraced(function* ({ store, file, input, person }: TargetWrite): Effect.fn.Return<Ruled, IoError, "naive/VentureFs"> {
  const read = yield* Effect.result(readItem(store, file));
  if (read._tag === "Failure") return { ok: false, error: read.failure.message, gate_rule: "target-acceptance" };
  const cur = read.success;
  let stored: Partial<TargetArchitecture> | null = null;
  if (cur) {
    try { stored = JSON.parse(cur.content); } catch { return { ok: false, error: `${file} does not parse, so the accepted parts cannot be read: fix the file before writing it`, gate_rule: "target-acceptance" }; }
  }
  const why = targetWriteRefusal({ stored, input, person });
  return why ? { ok: false, error: why, gate_rule: "target-acceptance" } : { ok: true, base: cur?.version ?? null };
});
