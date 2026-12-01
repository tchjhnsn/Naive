"use client";

// Saved views: every app in the workspace is a view over master data, and a view is a checked definition, never
// code. A fixed renderer draws a saved-view record (views/<id>.json) as a table, board, calendar, timeline or
// gallery from the rows of its record type's collection. A model can draft a view from a sentence; the draft is
// shown with its problems and saved only when a person keeps it.

import { useCallback, useEffect, useMemo, useState } from "react";
import examples from "./example-views.json";
import { api, Cell, DataTable, isMissing, useSchema, type Collection, type Column, type Json, type Row } from "./table";
import { cx } from "./ui";

/* -------------------------------------------------------------------- the view */

export type Layout = "table" | "board" | "calendar" | "timeline" | "gallery";
export type FilterOp = "eq" | "ne" | "contains" | "in" | "gt" | "gte" | "lt" | "lte" | "empty" | "present";

export interface ViewFilter {
  field: string;
  op: FilterOp;
  value?: Json;
}

export interface ViewSort {
  field: string;
  desc: boolean;
}

/** A saved-view record, as the API stores it at views/<id>.json. */
export interface SavedView {
  id: string;
  title: string;
  record: string;
  scope: "personal" | "function";
  function?: string;
  owner: string;
  layout: Layout;
  fields: string[];
  filters: ViewFilter[];
  sort: ViewSort[];
  group_by?: string;
  date_field?: string;
  start_field?: string;
  end_field?: string;
  drafted_by?: { kind: "person" | "agent"; role?: string; prompt?: string };
  note?: string;
}

const EXAMPLES = examples as SavedView[];

type RowsBody = { result: { rows: Row[]; total: number; page: number; per_page: number } };

/* ----------------------------------------------------------------- saved views */

/**
 * The saved views over one record type. "saved" lists the API's views route; "example" is the checked-in
 * fixture, used only while the API has no views route at all.
 */
export type SavedViews = { status: "loading" | "saved" | "example"; views: SavedView[]; reload: () => void };

export function useSavedViews(venture: string | undefined, record: string | undefined): SavedViews {
  const key = `${venture}|${record}`;
  const [state, setState] = useState<{ key: string; status: "saved" | "example"; views: SavedView[] } | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!venture || !record) return;
    let live = true;
    api<RowsBody>(`/ventures/${venture}/views/rows?filter=${encodeURIComponent(`record:eq:${record}`)}&per_page=500`)
      .then((b) => live && setState({ key, status: "saved", views: (b.result?.rows ?? []) as unknown as SavedView[] }))
      // No views route yet: the checked-in examples. Any other failure: no views, quietly.
      .catch((e) => live && setState({ key, ...(isMissing(e) ? { status: "example", views: EXAMPLES.filter((v) => v.record === record) } : { status: "saved", views: [] }) }));
    return () => {
      live = false;
    };
  }, [key, venture, record, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return state?.key === key ? { status: state.status, views: state.views, reload } : { status: "loading", views: [], reload };
}

/* ------------------------------------------------------------------------ rows */

const MAX_ROWS = 500;

/** The collection query a view stands for: filter=field:op:value, sort=a,-b and fields=a,b. */
function rowQuery(view: SavedView, sort: ViewSort[]) {
  const p = new URLSearchParams();
  for (const f of view.filters) p.append("filter", `${f.field}:${f.op}:${Array.isArray(f.value) ? f.value.join("|") : (f.value ?? "")}`);
  if (sort.length) p.set("sort", sort.map((s) => `${s.desc ? "-" : ""}${s.field}`).join(","));
  p.set("fields", view.fields.join(","));
  p.set("per_page", String(MAX_ROWS));
  return p.toString();
}

/** A saved view's rows from views/<id>/rows, or, when that route is missing or the view isn't saved, its collection query. */
function useViewRows(venture: string, route: string, view: SavedView, sort: ViewSort[], saved: boolean) {
  const [state, setState] = useState<{ key: string; rows?: Row[]; total?: number; error?: string } | null>(null);
  const query = rowQuery(view, sort);
  const key = `${venture}|${route}|${view.id}|${saved}|${query}`;
  useEffect(() => {
    let live = true;
    (async () => {
      try {
        if (saved) {
          try {
            const p = new URLSearchParams({ per_page: String(MAX_ROWS) });
            if (sort.length) p.set("sort", sort.map((s) => `${s.desc ? "-" : ""}${s.field}`).join(","));
            const b = await api<RowsBody>(`/ventures/${venture}/views/${view.id}/rows?${p}`);
            if (live) setState({ key, rows: b.result.rows, total: b.result.total });
            return;
          } catch (e) {
            if (!isMissing(e)) throw e;
          }
        }
        const b = await api<RowsBody>(`/ventures/${venture}/${route}/rows?${query}`);
        if (live) setState({ key, rows: b.result.rows, total: b.result.total });
      } catch (e) {
        if (live) setState({ key, error: (e as Error).message });
      }
    })();
    return () => {
      live = false;
    };
    // `key` holds every input, including the query built from `sort`.
  }, [key]);
  return state?.key === key ? state : null;
}

/* ------------------------------------------------------------------- rendering */

interface LayoutProps {
  view: SavedView;
  rows: Row[];
  fields: Column[];
  byKey: ReadonlyMap<string, Column>;
  sort: ViewSort[];
  setSort: React.Dispatch<React.SetStateAction<ViewSort[]>>;
}

/** The column a view's field names, if the record type has it. */
const pick = (byKey: ReadonlyMap<string, Column>, key: string | undefined) => (key ? byKey.get(key) : undefined);

const OP_WORDS: Record<FilterOp, string> = {
  eq: "is",
  ne: "is not",
  contains: "contains",
  in: "is one of",
  gt: "is more than",
  gte: "is at least",
  lt: "is less than",
  lte: "is at most",
  empty: "is empty",
  present: "is present",
};

const fallbackColumn = (key: string): Column => ({ key, title: key, type: "text", required: false, nullable: true });

/** Draws one view from its rows. The layout comes from the definition; nothing here is designed per view. */
export function ViewRenderer({ venture, route, view, columns, saved = false }: { venture: string; route: string; view: SavedView; columns: Column[]; saved?: boolean }) {
  const [sort, setSort] = useState<ViewSort[]>(view.sort);
  const page = useViewRows(venture, route, view, sort, saved);
  const byKey = useMemo(() => new Map(columns.map((c) => [c.key, c])), [columns]);
  const fields = view.fields.map((k) => byKey.get(k) ?? fallbackColumn(k));
  const Draw = LAYOUTS[view.layout] as React.FC<LayoutProps> | undefined;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500">
        <span className="rounded bg-neutral-100 px-1.5 py-0.5 font-medium text-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">{view.layout}</span>
        {view.filters.map((f, i) => (
          <span key={i} className="rounded border border-neutral-200 px-1.5 py-0.5 dark:border-neutral-800">
            {byKey.get(f.field)?.title ?? f.field} {OP_WORDS[f.op]}
            {f.op !== "empty" && f.op !== "present" && ` ${Array.isArray(f.value) ? f.value.join(", ") : String(f.value ?? "")}`}
          </span>
        ))}
        {sort.map((s) => (
          <span key={s.field} className="rounded border border-neutral-200 px-1.5 py-0.5 dark:border-neutral-800">
            Sorted by {byKey.get(s.field)?.title ?? s.field}
            {s.desc ? ", descending" : ""}
          </span>
        ))}
        <span className="ml-auto">{page?.rows ? (page.total && page.total > page.rows.length ? `${page.rows.length} of ${page.total} records` : `${page.rows.length} records`) : ""}</span>
      </div>
      <div className="mt-3 min-h-0 flex-1">
        {page?.error ? (
          <p className="text-sm text-red-700 dark:text-red-400">Couldn&apos;t load this view: {page.error}</p>
        ) : !Draw ? (
          <p className="text-sm text-red-700 dark:text-red-400">This view&apos;s layout, {String(view.layout)}, is not one the renderer draws.</p>
        ) : !page?.rows ? (
          <p className="text-sm text-neutral-500">Loading rows…</p>
        ) : (
          <Draw view={view} rows={page.rows} fields={fields} byKey={byKey} sort={sort} setSort={setSort} />
        )}
      </div>
    </div>
  );
}

function TableLayout({ rows, fields, sort, setSort }: LayoutProps) {
  const cycle = (key: string) => {
    const s = sort[0];
    setSort(s?.field === key ? (s.desc ? [] : [{ field: key, desc: true }]) : [{ field: key, desc: false }]);
  };
  return (
    <div className="overflow-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
      <table className="w-full text-left text-sm">
        <thead className="sticky top-0 bg-neutral-50 text-xs text-neutral-500 dark:bg-neutral-900">
          <tr>
            {fields.map((c) => (
              <th key={c.key} className="whitespace-nowrap border-b border-neutral-200 px-3 py-2 font-medium dark:border-neutral-800">
                <button onClick={() => cycle(c.key)} title={c.description} className="flex items-center gap-1 hover:text-neutral-900 dark:hover:text-neutral-100">
                  {c.title}
                  <span className="text-[10px] text-neutral-400">{sort[0]?.field === c.key ? (sort[0].desc ? "▼" : "▲") : ""}</span>
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-neutral-100 dark:border-neutral-900">
              {fields.map((c) => (
                <td key={c.key} className={cx("max-w-72 px-3 py-2 align-top", c.key === "id" && "font-mono text-[12px]")}>
                  <Cell col={c} value={r[c.key]} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="p-6 text-center text-sm text-neutral-500">No records match this view.</p>}
    </div>
  );
}

/** The field a card or bar is named by: the view's first text field other than id, else the id. */
const titleField = (fields: Column[]) => fields.find((c) => c.key !== "id" && c.type === "text")?.key ?? "id";

function Card({ row, fields, skip }: { row: Row; fields: Column[]; skip?: string }) {
  const name = titleField(fields);
  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-3 text-sm dark:border-neutral-800 dark:bg-neutral-950">
      <div className="font-medium">{String(row[name] ?? row.id)}</div>
      <dl className="mt-2 space-y-1.5">
        {fields
          .filter((c) => c.key !== name && c.key !== skip)
          .map((c) => (
            <div key={c.key} className="flex gap-2 text-xs">
              <dt className="w-16 shrink-0 text-neutral-500">{c.title}</dt>
              <dd className="min-w-0">
                <Cell col={c} value={row[c.key]} />
              </dd>
            </div>
          ))}
      </dl>
    </div>
  );
}

const NONE = "\u0000none";

function BoardLayout({ view, rows, fields, byKey }: LayoutProps) {
  const group = pick(byKey, view.group_by);
  if (!group) return <p className="text-sm text-neutral-500">This board needs group_by to name a select column of {view.record}.</p>;
  const key = (r: Row) => (r[group.key] === null || r[group.key] === undefined || r[group.key] === "" ? NONE : String(r[group.key]));
  const lanes = (group.options ?? []).map(String);
  for (const r of rows) if (!lanes.includes(key(r))) lanes.push(key(r));
  return (
    <div className="flex h-full gap-3 overflow-x-auto pb-2">
      {lanes.map((lane) => {
        const cards = rows.filter((r) => key(r) === lane);
        return (
          <section key={lane} className="flex w-72 shrink-0 flex-col rounded-xl bg-neutral-50 p-2 dark:bg-neutral-900/60">
            <h3 className="flex items-center gap-2 px-1 pb-2 text-xs font-medium">
              {lane === NONE ? `No ${group.title.toLowerCase()}` : <Cell col={group} value={lane} />}
              <span className="text-neutral-400">{cards.length}</span>
            </h3>
            <div className="flex flex-col gap-2">
              {cards.map((r) => (
                <Card key={r.id} row={r} fields={fields} skip={group.key} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function GalleryLayout({ rows, fields }: LayoutProps) {
  if (rows.length === 0) return <p className="text-sm text-neutral-500">No records match this view.</p>;
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
      {rows.map((r) => (
        <Card key={r.id} row={r} fields={fields} />
      ))}
    </div>
  );
}

/** A date or date-time value as a local calendar day, read from its first ten characters so no time zone shifts it. */
function dayOf(v: Json | undefined): Date | null {
  const m = typeof v === "string" ? /^(\d{4})-(\d{2})-(\d{2})/.exec(v) : null;
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
const DAY = 86_400_000;

function Undated({ count, field }: { count: number; field: Column | undefined }) {
  if (!count) return null;
  return (
    <p className="mt-2 text-xs text-neutral-500">
      {count} {count === 1 ? "record has" : "records have"} no {field?.title.toLowerCase() ?? "date"}, so {count === 1 ? "it isn't" : "they aren't"} shown.
    </p>
  );
}

function CalendarLayout({ view, rows, fields, byKey }: LayoutProps) {
  const field = pick(byKey, view.date_field);
  const dated = rows.map((r) => ({ r, d: dayOf(field && r[field.key]) })).filter((x): x is { r: Row; d: Date } => !!x.d);
  const latest = dated.reduce<Date | null>((m, x) => (!m || x.d > m ? x.d : m), null);
  const [month, setMonth] = useState(() => {
    const at = latest ?? new Date();
    return new Date(at.getFullYear(), at.getMonth(), 1);
  });
  if (!field) return <p className="text-sm text-neutral-500">This calendar needs date_field to name a date column of {view.record}.</p>;
  const first = new Date(month.getFullYear(), month.getMonth(), 1 - month.getDay());
  const last = new Date(month.getFullYear(), month.getMonth() + 1, 0);
  const days: Date[] = [];
  for (let d = first; d <= last || d.getDay() !== 0; d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)) days.push(d);
  const name = titleField(fields);
  const today = new Date();
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="rounded border border-neutral-200 px-2 py-1 text-xs dark:border-neutral-800">
          Previous month
        </button>
        <h3 className="min-w-36 text-center text-sm font-medium">{month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}</h3>
        <button onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="rounded border border-neutral-200 px-2 py-1 text-xs dark:border-neutral-800">
          Next month
        </button>
        <span className="ml-auto text-xs text-neutral-500">By {field.title.toLowerCase()}</span>
      </div>
      <div className="grid grid-cols-7 overflow-hidden rounded-xl border border-neutral-200 text-xs dark:border-neutral-800">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div key={d} className="border-b border-neutral-200 bg-neutral-50 px-2 py-1 text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900">
            {d}
          </div>
        ))}
        {days.map((d) => (
          <div key={d.getTime()} className={cx("min-h-24 border-b border-r border-neutral-100 p-1 dark:border-neutral-900", d.getMonth() !== month.getMonth() && "bg-neutral-50/60 text-neutral-400 dark:bg-neutral-900/40")}>
            <div className={cx("mb-1 w-fit rounded px-1", sameDay(d, today) && "bg-orange-500 text-white")}>{d.getDate()}</div>
            {dated
              .filter((x) => sameDay(x.d, d))
              .map(({ r }) => (
                <div key={r.id} title={String(r[name] ?? r.id)} className="mb-0.5 truncate rounded bg-sky-50 px-1 py-0.5 text-sky-800 dark:bg-sky-950 dark:text-sky-200">
                  {String(r[name] ?? r.id)}
                </div>
              ))}
          </div>
        ))}
      </div>
      <Undated count={rows.length - dated.length} field={field} />
    </div>
  );
}

function TimelineLayout({ view, rows, fields, byKey }: LayoutProps) {
  const start = pick(byKey, view.start_field);
  const end = pick(byKey, view.end_field);
  if (!start) return <p className="text-sm text-neutral-500">This timeline needs start_field to name a date column of {view.record}.</p>;
  const today = new Date();
  const today0 = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const bars = rows
    .map((r) => {
      const from = dayOf(r[start.key]);
      const to = end ? dayOf(r[end.key]) : null;
      return from ? { r, from, to: to && to >= from ? to : null } : null;
    })
    .filter((x): x is { r: Row; from: Date; to: Date | null } => !!x);
  if (bars.length === 0)
    return (
      <div>
        <p className="text-sm text-neutral-500">No records in this view have a {start.title.toLowerCase()}.</p>
        <Undated count={rows.length} field={start} />
      </div>
    );
  const lo = bars.reduce((m, b) => (b.from < m ? b.from : m), bars[0].from);
  const hi = bars.reduce((m, b) => {
    const t = b.to ?? today0;
    return t > m ? t : m;
  }, lo);
  const axisFrom = new Date(lo.getFullYear(), lo.getMonth(), 1);
  const axisTo = new Date(hi.getFullYear(), hi.getMonth() + 1, 1);
  const span = axisTo.getTime() - axisFrom.getTime();
  const at = (d: Date) => ((d.getTime() - axisFrom.getTime()) / span) * 100;
  const ticks: Date[] = [];
  for (let d = axisFrom; d < axisTo; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) ticks.push(d);
  const name = titleField(fields);
  const shown = fields.filter((c) => c.key !== name && c.key !== start.key && c.key !== end?.key);
  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-neutral-200 dark:border-neutral-800">
        <div className="min-w-[720px]">
          <div className="flex border-b border-neutral-200 bg-neutral-50 text-[11px] text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900">
            <div className="w-56 shrink-0 px-3 py-1.5">{fields.find((c) => c.key === name)?.title ?? "Record"}</div>
            <div className="relative flex-1">
              {ticks.map((t) => (
                <span key={t.getTime()} className="absolute top-1.5 border-l border-neutral-300 pl-1 dark:border-neutral-700" style={{ left: `${at(t)}%` }}>
                  {t.toLocaleDateString(undefined, { month: "short", year: ticks.length > 12 || t.getMonth() === 0 ? "2-digit" : undefined })}
                </span>
              ))}
            </div>
          </div>
          {bars.map(({ r, from, to }) => {
            const until = to ?? today0;
            return (
              <div key={r.id} className="flex items-center border-b border-neutral-100 text-sm last:border-0 dark:border-neutral-900">
                <div className="w-56 shrink-0 px-3 py-2">
                  <div className="truncate">{String(r[name] ?? r.id)}</div>
                  {shown.length > 0 && (
                    <div className="mt-0.5 flex flex-wrap gap-1 text-xs">
                      {shown.map((c) => (
                        <Cell key={c.key} col={c} value={r[c.key]} />
                      ))}
                    </div>
                  )}
                </div>
                <div className="relative h-8 flex-1">
                  {ticks.map((t) => (
                    <span key={t.getTime()} className="absolute inset-y-0 border-l border-neutral-100 dark:border-neutral-900" style={{ left: `${at(t)}%` }} />
                  ))}
                  <div
                    title={`${from.toLocaleDateString()} to ${to ? to.toLocaleDateString() : "today"}`}
                    className={cx("absolute top-2 h-4 rounded bg-orange-400/80", !to && "bg-gradient-to-r from-orange-400/80 to-orange-200/60")}
                    style={{ left: `${at(from)}%`, width: `max(6px, ${((until.getTime() - from.getTime() + DAY) / span) * 100}%)` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <p className="mt-2 text-xs text-neutral-500">
        Bars run from {start.title.toLowerCase()} to {end ? `${end.title.toLowerCase()}, or to today when it is empty` : "today"}.
      </p>
      <Undated count={rows.length - bars.length} field={start} />
    </div>
  );
}

const LAYOUTS: Record<Layout, React.FC<LayoutProps>> = {
  table: TableLayout,
  board: BoardLayout,
  calendar: CalendarLayout,
  timeline: TimelineLayout,
  gallery: GalleryLayout,
};

/* ------------------------------------------------------------- the Data pane */

type Ask =
  | { phase: "idle" }
  | { phase: "asking" }
  | { phase: "drafted"; view: SavedView; problems: Json[]; saving?: boolean; error?: string }
  | { phase: "held"; view: SavedView; note: string }
  | { phase: "no-model"; prompt: string }
  | { phase: "unavailable" }
  | { phase: "failed"; error: string };

const problemText = (p: Json): string =>
  typeof p === "string" ? p : p && typeof p === "object" && !Array.isArray(p) ? String(p.message ?? p.problem ?? JSON.stringify(p)) : JSON.stringify(p);

const LAYOUT_NAMES: Layout[] = ["table", "board", "calendar", "timeline", "gallery"];

/** The Data tab's main pane: the ask box, then a draft, the selected saved view, or the whole table. */
export function DataPane({ venture, collection, views, viewId, openView }: { venture: string; collection: Collection; views: SavedViews; viewId?: string; openView: React.Dispatch<string | undefined> }) {
  const loaded = useSchema(collection.record);
  const [ask, setAsk] = useState<Ask>({ phase: "idle" });
  const [request, setRequest] = useState("");
  const [layout, setLayout] = useState<Layout | "">("");
  const [copied, setCopied] = useState(false);
  const columns = loaded?.schema?.columns ?? [];
  const example = columns.find((c) => c.type === "select");
  const placeholder = `Ask for a view, for example: ${loaded?.schema?.title ?? collection.record} on a board by ${example?.title.toLowerCase() ?? "status"}`;

  async function draft() {
    setAsk({ phase: "asking" });
    setCopied(false);
    try {
      const b = await api<{ result: { view: SavedView | null; problems?: Json[]; prompt?: string } }>(`/ventures/${venture}/views/draft`, {
        method: "POST",
        body: { record: collection.record, request: request.trim(), ...(layout ? { layout } : {}) },
      });
      setAsk(b.result.view ? { phase: "drafted", view: b.result.view, problems: b.result.problems ?? [] } : { phase: "no-model", prompt: b.result.prompt ?? "" });
    } catch (e) {
      setAsk(isMissing(e) ? { phase: "unavailable" } : { phase: "failed", error: (e as Error).message });
    }
  }

  async function save(d: Extract<Ask, { phase: "drafted" }>) {
    setAsk({ ...d, saving: true, error: undefined });
    try {
      const b = await api<{ result?: { draft?: boolean; note?: string } }>(`/ventures/${venture}/views/${d.view.id}`, { method: "PUT", body: d.view });
      views.reload();
      if (b.result?.draft) setAsk({ phase: "held", view: d.view, note: b.result.note ?? "The router's gate holds it for review." });
      else {
        setAsk({ phase: "idle" });
        setRequest("");
        openView(d.view.id);
      }
    } catch (e) {
      setAsk({ ...d, saving: false, error: isMissing(e) ? "Saving views is not available yet on this API." : (e as Error).message });
    }
  }

  const selected = viewId ? views.views.find((v) => v.id === viewId) : undefined;
  const drafting = ask.phase === "drafted" || ask.phase === "held" ? ask : null;
  const close = () => setAsk({ phase: "idle" });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (request.trim() && ask.phase !== "asking") void draft();
        }}
        className="flex flex-wrap items-center gap-2 border-b border-neutral-200 px-6 py-3 dark:border-neutral-800"
      >
        <input
          value={request}
          onChange={(e) => setRequest(e.target.value)}
          placeholder={placeholder}
          aria-label="Ask for a view"
          className="min-w-64 flex-1 rounded-lg border border-neutral-200 bg-transparent px-3 py-1.5 text-sm dark:border-neutral-800"
        />
        <select value={layout} onChange={(e) => setLayout(e.target.value as Layout | "")} aria-label="Layout" className="rounded-lg border border-neutral-200 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-800">
          <option value="">Any layout</option>
          {LAYOUT_NAMES.map((l) => (
            <option key={l} value={l}>
              {l[0].toUpperCase() + l.slice(1)}
            </option>
          ))}
        </select>
        <button type="submit" disabled={!request.trim() || ask.phase === "asking"} className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900">
          {ask.phase === "asking" ? "Drafting…" : "Draft a view"}
        </button>
      </form>

      {ask.phase === "unavailable" && (
        <Notice onClose={close}>Drafting views is not available yet. This API has no views/draft route.</Notice>
      )}
      {ask.phase === "failed" && (
        <Notice onClose={close} tone="error">
          The draft failed: {ask.error}
        </Notice>
      )}
      {ask.phase === "no-model" && (
        <Notice onClose={close}>
          <p>No model is connected to this API, so it could not draft the view. You can run this prompt with any model and save what it returns.</p>
          {ask.prompt && (
            <>
              <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-white p-2 font-mono text-[11px] dark:bg-neutral-950">{ask.prompt}</pre>
              <button
                onClick={() => navigator.clipboard.writeText(ask.prompt).then(() => setCopied(true))}
                className="mt-2 rounded border border-neutral-300 px-2 py-1 text-xs hover:bg-white dark:border-neutral-700 dark:hover:bg-neutral-900"
              >
                {copied ? "Copied" : "Copy prompt"}
              </button>
            </>
          )}
        </Notice>
      )}

      {drafting ? (
        <div className="flex min-h-0 flex-1 flex-col p-6">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-950 dark:text-amber-300">{drafting.phase === "held" ? "Held for review" : "Draft"}</span>
            <h2 className="text-xl font-semibold">{drafting.view.title}</h2>
            <span className="font-mono text-xs text-neutral-500">views/{drafting.view.id}</span>
            <div className="ml-auto flex gap-2">
              {drafting.phase === "drafted" && (
                <button onClick={() => void save(drafting)} disabled={drafting.saving} className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm text-white disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900">
                  {drafting.saving ? "Saving…" : "Save view"}
                </button>
              )}
              <button onClick={close} className="rounded-lg border border-neutral-200 px-3 py-1.5 text-sm hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900">
                {drafting.phase === "held" ? "Close" : "Discard"}
              </button>
            </div>
          </div>
          {drafting.view.note && <p className="mt-1 text-xs text-neutral-500">{drafting.view.note}</p>}
          {drafting.phase === "held" && <p className="mt-2 text-sm text-amber-800 dark:text-amber-300">Saved as a draft for review: {drafting.note}</p>}
          {drafting.phase === "drafted" && drafting.error && <p className="mt-2 text-sm text-red-700 dark:text-red-400">{drafting.error}</p>}
          {drafting.phase === "drafted" &&
            (drafting.problems.length ? (
              <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/40">
                <p className="font-medium">The check found {drafting.problems.length === 1 ? "a problem" : `${drafting.problems.length} problems`} in this draft:</p>
                <ul className="mt-1 list-disc pl-5">
                  {drafting.problems.map((p, i) => (
                    <li key={i}>{problemText(p)}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">The check found no problems in this draft.</p>
            ))}
          <div className="mt-4 flex min-h-0 flex-1 flex-col">
            <ViewRenderer key={JSON.stringify(drafting.view)} venture={venture} route={collection.route} view={drafting.view} columns={columns} />
          </div>
        </div>
      ) : viewId ? (
        views.status === "loading" || !loaded ? (
          <p className="p-6 text-sm text-neutral-500">Loading the view…</p>
        ) : !selected ? (
          <div className="p-6 text-sm">
            <p className="text-neutral-600 dark:text-neutral-400">
              There is no saved view {viewId} for {collection.record}.
            </p>
            <button onClick={() => openView(undefined)} className="mt-3 rounded-lg border border-neutral-200 px-3 py-1.5 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900">
              Show all records
            </button>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col p-6">
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="text-xl font-semibold">{selected.title}</h2>
              <span className="font-mono text-xs text-neutral-500">{views.status === "example" ? "example view" : `views/${selected.id}`}</span>
              <span className="text-xs text-neutral-500">
                {selected.scope === "function" ? "Shared with the function" : `Personal to ${selected.owner}`}
                {selected.drafted_by && `, drafted by ${selected.drafted_by.kind === "agent" ? `an agent${selected.drafted_by.role ? ` (${selected.drafted_by.role})` : ""}` : "a person"}`}
              </span>
            </div>
            {selected.note && <p className="mt-1 text-xs text-neutral-500">{selected.note}</p>}
            {views.status === "example" && (
              <p className="mt-2 text-xs text-amber-700 dark:text-amber-400">This is an example view from a file in the site, shown because this API has no views route yet. The rows are real.</p>
            )}
            <div className="mt-4 flex min-h-0 flex-1 flex-col">
              <ViewRenderer key={selected.id} venture={venture} route={collection.route} view={selected} columns={columns} saved={views.status === "saved"} />
            </div>
          </div>
        )
      ) : (
        <DataTable venture={venture} collection={collection} />
      )}
    </div>
  );
}

function Notice({ tone, onClose, children }: { tone?: "error"; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className={cx("mx-6 mt-3 flex gap-3 rounded-lg border p-3 text-sm", tone === "error" ? "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300" : "border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-900")}>
      <div className="min-w-0 flex-1">{children}</div>
      <button onClick={onClose} className="h-fit text-xs text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200">
        Close
      </button>
    </div>
  );
}
