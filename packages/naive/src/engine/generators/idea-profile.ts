// Record generator for the idea profile (EE-099, EE-279): the slots a conversation-first onboarding read out of a
// person's own words about one idea of theirs. The agent asks for the idea, the person who owns it, and a slot at a
// time; the slot names it may fill come from the schema, so a new slot is a schema change and nothing here.
// Two rules the generator keeps so nothing has to remember them: a value the person stated themselves is certain, so
// source person derives confidence 1, and an inferred value with no words behind it is refused, because a reading
// nobody can trace is a guess (EE-050). It never confirms a slot: confirmed, confirmed_by and confirmed_at are a
// person's, so the generator drops them from its answers and says so. The draft goes to the write chain for
// people/<person-id>/ideas/<idea>.profile.json, which keeps provenance and the person's say.
import { cli, drop, schemaOf, validate } from "./generate.ts";
import type { IdeaProfile } from "../../records/types/records.d.ts";

export const record = "idea-profile";
/** The fields of a slot only a person fills, which the generator drops whatever the answers say. */
export const PERSON_ONLY = ["confirmed", "confirmed_by", "confirmed_at"] as const;

/** One slot as the generator takes it: the value, how sure the reading is, where it came from, and the words behind it. */
type SlotAnswer = { value?: unknown; confidence?: number; source?: "inferred" | "person"; words?: string };
type Answers = { idea?: string; person?: string; updated?: string; slots?: Record<string, SlotAnswer> };

/** The slot names the schema allows, with what each one holds, read from the schema so the two cannot drift. */
export function slots(): { name: string; says: string }[] {
  const props = schemaOf(record).properties.slots.properties ?? {};
  return Object.entries(props).map(([name, s]) => ({ name, says: s.description ?? "" }));
}

export const describe = () => ({
  record,
  ask: [
    { field: "idea", required: true, type: "string", says: "The idea this profile belongs to: the id of people/<person-id>/ideas/<id>.json" },
    { field: "person", required: true, type: "string", says: "The person whose idea it is, by the id their folder is named after" },
    ...slots().map(({ name, says }) => ({ field: `slots.${name}.value`, required: false, type: "any", says })),
    { field: "slots.<slot>.source", required: false, type: "choice", choices: ["inferred", "person"], says: "inferred: a model read it out of what the person said. person: the person stated or picked it. Absent: inferred" },
    { field: "slots.<slot>.words", required: false, type: "string", says: "The person's own words the value was read from, quoted verbatim. An inferred value needs them" },
    { field: "slots.<slot>.confidence", required: false, type: "number", says: "How sure the reading is, from 0 to 1. Absent on an inferred slot: refused, say how sure you are" },
    { field: "updated", required: false, type: "string", says: "When a slot last changed, as a date and time" },
  ],
  derived: { "slots.<slot>.confidence": "1 when the slot's source is person, whatever the answer says" },
  person_only: { fields: PERSON_ONLY, says: "Only a person confirms a slot, so the generator drops these three and a person writes them" },
});

export function draft(a: Answers) {
  const errors: string[] = [];
  if (!a.idea) errors.push("a profile names the idea it belongs to: idea");
  if (!a.person) errors.push("a profile goes in its person's folder, so the draft needs the person: person");
  const known = new Set(slots().map((s) => s.name));
  const out: Record<string, SlotAnswer> = {};
  for (const [name, slot] of Object.entries(a.slots ?? {})) {
    if (!known.has(name)) { errors.push(`${name} is not a slot of the idea profile: ${[...known].join(", ")}`); continue; }
    const source = slot.source ?? "inferred";
    if (slot.value === undefined || slot.value === null) { errors.push(`slot ${name}: no value, so leave the slot out rather than filling it with nothing`); continue; }
    if (source === "inferred" && !slot.words) { errors.push(`slot ${name}: an inferred value quotes the words it was read from: words`); continue; }
    const confidence = source === "person" ? 1 : slot.confidence;
    if (confidence === undefined) { errors.push(`slot ${name}: an inferred value says how sure the reading is, from 0 to 1: confidence`); continue; }
    out[name] = drop({ value: slot.value, confidence, source, words: slot.words }) as SlotAnswer;
  }
  const rec = drop({ idea: a.idea, updated: a.updated, slots: out }) as IdeaProfile;
  const v = validate(record, rec);
  // The file is named only when the draft knows both halves of its path, so a refusal never prints a path with a hole in it.
  const file = a.person && a.idea ? `people/${a.person}/ideas/${a.idea}.profile.json` : undefined;
  return { ok: v.ok && !errors.length, record, file, draft: rec, errors: [...errors, ...v.errors] };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
