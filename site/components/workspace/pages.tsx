"use client";

// Pages of the workspace prototype that sit at a URL of their own: overviews, worker profiles,
// teams, budget, insights and settings. The shell in workspace.tsx decides which one shows.

import { useState } from "react";
import {
  ALLOCATION_FACTORS,
  AVG_TOKENS_PER_STORY,
  BUDGET,
  EPIC_ALLOCATION,
  FUNCTION_ALLOCATION,
  allocationOf,
  coveringExecutive,
  epicTitle,
  fmt,
  forecastEpic,
  forecastIteration,
  type BudgetRules,
} from "./budget";
import {
  PEOPLE,
  type Person,
  EPICS,
  FEATURES,
  FUNCTIONS as FUNCTIONS_LIST,
  ITERATION,
  PORTFOLIO_STATES,
  TEAMS,
  TOOLS,
  WORKERS,
  executives,
  fnName,
  responsibilitiesOf,
  teamsOf,
  worker,
  workersIn,
  type Epic,
  type FileItem,
  type FunctionId,
  type Story,
  type Team,
  type Worker,
} from "./data";
import { Avatar, cx } from "./ui";
import type { Action, OfficeTab, Task } from "./workspace";

type Act = (a: Action) => void;
const FUNCTIONS_BY_ID = Object.fromEntries(FUNCTIONS_LIST.map((f) => [f.id, f])) as Record<FunctionId, (typeof FUNCTIONS_LIST)[number]>;
type LogLine = { id: string; who: "worker" | "you"; text: string; at: string };

function Card({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
      <div className="mb-3 flex items-center gap-2">
        <h3 className="text-sm font-medium">{title}</h3>
        <div className="ml-auto">{action}</div>
      </div>
      {children}
    </section>
  );
}

function Meter({ used, total, warnAt = 0.8 }: { used: number; total: number; warnAt?: number }) {
  const share = total > 0 ? used / total : 1;
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100 dark:bg-neutral-800">
      <div className={cx("h-full", share >= 1 ? "bg-red-500" : share >= warnAt ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${Math.min(100, share * 100)}%` }} />
    </div>
  );
}

function LinkButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="text-xs font-medium text-orange-600 hover:underline dark:text-orange-400">
      {children}
    </button>
  );
}

function Page({ title, kicker, lede, children }: { title: string; kicker?: string; lede?: string; children: React.ReactNode }) {
  return (
    <div className="p-8">
      {kicker && <div className="text-xs text-neutral-500">{kicker}</div>}
      <h2 className="mt-1 text-2xl font-semibold">{title}</h2>
      {lede && <p className="mt-1 max-w-2xl text-sm text-neutral-500">{lede}</p>}
      <div className="mt-6">{children}</div>
    </div>
  );
}

/* ---------------------------------------------------------------- overviews */

const FN_DOT: Record<string, string> = {
  strategy: "bg-violet-500",
  products: "bg-sky-500",
  "marketing-and-sales": "bg-orange-500",
  "supply-chain": "bg-lime-500",
  "service-delivery": "bg-teal-500",
  "customer-service": "bg-cyan-500",
  "human-capital": "bg-rose-500",
  it: "bg-indigo-500",
  finance: "bg-amber-500",
  assets: "bg-stone-500",
  "risk-and-compliance": "bg-neutral-500",
  "external-relationships": "bg-pink-500",
  capabilities: "bg-fuchsia-500",
};

function fnStats(fn: FunctionId, stories: Story[], files: FileItem[], spent: Record<string, number>) {
  const ws = workersIn(fn);
  const ids = new Set(ws.map((w) => w.id));
  const open = stories.filter((s) => ids.has(s.assigneeId) && s.status !== "Done").length;
  const used = ws.filter((w) => w.kind === "worker").reduce((n, w) => n + (spent[w.id] ?? 0), 0);
  const fnFiles = files.filter((f) => f.fn === fn);
  const lead = ws.find((w) => w.kind === "executive");
  return { ws, open, used, files: fnFiles, lead, updated: fnFiles.at(-1)?.updated ?? "Not yet" };
}

/** The business's front page, like a GitHub organization's overview: pinned functions, activity, people. */
export function OrgOverview({
  business,
  turnedOn,
  epics,
  stories,
  files,
  approvals,
  spent,
  cap,
  act,
  go,
  fnPath,
  peoplePath,
  workersPath,
}: {
  business: string;
  turnedOn: FunctionId[];
  epics: Epic[];
  stories: Story[];
  files: FileItem[];
  approvals: number;
  spent: Record<string, number>;
  cap: number;
  act: Act;
  go: (path: string) => void;
  fnPath: (fn: FunctionId) => string;
  peoplePath: string;
  workersPath: string;
}) {
  const used = Object.values(spent).reduce((a, b) => a + b, 0);
  const done = stories.filter((s) => s.status === "Done").length;
  const recent = [...files].reverse().slice(0, 6);
  return (
    <div className="p-8">
      <div className="flex items-center gap-4">
        <span className="grid size-16 place-items-center rounded-xl bg-neutral-900 text-2xl font-semibold text-white dark:bg-white dark:text-neutral-900">{business[0]}</span>
        <div>
          <h2 className="text-2xl font-semibold">{business}</h2>
          <p className="text-sm text-neutral-500">
            {turnedOn.length} functions · {PEOPLE.length} people · {WORKERS.length} digital workers · {epics.filter((e) => e.state !== "Done").length} open epics
          </p>
        </div>
      </div>

      <div className="mt-8 grid max-w-6xl gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div>
            <div className="mb-2 flex items-center">
              <h3 className="text-sm font-medium">Functions</h3>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {turnedOn.map((fn) => {
                const f = FUNCTIONS_BY_ID[fn];
                const st = fnStats(fn, stories, files, spent);
                return (
                  <button key={fn} onClick={() => go(fnPath(fn))} className="rounded-xl border border-neutral-200 p-4 text-left hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900">
                    <div className="font-medium text-orange-600 dark:text-orange-400">{f.name}</div>
                    <p className="mt-1 line-clamp-2 text-xs text-neutral-500">{f.description}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-neutral-500">
                      <span className="flex items-center gap-1">
                        <span className={cx("size-2 rounded-full", FN_DOT[fn])} />
                        {f.apqc.split(" ")[0]}
                      </span>
                      <span>{st.ws.length} digital workers</span>
                      <span>{st.open} open stories</span>
                      <span>{fmt(st.used)} tokens</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <h3 className="mb-2 text-sm font-medium">Recent activity</h3>
            <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 dark:divide-neutral-900 dark:border-neutral-800">
              {recent.map((f) => (
                <li key={f.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <Avatar w={worker(f.ownerId)} size="xs" />
                  <span>
                    <button onClick={() => act({ type: "openProfile", workerId: f.ownerId })} className="font-medium hover:underline">
                      {worker(f.ownerId).name}
                    </button>{" "}
                    updated{" "}
                    <button onClick={() => act({ type: "openFile", id: f.id })} className="font-mono text-[13px] hover:underline">
                      {f.name}
                    </button>{" "}
                    in {fnName(f.fn)}
                  </span>
                  <span className="ml-auto text-xs text-neutral-400">{f.updated}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="space-y-4">
          <Card title="Approvals" action={<LinkButton onClick={() => act({ type: "openApprovals" })}>Open</LinkButton>}>
            <div className="text-3xl font-semibold">{approvals}</div>
            <div className="text-sm text-neutral-500">waiting for you</div>
          </Card>
          <Card title={`Token budget, ${BUDGET.month}`} action={<LinkButton onClick={() => act({ type: "openBudget" })}>Open</LinkButton>}>
            <Meter used={used} total={cap} />
            <div className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              {fmt(used)} of {fmt(cap)}
            </div>
          </Card>
          <Card title={`Iteration ${ITERATION.number} of ${ITERATION.of}`} action={<LinkButton onClick={() => act({ type: "openIteration" })}>Open</LinkButton>}>
            <Meter used={done} total={stories.length} warnAt={2} />
            <div className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
              {done} of {stories.length} stories · {ITERATION.daysLeft} days left
            </div>
          </Card>
          <Card title="People" action={<LinkButton onClick={() => go(peoplePath)}>View all</LinkButton>}>
            <ul className="space-y-1 text-sm">
              {PEOPLE.map((p) => (
                <li key={p.id} className="flex items-center gap-2">
                  <PersonAvatar p={p} />
                  {p.name}
                  <span className="ml-auto text-xs text-neutral-500">{p.access}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Digital workers" action={<LinkButton onClick={() => go(workersPath)}>View all</LinkButton>}>
            <div className="flex flex-wrap gap-1.5">
              {WORKERS.map((w) => (
                <button key={w.id} onClick={() => act({ type: "openProfile", workerId: w.id })} title={w.name}>
                  <Avatar w={w} size="md" />
                </button>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

/** Every function, like an organization's repository list. Turned-off functions can be turned on here. */
export function FunctionList({
  turnedOn,
  toggle,
  stories,
  files,
  spent,
  fnPath,
  go,
}: {
  turnedOn: FunctionId[];
  toggle: (fn: FunctionId) => void;
  go: (path: string) => void;
  stories: Story[];
  files: FileItem[];
  spent: Record<string, number>;
  fnPath: (fn: FunctionId) => string;
}) {
  const [q, setQ] = useState("");
  const [show, setShow] = useState<"all" | "on" | "off">("all");
  const rows = FUNCTIONS_LIST.filter((f) => (show === "all" ? true : show === "on" ? turnedOn.includes(f.id) : !turnedOn.includes(f.id))).filter(
    (f) => !q.trim() || `${f.name} ${f.description} ${f.apqc}`.toLowerCase().includes(q.trim().toLowerCase()),
  );
  return (
    <div className="p-8">
      <div className="flex max-w-5xl items-center gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a function" className="flex-1 rounded-lg border border-neutral-200 bg-transparent px-3 py-1.5 text-sm dark:border-neutral-800" />
        <select value={show} onChange={(e) => setShow(e.target.value as typeof show)} className="rounded-lg border border-neutral-200 bg-transparent px-2 py-1.5 text-sm dark:border-neutral-800">
          <option value="all">All</option>
          <option value="on">Turned on</option>
          <option value="off">Not turned on</option>
        </select>
      </div>
      <ul className="mt-4 max-w-5xl divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
        {rows.map((f) => {
          const on = turnedOn.includes(f.id);
          const st = fnStats(f.id, stories, files, spent);
          return (
            <li key={f.id} className="flex items-start gap-4 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <button onClick={() => go(fnPath(f.id))} className="text-lg font-semibold text-orange-600 hover:underline dark:text-orange-400">
                    {f.name}
                  </button>
                  {!on && <span className="rounded-full border border-neutral-300 px-2 text-[11px] text-neutral-500 dark:border-neutral-700">Not turned on</span>}
                </div>
                <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">{f.description}</p>
                <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-neutral-500">
                  <span className="flex items-center gap-1">
                    <span className={cx("size-2.5 rounded-full", FN_DOT[f.id])} />
                    {f.apqc}
                  </span>
                  {st.lead && <span>Led by {st.lead.name}</span>}
                  <span>{st.ws.length} digital workers</span>
                  {on && <span>{st.open} open stories</span>}
                  {on && <span>Updated {st.updated}</span>}
                </div>
              </div>
              <button onClick={() => toggle(f.id)} className="shrink-0 rounded-lg border border-neutral-200 px-3 py-1 text-sm hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900">
                {on ? "Turn off" : "Turn on"}
              </button>
            </li>
          );
        })}
      </ul>
      {rows.length === 0 && <p className="mt-4 text-sm text-neutral-500">No function matches.</p>}
    </div>
  );
}

/** A function's front page, like a repository's Code tab: its files on the left, a README, and an About panel. */
export function RepoOverview({
  fn,
  business,
  stories,
  files,
  tasks,
  spent,
  act,
  go,
  base,
  turnedOn,
  turnOn,
}: {
  fn: FunctionId;
  business: string;
  stories: Story[];
  files: FileItem[];
  tasks: Task[];
  spent: Record<string, number>;
  act: Act;
  go: (path: string) => void;
  base: string;
  turnedOn: boolean;
  turnOn: () => void;
}) {
  const f = FUNCTIONS_BY_ID[fn];
  const st = fnStats(fn, stories, files, spent);
  const ids = new Set(st.ws.map((w) => w.id));
  const waiting = tasks.filter((t) => ids.has(t.workerId) && t.status === "Ready for review").length;
  const done = stories.filter((s) => s.status === "Done").length;
  const alloc = FUNCTION_ALLOCATION[fn] ?? 0;
  const tools = TOOLS.filter((t) => t.fn === fn);
  const teams = TEAMS.filter((t) => t.memberIds.some((id) => ids.has(id)));
  const r = st.ws.flatMap((w) => responsibilitiesOf(w.id).raci.filter((x) => x.part === "R").map((x) => x.process));
  return (
    <div className="p-8">
      {!turnedOn && (
        <div className="mb-6 flex max-w-6xl items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          {business} hasn&apos;t turned on {f.name} yet. Its workers are ready when you are.
          <button onClick={turnOn} className="ml-auto rounded bg-amber-600 px-3 py-1 text-xs font-medium text-white">
            Turn on {f.name}
          </button>
        </div>
      )}
      <div className="grid max-w-6xl gap-6 lg:grid-cols-4">
        <div className="space-y-4 lg:col-span-3">
          <div className="overflow-hidden rounded-xl border border-neutral-200 dark:border-neutral-800">
            <div className="flex items-center gap-3 border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 text-sm dark:border-neutral-800 dark:bg-neutral-900">
              {st.files.at(-1) ? (
                <>
                  <Avatar w={worker(st.files.at(-1)!.ownerId)} size="xs" />
                  <span className="font-medium">{worker(st.files.at(-1)!.ownerId).name}</span>
                  <span className="truncate text-neutral-500">updated {st.files.at(-1)!.name}</span>
                  <span className="ml-auto shrink-0 text-xs text-neutral-500">
                    {st.files.length} files · {st.updated}
                  </span>
                </>
              ) : (
                <span className="text-neutral-500">No files yet.</span>
              )}
            </div>
            <ul className="divide-y divide-neutral-100 dark:divide-neutral-900">
              {st.files.map((file) => (
                <li key={file.id} className="flex items-center gap-3 px-4 py-2 text-sm">
                  <span className="text-neutral-400" aria-hidden>
                    ▤
                  </span>
                  <button onClick={() => act({ type: "openFile", id: file.id })} className="font-mono text-[13px] hover:underline">
                    {file.name}
                  </button>
                  <span className="truncate text-xs text-neutral-500">
                    {file.phase} · by {worker(file.ownerId).name}
                  </span>
                  <span className="ml-auto shrink-0 text-xs text-neutral-400">{file.updated}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-neutral-200 dark:border-neutral-800">
            <div className="border-b border-neutral-200 px-4 py-2.5 text-sm font-medium dark:border-neutral-800">README</div>
            <div className="space-y-4 p-6 text-sm">
              <h3 className="text-xl font-semibold">{f.name}</h3>
              <p className="text-neutral-600 dark:text-neutral-400">{f.description}</p>
              <div>
                <div className="font-medium">What this function is responsible for</div>
                <ul className="mt-1 list-disc pl-5 text-neutral-600 dark:text-neutral-400">
                  {[...new Set(r)].map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                  {r.length === 0 && <li>Processes are mapped once its roles are set up.</li>}
                </ul>
              </div>
              <div>
                <div className="font-medium">Who works here</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {st.ws.map((w) => (
                    <button key={w.id} onClick={() => act({ type: "openProfile", workerId: w.id })} className="flex items-center gap-1.5 rounded-full border border-neutral-200 px-2 py-0.5 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900">
                      <Avatar w={w} size="xs" /> {w.name}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="font-medium">How to get something done</div>
                <p className="mt-1 text-neutral-600 dark:text-neutral-400">
                  Go straight to the worker who makes it. Search with ⌘K, or open{" "}
                  <button onClick={() => go(`${base}/workers`)} className="text-orange-600 hover:underline dark:text-orange-400">
                    Workers
                  </button>{" "}
                  and enter their office.
                </p>
              </div>
            </div>
          </div>
        </div>

        <aside className="space-y-5 text-sm">
          <div>
            <div className="font-medium">About</div>
            <p className="mt-1 text-neutral-600 dark:text-neutral-400">{f.description}</p>
            <div className="mt-2 flex items-center gap-1.5 text-xs text-neutral-500">
              <span className={cx("size-2.5 rounded-full", FN_DOT[fn])} />
              {f.apqc}
            </div>
          </div>
          <div>
            <div className="font-medium">Executive</div>
            {st.lead ? (
              <button onClick={() => act({ type: "openProfile", workerId: st.lead!.id })} className="mt-1 flex items-center gap-2 hover:underline">
                <Avatar w={st.lead} size="xs" /> {st.lead.name}
              </button>
            ) : (
              <p className="mt-1 text-neutral-500">None. You manage these workers directly.</p>
            )}
          </div>
          <div>
            <div className="font-medium">This iteration</div>
            <div className="mt-1">
              <Meter used={done} total={stories.length || 1} warnAt={2} />
            </div>
            <button onClick={() => go(`${base}/work/iteration`)} className="mt-1 text-xs text-neutral-500 hover:underline">
              {done} of {stories.length} stories done
            </button>
          </div>
          <div>
            <div className="font-medium">Token budget</div>
            <div className="mt-1">
              <Meter used={st.used} total={(alloc + EPIC_SHARE(fn)) || 1} />
            </div>
            <button onClick={() => go(`${base}/settings/budget`)} className="mt-1 text-xs text-neutral-500 hover:underline">
              {fmt(st.used)} of {fmt(alloc + EPIC_SHARE(fn))}
            </button>
          </div>
          <div>
            <div className="font-medium">Approvals</div>
            <button onClick={() => go(`${base}/work/approvals`)} className="mt-1 text-xs text-neutral-500 hover:underline">
              {waiting} waiting for review
            </button>
          </div>
          {teams.length > 0 && (
            <div>
              <div className="font-medium">Teams</div>
              <ul className="mt-1 space-y-0.5 text-xs text-neutral-500">
                {teams.map((t) => (
                  <li key={t.id}>{t.name}</li>
                ))}
              </ul>
            </div>
          )}
          {tools.length > 0 && (
            <div>
              <div className="font-medium">Tools</div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {tools.map((t) => (
                  <button key={t.id} onClick={() => act({ type: "openTool", id: t.id })} className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700">
                    {t.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

/** Tokens the epics give to a function's workers, by their share of stories. */
function EPIC_SHARE(fn: FunctionId): number {
  return workersIn(fn)
    .filter((w) => w.kind === "worker")
    .reduce((n, w) => n + allocationOf(w).fromEpics, 0);
}

/* ------------------------------------------------------------------ workers */

export function WorkerGrid({ workers, spent, extra, stories, open, title = "Workers" }: { workers: Worker[]; spent: Record<string, number>; extra: Record<string, number>; stories: Story[]; open: (id: string) => void; title?: string }) {
  return (
    <Page title={title} lede="Pick a worker to see its profile. Its office is one level deeper.">
      <div className="grid max-w-5xl gap-3 md:grid-cols-2 lg:grid-cols-3">
        {workers.map((w) => {
          const total = allocationOf(w, stories).total + (extra[w.id] ?? 0);
          return (
            <button key={w.id} onClick={() => open(w.id)} className="rounded-xl border border-neutral-200 p-4 text-left hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900">
              <div className="flex items-center gap-2">
                <Avatar w={w} />
                <div>
                  <div className="font-medium">{w.name}</div>
                  <div className="text-xs text-neutral-500">{w.kind === "executive" ? `Executive · ${w.functions.map(fnName).join(", ")}` : fnName(w.functions[0])}</div>
                </div>
              </div>
              <p className="mt-2 line-clamp-2 text-xs text-neutral-500">{w.blurb}</p>
              <div className="mt-3">
                <Meter used={spent[w.id] ?? 0} total={total} />
                <div className="mt-1 text-[11px] text-neutral-500">
                  {fmt(spent[w.id] ?? 0)} of {fmt(total)} tokens
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </Page>
  );
}

/** A worker's profile, laid out like a GitHub profile: who it is, what's next, what it made, its budget. */
export function WorkerProfile({
  w,
  stories,
  files,
  spent,
  extra,
  reserveLeft,
  log,
  enterOffice,
  act,
}: {
  w: Worker;
  stories: Story[];
  files: FileItem[];
  spent: number;
  extra: number;
  reserveLeft: Record<string, number>;
  log: LogLine[];
  enterOffice: (tab?: OfficeTab) => void;
  act: Act;
}) {
  const r = responsibilitiesOf(w.id);
  const teams = teamsOf(w.id);
  const mine = stories.filter((s) => s.assigneeId === w.id);
  const coming = mine.filter((s) => s.status !== "Done");
  const made = files.filter((f) => f.ownerId === w.id);
  const alloc = allocationOf(w, stories);
  const total = alloc.total + extra;
  const exec = coveringExecutive(w);
  // A fixed pattern stands in for real activity until there is a history to read.
  const activity = Array.from({ length: 28 }, (_, i) => ((w.id.length * 7 + i * 13) % 5) - (i % 6 === 0 ? 2 : 0));

  return (
    <div className="p-8">
      <div className="flex items-start gap-4">
        <Avatar w={w} size="lg" />
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold">{w.name}</h2>
          <div className="text-sm text-neutral-500">
            {w.kind === "executive" ? `Executive over ${w.functions.map(fnName).join(" and ")}` : fnName(w.functions[0])} · filled by a digital worker
          </div>
          <p className="mt-2 max-w-xl text-sm">{w.blurb}</p>
        </div>
        <button onClick={() => enterOffice()} className="ml-auto shrink-0 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-neutral-900">
          Enter office
        </button>
      </div>

      <div className="mt-8 grid max-w-6xl gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title="Coming up" action={<LinkButton onClick={() => enterOffice("work")}>Open work</LinkButton>}>
            <ul className="space-y-1.5 text-sm">
              {coming.map((s) => {
                const ft = FEATURES.find((f) => f.id === s.featureId)!;
                return (
                  <li key={s.id} className="flex items-center gap-2">
                    <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] dark:bg-neutral-800">{s.status}</span>
                    {s.title}
                    <span className="ml-auto text-xs text-neutral-400">{epicTitle(ft.epicId)}</span>
                  </li>
                );
              })}
              {r.recurring.map((d) => (
                <li key={d.duty} className="flex items-center gap-2">
                  <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[11px] text-sky-700 dark:bg-sky-950 dark:text-sky-300">{d.cadence}</span>
                  {d.duty}
                  <span className="ml-auto text-xs text-neutral-400">Next {d.next}</span>
                </li>
              ))}
              {coming.length === 0 && r.recurring.length === 0 && <li className="text-neutral-500">Nothing scheduled.</li>}
            </ul>
          </Card>
          <Card title="What it has made" action={<LinkButton onClick={() => enterOffice("desk")}>Open desk</LinkButton>}>
            <div className="mb-3 flex gap-1" aria-label="Activity over the last four weeks">
              {activity.map((n, i) => (
                <span
                  key={i}
                  className={cx(
                    "size-3 rounded-sm",
                    n <= 0 ? "bg-neutral-100 dark:bg-neutral-800" : n === 1 ? "bg-emerald-200 dark:bg-emerald-900" : n === 2 ? "bg-emerald-400 dark:bg-emerald-700" : "bg-emerald-600 dark:bg-emerald-500",
                  )}
                />
              ))}
            </div>
            <ul className="space-y-1 text-sm">
              {made.map((f) => (
                <li key={f.id} className="flex items-center gap-2">
                  <button onClick={() => act({ type: "openFile", id: f.id })} className="font-mono text-[13px] hover:underline">
                    {f.name}
                  </button>
                  <span className="text-xs text-neutral-400">
                    {f.phase} · {f.updated}
                  </span>
                </li>
              ))}
              {made.length === 0 && <li className="text-neutral-500">Nothing yet.</li>}
            </ul>
            {log.length > 0 && (
              <ul className="mt-3 space-y-1 border-t border-neutral-100 pt-3 text-xs text-neutral-500 dark:border-neutral-900">
                {log.slice(0, 4).map((l) => (
                  <li key={l.id}>
                    {l.at} · {l.who === "you" ? "You" : w.name}: {l.text}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Token budget">
            <Meter used={spent} total={total} />
            <div className="mt-2 text-sm">
              {fmt(spent)} of {fmt(total)} used
            </div>
            <ul className="mt-2 space-y-0.5 text-xs text-neutral-500">
              <li>From {w.kind === "executive" ? "the executive line" : fnName(w.functions[0])}: {fmt(alloc.fromFunction)}</li>
              {alloc.fromEpics > 0 && <li>From epics: {fmt(alloc.fromEpics)}</li>}
              {extra > 0 && <li>Top-ups this month: {fmt(extra)}</li>}
              {exec && exec.id !== w.id && (
                <li>
                  Contingency: the {exec.name} has {fmt(reserveLeft[exec.id] ?? 0)} left
                </li>
              )}
            </ul>
          </Card>
          <Card title="Responsibilities" action={<LinkButton onClick={() => enterOffice("role")}>Full role</LinkButton>}>
            <ul className="space-y-1 text-sm">
              {r.raci.map((x) => (
                <li key={x.process} className="flex items-center gap-2">
                  <span className="w-5 shrink-0 rounded bg-neutral-100 text-center text-[11px] dark:bg-neutral-800">{x.part}</span>
                  {x.process}
                </li>
              ))}
              {r.raci.length === 0 && <li className="text-neutral-500">No processes mapped yet.</li>}
            </ul>
          </Card>
          <Card title="Teams">
            <ul className="space-y-2 text-sm">
              {teams.map((t) => (
                <li key={t.id}>
                  <div>{t.name}</div>
                  <div className="mt-1 flex -space-x-1">
                    {t.memberIds.map((id) => (
                      <button key={id} onClick={() => act({ type: "openProfile", workerId: id })} title={worker(id).name}>
                        <Avatar w={worker(id)} size="sm" />
                      </button>
                    ))}
                  </div>
                </li>
              ))}
              {teams.length === 0 && <li className="text-neutral-500">Not on a team yet.</li>}
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------- teams */

export function TeamPage({ team, stories, act }: { team: Team; stories: Story[]; act: Act }) {
  const features = FEATURES.filter((f) => f.teamId === team.id);
  const lead = worker(team.leadId);
  return (
    <Page title={team.name} kicker={team.kind === "standing" ? "Standing team" : "Cross-functional team"}>
      <div className="grid max-w-5xl gap-4 md:grid-cols-2">
        <Card title="People">
          <div className="mb-2 text-xs text-neutral-500">
            Led by{" "}
            <button onClick={() => act({ type: "openProfile", workerId: lead.id })} className="font-medium hover:underline">
              {lead.name}
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {team.memberIds.map((id) => (
              <button key={id} onClick={() => act({ type: "openProfile", workerId: id })} className="flex items-center gap-1.5 rounded-full border border-neutral-200 px-2 py-0.5 text-sm hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900">
                <Avatar w={worker(id)} size="xs" /> {worker(id).name}
              </button>
            ))}
          </div>
        </Card>
        <Card title="Features this planning interval">
          {features.length === 0 && <p className="text-sm text-neutral-500">None assigned.</p>}
          {features.map((f) => {
            const sts = stories.filter((s) => s.featureId === f.id);
            const done = sts.filter((s) => s.status === "Done").length;
            return (
              <div key={f.id} className="mb-2">
                <div className="flex text-sm">
                  {f.title}
                  <span className="ml-auto text-xs text-neutral-400">
                    {done} of {sts.length}
                  </span>
                </div>
                <Meter used={done} total={sts.length || 1} warnAt={2} />
              </div>
            );
          })}
        </Card>
      </div>
    </Page>
  );
}

/* ------------------------------------------------------------------- budget */

/** The business budget: the cap, the allocator's split and why, contingency, forecasts and the rules. */
export function BudgetPage({
  spent,
  extra,
  reserveLeft,
  stories,
  act,
  go,
  settingsPath,
  rules,
  setRules,
  rulesOnly,
}: {
  spent: Record<string, number>;
  extra: Record<string, number>;
  reserveLeft: Record<string, number>;
  stories: Story[];
  act: Act;
  go: (path: string) => void;
  settingsPath: string;
  rules: BudgetRules;
  setRules: (r: BudgetRules) => void;
  rulesOnly?: boolean;
}) {
  const used = Object.values(spent).reduce((a, b) => a + b, 0);
  const fc = forecastIteration(stories, spent, extra);
  const rulesCard = <RulesEditor rules={rules} setRules={setRules} />;
  if (rulesOnly) {
    return (
      <Page title="Budget rules" lede="The cap and the contingency rules. The rule for a worker that runs short is code, so asking costs no tokens.">
        <div className="max-w-3xl">{rulesCard}</div>
      </Page>
    );
  }
  return (
    <Page title={`Token budget, ${BUDGET.month}`} lede="Allocated by the Budget allocator in Finance and approved by the CFO. It follows the FinOps practice of allocating, showing who spent what, and alerting at 80% and 100%.">
      <div className="grid max-w-6xl gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title="This month">
            <Meter used={used} total={rules.cap} />
            <div className="mt-2 text-sm">
              {fmt(used)} of {fmt(rules.cap)} used · alerts at {BUDGET.alerts.map((a) => `${a * 100}%`).join(" and ")}
            </div>
          </Card>
          <Card
            title="Allocation by function"
            action={
              <LinkButton onClick={() => act({ type: "openWorker", workerId: "budget-allocator" })}>Ask Budget allocator to re-run</LinkButton>
            }
          >
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-neutral-500">
                <tr className="border-b border-neutral-200 dark:border-neutral-800">
                  <th className="py-1.5 font-normal">Function</th>
                  <th className="py-1.5 font-normal">Phase weight</th>
                  <th className="py-1.5 font-normal">Top epic WSJF</th>
                  <th className="py-1.5 font-normal">Used last month</th>
                  <th className="py-1.5 text-right font-normal">Allocated</th>
                </tr>
              </thead>
              <tbody>
                {ALLOCATION_FACTORS.map((f) => (
                  <tr key={f.fn} className="border-b border-neutral-100 dark:border-neutral-900">
                    <td className="py-1.5">{fnName(f.fn)}</td>
                    <td className="py-1.5">{f.phaseWeight.toFixed(2)}</td>
                    <td className="py-1.5">{f.wsjf.toFixed(1)}</td>
                    <td className="py-1.5">{fmt(f.lastMonth)}</td>
                    <td className="py-1.5 text-right">{fmt(FUNCTION_ALLOCATION[f.fn] ?? 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-neutral-500">Phase weights and WSJF scores are example values in this prototype.</p>
          </Card>
          <Card title="Allocation by epic">
            {Object.entries(EPIC_ALLOCATION).map(([id, tokens]) => {
              const f = forecastEpic(id, stories);
              return (
                <div key={id} className="flex items-center gap-2 text-sm">
                  {epicTitle(id)}
                  <span className="ml-auto text-xs text-neutral-500">
                    allocated {fmt(tokens)}
                    {f ? ` · forecast ${fmt(f.needed)} for ${f.stories} stories at ${fmt(AVG_TOKENS_PER_STORY)} each` : ""}
                  </span>
                </div>
              );
            })}
            {EPICS.filter((e) => !(e.id in EPIC_ALLOCATION) && e.state !== "Done").map((e) => (
              <div key={e.id} className="flex items-center gap-2 text-sm text-neutral-500">
                {e.title}
                <span className="ml-auto text-xs">{e.state}. Allocated once it reaches the portfolio backlog.</span>
              </div>
            ))}
          </Card>
          <Card title={`Forecast for iteration ${ITERATION.number}`}>
            <p className={cx("text-sm", fc.needed > fc.available ? "text-amber-700 dark:text-amber-400" : "")}>
              {fc.open} open stories need about {fmt(fc.needed)} tokens. The workers on them have {fmt(fc.available)} left.{" "}
              {fc.needed > fc.available ? "Contingency or a person will need to cover the gap." : "On track."}
            </p>
            <p className="mt-1 text-xs text-neutral-500">Worked out in code from the stories left and what a story used on average last month, before any work starts.</p>
          </Card>
        </div>
        <div className="space-y-4">
          <Card title="Contingency" action={<LinkButton onClick={() => go(settingsPath)}>Edit rules</LinkButton>}>
            <ul className="space-y-3 text-sm">
              {Object.entries(rules.contingency).map(([id, c]) => (
                <li key={id}>
                  <div className="flex">
                    {worker(id).name}
                    <span className="ml-auto text-xs text-neutral-500">
                      {fmt(reserveLeft[id] ?? 0)} of {fmt(c.reserve)} left
                    </span>
                  </div>
                  <Meter used={c.reserve - (reserveLeft[id] ?? 0)} total={c.reserve} />
                  <div className="mt-0.5 text-[11px] text-neutral-500">Approves up to {fmt(c.perRequestMax)} per request on its own</div>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Top spenders">
            <ul className="space-y-1 text-sm">
              {Object.entries(spent)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 6)
                .map(([id, n]) => (
                  <li key={id} className="flex">
                    <button onClick={() => act({ type: "openProfile", workerId: id })} className="hover:underline">
                      {worker(id).name}
                    </button>
                    <span className="ml-auto text-xs text-neutral-500">{fmt(n)}</span>
                  </li>
                ))}
            </ul>
          </Card>
        </div>
      </div>
    </Page>
  );
}

function RulesEditor({ rules, setRules }: { rules: BudgetRules; setRules: (r: BudgetRules) => void }) {
  const num = (v: string) => Math.max(0, Math.round(Number(v.replace(/[^\d]/g, "")) || 0));
  return (
    <Card title="Rules">
      <label className="block text-sm">
        <span className="font-medium">Monthly cap (tokens)</span>
        <input value={rules.cap} onChange={(e) => setRules({ ...rules, cap: num(e.target.value) })} className="mt-1 w-full rounded-lg border border-neutral-200 bg-transparent px-3 py-1.5 dark:border-neutral-800" />
      </label>
      <div className="mt-4 text-sm font-medium">Executive contingency</div>
      <table className="mt-1 w-full text-sm">
        <thead className="text-left text-xs text-neutral-500">
          <tr>
            <th className="py-1 font-normal">Executive</th>
            <th className="py-1 font-normal">Reserve</th>
            <th className="py-1 font-normal">Max per request</th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(rules.contingency).map(([id, c]) => (
            <tr key={id}>
              <td className="py-1">{worker(id).name}</td>
              <td className="py-1 pr-2">
                <input
                  value={c.reserve}
                  onChange={(e) => setRules({ ...rules, contingency: { ...rules.contingency, [id]: { ...c, reserve: num(e.target.value) } } })}
                  className="w-full rounded border border-neutral-200 bg-transparent px-2 py-1 dark:border-neutral-800"
                />
              </td>
              <td className="py-1">
                <input
                  value={c.perRequestMax}
                  onChange={(e) => setRules({ ...rules, contingency: { ...rules.contingency, [id]: { ...c, perRequestMax: num(e.target.value) } } })}
                  className="w-full rounded border border-neutral-200 bg-transparent px-2 py-1 dark:border-neutral-800"
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 rounded-lg bg-neutral-50 p-3 text-xs text-neutral-600 dark:bg-neutral-900 dark:text-neutral-400">
        <div className="font-medium text-neutral-900 dark:text-neutral-100">When a worker runs short mid-task</div>
        <ol className="mt-1 list-decimal space-y-0.5 pl-4">
          <li>If the request would pass the monthly cap, it is refused. Only a person raises the cap.</li>
          <li>If it is within the executive&apos;s max per request and reserve, it is approved at once from the reserve.</li>
          <li>Otherwise the worker pauses and the request goes to your approvals.</li>
        </ol>
        <div className="mt-1">This runs as code, so asking costs no tokens. Changing a reserve here applies to the next request; the reserve already used stays used.</div>
      </div>
    </Card>
  );
}

export function FunctionBudget({ fn, spent, extra, stories, act }: { fn: FunctionId; spent: Record<string, number>; extra: Record<string, number>; stories: Story[]; act: Act }) {
  const ws = workersIn(fn);
  return (
    <Page title="Budget" lede={`${fnName(fn)} gets ${fmt(FUNCTION_ALLOCATION[fn] ?? 0)} this month from the business budget, split evenly across its workers, plus each worker's share of the epics it works on.`}>
      <table className="w-full max-w-3xl text-sm">
        <thead className="text-left text-xs text-neutral-500">
          <tr className="border-b border-neutral-200 dark:border-neutral-800">
            <th className="py-1.5 font-normal">Worker</th>
            <th className="py-1.5 font-normal">Function share</th>
            <th className="py-1.5 font-normal">Epic share</th>
            <th className="py-1.5 font-normal">Top-ups</th>
            <th className="py-1.5 font-normal">Used</th>
            <th className="w-32 py-1.5" />
          </tr>
        </thead>
        <tbody>
          {ws.map((w) => {
            const a = allocationOf(w, stories);
            const total = a.total + (extra[w.id] ?? 0);
            return (
              <tr key={w.id} className="border-b border-neutral-100 dark:border-neutral-900">
                <td className="py-1.5">
                  <button onClick={() => act({ type: "openProfile", workerId: w.id })} className="hover:underline">
                    {w.name}
                  </button>
                </td>
                <td className="py-1.5">{fmt(a.fromFunction)}</td>
                <td className="py-1.5">{fmt(a.fromEpics)}</td>
                <td className="py-1.5">{fmt(extra[w.id] ?? 0)}</td>
                <td className="py-1.5">{fmt(spent[w.id] ?? 0)}</td>
                <td className="py-1.5">
                  <Meter used={spent[w.id] ?? 0} total={total} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <button onClick={() => act({ type: "openBudget" })} className="mt-4 text-sm font-medium text-orange-600 hover:underline dark:text-orange-400">
        Open the business budget
      </button>
    </Page>
  );
}

/* ------------------------------------------------------------ insights, settings */

export function Insights({ workers, stories, spent, extra, view, act }: { workers: Worker[]; stories: Story[]; spent: Record<string, number>; extra: Record<string, number>; view: "throughput" | "spend"; act: Act }) {
  const rows = workers.map((w) => {
    const total = allocationOf(w, stories).total + (extra[w.id] ?? 0);
    const mine = stories.filter((s) => s.assigneeId === w.id);
    return { w, total, used: spent[w.id] ?? 0, done: mine.filter((s) => s.status === "Done").length, all: mine.length };
  });
  return (
    <Page title={view === "spend" ? "Spend" : "Throughput"} lede={view === "spend" ? "Tokens used against each worker's allocation." : "Stories done this iteration, per worker."}>
      <ul className="max-w-3xl space-y-3">
        {rows.map((r) => (
          <li key={r.w.id} className="flex items-center gap-3 text-sm">
            <button onClick={() => act({ type: "openProfile", workerId: r.w.id })} className="flex w-44 shrink-0 items-center gap-2 hover:underline">
              <Avatar w={r.w} size="xs" /> {r.w.name}
            </button>
            <div className="flex-1">{view === "spend" ? <Meter used={r.used} total={r.total || 1} /> : <Meter used={r.done} total={r.all || 1} warnAt={2} />}</div>
            <span className="w-32 shrink-0 text-right text-xs text-neutral-500">{view === "spend" ? `${fmt(r.used)} of ${fmt(r.total)}` : `${r.done} of ${r.all} stories`}</span>
          </li>
        ))}
      </ul>
    </Page>
  );
}

export function RolesSettings({ fn, act }: { fn: FunctionId; act: Act }) {
  const ws = workersIn(fn);
  return (
    <Page title="Roles" lede="Each role is the job. A digital worker fills it today, and a person could fill it with the same office.">
      <table className="w-full max-w-3xl text-sm">
        <thead className="text-left text-xs text-neutral-500">
          <tr className="border-b border-neutral-200 dark:border-neutral-800">
            <th className="py-1.5 font-normal">Role</th>
            <th className="py-1.5 font-normal">Filled by</th>
            <th className="py-1.5 font-normal">Responsible for</th>
            <th className="py-1.5 font-normal">Teams</th>
          </tr>
        </thead>
        <tbody>
          {ws.map((w) => (
            <tr key={w.id} className="border-b border-neutral-100 dark:border-neutral-900">
              <td className="py-1.5">
                <button onClick={() => act({ type: "openProfile", workerId: w.id })} className="hover:underline">
                  {w.name}
                </button>
              </td>
              <td className="py-1.5 text-neutral-500">Digital worker</td>
              <td className="py-1.5 text-neutral-500">{responsibilitiesOf(w.id).raci.filter((x) => x.part === "R" || x.part === "A").length} processes</td>
              <td className="py-1.5 text-neutral-500">{teamsOf(w.id).map((t) => t.name).join(", ") || "None"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Page>
  );
}

export function ToolsSettings({ fn, enabled, toggle }: { fn: FunctionId; enabled: Record<string, boolean>; toggle: (id: string) => void }) {
  const tools = TOOLS.filter((t) => t.fn === fn);
  return (
    <Page title="Tools and connections" lede="Tools this function's workers can use. Turning one off hides it from their offices in the product; here it only changes this switch.">
      <ul className="max-w-2xl divide-y divide-neutral-100 rounded-xl border border-neutral-200 dark:divide-neutral-900 dark:border-neutral-800">
        {tools.map((t) => {
          const on = enabled[t.id] ?? true;
          return (
            <li key={t.id} className="flex items-center gap-3 px-4 py-3 text-sm">
              <div className="flex-1">
                <div className="font-medium">{t.name}</div>
                <div className="text-xs text-neutral-500">{t.description}</div>
              </div>
              <button
                role="switch"
                aria-checked={on}
                onClick={() => toggle(t.id)}
                className={cx("relative h-5 w-9 rounded-full transition-colors", on ? "bg-emerald-500" : "bg-neutral-300 dark:bg-neutral-700")}
              >
                <span className={cx("absolute top-0.5 size-4 rounded-full bg-white transition-all", on ? "left-4" : "left-0.5")} />
              </button>
            </li>
          );
        })}
        {tools.length === 0 && <li className="px-4 py-3 text-sm text-neutral-500">No tools yet.</li>}
      </ul>
    </Page>
  );
}


function PersonAvatar({ p }: { p: Person }) {
  return (
    <span className="grid size-6 shrink-0 place-items-center rounded-full border border-neutral-300 bg-white text-[10px] font-semibold text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300">
      {p.name
        .split(" ")
        .map((x) => x[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()}
    </span>
  );
}

/** The humans in the business. Digital workers have their own tab beside this one. */
export function PeoplePage({ approvals, act }: { approvals: number; act: Act }) {
  return (
    <Page title="People" lede="The people in this business. Digital workers fill roles beside them and are listed on their own tab; they are never counted as people.">
      <ul className="max-w-3xl divide-y divide-neutral-100 rounded-xl border border-neutral-200 dark:divide-neutral-900 dark:border-neutral-800">
        {PEOPLE.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-4 py-3 text-sm">
            <PersonAvatar p={p} />
            <div className="min-w-0 flex-1">
              <div className="font-medium">{p.name}</div>
              <div className="text-xs text-neutral-500">
                {p.title} · {p.functions.map(fnName).join(", ")}
              </div>
            </div>
            <span className="rounded-full border border-neutral-200 px-2 py-0.5 text-xs dark:border-neutral-800">{p.access}</span>
            {p.access === "Owner" && (
              <button onClick={() => act({ type: "openApprovals" })} className="text-xs font-medium text-orange-600 hover:underline dark:text-orange-400">
                {approvals} approvals
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="mt-4 max-w-3xl text-xs text-neutral-500">Inviting a person is not built in this prototype.</p>
    </Page>
  );
}
