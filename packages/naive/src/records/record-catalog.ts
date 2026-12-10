// The record type catalog: each function module may keep `record-types.json` beside its manifest, listing record types
// it owns as data (F-record-types of the debt program). One generator, scripts/record-catalog.ts, turns every entry into
// the files a record type needs: its schema with its lifecycle, its data-model entry, its route, its need-now priors,
// its place in the owning package's manifest and a thin record generator. The catalog is the one place such a type is
// defined; the generated files carry no hand edits, and `node scripts/record-catalog.ts --check` fails when one is stale.
//
// Everything here is pure: the script reads the files and writes what these functions return.

/** One lifecycle shape: its states, where a record starts, which states absorb, and its rows. */
export type LifecycleShape = {
  start: string;
  absorbing: string[];
  /** Each state's stage, the word every surface reads. */
  stages: Record<string, "proposed" | "open" | "done" | "gone">;
  /** Each event's rule in one sentence, which a refusal prints. */
  why: Record<string, string>;
  rows: { event: string; from: string; to: string; who: "person" | "anyone" | "system"; system?: string }[];
};

/** A JSON Schema fragment, as the catalog carries it. */
export type SchemaFragment = Record<string, unknown>;

/** One record type in a function's catalog. */
export type CatalogEntry = {
  id: string;
  title: string;
  description: string;
  /** The logical folder its records sit in, one file per record (`<folder>/<id>.json`); also its route. */
  folder: string;
  data: "master" | "reference" | "transactional";
  /** A lifecycle shape from the catalog's shapes, or null for a dated fact that is appended and never moved. */
  lifecycle: string | null;
  standard: string;
  properties: Record<string, SchemaFragment>;
  required?: string[];
  refs?: { field: string; to: string }[];
  decision_class?: string;
  writer?: "function" | "person";
  need_now: Record<"discovery" | "validation" | "beachhead" | "scale" | "platform", number>;
  why: string;
};

/** A function's record-types.json. */
export type Catalog = { function: string; types: CatalogEntry[] };

/** The shared lifecycle shapes, model-checked once each under TLC (docs/design/RECORD_TYPES_2026-12-08.md). */
export type Shapes = Record<string, LifecycleShape>;

/** Every state a shape names. */
export const statesOf = (s: LifecycleShape): string[] =>
  [...new Set([s.start, ...s.rows.flatMap((r) => [r.from, r.to])])];

/** The fields every catalog record carries before its own. */
const COMMON = (e: CatalogEntry, shape: LifecycleShape | null): Record<string, SchemaFragment> => ({
  venture: { type: "string", description: "The business this record belongs to" },
  id: { type: "string", pattern: "^[a-z0-9-]+$" },
  ...(shape ? { status: { enum: statesOf(shape), description: `Where it stands in the ${e.lifecycle} lifecycle; it starts ${shape.start} and moves only along that lifecycle's rows` } } : {}),
});

/**
 * The record type's transitions block (lifecycle-catalog.schema.json#/$defs/block of lever V1): the shape's own states,
 * events and moves, so the kinds generator makes it a node kind on the one machine. A record is written first into the
 * shape's start state by anyone. An event whose rows differ in who fires them is split: the rows anyone fires take the
 * name `<event>-<from>`, since a block names one firer per event.
 */
export function blockOf(e: CatalogEntry, shape: LifecycleShape): SchemaFragment {
  const whoOf = new Map<string, Set<string>>();
  for (const r of shape.rows) whoOf.set(r.event, (whoOf.get(r.event) ?? new Set()).add(r.who));
  const nameOf = (r: LifecycleShape["rows"][number]) => (whoOf.get(r.event)!.size > 1 && r.who === "anyone" ? `${r.event}-${r.from}` : r.event);
  const events: Record<string, SchemaFragment> = {
    create: { class: "act", by: "anyone", agent: "hold", why: `anyone writes {id} first as ${shape.start}` },
  };
  for (const r of shape.rows) {
    const name = nameOf(r);
    if (events[name]) continue;
    const why = shape.why[r.event] ?? `${r.event} moves {id}`;
    events[name] = r.who === "system"
      ? { class: "observation", by: { system: r.system ?? "evidence" }, agent: "refuse", refuse_rule: "wrong-party", why }
      : { class: "act", by: r.who, agent: "hold", why };
  }
  const states: Record<string, SchemaFragment> = {};
  for (const st of statesOf(shape)) states[st] = { stage: shape.stages[st], ...(shape.absorbing.includes(st) ? { absorbing: true } : {}) };
  return {
    field: "status",
    says: `${e.title} follows the ${e.lifecycle} lifecycle`,
    default: shape.start,
    states,
    events,
    moves: [{ from: "absent", on: "create", to: shape.start }, ...shape.rows.map((r) => ({ from: r.from, on: nameOf(r), to: r.to }))],
  };
}

/** The record type's schema, written to packages/naive/src/records/<id>.schema.json. */
export function schemaOf(e: CatalogEntry, shapes: Shapes): SchemaFragment {
  const shape = e.lifecycle ? shapes[e.lifecycle] ?? null : null;
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: `${e.id}.schema.json`,
    title: e.title,
    description: `${e.description} At <business>/${e.folder}/<id>.json (${e.standard}).`,
    type: "object",
    required: ["id", ...(e.required ?? []).filter((r) => r !== "id")],
    additionalProperties: false,
    properties: { ...COMMON(e, shape), ...e.properties, updated: { type: "string", format: "date", description: "When it last changed" } },
    ...(shape ? { transitions: [blockOf(e, shape)] } : {}),
  };
}

export const CATALOG_PATH = (fn: string): string => `packages/naive/src/functions/${fn}/record-types.json`;

/** The record type's data-model entry. */
export function dataModelEntryOf(e: CatalogEntry, fn: string | null, layer: string): Record<string, unknown> {
  return {
    id: e.id,
    layer,
    function: fn,
    level: "venture",
    data: e.data,
    schema: `packages/naive/src/records/${e.id}.schema.json`,
    generator: `packages/naive/src/engine/generators/${e.id}.ts`,
    ...(e.writer ? { writer: e.writer } : {}),
    route: e.folder,
    catalog: CATALOG_PATH(fn ?? "shared"),
    paths: [`instance/**/${e.folder}/*.json`, `packages/naive/src/records/examples/**/${e.folder}/*.json`],
    refs: (e.refs ?? []).map((r) => ({ field: r.field, to: r.to, checked_by: null })),
    note: e.description,
    ...(e.decision_class ? { decision_class: e.decision_class } : {}),
  };
}

/** The thin record generator beside the schema (EE-099). */
export const generatorOf = (e: CatalogEntry, fn: string): string =>
  `// Record generator for ${e.title.toLowerCase()} (${e.standard}), generated from ${CATALOG_PATH(fn)} by scripts/record-catalog.ts.\n` +
  `import { cli } from "./generate.ts";\nimport { catalogGenerator } from "./catalog-record.ts";\n\n` +
  `const gen = catalogGenerator(${JSON.stringify(e.id)});\nexport const { record, describe, draft } = gen;\n\n` +
  `if (import.meta.url === \`file://\${process.argv[1]}\`) process.exitCode = await cli(gen);\n`;

/** Problems with one catalog before anything is generated: ids, folders, shapes, refs and priors. */
export function catalogProblems(c: Catalog, shapes: Shapes, known: Set<string>, owner: (folder: string) => string | null): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const e of c.types) {
    const at = `${c.function}/${e.id}`;
    if (seen.has(e.id)) out.push(`${at}: listed twice`);
    seen.add(e.id);
    if (!/^[a-z0-9-]+$/.test(e.id)) out.push(`${at}: an id is lower case words joined by -`);
    if (e.lifecycle && !shapes[e.lifecycle]) out.push(`${at}: no lifecycle shape ${e.lifecycle}`);
    if (!e.lifecycle && e.data !== "transactional") out.push(`${at}: a record with no lifecycle is a dated fact, so its data is transactional`);
    const fn = owner(e.folder);
    if (c.function !== "shared" && fn !== c.function) out.push(`${at}: folder ${e.folder} belongs to ${fn ?? "no function"}, not ${c.function}`);
    for (const r of e.refs ?? []) if (!known.has(r.to) && !c.types.some((t) => t.id === r.to)) out.push(`${at}: ref ${r.field} names ${r.to}, which is no record type`);
    for (const r of e.required ?? []) if (r !== "id" && !(r in e.properties)) out.push(`${at}: required ${r} is not one of its properties`);
    for (const k of ["venture", "id", "status", "updated"]) if (k in e.properties) out.push(`${at}: ${k} is a field every catalog record carries; leave it out`);
    for (const [p, v] of Object.entries(e.need_now)) if (typeof v !== "number" || v < 0 || v > 1) out.push(`${at}: need_now.${p} is a share from 0 to 1`);
  }
  return out;
}

/** Inserts or replaces each generated entry in the data model's records, keeping every other entry where it is, and drops
 *  a generated entry whose catalog no longer lists it. */
export function mergeDataModel<T extends { id: string; catalog?: string }>(records: T[], generated: T[]): T[] {
  const byId = new Map(generated.map((g) => [g.id, g]));
  const kept = records.filter((r) => !r.catalog || byId.has(r.id)).map((r) => byId.get(r.id) ?? r);
  const present = new Set(kept.map((r) => r.id));
  return [...kept, ...generated.filter((g) => !present.has(g.id))];
}

/** The layer a function's hand-written record types sit in most often, so a package that names no layer takes its function's; operations when it has none. */
export const functionLayer = (records: ReadonlyArray<{ function?: string | null; layer?: string; catalog?: string }>, fn: string): string => {
  const counts = new Map<string, number>();
  for (const r of records) if (r.function === fn && !r.catalog && r.layer) counts.set(r.layer, (counts.get(r.layer) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "operations";
};
