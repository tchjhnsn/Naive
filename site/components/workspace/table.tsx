"use client";

// A function's records as data tables, read through Naive's local HTTP API (docs/design/
// WORKSPACE_KNOWLEDGE_REPOSITORIES_2026-11-30.md, step 3). The columns come from the record type's schema
// (GET /types/<type>/schema) and the rows from the collection (GET /ventures/<venture>/<route>/rows), so no
// table here is designed by hand. The site proxies /naive-api to the API when NAIVE_API_URL is set.

import { useEffect, useMemo, useState } from "react";
import dataModel from "naive-framework/src/records/data-model.json";
import type { FunctionId } from "./data";
import { cx } from "./ui";

const API = "/naive-api";

export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
export type Row = { id: string; [k: string]: Json };

export interface Column {
  key: string;
  title: string;
  type: "text" | "number" | "boolean" | "date" | "datetime" | "select" | "tags" | "object" | "list";
  required: boolean;
  nullable: boolean;
  options?: Json[];
  description?: string;
}

interface RouteEntry {
  route: string;
  record?: string;
  collection?: string;
  actions?: string[];
}

export interface Collection {
  record: string;
  route: string;
}

/** A refused or failed API call, with its HTTP status so callers can tell a missing route (404, 405) from a failure. */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** True when the API has no such route or method yet, as opposed to a route that failed. */
export const isMissing = (e: unknown) => e instanceof ApiError && (e.status === 404 || e.status === 405);

export async function api<T>(path: string, init?: { method: "POST" | "PUT"; body: unknown }): Promise<T> {
  const res = await fetch(`${API}${path}`, init && { method: init.method, headers: { "content-type": "application/json" }, body: JSON.stringify(init.body) });
  const body = (await res.json().catch(() => null)) as (T & { ok?: boolean; error?: string }) | null;
  if (!res.ok || !body || (typeof body === "object" && "ok" in body && body.ok === false)) throw new ApiError(res.status, body?.error ?? `${res.status} from ${path}`);
  return body;
}

export interface Schema {
  title?: string;
  description?: string;
  columns: Column[];
}

/** A record type's columns, from GET /types/<type>/schema. */
export function useSchema(record: string) {
  const [state, setState] = useState<{ record: string; schema?: Schema; error?: string } | null>(null);
  useEffect(() => {
    let live = true;
    api<{ result: { schema: { title?: string; description?: string }; columns: Column[] } }>(`/types/${record}/schema`)
      .then((b) => live && setState({ record, schema: { title: b.result.schema.title, description: b.result.schema.description, columns: b.result.columns } }))
      .catch((e) => live && setState({ record, error: (e as Error).message }));
    return () => {
      live = false;
    };
  }, [record]);
  return state?.record === record ? state : null;
}

/** The record types a function owns, from Naive's data model, that have a readable list collection. */
export function useCollections(fn: FunctionId) {
  const [state, setState] = useState<{ venture?: { id: string; name: string }; collections: Collection[]; error?: string; loading: boolean }>({ collections: [], loading: true });
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [routes, ventures] = await Promise.all([api<RouteEntry[]>("/routes"), api<{ id: string; name: string }[]>("/ventures")]);
        const owned = new Set((dataModel as unknown as { records: { id: string; function?: string | null }[] }).records.filter((r) => r.function === fn).map((r) => r.id));
        const collections = routes
          .filter((r) => r.collection === "list" && r.record && owned.has(r.record) && (r.actions ?? []).includes("read"))
          .map((r) => ({ record: r.record!, route: r.route }));
        if (live) setState({ venture: ventures[0], collections, loading: false });
      } catch (e) {
        if (live) setState({ collections: [], loading: false, error: (e as Error).message });
      }
    })();
    return () => {
      live = false;
    };
  }, [fn]);
  return state;
}

/** Shown when the API isn't reachable, with how to start it. */
export function ApiMissing({ error }: { error: string }) {
  return (
    <div className="max-w-2xl p-8 text-sm">
      <h2 className="text-2xl font-semibold">Data</h2>
      <p className="mt-2 text-neutral-600 dark:text-neutral-400">Tables read real records through Naive&apos;s local API, and it isn&apos;t reachable right now ({error}).</p>
      <p className="mt-4 font-medium">To see them, start the API on an example workspace and run the site with it:</p>
      <pre className="mt-2 overflow-x-auto rounded-lg bg-neutral-100 p-3 font-mono text-xs dark:bg-neutral-900">
        {`MENTURA_WORKSPACE=<a copy of packages/naive/src/records/examples/software> \\
  node packages/naive/src/interfaces/api/server.ts
NAIVE_API_URL=http://127.0.0.1:4330 npm run dev   # in site/`}
      </pre>
    </div>
  );
}

const PILL = ["bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300", "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300", "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300", "bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300", "bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300", "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"];

export function Cell({ col, value }: { col: Column; value: Json | undefined }) {
  if (value === undefined || value === null || value === "") return <span className="text-neutral-300 dark:text-neutral-700">-</span>;
  switch (col.type) {
    case "select": {
      const i = Math.max(0, (col.options ?? []).findIndex((o) => o === value));
      return <span className={cx("rounded px-1.5 py-0.5 text-[11px]", PILL[i % PILL.length])}>{String(value)}</span>;
    }
    case "tags":
      return (
        <span className="flex flex-wrap gap-1">
          {(Array.isArray(value) ? value : [value]).map((t, i) => (
            <span key={i} className="rounded-full bg-neutral-100 px-1.5 py-0.5 text-[11px] dark:bg-neutral-800">
              {String(t)}
            </span>
          ))}
        </span>
      );
    case "boolean":
      return <span>{value ? "Yes" : "No"}</span>;
    case "number":
      return <span className="tabular-nums">{String(value)}</span>;
    case "list":
      return <span className="text-neutral-500">{Array.isArray(value) ? `${value.length} items` : "1 item"}</span>;
    case "object":
      return <span className="text-neutral-500">{Object.keys(value as object).length} fields</span>;
    default:
      if (typeof value === "object") return <span className="text-neutral-500">{Array.isArray(value) ? `${value.length} items` : `${Object.keys(value).length} fields`}</span>;
      return <span className="line-clamp-2">{String(value)}</span>;
  }
}

function Value({ value }: { value: Json | undefined }) {
  if (value === undefined || value === null || value === "") return <span className="text-neutral-400">Empty</span>;
  if (typeof value === "object") return <pre className="whitespace-pre-wrap rounded bg-neutral-50 p-2 font-mono text-[12px] dark:bg-neutral-900">{JSON.stringify(value, null, 2)}</pre>;
  return <span>{String(value)}</span>;
}

/** One collection as a table: search, a filter per select column, sorting by header, paging and a record panel. */
export function DataTable({ venture, collection }: { venture: string; collection: Collection }) {
  const loaded = useSchema(collection.record);
  const schema = loaded?.schema;
  const [page, setPage] = useState<{ rows: Row[]; total: number; page: number; per_page: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: string; desc: boolean } | null>(null);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [pageNo, setPageNo] = useState(1);
  const [open, setOpen] = useState<Row | null>(null);
  const [hidden, setHidden] = useState<Record<string, boolean>>({});
  const [colsOpen, setColsOpen] = useState(false);
  const perPage = 25;

  useEffect(() => {
    setFilters({});
    setSort(null);
    setQ("");
    setPageNo(1);
    setOpen(null);
  }, [collection.record]);

  const query = useMemo(() => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v) p.append("filter", `${k}:eq:${v}`);
    if (sort) p.set("sort", `${sort.desc ? "-" : ""}${sort.key}`);
    if (q.trim()) p.set("q", q.trim());
    p.set("page", String(pageNo));
    p.set("per_page", String(perPage));
    return p.toString();
  }, [filters, sort, q, pageNo]);

  useEffect(() => {
    let live = true;
    api<{ result: { rows: Row[]; total: number; page: number; per_page: number } }>(`/ventures/${venture}/${collection.route}/rows?${query}`)
      .then((b) => live && (setPage(b.result), setError(null)))
      .catch((e) => live && setError((e as Error).message));
    return () => {
      live = false;
    };
  }, [venture, collection.route, query]);

  if (error || loaded?.error) return <div className="p-8 text-sm text-red-700 dark:text-red-400">Couldn&apos;t load {collection.route}: {error ?? loaded?.error}</div>;
  if (!schema) return <div className="p-8 text-sm text-neutral-500">Loading columns…</div>;

  const cols = schema.columns.filter((c) => !hidden[c.key]);
  const selects = schema.columns.filter((c) => c.type === "select" && (c.options ?? []).length > 0);
  const from = page && page.total ? (page.page - 1) * page.per_page + 1 : 0;
  const to = page ? Math.min(page.total, page.page * page.per_page) : 0;

  return (
    <div className="flex min-h-0 flex-1">
      <div className="flex min-w-0 flex-1 flex-col p-6">
        <div className="flex items-baseline gap-3">
          <h2 className="text-xl font-semibold">{schema.title ?? collection.record}</h2>
          <span className="font-mono text-xs text-neutral-500">{collection.route}</span>
        </div>
        {schema.description && <p className="mt-1 line-clamp-2 max-w-4xl text-xs text-neutral-500">{schema.description}</p>}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPageNo(1);
            }}
            placeholder="Search"
            className="w-56 rounded-lg border border-neutral-200 bg-transparent px-3 py-1.5 text-sm dark:border-neutral-800"
          />
          {selects.map((c) => (
            <select
              key={c.key}
              value={filters[c.key] ?? ""}
              onChange={(e) => {
                setFilters((f) => ({ ...f, [c.key]: e.target.value }));
                setPageNo(1);
              }}
              className="rounded-lg border border-neutral-200 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-800"
              aria-label={`Filter by ${c.title}`}
            >
              <option value="">{c.title}: any</option>
              {(c.options ?? []).map((o) => (
                <option key={String(o)} value={String(o)}>
                  {c.title}: {String(o)}
                </option>
              ))}
            </select>
          ))}
          <div className="relative ml-auto">
            <button onClick={() => setColsOpen((o) => !o)} className="rounded-lg border border-neutral-200 px-3 py-1.5 text-sm hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900">
              Columns {cols.length}/{schema.columns.length}
            </button>
            {colsOpen && (
              <div className="absolute right-0 top-full z-10 mt-1 max-h-80 w-56 overflow-y-auto rounded-lg border border-neutral-200 bg-white p-2 shadow-lg dark:border-neutral-800 dark:bg-neutral-950">
                {schema.columns.map((c) => (
                  <label key={c.key} className="flex items-center gap-2 px-1 py-0.5 text-sm">
                    <input type="checkbox" checked={!hidden[c.key]} onChange={() => setHidden((h) => ({ ...h, [c.key]: !h[c.key] }))} />
                    {c.title}
                  </label>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="mt-3 min-h-0 flex-1 overflow-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-neutral-50 text-xs text-neutral-500 dark:bg-neutral-900">
              <tr>
                {cols.map((c) => (
                  <th key={c.key} className="whitespace-nowrap border-b border-neutral-200 px-3 py-2 font-medium dark:border-neutral-800">
                    <button
                      onClick={() => setSort((s) => (s?.key === c.key ? (s.desc ? null : { key: c.key, desc: true }) : { key: c.key, desc: false }))}
                      title={c.description}
                      className="flex items-center gap-1 hover:text-neutral-900 dark:hover:text-neutral-100"
                    >
                      {c.title}
                      {c.required && <span className="text-orange-500">*</span>}
                      <span className="text-[10px] text-neutral-400">{sort?.key === c.key ? (sort.desc ? "▼" : "▲") : c.type}</span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {page?.rows.map((r) => (
                <tr key={r.id} onClick={() => setOpen(r)} className={cx("cursor-pointer border-b border-neutral-100 hover:bg-neutral-50 dark:border-neutral-900 dark:hover:bg-neutral-900/60", open?.id === r.id && "bg-orange-50/60 dark:bg-orange-950/20")}>
                  {cols.map((c) => (
                    <td key={c.key} className={cx("max-w-72 px-3 py-2 align-top", c.key === "id" && "font-mono text-[12px]")}>
                      <Cell col={c} value={r[c.key]} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {page && page.rows.length === 0 && <p className="p-6 text-center text-sm text-neutral-500">No records match.</p>}
        </div>

        <div className="mt-3 flex items-center gap-3 text-xs text-neutral-500">
          {page ? `${from} to ${to} of ${page.total}` : "Loading rows…"}
          <button disabled={pageNo <= 1} onClick={() => setPageNo((p) => p - 1)} className="ml-auto rounded border border-neutral-200 px-2 py-1 disabled:opacity-40 dark:border-neutral-800">
            Previous
          </button>
          <button disabled={!page || to >= page.total} onClick={() => setPageNo((p) => p + 1)} className="rounded border border-neutral-200 px-2 py-1 disabled:opacity-40 dark:border-neutral-800">
            Next
          </button>
        </div>
      </div>

      {open && (
        <aside className="w-[380px] shrink-0 overflow-y-auto border-l border-neutral-200 p-5 dark:border-neutral-800">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-medium">{open.id}</span>
            <button onClick={() => setOpen(null)} aria-label="Close" className="ml-auto text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200">
              ✕
            </button>
          </div>
          <div className="mt-1 font-mono text-[11px] text-neutral-500">
            {collection.route}/{open.id}
          </div>
          <dl className="mt-4 space-y-3 text-sm">
            {schema.columns.map((c) => (
              <div key={c.key}>
                <dt className="text-xs font-medium text-neutral-500" title={c.description}>
                  {c.title}
                  {c.required && <span className="text-orange-500"> *</span>}
                </dt>
                <dd className="mt-0.5">
                  <Value value={open[c.key]} />
                </dd>
              </div>
            ))}
          </dl>
        </aside>
      )}
    </div>
  );
}
