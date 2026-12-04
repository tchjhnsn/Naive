// The element anatomy record (EE-302): one file per APQC element for the seven parts that had no
// home. A part with text is built. A missing part is not built. The rule is pure. Reading a file
// is an Effect over VentureFs. The route table serves venture records only, so this method record
// has no venture route, the same as anatomy-parts: the path is the home. Git history is the
// provenance for a file written outside the router.
import { Effect } from "effect";
import { IoError, NotFound, ParseError } from "../core/effect/errors.ts";
import { VentureFs } from "../core/effect/fs.ts";

/** The seven parts this record holds, as fields. The part id differs where the field cannot use a hyphen. */
export const PARTS = [
  "purpose",
  "outcome",
  "practices",
  "service_offered",
  "external_links",
  "skills",
  "controls",
] as const;

export type Part = (typeof PARTS)[number];

/** The anatomy-parts id for each field. */
export const PART_ID: Readonly<Record<Part, string>> = {
  purpose: "purpose",
  outcome: "outcome",
  practices: "practices",
  service_offered: "service-offered",
  external_links: "external-links",
  skills: "skills",
  controls: "controls",
};

export type PartState = "built" | "not-built";

/**
 * A part is built when its field is text the schema accepts: a string with a non-space character.
 * A missing field, a blank field, or anything else is not built.
 */
export function partState(record: unknown, part: Part): PartState {
  if (record === null || typeof record !== "object") return "not-built";
  const value = (record as Record<string, unknown>)[part];
  return typeof value === "string" && /\S/.test(value) ? "built" : "not-built";
}

/** Every part's state, in PARTS order. */
export function statesOf(record: unknown): Record<Part, PartState> {
  const out = {} as Record<Part, PartState>;
  for (const part of PARTS) out[part] = partState(record, part);
  return out;
}

/** The file one element's record lives in, under the function that owns it. */
export function elementFile(fn: string, element: string): string {
  return `packages/naive/src/functions/${fn}/anatomy/${element}.json`;
}

/** Reads one element-anatomy file and parses it. The caller validates and grades it. */
export const readElement = (path: string): Effect.Effect<unknown, IoError | NotFound | ParseError, "naive/VentureFs"> => Effect.gen(function* () {
  const fs = yield* VentureFs;
  const text = yield* fs.readText(path);
  return yield* Effect.try({
    try: () => JSON.parse(text) as unknown,
    catch: (cause) => new ParseError({ path, cause }),
  });
});
