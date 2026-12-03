// One field path grammar (EE-300). A field path names a place inside a record, in one spelling every
// reader uses:
//
//   a.b          the field b of the object at a
//   a[].b        the field b of every item of the list at a
//   a[key].b     the field b of one item: the item of the list whose id is key, or the value of the
//                map at that key
//
// Before this there were two spellings. The data model's `refs` already wrote `includes[].id`, while
// document sections and element homes wrote `a.b` and leaned on readers that stepped into a list on
// their own, so `steps.do` and `steps[].do` meant the same thing and `steps.do` also passed where
// `steps` was not a list at all. A reader that descends a list nobody named cannot tell the two apart,
// so the list is named here or it is not crossed.
//
// Three kinds of step, and nothing else: a field, every item, one item. `parseFieldPath` is the one
// parser, `valuesAt` and `valueAt` read a record and `schemaHasPath` says whether a JSON Schema
// declares the place. Steps compose (`joinPaths`), so a caller that reads a list's items builds one
// step list rather than gluing two strings with a dot.
//
// Pure: no I/O, no clock. Imports nothing in the repository.

/** One step of a field path: a field, every item of a list, or one item of a list or map. */
export type PathStep =
  | { readonly k: "field"; readonly name: string }
  | { readonly k: "each" }
  | { readonly k: "item"; readonly key: string };

/** One item's key: the id of a list's item or a map's key, as ids are written. */
const KEY = /^[A-Za-z0-9_-]+$/;
/** One segment: a field name (a letter or underscore, then letters, digits and underscores), then `[]` or `[key]`. */
const SEGMENT = /^([A-Za-z_][A-Za-z0-9_]*)(?:\[([A-Za-z0-9_-]*)\])?$/;

/**
 * The steps a field path names, or null when it is not a field path. Each segment between the dots is a
 * field name, optionally followed by `[]` for every item or `[key]` for one. An empty path, an empty
 * segment, a name with other characters in it and a bracket that is not closed are all refused.
 */
export function parseFieldPath(raw: string): readonly PathStep[] | null {
  if (typeof raw !== "string" || raw === "") return null;
  const out: PathStep[] = [];
  for (const segment of raw.split(".")) {
    const m = SEGMENT.exec(segment);
    if (!m || !m[1]) return null;
    out.push({ k: "field", name: m[1] });
    if (m[2] === undefined) continue;
    if (m[2] === "") out.push({ k: "each" });
    else if (KEY.test(m[2])) out.push({ k: "item", key: m[2] });
    else return null;
  }
  return out;
}

/** Whether a string is a field path. */
export const isFieldPath = (raw: string): boolean => parseFieldPath(raw) !== null;

/** A step list written back as a path, so a message names the place the way the files do. */
export function fieldPathText(steps: readonly PathStep[]): string {
  return steps.map((s) => (s.k === "field" ? s.name : s.k === "each" ? "[]" : `[${s.key}]`))
    .join(".").replaceAll(".[", "[");
}

/**
 * One step list out of several paths read in turn, each path's steps after the ones before: the way a
 * document section reads a field of every item of the list it names (`joinPaths(items, EACH, field)`).
 * Null when any path is not a field path.
 */
export function joinPaths(...paths: readonly (string | readonly PathStep[])[]): readonly PathStep[] | null {
  const out: PathStep[] = [];
  for (const p of paths) {
    if (typeof p !== "string") { out.push(...p); continue; }
    const steps = parseFieldPath(p);
    if (!steps) return null;
    out.push(...steps);
  }
  return out;
}

/** The step for every item of a list, for a caller composing a path with `joinPaths`. */
export const EACH: readonly PathStep[] = Object.freeze([{ k: "each" } as const]);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isIndex = (key: string): boolean => /^(0|[1-9][0-9]*)$/.test(key);

/** The item of a list whose id is `key`, or, when no item carries that id and `key` is a number, the item at it. */
const itemOf = (list: readonly unknown[], key: string): unknown => {
  const byId = list.find((x) => isObject(x) && x.id === key);
  if (byId !== undefined) return byId;
  return isIndex(key) ? list[Number(key)] : undefined;
};

const step = (values: readonly unknown[], s: PathStep): unknown[] => {
  const out: unknown[] = [];
  for (const v of values) {
    if (s.k === "field") { if (isObject(v) && v[s.name] !== undefined) out.push(v[s.name]); continue; }
    if (s.k === "each") { if (Array.isArray(v)) out.push(...v); continue; }
    const one = Array.isArray(v) ? itemOf(v, s.key) : isObject(v) ? v[s.key] : undefined;
    if (one !== undefined) out.push(one);
  }
  return out;
};

/**
 * Every value a path reads in a record, in order. A path with no `[]` reads at most one. A step that
 * does not hold, a field the record does not carry or a list where an object was named, reads none. A
 * field whose value is null reads null, because a record saying nothing and a record saying null are
 * not the same thing.
 */
export function valuesAt(body: unknown, path: string | readonly PathStep[]): readonly unknown[] {
  const steps = typeof path === "string" ? parseFieldPath(path) : path;
  if (!steps) return [];
  return steps.reduce<unknown[]>((at, s) => step(at, s), [body]);
}

/** The one value a path reads, or undefined when it reads none. With `[]` it is the first item. */
export function valueAt(body: unknown, path: string | readonly PathStep[]): unknown {
  const values = valuesAt(body, path);
  return values.length ? values[0] : undefined;
}

/** The part of a JSON Schema a path is resolved against. */
type Node = { properties?: Record<string, unknown>; items?: unknown; additionalProperties?: unknown; patternProperties?: Record<string, unknown>; $ref?: string };

const node = (v: unknown): Node | null => (isObject(v) ? (v as Node) : null);

/** A local `#/$defs/x` reference followed to the part it names, at most eight hops. */
const resolve = (at: unknown, defs: Record<string, unknown>): unknown => {
  let x = at;
  for (let hops = 0; hops < 8; hops++) {
    const n = node(x);
    if (!n || typeof n.$ref !== "string" || !n.$ref.startsWith("#/$defs/")) return x;
    x = defs[n.$ref.slice("#/$defs/".length)];
  }
  return x;
};

/** The value schema of a map: a free map's `additionalProperties`, else its one `patternProperties` entry. */
const mapValue = (n: Node): unknown => {
  if (isObject(n.additionalProperties)) return n.additionalProperties;
  const patterns = isObject(n.patternProperties) ? Object.values(n.patternProperties) : [];
  return patterns.length === 1 ? patterns[0] : undefined;
};

/**
 * Whether a JSON Schema declares the place a path names: a `field` step is a declared property, `[]`
 * and `[key]` are the items of a declared list, and `[key]` is also the value of a free map (a brand's
 * colour tokens). A list is never crossed by a `field` step, so `steps.do` is refused where
 * `steps[].do` holds. A step into a reference the schema does not resolve is accepted, because a
 * referenced part's fields are that part's own business.
 */
export function schemaHasPath(schema: unknown, path: string | readonly PathStep[]): boolean {
  const steps = typeof path === "string" ? parseFieldPath(path) : path;
  if (!steps || !steps.length) return false;
  const defs = isObject(schema) && isObject(schema.$defs) ? schema.$defs : {};
  let at: unknown = schema;
  for (const s of steps) {
    at = resolve(at, defs);
    const n = node(at);
    if (!n) return false;
    if (typeof n.$ref === "string") return true;
    if (s.k === "field") {
      if (!isObject(n.properties) || !(s.name in n.properties)) return false;
      at = n.properties[s.name];
      continue;
    }
    if (s.k === "each") {
      if (n.items === undefined) return false;
      at = n.items;
      continue;
    }
    if (n.items !== undefined) { at = n.items; continue; }
    const value = mapValue(n);
    if (value === undefined) return false;
    at = value;
  }
  return true;
}
