// The views of the venture record: the routes a person writes part of venture.json through. The venture record
// itself takes no write, because id, name, parent, phase, owner and status are not a person's to edit by hand.
// Each view names the few fields it owns, and a write through it touches nothing else.
//
// One table says it all (VIEWS): the view's record type, each key it takes, the field of venture.json that key
// holds, and the foundation statement that key answers, if any. The router reads a view with `viewOf`, writes one
// with `withView` and names the statements a write confirms with `statementsIn`; the read-back of a rendered
// document finds the view that owns a field with `ventureViewFor`, so a section bound to venture.json is written
// through its owning route instead of being reported as not written.

/** venture.json as a view reads it: top-level fields, and the sections that hold the rest. */
export type VentureFields = { [field: string]: unknown };

/** One key of a view: the field of venture.json it holds, and the foundation statement it answers. */
type ViewField = { field: string; statement: string | null };

/** Every view of the venture record, by its record type. One field belongs to one view. */
const VIEWS: Readonly<Record<string, Readonly<Record<string, ViewField>>>> = {
  "venture-core": {
    promise: { field: "core.promise", statement: "mission" },
    competence: { field: "core.competence", statement: "competence" },
    tagline: { field: "brand.tagline", statement: "tagline" },
    lifecycle_playbook: { field: "lifecycle_playbook", statement: null },
  },
  "venture-industry": {
    system: { field: "industry.system", statement: null },
    code: { field: "industry.code", statement: null },
    label: { field: "industry.label", statement: null },
  },
};

/** What a section of venture.json a write creates starts with, because the venture schema requires it: a core
 *  starts with an empty promise, and an industry with the one classification system Naive reads. */
const SEEDS: Readonly<Record<string, VentureFields>> = { core: { promise: "" }, industry: { system: "naics" } };

const fieldsOf = (view: string): Readonly<Record<string, ViewField>> => VIEWS[view] ?? {};
const split = (field: string): [string | null, string] => {
  const at = field.indexOf(".");
  return at === -1 ? [null, field] : [field.slice(0, at), field.slice(at + 1)];
};

/** Whether a record type is a view of the venture record. */
export const isVentureView = (view: string): boolean => view in VIEWS;

/** The view's values, leaving out an empty one (a venture past discovery starts with empty strings). */
export function viewOf(view: string, venture: VentureFields): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fieldsOf(view)).flatMap(([key, f]) => {
    const [section, name] = split(f.field);
    const held = section ? venture[section] : venture;
    const value = held && typeof held === "object" ? (held as VentureFields)[name] : undefined;
    return value ? [[key, value]] : [];
  }));
}

/** The venture with this view's given keys set, and nothing else touched. */
export function withView(view: string, venture: VentureFields, input: Record<string, unknown>): VentureFields {
  const out = { ...venture };
  for (const [key, value] of Object.entries(input)) {
    const f = fieldsOf(view)[key];
    if (!f) continue;
    const [section, name] = split(f.field);
    if (!section) { out[name] = value; continue; }
    const held = out[section];
    out[section] = { ...SEEDS[section], ...(held && typeof held === "object" ? held as VentureFields : {}), [name]: value };
  }
  return out;
}

/** The foundation statements a write through this view confirms. */
export const statementsIn = (view: string, input: Record<string, unknown>): string[] =>
  Object.keys(input).map((k) => fieldsOf(view)[k]?.statement).filter((s): s is string => !!s);

/** The view that owns a field of venture.json (core.promise, industry.label), and the key it sets there. Null for
 *  every other field, so id, name, parent, phase, owner and status stay out of reach of every route. */
export function ventureViewFor(field: string): { record: string; key: string } | null {
  for (const [record, fields] of Object.entries(VIEWS)) {
    for (const [key, f] of Object.entries(fields)) if (f.field === field) return { record, key };
  }
  return null;
}
