// Records as tables for the HTTP API (docs/design/WORKSPACE_KNOWLEDGE_REPOSITORIES_2026-11-30.md, step 2).
// A record type's JSON Schema gives the table's columns, so no table is designed by hand, and a collection's
// records become rows that can be filtered, sorted, searched and paged. Pure: no file is read here, and it imports
// nothing, so the HTTP API (packages/naive/src/interfaces/api/server.ts) and the checkers both read it.

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };

export type ColumnType = "text" | "number" | "boolean" | "date" | "datetime" | "select" | "tags" | "object" | "list";

export interface Column {
  key: string;
  title: string;
  type: ColumnType;
  required: boolean;
  nullable: boolean;
  options?: Json[];
  description?: string;
}

const titleOf = (key: string): string => {
  const words = key.replace(/[_-]+/g, " ").trim();
  return words ? words[0].toUpperCase() + words.slice(1) : key;
};

function resolveLocal(schema: Obj, node: Obj): Obj {
  const ref = node.$ref;
  if (typeof ref !== "string" || !ref.startsWith("#/")) return node;
  let n: Json = schema;
  for (const key of ref.slice(2).split("/")) n = n && typeof n === "object" && !Array.isArray(n) ? (n as Obj)[key] : null;
  return n && typeof n === "object" && !Array.isArray(n) ? { ...(n as Obj), ...Object.fromEntries(Object.entries(node).filter(([k]) => k !== "$ref")) } : node;
}

/** The column type for one property, from its JSON Schema. */
export function columnType(prop: Obj): { type: ColumnType; nullable: boolean; options?: Json[] } {
  if (Array.isArray(prop.enum)) {
    const options = prop.enum.filter((x) => x !== null);
    return { type: "select", nullable: prop.enum.includes(null), options };
  }
  if ("const" in prop) return { type: "select", nullable: false, options: [prop.const ?? null] };
  const types = Array.isArray(prop.type) ? (prop.type as string[]) : typeof prop.type === "string" ? [prop.type] : [];
  const nullable = types.includes("null");
  const t = types.find((x) => x !== "null");
  if (t === "string") return { type: prop.format === "date" ? "date" : prop.format === "date-time" ? "datetime" : "text", nullable };
  if (t === "number" || t === "integer") return { type: "number", nullable };
  if (t === "boolean") return { type: "boolean", nullable };
  if (t === "array") {
    const items = prop.items && typeof prop.items === "object" && !Array.isArray(prop.items) ? (prop.items as Obj) : {};
    return { type: items.type === "string" || Array.isArray(items.enum) ? "tags" : "list", nullable };
  }
  if (t === "object" || prop.properties || typeof prop.$ref === "string" || Array.isArray(prop.oneOf) || Array.isArray(prop.anyOf)) return { type: "object", nullable };
  return { type: "text", nullable };
}

/** The table's columns for a record schema: `id` first, then the properties in the schema's order. */
export function columnsOf(schema: Obj): Column[] {
  const props = (schema.properties ?? {}) as Obj;
  const required = new Set(Array.isArray(schema.required) ? (schema.required as string[]) : []);
  const keys = Object.keys(props).sort((a, b) => (a === "id" ? -1 : b === "id" ? 1 : 0));
  return keys.map((key) => {
    const prop = resolveLocal(schema, (props[key] ?? {}) as Obj);
    const { type, nullable, options } = columnType(prop);
    return {
      key,
      title: typeof prop.title === "string" ? prop.title : titleOf(key),
      type,
      required: required.has(key),
      nullable,
      ...(options ? { options } : {}),
      ...(typeof prop.description === "string" ? { description: prop.description } : {}),
    };
  });
}

export type FilterOp = "eq" | "ne" | "contains" | "in" | "gt" | "gte" | "lt" | "lte" | "empty" | "present";
const OPS: FilterOp[] = ["eq", "ne", "contains", "in", "gt", "gte", "lt", "lte", "empty", "present"];

export interface Filter {
  field: string;
  op: FilterOp;
  value: string;
}

export interface RowQuery {
  filters: Filter[];
  sort: { field: string; desc: boolean }[];
  q: string;
  page: number;
  perPage: number;
}

export const MAX_PER_PAGE = 500;

/** Reads `filter=field:op:value` (repeatable), `sort=a,-b`, `q`, `page` and `per_page`. Refuses what it can't read. */
export function parseRowQuery(params: URLSearchParams): RowQuery | { error: string } {
  const filters: Filter[] = [];
  for (const raw of params.getAll("filter")) {
    const [field, op, ...rest] = raw.split(":");
    if (!field || !OPS.includes(op as FilterOp)) return { error: `filter ${raw} is not field:op:value with op one of ${OPS.join(", ")}` };
    filters.push({ field, op: op as FilterOp, value: rest.join(":") });
  }
  const sort = (params.get("sort") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => ({ field: s.replace(/^-/, ""), desc: s.startsWith("-") }));
  const page = Number(params.get("page") ?? "1");
  const perPage = Number(params.get("per_page") ?? "50");
  if (!Number.isInteger(page) || page < 1) return { error: "page is a whole number from 1" };
  if (!Number.isInteger(perPage) || perPage < 1 || perPage > MAX_PER_PAGE) return { error: `per_page is a whole number from 1 to ${MAX_PER_PAGE}` };
  return { filters, sort, q: (params.get("q") ?? "").trim().toLowerCase(), page, perPage };
}

const text = (v: Json): string => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
const isEmpty = (v: Json | undefined): boolean => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);

function compare(a: Json | undefined, b: Json | undefined): number {
  if (isEmpty(a) && isEmpty(b)) return 0;
  if (isEmpty(a)) return 1;
  if (isEmpty(b)) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return text(a as Json).localeCompare(text(b as Json));
}

function matches(row: Obj, f: Filter): boolean {
  const v = row[f.field];
  switch (f.op) {
    case "empty":
      return isEmpty(v);
    case "present":
      return !isEmpty(v);
    case "eq":
      return Array.isArray(v) ? v.map(text).includes(f.value) : text(v as Json) === f.value;
    case "ne":
      return Array.isArray(v) ? !v.map(text).includes(f.value) : text(v as Json) !== f.value;
    case "contains":
      return text(v as Json).toLowerCase().includes(f.value.toLowerCase());
    case "in":
      return f.value.split("|").some((x) => (Array.isArray(v) ? v.map(text).includes(x) : text(v as Json) === x));
    default: {
      const n = Number(f.value);
      const left = typeof v === "number" ? v : Number.isNaN(n) ? text(v as Json) : Number(v);
      const right = typeof left === "number" && !Number.isNaN(n) ? n : f.value;
      if (isEmpty(v)) return false;
      const c = typeof left === "number" && typeof right === "number" ? left - right : String(left).localeCompare(String(right));
      return f.op === "gt" ? c > 0 : f.op === "gte" ? c >= 0 : f.op === "lt" ? c < 0 : c <= 0;
    }
  }
}

export interface RowPage {
  rows: Obj[];
  total: number;
  page: number;
  per_page: number;
}

/** Turns a collection read (`{ <id>: record }`) into one page of rows, each with its `id`. */
export function queryRows(records: { [id: string]: Json }, query: RowQuery): RowPage {
  let rows: Obj[] = Object.entries(records).map(([id, rec]): Obj => (rec && typeof rec === "object" && !Array.isArray(rec) ? { id, ...(rec as Obj) } : { id, value: rec ?? null }));
  for (const f of query.filters) rows = rows.filter((r) => matches(r, f));
  if (query.q) rows = rows.filter((r) => Object.values(r).some((v) => text(v).toLowerCase().includes(query.q)));
  const keys = query.sort.length ? query.sort : [{ field: "id", desc: false }];
  rows.sort((a, b) => {
    for (const k of keys) {
      const c = compare(a[k.field], b[k.field]);
      if (c) return k.desc ? -c : c;
    }
    return 0;
  });
  const start = (query.page - 1) * query.perPage;
  return { rows: rows.slice(start, start + query.perPage), total: rows.length, page: query.page, per_page: query.perPage };
}
