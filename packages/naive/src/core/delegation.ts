// The Effect reader of a business's delegation record (EE-125, EE-308). It sits apart from venture-paths.ts, which
// binds the record by the same rule (bindDelegation) but imports no Effect, so a module that only needs a path keeps
// a small import graph (the release builder follows imports to decide whether a command route reads the clock).

import { Effect } from "effect";
import { type IoError, ParseError, Refused } from "./effect/errors.ts";
import { readJson, VentureFs } from "./effect/fs.ts";
import { bindDelegation, delegationFile, delegationTemplate } from "./venture-paths.ts";
import type { Delegation } from "../records/types/records.d.ts";

/**
 * One business's delegation record, bound to the template it extends, or null when it keeps none. The Effect
 * reader (EE-125), for the write path and anything else that measures a record against the grants it makes.
 *
 * A delegation that does not read is never read as no delegation: a record that does not parse fails with
 * ParseError and an extends that cannot be honored fails with Refused, rule `delegation-unreadable`. A ceiling
 * nobody can read backs no grant, so the caller refuses and waits for a person, rather than ruling as if the
 * founder had handed out nothing. `readDelegation` in venture-paths.ts is the synchronous reader, which throws for the same
 * reasons; both bind by `bindDelegation`.
 */
export const readVentureDelegation = Effect.fnUntraced(function* (dir: string | null | undefined): Effect.fn.Return<Delegation | null, IoError | ParseError | Refused, "naive/VentureFs"> {
  if (!dir) return null;
  const fs = yield* VentureFs;
  const file = delegationFile(dir);
  const read = yield* Effect.result(readJson(file));
  if (read._tag === "Failure") {
    if (read.failure._tag === "NotFound") return null;
    return yield* read.failure;
  }
  // The parse boundary: a body that is not an object is a delegation that does not read, not a business with none.
  if (read.success === null || typeof read.success !== "object") return yield* new ParseError({ path: file, cause: "a delegation record is an object" });
  const record = read.success as Delegation;
  const base = record.extends === undefined ? null : delegationTemplate(record.extends);
  const text = base === null ? null : yield* fs.readText(base).pipe(Effect.catchTag("NotFound", () => Effect.succeed(null)));
  const bound = bindDelegation(record, text);
  if (!bound.ok) {
    return yield* new Refused({
      rule: "delegation-unreadable",
      message: `${file} does not bind: ${bound.why}`,
      hint: "A delegation that does not read is no ceiling, so nothing is measured against it: fix the record it extends, then write again.",
    });
  }
  return bound.delegation;
});

