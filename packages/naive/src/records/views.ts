// Saved views (docs/design/WORKSPACE_KNOWLEDGE_REPOSITORIES_2026-11-30.md, enhancement 2): a view is a definition over
// one record type, never code, so it is checked against that type's columns (tables.ts columnsOf). Pure: the caller
// reads the view and the viewed record type's schema, and check-ventures and the HTTP API both call it.

import { columnsOf, type Column, type ColumnType, type FilterOp } from "./tables.ts";
import type { SavedView } from "./types/records.d.ts";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

/** The filter ops that suit each column type: ordering only where values order, contains only where there is text. */
export const OPS_FOR: Readonly<Record<ColumnType, readonly FilterOp[]>> = {
  text: ["eq", "ne", "contains", "in", "empty", "present"],
  select: ["eq", "ne", "in", "empty", "present"],
  tags: ["eq", "ne", "contains", "in", "empty", "present"],
  number: ["eq", "ne", "in", "gt", "gte", "lt", "lte", "empty", "present"],
  date: ["eq", "ne", "gt", "gte", "lt", "lte", "empty", "present"],
  datetime: ["eq", "ne", "gt", "gte", "lt", "lte", "empty", "present"],
  boolean: ["eq", "ne", "empty", "present"],
  object: ["contains", "empty", "present"],
  list: ["contains", "empty", "present"],
};

/** The column types each layout field must have. */
const LAYOUT_FIELDS: readonly { key: "group_by" | "date_field" | "start_field" | "end_field"; types: readonly ColumnType[] }[] = [
  { key: "group_by", types: ["select"] },
  { key: "date_field", types: ["date", "datetime"] },
  { key: "start_field", types: ["date", "datetime"] },
  { key: "end_field", types: ["date", "datetime"] },
];

/** One way a view does not fit its record type: where in the view, the field it names, and why. */
export interface ViewProblem {
  at: string;
  field: string;
  message: string;
}

/** Every way the view does not fit the viewed record type's schema. Empty when it fits. */
export function viewProblems(view: SavedView, schema: { [k: string]: Json }): ViewProblem[] {
  const columns = new Map<string, Column>(columnsOf(schema).map((c) => [c.key, c]));
  const out: ViewProblem[] = [];
  const column = (at: string, field: string): Column | undefined => {
    const c = columns.get(field);
    if (!c) out.push({ at, field, message: `${field} is no field of ${view.record}` });
    return c;
  };
  view.fields.forEach((f, i) => column(`fields[${i}]`, f));
  (view.filters ?? []).forEach((f, i) => {
    const c = column(`filters[${i}].field`, f.field);
    if (c && !OPS_FOR[c.type].includes(f.op)) out.push({ at: `filters[${i}].op`, field: f.field, message: `${f.op} does not suit ${f.field}, a ${c.type} field; use one of ${OPS_FOR[c.type].join(", ")}` });
  });
  (view.sort ?? []).forEach((s, i) => column(`sort[${i}].field`, s.field));
  for (const { key, types } of LAYOUT_FIELDS) {
    const field = view[key];
    if (field === undefined) continue;
    const c = column(key, field);
    if (c && !types.includes(c.type)) out.push({ at: key, field, message: `${key} needs a ${types.join(" or ")} field, and ${field} is ${c.type}` });
  }
  return out;
}

/** The record type of a saved view, whose item route also serves the view's rows. */
export const SAVED_VIEW = "saved-view";

/** The fields a view's rows keep: the id, the fields it shows and the fields its layout reads, each once. */
export function rowFields(view: SavedView): string[] {
  return [...new Set(["id", ...view.fields, ...LAYOUT_FIELDS.map(({ key }) => view[key]).filter((f): f is string => f !== undefined)])];
}

/** The list collection route a record type's records are read through, from a route table, or undefined. */
export function listRouteOf(record: string, table: readonly { route: string; record?: string; collection?: string }[]): string | undefined {
  return table.find((r) => r.record === record && r.collection === "list")?.route;
}
