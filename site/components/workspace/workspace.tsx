"use client";

// Workspace prototype, organized the way GitHub nests things.
// Every level has its own tab bar, the left sidebar belongs to the tab you are on, and every
// page has its own URL: /workspace/<business>/<place>/<tab>/<...>.
// Rail 1 is the business: Home and its functions. Rail 2 is the place's tabs. Workers are listed in
// the Workers tab's sidebar; picking one shows its profile, and its office is one level deeper.
// Workers change the page only through the same typed actions the user's own clicks use (`act`).

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BUDGET,
  CONTINGENCY,
  COST_PER_DELIVERABLE,
  DEFAULT_RULES,
  type BudgetRules,
  SPENT,
  allocationOf,
  decideTopUp,
  fmt,
  forecastEpic,
  forecastIteration,
  type TopUpDecision,
} from "./budget";
import {
  BUSINESSES,
  CMS_PAGES,
  PEOPLE,
  EPICS,
  FEATURES,
  FILES,
  FUNCTIONS,
  ITERATION,
  PHASES,
  PORTFOLIO_STATES,
  STORIES,
  TEAMS,
  TOOLS,
  WORKERS,
  canAccess,
  executives,
  fnName,
  responsibilitiesOf,
  teamsOf,
  worker,
  workersIn,
  type CmsPage,
  type Deliverable,
  type Epic,
  type FileItem,
  type FunctionId,
  type Phase,
  type PortfolioState,
  type Story,
  type StoryStatus,
  type Worker,
} from "./data";
import {
  BudgetPage,
  PeoplePage,
  FunctionBudget,
  FunctionList,
  OrgOverview,
  RepoOverview,
  Insights,
  RolesSettings,
  TeamPage,
  ToolsSettings,
  WorkerGrid,
  WorkerProfile,
} from "./pages";
import { ApiMissing, useCollections } from "./table";
import { DataPane, useSavedViews } from "./views";
import { Avatar, Empty, Menu, MenuItem, Section, SideItem, cx } from "./ui";

export type Place = FunctionId | "home";

/** The rooms of a worker's office. Chat is docked beside every one of them. */
export type OfficeTab = "desk" | "work" | "role" | "teams" | "catalog" | "log";
const OFFICE_TABS: OfficeTab[] = ["desk", "work", "role", "teams", "catalog", "log"];

interface LogEntry {
  id: string;
  who: "worker" | "you";
  text: string;
  at: string;
}

interface Notes {
  instructions: string;
  preferences: string;
}

export interface Task {
  id: string;
  workerId: string;
  title: string;
  status: "Waiting" | "In progress" | "Ready for review" | "Approved" | "Sent back";
}

type Message =
  | { id: string; kind: "user"; text: string }
  | { id: string; kind: "worker"; text: string; suggestions?: string[] }
  | { id: string; kind: "context"; fromId: string; summary: string; files: string[]; withheld: string[] }
  | { id: string; kind: "plan"; title: string; taskIds: string[] }
  | { id: string; kind: "budget"; decision: TopUpDecision }
  | { id: string; kind: "action"; text: string; undo?: Snapshot; undone?: boolean };

/** Where you were before a worker's action, kept so it can be undone. */
interface Snapshot {
  path: string;
  /** The file that was on a worker's desk, so undoing a worker's action puts it back. */
  desk?: { workerId: string; fileId?: string };
}

/** Typed UI actions. The user's clicks and a worker's actions both go through these. */
export type Action =
  | { type: "goPlace"; place: Place }
  | { type: "openProfile"; workerId: string }
  | { type: "openWorker"; workerId: string; tab?: OfficeTab }
  | { type: "openFile"; id: string }
  | { type: "openView"; phase: Phase }
  | { type: "openTool"; id: string }
  | { type: "openApprovals" }
  | { type: "openAssignments" }
  | { type: "openPortfolio" }
  | { type: "openIteration" }
  | { type: "openBudget" };

let seq = 0;
const nid = () => `m${++seq}`;

const SEED_TASKS: Task[] = [
  { id: "t1", workerId: "brand-writer", title: "Homepage copy for the subscription launch", status: "Ready for review" },
  { id: "t2", workerId: "web-designer", title: "Subscription landing page in the CMS", status: "In progress" },
  { id: "t3", workerId: "seo-analyst", title: "Keyword list for the launch", status: "Approved" },
  { id: "t4", workerId: "account-researcher", title: "Outreach list of 50 offices", status: "Ready for review" },
  { id: "t5", workerId: "financial-analyst", title: "Update the model for the new pricing", status: "In progress" },
];


function matchDeliverable(w: Worker, text: string): Deliverable | undefined {
  const t = text.toLowerCase();
  return w.catalog.find((d) => t.includes(d.title.toLowerCase()) || d.keywords.some((k) => t.includes(k)));
}

/* ------------------------------------------------------------------- routes */

const BASE = "/workspace";

/** The business is the organization. Its tabs follow a GitHub organization's: overview, repositories (here, functions), people, teams, projects (here, the portfolio), settings. */
export const HOME_TABS = [
  ["overview", "Overview"],
  ["functions", "Functions"],
  ["people", "People"],
  ["workers", "Digital workers"],
  ["teams", "Teams"],
  ["portfolio", "Portfolio"],
  ["approvals", "Approvals"],
  ["budget", "Budget"],
  ["settings", "Settings"],
] as const;

export const FN_TABS = [
  ["overview", "Overview"],
  ["workers", "Digital workers"],
  ["work", "Work"],
  ["data", "Data"],
  ["files", "Files"],
  ["tools", "Tools"],
  ["insights", "Insights"],
  ["settings", "Settings"],
] as const;

interface Route {
  biz: string;
  place: Place;
  tab: string;
  rest: string[];
}

function parseRoute(pathname: string): Route {
  const parts = pathname.replace(/^\/workspace\/?/, "").split("/").filter(Boolean);
  const biz = BUSINESSES.some((b) => b.id === parts[0]) ? parts[0] : BUSINESSES[0].id;
  // A function is a repository under the business: /workspace/<business>/<function>/<tab>.
  // Anything else is one of the business's own tabs: /workspace/<business>/<tab>.
  if (parts[1] && FUNCTIONS.some((f) => f.id === parts[1])) {
    const tab = FN_TABS.some(([id]) => id === parts[2]) ? parts[2] : "overview";
    return { biz, place: parts[1] as FunctionId, tab, rest: parts.slice(3) };
  }
  const tab = HOME_TABS.some(([id]) => id === parts[1]) ? parts[1] : "overview";
  return { biz, place: "home", tab, rest: parts.slice(2) };
}

/** The worker a route is about, if any: `.../workers/<id>` or `.../people/<id>`. */
function routeWorker(r: Route): string | undefined {
  if (r.tab === "workers" && r.rest[0] && WORKERS.some((w) => w.id === r.rest[0])) return r.rest[0];
  return undefined;
}

/* ---------------------------------------------------------------- workspace */

export function Workspace() {
  const pathname = usePathname() ?? BASE;
  const router = useRouter();
  const route = parseRoute(pathname);
  const { biz: businessId, place, tab } = route;
  const business = BUSINESSES.find((b) => b.id === businessId)!;
  const P = useCallback(
    (pl: Place, t?: string, ...more: string[]) => (pl === "home" ? [BASE, businessId, t, ...more] : [BASE, businessId, pl, t, ...more]).filter(Boolean).join("/"),
    [businessId],
  );
  const go = useCallback((path: string) => router.push(path), [router]);

  const selectedId = routeWorker(route);
  const inOffice = !!selectedId && route.rest[1] === "office";
  const officeTab: OfficeTab = OFFICE_TABS.includes(route.rest[2] as OfficeTab) ? (route.rest[2] as OfficeTab) : "desk";
  const current = selectedId ? worker(selectedId) : null;

  const [threads, setThreads] = useState<Record<string, Message[]>>({});
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [files, setFiles] = useState<FileItem[]>(FILES);
  const [tasks, setTasks] = useState<Task[]>(SEED_TASKS);
  const [pages, setPages] = useState<CmsPage[]>(CMS_PAGES);
  const [selectedDeliverable, setSelectedDeliverable] = useState<Record<string, string>>({});
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [bizOpen, setBizOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const [lastTalked, setLastTalked] = useState<string | null>(null);
  const [offerDismissed, setOfferDismissed] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<{ messageId: string; workerId: string; text: string; undo: Snapshot } | null>(null);
  const [deskFile, setDeskFile] = useState<Record<string, string | undefined>>({ "brand-writer": "f5", "seo-analyst": "f6", "market-researcher": "f1", "product-manager": "f4", "account-researcher": "f8", "financial-analyst": "f9" });
  const [takenBy, setTakenBy] = useState<string | null>(null);
  const [takenBodies, setTakenBodies] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, Notes>>({});
  const [logs, setLogs] = useState<Record<string, LogEntry[]>>({});
  const [stories, setStories] = useState<Story[]>(STORIES);
  const [epics, setEpics] = useState<Epic[]>(EPICS);
  const [spent, setSpent] = useState<Record<string, number>>(SPENT);
  const [extra, setExtra] = useState<Record<string, number>>({});
  const [reserveLeft, setReserveLeft] = useState<Record<string, number>>(Object.fromEntries(Object.entries(CONTINGENCY).map(([k, v]) => [k, v.reserve])));
  const [rules, setRules] = useState<BudgetRules>(DEFAULT_RULES);
  const [enabledFns, setEnabledFns] = useState<Record<string, FunctionId[]>>({});
  const [fnOpen, setFnOpen] = useState(false);
  const [enabledTools, setEnabledTools] = useState<Record<string, boolean>>({});

  const notesOf = (w: Worker): Notes => notes[w.id] ?? { instructions: w.blurb, preferences: "" };
  const log = (wid: string, who: LogEntry["who"], text: string) =>
    setLogs((l) => ({ ...l, [wid]: [{ id: nid(), who, text, at: new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) }, ...(l[wid] ?? [])] }));
  const businessSpent = Object.values(spent).reduce((a, b) => a + b, 0);

  /** Where a worker's pages live: in the current function when it belongs there, else its own. */
  const workerBase = useCallback(
    (w: Worker): string => {
      if (place !== "home" && w.functions.includes(place)) return P(place, "workers", w.id);
      if (w.kind === "executive" || (place === "home" && tab === "workers")) return P("home", "workers", w.id);
      return P(w.functions[0], "workers", w.id);
    },
    [place, tab, P],
  );

  const act = useCallback(
    (a: Action) => {
      switch (a.type) {
        case "goPlace":
          return go(P(a.place));
        case "openProfile":
          return go(workerBase(worker(a.workerId)));
        case "openWorker":
          return go(`${workerBase(worker(a.workerId))}/office/${a.tab ?? "desk"}`);
        case "openFile": {
          const f = files.find((x) => x.id === a.id);
          return go(P(f?.fn ?? (place === "home" ? "strategy" : place), "files", a.id));
        }
        case "openView":
          return go(P(place === "home" ? "strategy" : place, "files", "view", a.phase));
        case "openTool": {
          const t = TOOLS.find((x) => x.id === a.id);
          return go(P(t?.fn ?? "marketing-and-sales", "tools", a.id));
        }
        case "openApprovals":
          return go(P("home", "approvals"));
        case "openAssignments":
          return go(P("home", "teams"));
        case "openPortfolio":
          return go(P("home", "portfolio"));
        case "openIteration":
          return go(P("home", "portfolio", "iteration"));
        case "openBudget":
          return go(P("home", "budget"));
      }
    },
    [go, P, place, workerBase, files],
  );

  const restore = (s: Snapshot) => {
    go(s.path);
    if (s.desk) setDeskFile((d) => ({ ...d, [s.desk!.workerId]: s.desk!.fileId }));
  };

  const undoAction = (workerId_: string, messageId: string, s: Snapshot) => {
    restore(s);
    setThreads((t) => ({ ...t, [workerId_]: (t[workerId_] ?? []).map((x) => (x.id === messageId ? { ...x, undone: true } : x)) }));
    setToast((x) => (x?.messageId === messageId ? null : x));
  };

  const push = (wid: string, ...ms: Message[]) => setThreads((t) => ({ ...t, [wid]: [...(t[wid] ?? []), ...ms] }));

  const pulse = (id: string) => {
    setFlash(id);
    window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 1800);
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 8000);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setFnOpen(false);
        setBizOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /** Spend tokens for a piece of work, topping up from the executive's contingency by rule when short. */
  const spend = (w: Worker, cost: number): TopUpDecision | "ok" => {
    const left = allocationOf(w, stories).total + (extra[w.id] ?? 0) - (spent[w.id] ?? 0);
    if (cost <= left) {
      setSpent((s) => ({ ...s, [w.id]: (s[w.id] ?? 0) + cost }));
      return "ok";
    }
    const need = cost - Math.max(0, left);
    const decision = decideTopUp({ worker: w, tokens: need, reserveLeft, businessSpent, rules });
    if (decision.kind === "auto-approved") {
      setReserveLeft((r) => ({ ...r, [decision.by]: (r[decision.by] ?? 0) - need }));
      setExtra((x) => ({ ...x, [w.id]: (x[w.id] ?? 0) + need }));
      setSpent((s) => ({ ...s, [w.id]: (s[w.id] ?? 0) + cost }));
      log(w.id, "worker", `Got ${fmt(need)} tokens from the ${worker(decision.by).name}'s contingency, approved by rule`);
    }
    if (decision.kind === "escalated") {
      setTasks((ts) => [...ts, { id: `budget-${Date.now()}`, workerId: w.id, title: `Budget request: ${fmt(need)} more tokens to finish`, status: "Ready for review" }]);
      log(w.id, "worker", `Asked for ${fmt(need)} more tokens. Waiting for a person to approve`);
    }
    return decision;
  };

  const send = (text: string) => {
    if (!current) return;
    const w = current;
    const trimmed = text.trim();
    if (!trimmed) return;
    push(w.id, { id: nid(), kind: "user", text: trimmed });
    setDrafts((d) => ({ ...d, [w.id]: "" }));
    setLastTalked(w.id);
    const before: Snapshot = { path: pathname };

    window.setTimeout(() => {
      if (takenBy === w.id) {
        push(w.id, { id: nid(), kind: "worker", text: `I'm paused while you have the desk. Hand it back when you're done and I'll pick up from your changes.` });
        return;
      }
      if (w.kind === "executive") {
        replyAsExecutive(w, trimmed);
        return;
      }
      const hit = matchDeliverable(w, trimmed);
      if (!hit) {
        push(w.id, {
          id: nid(),
          kind: "worker",
          text: `I can help with that. These are the things I make most often. Pick one, or open my catalog to see everything.`,
          suggestions: w.catalog.map((d) => d.id),
        });
        return;
      }
      const paid = spend(w, COST_PER_DELIVERABLE);
      if (paid !== "ok") {
        push(w.id, { id: nid(), kind: "budget", decision: paid });
        if (paid.kind !== "auto-approved") return;
      }
      const fileId = `new-${hit.id}-${Date.now()}`;
      const fn = w.functions[0];
      const name = hit.fileName.replace(".md", "-draft.md");
      setFiles((fs) => [...fs, { id: fileId, name, fn, phase: hit.phase, ownerId: w.id, updated: "Just now", body: hit.preview }]);
      push(w.id, {
        id: nid(),
        kind: "worker",
        text: `Started on the ${hit.title.toLowerCase()}. I put a first draft in ${fnName(fn)} files and I'm putting it on my desk so we can both work on it.`,
      });
      window.setTimeout(() => {
        const undo: Snapshot = { ...before, desk: { workerId: w.id, fileId: deskFile[w.id] } };
        act({ type: "openWorker", workerId: w.id, tab: "desk" });
        setDeskFile((d) => ({ ...d, [w.id]: fileId }));
        pulse(fileId);
        log(w.id, "worker", `Wrote ${name} and put it on the desk`);
        const msg = `${w.name} put ${name} on the desk`;
        const messageId = nid();
        push(w.id, { id: messageId, kind: "action", text: msg, undo });
        setToast({ messageId, workerId: w.id, text: msg, undo });
      }, 700);
    }, 450);
  };

  const replyAsExecutive = (w: Worker, text: string) => {
    const team = WORKERS.filter((x) => x.kind === "worker" && x.functions.some((f) => w.functions.includes(f)));
    const picked = team.slice(0, 3);
    const newTasks: Task[] = picked.map((p, i) => ({
      id: `t-${Date.now()}-${i}`,
      workerId: p.id,
      title: `${p.catalog[0].title} for: ${text.length > 48 ? `${text.slice(0, 48)}...` : text}`,
      status: i === 0 ? "In progress" : "Waiting",
    }));
    setTasks((ts) => [...ts, ...newTasks]);
    push(w.id, {
      id: nid(),
      kind: "worker",
      text: `Here's how I'd split it. Each task is with the worker doing it, so you can go straight to them. I'll bring finished work back here for your approval.`,
    });
    push(w.id, { id: nid(), kind: "plan", title: text, taskIds: newTasks.map((t) => t.id) });
  };

  const bringContext = (fromId: string, toId: string) => {
    const from = worker(fromId);
    const to = worker(toId);
    const msgs = threads[fromId] ?? [];
    const asks = msgs.filter((m) => m.kind === "user").map((m) => (m as { text: string }).text);
    const touched = files.filter((f) => f.ownerId === fromId);
    push(toId, {
      id: nid(),
      kind: "context",
      fromId: from.id,
      summary: asks.length ? `You asked ${from.name}: ${asks.slice(-2).join(" / ")}` : `No messages yet with ${from.name}.`,
      files: touched.filter((f) => canAccess(to, f.fn)).map((f) => f.name),
      withheld: touched.filter((f) => !canAccess(to, f.fn)).map((f) => f.name),
    });
    setOfferDismissed((o) => ({ ...o, [toId]: true }));
  };

  const takeDesk = (w: Worker) => {
    if (takenBy && takenBy !== w.id) handBack(worker(takenBy));
    setTakenBy(w.id);
    setTakenBodies(Object.fromEntries(files.filter((f) => f.ownerId === w.id).map((f) => [f.id, f.body])));
    log(w.id, "you", "Took the desk. Worker paused");
    push(w.id, { id: nid(), kind: "worker", text: `You have the desk. I'm paused and I'll read what you change when you hand it back.` });
  };

  const handBack = (w: Worker) => {
    const changed = files.filter((f) => f.ownerId === w.id && takenBodies[f.id] !== undefined && takenBodies[f.id] !== f.body);
    setTakenBy(null);
    setTakenBodies({});
    log(w.id, "you", "Handed the desk back");
    push(w.id, {
      id: nid(),
      kind: "worker",
      text: changed.length
        ? `Thanks. I read your changes to ${changed.map((f) => f.name).join(", ")} and I'll carry on from there.`
        : `Thanks. You didn't change anything, so I'll carry on where I was.`,
    });
  };

  const setStoryStatus = (id: string, status: StoryStatus) => setStories((xs) => xs.map((x) => (x.id === id ? { ...x, status } : x)));

  const proposeEpic = (by: Worker, title: string, hypothesis: string) => {
    const owner = by.kind === "executive" ? by : executives().find((e) => e.functions.some((f) => by.functions.includes(f))) ?? executives()[0];
    setEpics((xs) => [...xs, { id: `e-${Date.now()}`, title, hypothesis, ownerId: owner.id, proposedById: by.id, state: "Funnel" }]);
    log(by.id, by.kind === "executive" ? "you" : "worker", `Proposed the epic "${title}" for ${owner.name} to review`);
  };

  const moveEpic = (id: string, state: PortfolioState) => setEpics((xs) => xs.map((x) => (x.id === id ? { ...x, state } : x)));
  const editFile = (id: string, body: string) => setFiles((fs) => fs.map((f) => (f.id === id ? { ...f, body, updated: "Just now" } : f)));

  const setTask = (id: string, status: Task["status"]) => {
    const t = tasks.find((x) => x.id === id);
    // Approving a budget request grants the tokens it asked for.
    if (t && id.startsWith("budget-") && status === "Approved") {
      const m = /([\d.]+)(k|M)/.exec(t.title);
      const n = m ? Number(m[1]) * (m[2] === "M" ? 1_000_000 : 1_000) : 0;
      setExtra((x) => ({ ...x, [t.workerId]: (x[t.workerId] ?? 0) + n }));
      log(t.workerId, "you", `Approved ${fmt(n)} more tokens`);
    }
    setTasks((ts) => ts.map((x) => (x.id === id ? { ...x, status } : x)));
  };

  const askFor = (w: Worker, d: Deliverable) => {
    act({ type: "openWorker", workerId: w.id });
    setDrafts((x) => ({ ...x, [w.id]: `Make a ${d.title.toLowerCase()}.` }));
  };

  const turnedOn = enabledFns[businessId] ?? business.enabled;
  const toggleFunction = (id: FunctionId) =>
    setEnabledFns((e) => {
      const cur = e[businessId] ?? business.enabled;
      return { ...e, [businessId]: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] };
    });
  const pendingApprovals = tasks.filter((t) => t.status === "Ready for review");
  // At the business level, People lists every role: executives first, then each function's workers.
  const fnWorkers = place === "home" ? [...executives(), ...WORKERS.filter((w) => w.kind === "worker")] : workersIn(place);
  const fnStories = place === "home" ? stories : stories.filter((s) => worker(s.assigneeId).functions.includes(place));

  const offerFrom =
    current && lastTalked && lastTalked !== current.id && !offerDismissed[current.id] && (threads[lastTalked]?.length ?? 0) > 0 && inOffice ? worker(lastTalked) : null;

  const tabs = place === "home" ? HOME_TABS : FN_TABS;
  const counts: Record<string, number> = {
    workers: fnWorkers.length,
    people: PEOPLE.length,
    ...(place === "home" ? { workers: WORKERS.length } : {}),
    functions: turnedOn.length,
    work: fnStories.filter((s) => s.status !== "Done").length,
    approvals: pendingApprovals.length,
    teams: TEAMS.length,
    portfolio: epics.filter((e) => e.state !== "Done").length,
  };
  const budgetShare = businessSpent / rules.cap;

  const data = useCollections(place === "home" ? "strategy" : place);
  // A table is .../data/<route>, and one of its saved views is .../data/<route>/view/<id>.
  const viewAt = route.rest.indexOf("view");
  const dataRoute = (viewAt < 0 ? route.rest : route.rest.slice(0, viewAt)).join("/");
  const viewId = viewAt < 0 ? undefined : route.rest[viewAt + 1];
  const collection = data.collections.find((c) => c.route === dataRoute) ?? data.collections[0];
  const savedViews = useSavedViews(data.venture?.id, collection?.record);
  const dataPath = (id?: string) => (collection ? P(place, "data", ...collection.route.split("/"), ...(id ? ["view", id] : [])) : P(place, "data"));

  const sidebar = renderSidebar();

  function renderSidebar(): React.ReactNode {
    const here = place;
    if (tab === "workers") {
      return (
        <Section title="Digital workers">
          {fnWorkers.map((w, i) => {
            const prev = fnWorkers[i - 1];
            const divider = (here !== "home" && w.kind === "executive" && prev?.kind === "worker") || (here === "home" && prev && prev.functions[0] !== w.functions[0] && w.kind === "worker");
            return (
              <div key={w.id}>
                {divider && (here === "home" ? <div className="px-2 pb-0.5 pt-2 text-[11px] text-neutral-400">{fnName(w.functions[0])}</div> : <div className="mx-2 my-1 border-t border-neutral-200 dark:border-neutral-800" />)}
                <SideItem active={selectedId === w.id} onClick={() => go(P(here, tab, w.id))}>
                  <Avatar w={w} size="xs" />
                  <span className="truncate">{w.name}</span>
                  {w.kind === "executive" && here !== "home" && <span className="ml-auto text-[10px] text-neutral-400">Approver</span>}
                  {takenBy === w.id && <span className="ml-auto text-[10px] text-amber-600">Paused</span>}
                </SideItem>
              </div>
            );
          })}
          {here !== "home" && !fnWorkers.some((w) => w.kind === "executive") && <p className="px-2 pt-2 text-xs text-neutral-400">No executive. You manage these workers directly.</p>}
        </Section>
      );
    }
    if (tab === "work" || (here === "home" && tab === "portfolio")) {
      const items = here === "home" ? [["", "Portfolio Kanban"], ["iteration", "Iteration board"]] : [["", "Epics"], ["iteration", "Iteration"], ["backlog", "Backlog"], ["approvals", "Approvals"]];
      return (
        <Section title={here === "home" ? "Portfolio" : "Work"}>
          {items.map(([id, label]) => (
            <SideItem key={id} active={(route.rest[0] ?? "") === id} onClick={() => go(P(here, tab, id))}>
              {label}
            </SideItem>
          ))}
        </Section>
      );
    }
    if (tab === "data" && here !== "home") {
      return (
        <Section title="Tables">
          {data.loading && <p className="px-2 text-xs text-neutral-400">Loading…</p>}
          {data.collections.map((c) => (
            <div key={c.route} className="flex flex-col">
              <SideItem active={collection?.route === c.route && !viewId} onClick={() => go(P(here, "data", ...c.route.split("/")))}>
                <span className="truncate">{c.record}</span>
              </SideItem>
              {collection?.route === c.route && savedViews.views.length > 0 && (
                <>
                  <p className="pl-6 pt-1 text-[11px] text-neutral-400">{savedViews.status === "example" ? "Example views" : "Saved views"}</p>
                  {savedViews.views.map((v) => (
                    <SideItem key={v.id} indent active={viewId === v.id} onClick={() => go(dataPath(v.id))}>
                      <span className="truncate">{v.title}</span>
                      <span className="ml-auto text-[10px] text-neutral-400">{v.layout}</span>
                    </SideItem>
                  ))}
                </>
              )}
            </div>
          ))}
          {!data.loading && !data.error && data.collections.length === 0 && <p className="px-2 text-xs text-neutral-400">This function has no record collections yet.</p>}
          {data.venture && <p className="px-2 pt-3 text-[11px] text-neutral-400">Real records from {data.venture.name}, Naive&apos;s example business, through the local API.</p>}
        </Section>
      );
    }
    if (tab === "files" && here !== "home") {
      return (
        <>
          <Section title="Files">
            {files
              .filter((f) => f.fn === here)
              .map((f) => (
                <SideItem key={f.id} active={route.rest[0] === f.id} flash={flash === f.id} onClick={() => go(P(here, "files", f.id))}>
                  <span className="truncate font-mono text-[12px]">{f.name}</span>
                </SideItem>
              ))}
          </Section>
          <Section title="Views by phase">
            {PHASES.map((ph) => (
              <SideItem key={ph} active={route.rest[0] === "view" && route.rest[1] === ph} onClick={() => go(P(here, "files", "view", ph))}>
                {ph}
                <span className="ml-auto text-xs text-neutral-400">{files.filter((f) => f.phase === ph).length}</span>
              </SideItem>
            ))}
          </Section>
        </>
      );
    }
    if (tab === "tools" && here !== "home") {
      const tools = TOOLS.filter((t) => t.fn === here);
      return (
        <Section title="Tools">
          {tools.map((t) => (
            <SideItem key={t.id} active={route.rest[0] === t.id} onClick={() => go(P(here, "tools", t.id))}>
              {t.name}
            </SideItem>
          ))}
          {tools.length === 0 && <p className="px-2 text-xs text-neutral-400">No tools for this function yet.</p>}
        </Section>
      );
    }
    if (tab === "insights") {
      return (
        <Section title="Insights">
          {[["", "Throughput"], ["spend", "Spend"]].map(([id, label]) => (
            <SideItem key={id} active={(route.rest[0] ?? "") === id} onClick={() => go(P(here, "insights", id))}>
              {label}
            </SideItem>
          ))}
        </Section>
      );
    }
    if (tab === "settings") {
      const items = here === "home" ? [["", "General"], ["budget", "Budget rules"]] : [["", "General"], ["roles", "Roles"], ["budget", "Budget"], ["tools", "Tools and connections"]];
      return (
        <Section title="Settings">
          {items.map(([id, label]) => (
            <SideItem key={id} active={(route.rest[0] ?? "") === id} onClick={() => go(P(here, "settings", id))}>
              {label}
            </SideItem>
          ))}
        </Section>
      );
    }
    if (here === "home" && tab === "teams") {
      return (
        <Section title="Teams">
          <SideItem active={!route.rest[0]} onClick={() => go(P("home", "teams"))}>
            Who's doing what
          </SideItem>
          {TEAMS.map((t) => (
            <SideItem key={t.id} active={route.rest[0] === t.id} onClick={() => go(P("home", "teams", t.id))}>
              {t.name}
            </SideItem>
          ))}
        </Section>
      );
    }
    return null;
  }

  function renderCenter(): React.ReactNode {
    const r0 = route.rest[0];
    if (tab === "overview") {
      return place === "home" ? (
        <OrgOverview
          business={business.name}
          turnedOn={turnedOn}
          epics={epics}
          stories={stories}
          files={files}
          approvals={pendingApprovals.length}
          spent={spent}
          cap={rules.cap}
          act={act}
          go={go}
          fnPath={(fn) => P(fn)}
          peoplePath={P("home", "people")}
          workersPath={P("home", "workers")}
        />
      ) : (
        <RepoOverview fn={place} business={business.name} stories={fnStories} files={files} tasks={tasks} spent={spent} act={act} go={go} base={P(place)} turnedOn={turnedOn.includes(place)} turnOn={() => toggleFunction(place as FunctionId)} />
      );
    }
    if (tab === "functions") {
      return <FunctionList turnedOn={turnedOn} toggle={toggleFunction} stories={stories} files={files} spent={spent} fnPath={(fn) => P(fn)} go={go} />;
    }
    if (tab === "people") return <PeoplePage approvals={pendingApprovals.length} act={act} />;
    if (tab === "workers") {
      if (!current) return <WorkerGrid workers={fnWorkers} spent={spent} extra={extra} stories={stories} open={(id) => go(P(place, tab, id))} title="Digital workers" />;
      if (!inOffice) {
        return (
          <WorkerProfile
            w={current}
            stories={stories}
            files={files}
            spent={spent[current.id] ?? 0}
            extra={extra[current.id] ?? 0}
            reserveLeft={reserveLeft}
            log={logs[current.id] ?? []}
            enterOffice={(t) => go(`${P(place, tab, current.id)}/office/${t ?? "desk"}`)}
            act={act}
          />
        );
      }
      return (
        <Office
          w={current}
          tab={officeTab}
          setTab={(t) => go(`${P(place, tab, current.id)}/office/${t}`)}
          backToProfile={() => go(P(place, tab, current.id))}
          stories={stories}
          setStoryStatus={setStoryStatus}
          epics={epics}
          proposeEpic={(title, hypothesis) => proposeEpic(current, title, hypothesis)}
          files={files}
          deskFile={files.find((f) => f.id === deskFile[current.id])}
          putOnDesk={(id) => setDeskFile((d) => ({ ...d, [current.id]: id }))}
          flash={flash}
          tasks={tasks}
          setTask={setTask}
          contexts={(threads[current.id] ?? []).filter((m): m is Extract<Message, { kind: "context" }> => m.kind === "context")}
          notes={notesOf(current)}
          setNotes={(n) => setNotes((x) => ({ ...x, [current.id]: n }))}
          log={logs[current.id] ?? []}
          taken={takenBy === current.id}
          takeDesk={() => takeDesk(current)}
          handBack={() => handBack(current)}
          editFile={editFile}
          onEdited={(f) => log(current.id, "you", `Edited ${f.name}${takenBy === current.id ? "" : " side by side"}`)}
          act={act}
          catalog={
            <Catalog
              w={current}
              selected={selectedDeliverable[current.id] ?? current.catalog[0]?.id}
              select={(id) => setSelectedDeliverable((s) => ({ ...s, [current.id]: id }))}
              ask={(d) => askFor(current, d)}
            />
          }
          chat={
            <Chat
              w={current}
              messages={threads[current.id] ?? []}
              draft={drafts[current.id] ?? ""}
              setDraft={(v) => setDrafts((d) => ({ ...d, [current.id]: v }))}
              send={send}
              tasks={tasks}
              setTask={setTask}
              offerFrom={offerFrom}
              onBring={() => offerFrom && bringContext(offerFrom.id, current.id)}
              onDismissOffer={() => setOfferDismissed((o) => ({ ...o, [current.id]: true }))}
              act={act}
              restore={(m, s) => undoAction(current.id, m, s)}
              pickSuggestion={(id) => {
                setSelectedDeliverable((s) => ({ ...s, [current.id]: id }));
                go(`${P(place, tab, current.id)}/office/catalog`);
              }}
            />
          }
        />
      );
    }
    if (tab === "work") {
      if (r0 === "iteration") return <IterationView stories={fnStories} setStoryStatus={setStoryStatus} act={act} spent={spent} extra={extra} />;
      if (r0 === "backlog") return <Backlog stories={fnStories.filter((s) => s.status === "To do")} act={act} />;
      if (r0 === "approvals") {
        const ids = new Set(fnWorkers.map((w) => w.id));
        return <Approvals tasks={pendingApprovals.filter((t) => ids.has(t.workerId))} setTask={setTask} act={act} />;
      }
      const owners = new Set(fnWorkers.filter((w) => w.kind === "executive").map((w) => w.id));
      const teamIds = new Set(TEAMS.filter((t) => t.memberIds.some((id) => worker(id).functions.includes(place as FunctionId))).map((t) => t.id));
      const mine = epics.filter((e) => owners.has(e.ownerId) || FEATURES.some((f) => f.epicId === e.id && teamIds.has(f.teamId)) || worker(e.proposedById).functions.includes(place as FunctionId));
      return <Portfolio epics={mine} moveEpic={moveEpic} act={act} stories={stories} title={`${fnName(place as FunctionId)} epics`} />;
    }
    if (tab === "portfolio") {
      if (r0 === "iteration") return <IterationView stories={stories} setStoryStatus={setStoryStatus} act={act} spent={spent} extra={extra} />;
      return <Portfolio epics={epics} moveEpic={moveEpic} act={act} stories={stories} title="Portfolio Kanban" />;
    }
    if (tab === "approvals") return <Approvals tasks={pendingApprovals} setTask={setTask} act={act} />;
    if (tab === "teams") {
      const team = TEAMS.find((t) => t.id === r0);
      return team ? <TeamPage team={team} stories={stories} act={act} /> : <Assignments tasks={tasks} act={act} />;
    }
    if (tab === "budget") return <BudgetPage spent={spent} extra={extra} reserveLeft={reserveLeft} stories={stories} act={act} go={go} settingsPath={P("home", "settings", "budget")} rules={rules} setRules={setRules} />;
    if (tab === "data") {
      if (data.loading) return <Empty text="Loading tables…" />;
      if (data.error) return <ApiMissing error={data.error} />;
      if (!collection || !data.venture) return <Empty text="This function has no record collections yet." />;
      return <DataPane key={collection.route} venture={data.venture.id} collection={collection} views={savedViews} viewId={viewId} openView={(id) => go(dataPath(id))} />;
    }
    if (tab === "files") {
      if (r0 === "view" && PHASES.includes(route.rest[1] as Phase)) return <PhaseView phase={route.rest[1] as Phase} files={files} act={act} />;
      if (r0) return <FileView file={files.find((f) => f.id === r0)} flash={flash === r0} act={act} />;
      return <Empty text="Pick a file or a view on the left." />;
    }
    if (tab === "tools") {
      const t = TOOLS.find((x) => x.id === r0) ?? TOOLS.find((x) => x.fn === place);
      if (!t) return <Empty text="This function has no tools yet." />;
      return (
        <ToolView
          id={t.id}
          pages={pages}
          togglePage={(id) => setPages((ps) => ps.map((p) => (p.id === id ? { ...p, status: p.status === "Draft" ? "Published" : "Draft" } : p)))}
          askWebDesigner={(p) => {
            act({ type: "openWorker", workerId: "web-designer" });
            setDrafts((d) => ({ ...d, "web-designer": `Edit the ${p.title} page (${p.path}).` }));
          }}
          act={act}
        />
      );
    }
    if (tab === "insights") return <Insights workers={fnWorkers} stories={fnStories} spent={spent} extra={extra} view={r0 === "spend" ? "spend" : "throughput"} act={act} />;
    if (tab === "settings") {
      if (place === "home") {
        return r0 === "budget" ? (
          <BudgetPage spent={spent} extra={extra} reserveLeft={reserveLeft} stories={stories} act={act} go={go} settingsPath={P("home", "settings", "budget")} rules={rules} setRules={setRules} rulesOnly />
        ) : (
          <GeneralSettings title={business.name} />
        );
      }
      if (r0 === "roles") return <RolesSettings fn={place} act={act} />;
      if (r0 === "budget") return <FunctionBudget fn={place} spent={spent} extra={extra} stories={stories} act={act} />;
      if (r0 === "tools") return <ToolsSettings fn={place} enabled={enabledTools} toggle={(id) => setEnabledTools((e) => ({ ...e, [id]: !(e[id] ?? true) }))} />;
      return <GeneralSettings title={fnName(place)} />;
    }
    return <Empty text="Nothing here yet." />;
  }

  return (
    <div className="fixed inset-0 z-[100] flex flex-col bg-white text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
      <header className="border-b border-neutral-200 dark:border-neutral-800">
        {/* Rail 1: business, Home and functions */}
        <div className="flex h-12 items-center gap-2 px-3">
          <div className="relative">
            <button
              onClick={() => (place === "home" ? setBizOpen((o) => !o) : go(P("home")))}
              className="flex items-center gap-2 rounded-md px-2 py-1 text-sm font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-900"
              aria-haspopup="menu"
              aria-expanded={bizOpen}
            >
              <span className="grid size-6 place-items-center rounded bg-neutral-900 text-xs text-white dark:bg-white dark:text-neutral-900">{business.name[0]}</span>
              {business.name}
              <span className="text-neutral-400">▾</span>
            </button>
            {bizOpen && (
              <Menu onClose={() => setBizOpen(false)}>
                {BUSINESSES.map((b) => (
                  <MenuItem
                    key={b.id}
                    active={b.id === businessId}
                    onClick={() => {
                      setBizOpen(false);
                      go([BASE, b.id].join("/"));
                    }}
                  >
                    {b.name}
                  </MenuItem>
                ))}
              </Menu>
            )}
          </div>
          {place !== "home" && (
            <>
              <span className="text-neutral-300 dark:text-neutral-700">/</span>
              <div className="relative">
                <button
                  onClick={() => setFnOpen((o) => !o)}
                  className="flex items-center gap-1.5 rounded-md px-2 py-1 text-sm font-semibold hover:bg-neutral-100 dark:hover:bg-neutral-900"
                  aria-haspopup="menu"
                  aria-expanded={fnOpen}
                >
                  {fnName(place)}
                  <span className="text-neutral-400">▾</span>
                </button>
                {fnOpen && (
                  <Menu onClose={() => setFnOpen(false)}>
                    {FUNCTIONS.filter((f) => turnedOn.includes(f.id)).map((f) => (
                      <MenuItem
                        key={f.id}
                        active={f.id === place}
                        onClick={() => {
                          setFnOpen(false);
                          go(P(f.id, tab === "overview" ? undefined : tab));
                        }}
                      >
                        {f.name}
                      </MenuItem>
                    ))}
                    <MenuItem
                      onClick={() => {
                        setFnOpen(false);
                        go(P("home", "functions"));
                      }}
                    >
                      <span className="text-neutral-500">All functions</span>
                    </MenuItem>
                  </Menu>
                )}
              </div>
            </>
          )}
          <button
            onClick={() => act({ type: "openBudget" })}
            className="ml-auto flex shrink-0 items-center gap-2 whitespace-nowrap rounded-md px-2.5 py-1 text-xs text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-900"
            title={`${fmt(businessSpent)} of ${fmt(rules.cap)} tokens used in ${BUDGET.month}`}
          >
            <span className="h-1.5 w-16 overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
              <span className={cx("block h-full", budgetShare >= 0.8 ? "bg-amber-500" : "bg-emerald-500")} style={{ width: `${Math.min(100, budgetShare * 100)}%` }} />
            </span>
            {fmt(businessSpent)} of {fmt(rules.cap)}
          </button>
          <button
            onClick={() => act({ type: "openIteration" })}
            className="shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-xs text-neutral-500 hover:bg-neutral-50 dark:hover:bg-neutral-900"
            title={`${ITERATION.start} to ${ITERATION.end}`}
          >
            Iteration {ITERATION.number} · {ITERATION.daysLeft} days left
          </button>
          <button
            onClick={() => setPaletteOpen(true)}
            className="flex w-64 shrink-0 items-center gap-2 rounded-md border border-neutral-200 px-3 py-1.5 text-left text-sm text-neutral-500 hover:border-neutral-300 dark:border-neutral-800 dark:hover:border-neutral-700"
          >
            Find a worker or a deliverable
            <kbd className="ml-auto rounded border border-neutral-200 px-1 text-[10px] dark:border-neutral-700">⌘K</kbd>
          </button>
        </div>

        {/* Rail 2: the place's tabs */}
        <nav className="flex h-10 items-end gap-1 overflow-x-auto px-3" aria-label={place === "home" ? business.name : fnName(place)}>
          {tabs.map(([id, label]) => (
            <button
              key={id}
              onClick={() => go(P(place, id === "overview" ? undefined : id))}
              aria-current={tab === id ? "page" : undefined}
              className={cx(
                "flex items-center gap-1.5 border-b-2 px-3 pb-2 text-sm",
                tab === id ? "border-orange-500 font-medium" : "border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100",
              )}
            >
              {label}
              {counts[id] ? <span className="rounded-full bg-neutral-100 px-1.5 text-[11px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">{counts[id]}</span> : null}
            </button>
          ))}
        </nav>
      </header>

      <div className="flex min-h-0 flex-1">
        {sidebar && <aside className="flex w-60 shrink-0 flex-col gap-5 overflow-y-auto border-r border-neutral-200 p-3 text-sm dark:border-neutral-800">{sidebar}</aside>}
        <main className="flex min-w-0 flex-1 flex-col overflow-y-auto">{renderCenter()}</main>
      </div>

      {toast && (
        <div className="fixed bottom-20 left-1/2 z-[107] flex -translate-x-1/2 items-center gap-3 rounded-full border border-orange-300 bg-white px-4 py-2 text-sm shadow-lg dark:border-orange-800 dark:bg-neutral-900">
          <Avatar w={worker(toast.workerId)} size="xs" />
          {toast.text}
          <button onClick={() => undoAction(toast.workerId, toast.messageId, toast.undo)} className="font-medium underline underline-offset-2">
            Undo
          </button>
          <button onClick={() => setToast(null)} aria-label="Dismiss" className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200">
            ✕
          </button>
        </div>
      )}

      {paletteOpen && (
        <Palette
          close={() => setPaletteOpen(false)}
          openWorker={(id) => {
            setPaletteOpen(false);
            act({ type: "openProfile", workerId: id });
          }}
          ask={(w, d) => {
            setPaletteOpen(false);
            askFor(w, d);
          }}
        />
      )}
    </div>
  );
}

function GeneralSettings({ title }: { title: string }) {
  const [name, setName] = useState(title);
  const [saved, setSaved] = useState(false);
  return (
    <div className="max-w-xl p-8">
      <h2 className="text-2xl font-semibold">General</h2>
      <label className="mt-6 block">
        <span className="text-sm font-medium">Name</span>
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setSaved(false);
          }}
          className="mt-1 w-full rounded-lg border border-neutral-200 bg-transparent px-3 py-2 text-sm dark:border-neutral-800"
        />
      </label>
      <button onClick={() => setSaved(true)} className="mt-4 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-neutral-900">
        Save
      </button>
      {saved && <span className="ml-3 text-sm text-green-700 dark:text-green-400">Saved in this prototype only.</span>}
    </div>
  );
}

function Backlog({ stories, act }: { stories: Story[]; act: (a: Action) => void }) {
  return (
    <div className="p-8">
      <h2 className="text-2xl font-semibold">Backlog</h2>
      <p className="mt-1 text-sm text-neutral-500">Stories not started yet.</p>
      <ul className="mt-6 max-w-3xl divide-y divide-neutral-100 rounded-xl border border-neutral-200 dark:divide-neutral-900 dark:border-neutral-800">
        {stories.map((s) => {
          const w = worker(s.assigneeId);
          return (
            <li key={s.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <span className="flex-1">{s.title}</span>
              <button onClick={() => act({ type: "openProfile", workerId: w.id })} className="flex items-center gap-1 text-xs hover:underline">
                <Avatar w={w} size="xs" /> {w.name}
              </button>
            </li>
          );
        })}
      </ul>
      {stories.length === 0 && <p className="mt-4 text-sm text-neutral-500">The backlog is empty.</p>}
    </div>
  );
}

/* ------------------------------------------------------------------- office */

const TABS: { id: OfficeTab; label: string }[] = [
  { id: "desk", label: "Desk" },
  { id: "work", label: "Work" },
  { id: "role", label: "Role" },
  { id: "teams", label: "Teams" },
  { id: "catalog", label: "Catalog" },
  { id: "log", label: "Log" },
];

/** A worker's office: where it works, and where you can step in beside it or take its desk. */
function Office({
  w,
  tab,
  setTab,
  backToProfile,
  stories,
  setStoryStatus,
  epics,
  proposeEpic,
  files,
  deskFile,
  putOnDesk,
  flash,
  tasks,
  setTask,
  contexts,
  notes,
  setNotes,
  log,
  taken,
  takeDesk,
  handBack,
  editFile,
  onEdited,
  act,
  catalog,
  chat,
}: {
  w: Worker;
  tab: OfficeTab;
  setTab: (t: OfficeTab) => void;
  backToProfile: () => void;
  stories: Story[];
  setStoryStatus: (id: string, s: StoryStatus) => void;
  epics: Epic[];
  proposeEpic: (title: string, hypothesis: string) => void;
  files: FileItem[];
  deskFile?: FileItem;
  putOnDesk: (id: string) => void;
  flash: string | null;
  tasks: Task[];
  setTask: (id: string, s: Task["status"]) => void;
  contexts: Extract<Message, { kind: "context" }>[];
  notes: Notes;
  setNotes: (n: Notes) => void;
  log: LogEntry[];
  taken: boolean;
  takeDesk: () => void;
  handBack: () => void;
  editFile: (id: string, body: string) => void;
  onEdited: (f: FileItem) => void;
  act: (a: Action) => void;
  catalog: React.ReactNode;
  chat: React.ReactNode;
}) {
  const exec = w.kind === "executive";
  const team = exec ? WORKERS.filter((x) => x.kind === "worker" && x.functions.some((f) => w.functions.includes(f))) : [];
  const teamIds = new Set(team.map((x) => x.id));
  const inbox = exec ? tasks.filter((t) => teamIds.has(t.workerId) && t.status === "Ready for review") : tasks.filter((t) => t.workerId === w.id && (t.status === "Ready for review" || t.status === "Sent back"));
  const reach = files.filter((f) => w.functions.includes(f.fn));
  const myStories = stories.filter((x) => x.assigneeId === w.id);
  const myTeams = teamsOf(w.id);

  return (
    <div className="flex min-h-0 flex-1">
      <section className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center gap-3 border-b border-neutral-200 px-5 py-3 dark:border-neutral-800">
          <Avatar w={w} />
          <div className="min-w-0">
            <div className="flex items-center gap-2 font-medium">
              <button onClick={backToProfile} className="font-normal text-neutral-500 hover:underline">
                {w.name}
              </button>
              <span className="text-neutral-300 dark:text-neutral-700">/</span>
              Office
              {taken ? (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-normal text-amber-800 dark:bg-amber-950 dark:text-amber-300">Paused · you have the desk</span>
              ) : (
                <span className="flex items-center gap-1 text-[11px] font-normal text-green-700 dark:text-green-400">
                  <span className="size-1.5 animate-pulse rounded-full bg-green-500" /> {exec ? "In" : "At the desk"}
                </span>
              )}
            </div>
            <div className="truncate text-xs text-neutral-500">{w.blurb}</div>
          </div>
          {!exec &&
            (taken ? (
              <button onClick={handBack} className="ml-auto rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white dark:bg-white dark:text-neutral-900">
                Hand the desk back
              </button>
            ) : (
              <button
                onClick={() => {
                  takeDesk();
                  setTab("desk");
                }}
                className="ml-auto rounded-lg border border-neutral-200 px-3 py-1.5 text-sm hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900"
                title={`${w.name} pauses while you work at the desk`}
              >
                Take the desk
              </button>
            ))}
        </div>
        <nav className={cx("flex gap-1 border-b border-neutral-200 px-4 dark:border-neutral-800", exec && "")} aria-label="Office">
          {TABS.filter((t) => !(exec && t.id === "catalog" && w.catalog.length === 0)).map((t) => {
            const count = t.id === "work" ? inbox.length + myStories.filter((x) => x.status !== "Done").length : t.id === "teams" ? myTeams.length : t.id === "catalog" ? w.catalog.length : t.id === "log" ? log.length : 0;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                aria-current={tab === t.id ? "page" : undefined}
                className={cx("border-b-2 px-3 py-2 text-sm", tab === t.id ? "border-neutral-900 font-medium dark:border-white" : "border-transparent text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100")}
              >
                {exec && t.id === "desk" ? "Team" : t.label}
                {count > 0 && <span className="ml-1.5 text-xs text-neutral-400">{count}</span>}
              </button>
            );
          })}
        </nav>

        <div className="min-h-0 flex-1 overflow-y-auto">
          {tab === "desk" && !exec && (
            <Desk w={w} file={deskFile} reach={reach} putOnDesk={putOnDesk} taken={taken} flash={flash} editFile={editFile} onEdited={onEdited} act={act} />
          )}
          {tab === "desk" && exec && <TeamBoard team={team} tasks={tasks} act={act} />}
          {tab === "work" && (
            <div className="p-6">
              <WorkPlan w={w} stories={myStories} setStoryStatus={setStoryStatus} epics={epics} proposeEpic={proposeEpic} />
              {contexts.length > 0 && (
                <div className="mb-6">
                  <div className="mb-2 text-xs font-medium uppercase tracking-wide text-neutral-400">Handoffs received</div>
                  {contexts.map((c) => (
                    <div key={c.id} className="mb-2 rounded-lg border border-neutral-200 p-3 text-sm dark:border-neutral-800">
                      From {worker(c.fromId).name}: {c.summary}
                    </div>
                  ))}
                </div>
              )}
              <div className="mb-2 mt-8 text-xs font-medium uppercase tracking-wide text-neutral-400">{exec ? "Waiting for your approval" : "Sent for review"}</div>
              <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 dark:divide-neutral-900 dark:border-neutral-800">
                {inbox.map((t) => (
                  <TaskRow key={t.id} t={t} setTask={setTask} act={act} />
                ))}
              </ul>
              {inbox.length === 0 && <p className="mt-2 text-sm text-neutral-500">Nothing here right now.</p>}
            </div>
          )}
          {tab === "catalog" && catalog}
          {tab === "teams" && <TeamsTab w={w} teams={myTeams} stories={stories} act={act} />}
          {tab === "role" && (
            <div className="max-w-2xl space-y-6 p-6">
              <RoleCard w={w} />
              <p className="rounded-md bg-neutral-50 px-3 py-2 text-xs text-neutral-600 dark:bg-neutral-900 dark:text-neutral-400">
                Everything {w.name} works from is here, and you can change any of it. A worker keeps no notes you can't see. A person hired into this role would read this page first.
              </p>
              <label className="block">
                <span className="text-sm font-medium">Instructions</span>
                <textarea
                  value={notes.instructions}
                  onChange={(e) => setNotes({ ...notes, instructions: e.target.value })}
                  rows={3}
                  className="mt-1 w-full rounded-lg border border-neutral-200 bg-transparent p-2 text-sm dark:border-neutral-800"
                />
              </label>
              <label className="block">
                <span className="text-sm font-medium">Your preferences</span>
                <textarea
                  value={notes.preferences}
                  onChange={(e) => setNotes({ ...notes, preferences: e.target.value })}
                  rows={3}
                  placeholder="For example: short sentences, no jargon, always cite the interview notes."
                  className="mt-1 w-full rounded-lg border border-neutral-200 bg-transparent p-2 text-sm dark:border-neutral-800"
                />
              </label>
              <div>
                <div className="text-sm font-medium">What it can reach</div>
                <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                  Files and tools of {w.functions.map(fnName).join(" and ")}: {TOOLS.filter((t) => w.functions.includes(t.fn)).map((t) => t.name).join(", ") || "no tools yet"}.
                </p>
              </div>
              <div>
                <div className="text-sm font-medium">Context it has received</div>
                {contexts.length === 0 ? (
                  <p className="mt-1 text-sm text-neutral-500">None yet.</p>
                ) : (
                  contexts.map((c) => (
                    <p key={c.id} className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
                      From {worker(c.fromId).name}: {c.summary}
                    </p>
                  ))
                )}
              </div>
            </div>
          )}
          {tab === "log" && (
            <div className="p-6">
              <ul className="max-w-2xl space-y-2">
                {log.map((e) => (
                  <li key={e.id} className="flex items-center gap-3 text-sm">
                    <span className="w-16 shrink-0 text-xs text-neutral-400">{e.at}</span>
                    <span className={cx("rounded px-1.5 py-0.5 text-[11px]", e.who === "you" ? "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300" : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400")}>
                      {e.who === "you" ? "You" : w.name}
                    </span>
                    {e.text}
                  </li>
                ))}
              </ul>
              {log.length === 0 && <p className="text-sm text-neutral-500">Nothing has happened in this office yet. Every action, yours or {w.name}'s, shows here.</p>}
            </div>
          )}
        </div>
      </section>
      <aside className="flex w-[400px] shrink-0 flex-col border-l border-neutral-200 dark:border-neutral-800">{chat}</aside>
    </div>
  );
}

function Desk({
  w,
  file,
  reach,
  putOnDesk,
  taken,
  flash,
  editFile,
  onEdited,
  act,
}: {
  w: Worker;
  file?: FileItem;
  reach: FileItem[];
  putOnDesk: (id: string) => void;
  taken: boolean;
  flash: string | null;
  editFile: (id: string, body: string) => void;
  onEdited: (f: FileItem) => void;
  act: (a: Action) => void;
}) {
  const [focusBody, setFocusBody] = useState<string | null>(null);
  if (!file) {
    return (
      <div className="p-6">
        <p className="text-sm text-neutral-500">The desk is clear. Ask {w.name} for something in the chat, or put a file on the desk.</p>
        <FilePicker reach={reach} putOnDesk={putOnDesk} />
      </div>
    );
  }
  return (
    <div className={cx("p-6 transition-colors", flash === file.id && "bg-orange-50/60 dark:bg-orange-950/20")}>
      <div className="flex items-center gap-2 text-xs text-neutral-500">
        <span className="font-mono text-sm text-neutral-900 dark:text-neutral-100">{file.name}</span>
        <button onClick={() => act({ type: "openView", phase: file.phase })} className="rounded bg-neutral-100 px-1.5 py-0.5 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700">
          {file.phase}
        </button>
        <span>Updated {file.updated}</span>
        <span className="ml-auto">
          {taken ? (
            <span className="text-amber-700 dark:text-amber-400">You're driving. {w.name} is paused.</span>
          ) : (
            <span className="flex items-center gap-1">
              <Avatar w={w} size="xs" /> {w.name} is working here with you
            </span>
          )}
        </span>
      </div>
      <textarea
        value={file.body}
        onFocus={() => setFocusBody(file.body)}
        onBlur={() => {
          if (focusBody !== null && focusBody !== file.body) onEdited(file);
          setFocusBody(null);
        }}
        onChange={(e) => editFile(file.id, e.target.value)}
        spellCheck={false}
        className={cx(
          "mt-3 h-80 w-full max-w-3xl resize-y rounded-lg border bg-transparent p-4 font-mono text-[13px] leading-6 outline-none",
          taken ? "border-amber-300 dark:border-amber-800" : "border-neutral-200 focus:border-neutral-400 dark:border-neutral-800 dark:focus:border-neutral-600",
        )}
      />
      <FilePicker reach={reach} putOnDesk={putOnDesk} current={file.id} />
    </div>
  );
}

function FilePicker({ reach, putOnDesk, current }: { reach: FileItem[]; putOnDesk: (id: string) => void; current?: string }) {
  const others = reach.filter((f) => f.id !== current);
  if (!others.length) return null;
  return (
    <div className="mt-4">
      <div className="mb-1 text-xs text-neutral-400">{current ? "Put another file on the desk" : "Put a file on the desk"}</div>
      <div className="flex flex-wrap gap-1.5">
        {others.map((f) => (
          <button key={f.id} onClick={() => putOnDesk(f.id)} className="rounded border border-neutral-200 px-2 py-0.5 font-mono text-[12px] hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900">
            {f.name}
          </button>
        ))}
      </div>
    </div>
  );
}

function TeamBoard({ team, tasks, act }: { team: Worker[]; tasks: Task[]; act: (a: Action) => void }) {
  return (
    <div className="grid gap-3 p-6 lg:grid-cols-2">
      {team.map((w) => {
        const ts = tasks.filter((t) => t.workerId === w.id && t.status !== "Approved");
        return (
          <div key={w.id} className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
            <div className="flex items-center gap-2">
              <Avatar w={w} size="sm" />
              <div>
                <div className="text-sm font-medium">{w.name}</div>
                <div className="text-xs text-neutral-500">{fnName(w.functions[0])}</div>
              </div>
              <button onClick={() => act({ type: "openWorker", workerId: w.id })} className="ml-auto text-xs font-medium text-orange-600 hover:underline dark:text-orange-400">
                Visit office
              </button>
            </div>
            <ul className="mt-3 space-y-1.5">
              {ts.map((t) => (
                <li key={t.id} className="flex items-center gap-2 text-sm">
                  <Status s={t.status} />
                  <span className="truncate">{t.title}</span>
                </li>
              ))}
              {ts.length === 0 && <li className="text-sm text-neutral-500">Nothing open.</li>}
            </ul>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------- teams, epics, iterations */

const STORY_NEXT: Record<StoryStatus, StoryStatus> = { "To do": "In progress", "In progress": "Done", Done: "To do" };
const STORY_TONE: Record<StoryStatus, string> = {
  "To do": "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400",
  "In progress": "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  Done: "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300",
};

function StoryChip({ s, onClick }: { s: StoryStatus; onClick: () => void }) {
  return (
    <button onClick={onClick} title="Click to move it on" className={cx("shrink-0 rounded px-1.5 py-0.5 text-[11px]", STORY_TONE[s])}>
      {s}
    </button>
  );
}

function storyContext(st: Story) {
  const ft = FEATURES.find((f) => f.id === st.featureId)!;
  const ep = EPICS.find((e) => e.id === ft.epicId);
  const team = TEAMS.find((t) => t.id === ft.teamId)!;
  return { ft, ep, team };
}

/** This iteration's stories for one role, grouped by epic, and a way for any role to propose an epic. */
function WorkPlan({
  w,
  stories,
  setStoryStatus,
  epics,
  proposeEpic,
}: {
  w: Worker;
  stories: Story[];
  setStoryStatus: (id: string, s: StoryStatus) => void;
  epics: Epic[];
  proposeEpic: (title: string, hypothesis: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [hyp, setHyp] = useState("");
  const mine = epics.filter((e) => e.proposedById === w.id || e.ownerId === w.id);
  const byEpic = new Map<string, Story[]>();
  for (const st of stories) {
    const k = storyContext(st).ep?.title ?? "Other";
    byEpic.set(k, [...(byEpic.get(k) ?? []), st]);
  }
  return (
    <div>
      <div className="flex items-baseline gap-2">
        <div className="text-xs font-medium uppercase tracking-wide text-neutral-400">
          Iteration {ITERATION.number} · {ITERATION.start} to {ITERATION.end}
        </div>
        <button onClick={() => setOpen((o) => !o)} className="ml-auto rounded-md border border-neutral-200 px-2 py-1 text-xs hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900">
          Propose an epic
        </button>
      </div>
      {open && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!title.trim()) return;
            proposeEpic(title.trim(), hyp.trim() || "No hypothesis yet.");
            setTitle("");
            setHyp("");
            setOpen(false);
          }}
          className="mt-3 space-y-2 rounded-lg border border-neutral-200 p-3 dark:border-neutral-800"
        >
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Epic name" className="w-full rounded border border-neutral-200 bg-transparent px-2 py-1 text-sm dark:border-neutral-800" />
          <input
            value={hyp}
            onChange={(e) => setHyp(e.target.value)}
            placeholder="If we do this, then we expect this measurable result."
            className="w-full rounded border border-neutral-200 bg-transparent px-2 py-1 text-sm dark:border-neutral-800"
          />
          <div className="flex items-center gap-2 text-xs text-neutral-500">
            It goes into the portfolio funnel for an executive to review.
            <button type="submit" disabled={!title.trim()} className="ml-auto rounded bg-neutral-900 px-2 py-1 font-medium text-white disabled:opacity-30 dark:bg-white dark:text-neutral-900">
              Propose
            </button>
          </div>
        </form>
      )}
      {stories.length === 0 && <p className="mt-2 text-sm text-neutral-500">No stories this iteration.</p>}
      {[...byEpic.entries()].map(([epic, sts]) => (
        <div key={epic} className="mt-4">
          <div className="mb-1 text-sm font-medium">{epic}</div>
          <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 dark:divide-neutral-900 dark:border-neutral-800">
            {sts.map((st) => {
              const { ft, team } = storyContext(st);
              return (
                <li key={st.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="truncate">{st.title}</div>
                    <div className="text-xs text-neutral-500">
                      {ft.title} · {team.name}
                    </div>
                  </div>
                  <StoryChip s={st.status} onClick={() => setStoryStatus(st.id, STORY_NEXT[st.status])} />
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {mine.length > 0 && (
        <div className="mt-6">
          <div className="mb-1 text-xs font-medium uppercase tracking-wide text-neutral-400">Epics {w.kind === "executive" ? "you own or proposed" : "proposed here"}</div>
          {mine.map((e) => (
            <div key={e.id} className="flex items-center gap-2 py-1 text-sm">
              <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">{e.state}</span>
              {e.title}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Responsibilities and authorities (ISO 9001 clause 5.3), the role's RACI, and its recurring duties. */
function RoleCard({ w }: { w: Worker }) {
  const r = responsibilitiesOf(w.id);
  const part = { R: "Responsible", A: "Accountable", C: "Consulted", I: "Informed" };
  return (
    <div className="space-y-5">
      <div>
        <div className="text-xs text-neutral-500">Role</div>
        <div className="text-lg font-semibold">{w.name}</div>
        <p className="text-sm text-neutral-600 dark:text-neutral-400">
          {w.kind === "executive" ? `Executive over ${w.functions.map(fnName).join(" and ")}` : `${fnName(w.functions[0])}`}. Filled by a digital worker. A person could fill it with this same office.
        </p>
      </div>
      <div>
        <div className="text-sm font-medium">Responsibilities</div>
        {r.raci.length === 0 ? (
          <p className="mt-1 text-sm text-neutral-500">No processes mapped yet.</p>
        ) : (
          <table className="mt-1 w-full text-sm">
            <tbody>
              {r.raci.map((x) => (
                <tr key={x.process} className="border-b border-neutral-100 dark:border-neutral-900">
                  <td className="py-1.5">{x.process}</td>
                  <td className="py-1.5 text-right">
                    <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] dark:bg-neutral-800" title={part[x.part]}>
                      {x.part} · {part[x.part]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div>
        <div className="text-sm font-medium">Recurring duties</div>
        {r.recurring.length === 0 && <p className="mt-1 text-sm text-neutral-500">None yet.</p>}
        {r.recurring.map((x) => (
          <div key={x.duty} className="mt-1 flex items-center gap-2 text-sm">
            <span className="w-28 shrink-0 text-xs text-neutral-500">{x.cadence}</span>
            {x.duty}
            <span className="ml-auto text-xs text-neutral-400">Next {x.next}</span>
          </div>
        ))}
      </div>
      <div>
        <div className="text-sm font-medium">Authorities</div>
        <ul className="mt-1 list-disc pl-5 text-sm text-neutral-600 dark:text-neutral-400">
          {r.authorities.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function TeamsTab({ w, teams, stories, act }: { w: Worker; teams: typeof TEAMS; stories: Story[]; act: (a: Action) => void }) {
  if (!teams.length) return <p className="p-6 text-sm text-neutral-500">{w.name} isn't on a team yet.</p>;
  return (
    <div className="grid gap-3 p-6 lg:grid-cols-2">
      {teams.map((t) => {
        const features = FEATURES.filter((f) => f.teamId === t.id);
        const lead = worker(t.leadId);
        return (
          <div key={t.id} className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
            <div className="flex items-center gap-2">
              <div className="font-medium">{t.name}</div>
              <span className="text-[11px] text-neutral-400">{t.kind === "standing" ? "Standing" : "Cross-functional"}</span>
            </div>
            <div className="mt-1 text-xs text-neutral-500">
              Led by{" "}
              <button onClick={() => act({ type: "openWorker", workerId: lead.id })} className="font-medium hover:underline">
                {lead.id === w.id ? "you" : lead.name}
              </button>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {t.memberIds.map((id) => {
                const m = worker(id);
                return (
                  <button
                    key={id}
                    onClick={() => act({ type: "openWorker", workerId: id })}
                    className={cx("flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs", id === w.id ? "border-orange-300 dark:border-orange-800" : "border-neutral-200 hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900")}
                  >
                    <Avatar w={m} size="xs" /> {m.name}
                  </button>
                );
              })}
            </div>
            {features.length > 0 && (
              <div className="mt-3 space-y-1">
                <div className="text-[11px] uppercase tracking-wide text-neutral-400">Features this planning interval</div>
                {features.map((f) => {
                  const sts = stories.filter((s) => s.featureId === f.id);
                  const done = sts.filter((s) => s.status === "Done").length;
                  return (
                    <div key={f.id} className="flex items-center gap-2 text-sm">
                      {f.title}
                      <span className="ml-auto text-xs text-neutral-400">
                        {done} of {sts.length} stories done
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

const NEXT_STATE: Partial<Record<PortfolioState, { to: PortfolioState; label: string }>> = {
  Funnel: { to: "Reviewing", label: "Review" },
  Reviewing: { to: "Analyzing", label: "Analyze" },
  Analyzing: { to: "Portfolio backlog", label: "Approve" },
  "Portfolio backlog": { to: "Implementing", label: "Start" },
  Implementing: { to: "Done", label: "Mark done" },
};

/** SAFe's portfolio Kanban: every epic from idea to done. Executives move epics on. */
function Portfolio({
  epics,
  moveEpic,
  act,
  stories,
  title,
}: {
  epics: Epic[];
  moveEpic: (id: string, s: PortfolioState) => void;
  act: (a: Action) => void;
  stories: Story[];
  title: string;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col p-6">
      <h2 className="text-2xl font-semibold">{title}</h2>
      <p className="mt-1 text-sm text-neutral-500">Every epic in the business. Any role can propose one into the funnel, and an executive moves it on.</p>
      <div className="mt-5 grid min-h-0 flex-1 grid-cols-6 gap-3 overflow-x-auto">
        {PORTFOLIO_STATES.map((st) => (
          <div key={st} className="flex min-w-44 flex-col rounded-xl bg-neutral-50 p-2 dark:bg-neutral-900">
            <div className="px-1 pb-2 text-xs font-medium text-neutral-500">
              {st} <span className="text-neutral-400">{epics.filter((e) => e.state === st).length}</span>
            </div>
            <div className="space-y-2 overflow-y-auto">
              {epics
                .filter((e) => e.state === st)
                .map((e) => {
                  const next = NEXT_STATE[e.state];
                  const owner = worker(e.ownerId);
                  const by = worker(e.proposedById);
                  return (
                    <div key={e.id} className="rounded-lg border border-neutral-200 bg-white p-2.5 text-sm dark:border-neutral-800 dark:bg-neutral-950">
                      <div className="font-medium">{e.title}</div>
                      <p className="mt-1 text-xs text-neutral-500">{e.hypothesis}</p>
                      <div className="mt-2 text-[11px] text-neutral-500">
                        Owner{" "}
                        <button onClick={() => act({ type: "openWorker", workerId: owner.id })} className="font-medium hover:underline">
                          {owner.name}
                        </button>
                        {by.id !== owner.id && (
                          <>
                            {" "}· proposed by{" "}
                            <button onClick={() => act({ type: "openWorker", workerId: by.id })} className="font-medium hover:underline">
                              {by.name}
                            </button>
                          </>
                        )}
                      </div>
                      <EpicForecast epicId={e.id} stories={stories} />
                      {next && (
                        <button onClick={() => moveEpic(e.id, next.to)} className="mt-2 rounded border border-neutral-200 px-2 py-0.5 text-xs hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900">
                          {next.label}
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/** One iteration for every team, since all teams share the cadence. */
function IterationView({
  stories,
  setStoryStatus,
  act,
  spent,
  extra,
}: {
  stories: Story[];
  setStoryStatus: (id: string, s: StoryStatus) => void;
  act: (a: Action) => void;
  spent: Record<string, number>;
  extra: Record<string, number>;
}) {
  const cols: StoryStatus[] = ["To do", "In progress", "Done"];
  const fc = forecastIteration(stories, spent, extra);
  return (
    <div className="flex min-h-0 flex-1 flex-col p-6">
      <div className="text-xs text-neutral-500">Planning interval {ITERATION.interval}</div>
      <h2 className="mt-1 text-2xl font-semibold">
        Iteration {ITERATION.number} of {ITERATION.of}
      </h2>
      <p className="mt-1 text-sm text-neutral-500">
        {ITERATION.start} to {ITERATION.end}, {ITERATION.daysLeft} days left. Every team runs on the same two-week cadence, so work across teams lines up.
      </p>
      <p className={cx("mt-2 text-sm", fc.needed > fc.available ? "text-amber-700 dark:text-amber-400" : "text-neutral-600 dark:text-neutral-400")}>
        Forecast: {fc.open} open stories need about {fmt(fc.needed)} tokens, and the people on them have {fmt(fc.available)} left.{" "}
        {fc.needed > fc.available ? "Short. Contingency or a person will need to cover the gap." : "On track."}
      </p>
      <div className="mt-5 grid min-h-0 flex-1 grid-cols-3 gap-3">
        {cols.map((c) => (
          <div key={c} className="flex flex-col rounded-xl bg-neutral-50 p-2 dark:bg-neutral-900">
            <div className="px-1 pb-2 text-xs font-medium text-neutral-500">
              {c} <span className="text-neutral-400">{stories.filter((s) => s.status === c).length}</span>
            </div>
            <div className="space-y-2 overflow-y-auto">
              {stories
                .filter((s) => s.status === c)
                .map((s) => {
                  const { ft, team } = storyContext(s);
                  const who = worker(s.assigneeId);
                  return (
                    <div key={s.id} className="rounded-lg border border-neutral-200 bg-white p-2.5 text-sm dark:border-neutral-800 dark:bg-neutral-950">
                      <div>{s.title}</div>
                      <div className="mt-1 text-[11px] text-neutral-500">
                        {ft.title} · {team.name}
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <button onClick={() => act({ type: "openWorker", workerId: who.id })} className="flex items-center gap-1 text-xs hover:underline">
                          <Avatar w={who} size="xs" /> {who.name}
                        </button>
                        <span className="ml-auto">
                          <StoryChip s={s.status} onClick={() => setStoryStatus(s.id, STORY_NEXT[s.status])} />
                        </span>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EpicForecast({ epicId, stories }: { epicId: string; stories: Story[] }) {
  const f = forecastEpic(epicId, stories);
  if (!f) return <div className="mt-2 text-[11px] text-neutral-400">Forecast once it is split into stories.</div>;
  const short = f.allocated > 0 && f.needed > f.allocated;
  return (
    <div className={cx("mt-2 text-[11px]", short ? "text-amber-700 dark:text-amber-400" : "text-neutral-500")}>
      Forecast {fmt(f.needed)} for {f.stories} stories · allocated {f.allocated ? fmt(f.allocated) : "nothing yet"}
    </div>
  );
}

/** Shown in a worker's chat when it ran short mid-task. The decision came from code, not a model. */
function BudgetNote({ d, act }: { d: TopUpDecision; act: (a: Action) => void }) {
  const tone =
    d.kind === "auto-approved"
      ? "border-emerald-300 text-emerald-800 dark:border-emerald-900 dark:text-emerald-300"
      : d.kind === "escalated"
        ? "border-amber-300 text-amber-800 dark:border-amber-900 dark:text-amber-300"
        : "border-red-300 text-red-800 dark:border-red-900 dark:text-red-300";
  const head =
    d.kind === "auto-approved"
      ? `Ran short by ${fmt(d.tokens)} tokens. The ${worker(d.by).name}'s contingency covered it automatically.`
      : d.kind === "escalated"
        ? `Ran short by ${fmt(d.tokens)} tokens. Paused and waiting for a person to approve.`
        : `Ran short by ${fmt(d.tokens)} tokens and was refused.`;
  return (
    <div className={cx("rounded-lg border px-3 py-2 text-xs", tone)}>
      <div className="font-medium">{head}</div>
      <div className="mt-0.5 opacity-80">Rule: {d.rule} No tokens were spent asking.</div>
      {d.kind === "escalated" && (
        <button onClick={() => act({ type: "openApprovals" })} className="mt-1 font-medium underline underline-offset-2">
          Open approvals
        </button>
      )}
      {d.kind === "refused" && (
        <button onClick={() => act({ type: "openBudget" })} className="mt-1 font-medium underline underline-offset-2">
          Open the budget
        </button>
      )}
    </div>
  );
}

/* --------------------------------------------------------------------- chat */

function Chat({
  w,
  messages,
  draft,
  setDraft,
  send,
  tasks,
  setTask,
  offerFrom,
  onBring,
  onDismissOffer,
  act,
  restore,
  pickSuggestion,
}: {
  w: Worker;
  messages: Message[];
  draft: string;
  setDraft: (v: string) => void;
  send: (text: string) => void;
  tasks: Task[];
  setTask: (id: string, s: Task["status"]) => void;
  offerFrom: Worker | null;
  onBring: () => void;
  onDismissOffer: () => void;
  act: (a: Action) => void;
  restore: (messageId: string, s: Snapshot) => void;
  pickSuggestion: (id: string) => void;
}) {
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);
  useEffect(() => {
    input.current?.focus();
  }, [w.id, draft === ""]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto px-5 py-6">
        <div className="mx-auto flex max-w-2xl flex-col gap-4">
          {messages.length === 0 && (
            <div className="py-10 text-center">
              <div className="flex justify-center">
                <Avatar w={w} size="lg" />
              </div>
              <div className="mt-3 text-lg font-medium">Talk to {w.name}</div>
              <p className="mt-1 text-sm text-neutral-500">{w.blurb}</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                {w.catalog.slice(0, 3).map((d) => (
                  <button
                    key={d.id}
                    onClick={() => send(`Make a ${d.title.toLowerCase()}.`)}
                    className="rounded-full border border-neutral-200 px-3 py-1.5 text-sm hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900"
                  >
                    {d.title}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m) => {
            switch (m.kind) {
              case "user":
                return (
                  <div key={m.id} className="self-end rounded-2xl bg-neutral-100 px-4 py-2 text-sm dark:bg-neutral-800">
                    {m.text}
                  </div>
                );
              case "worker":
                return (
                  <div key={m.id} className="flex gap-3">
                    <Avatar w={w} size="sm" />
                    <div className="text-sm leading-6">
                      {m.text}
                      {m.suggestions && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {m.suggestions.map((id) => {
                            const d = w.catalog.find((x) => x.id === id)!;
                            return (
                              <button
                                key={id}
                                onClick={() => pickSuggestion(id)}
                                className="rounded-md border border-neutral-200 px-2 py-1 text-xs hover:bg-neutral-50 dark:border-neutral-800 dark:hover:bg-neutral-900"
                              >
                                {d.title}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              case "context":
                return <ContextChip key={m.id} m={m} act={act} />;
              case "budget":
                return <BudgetNote key={m.id} d={m.decision} act={act} />;
              case "action":
                return (
                  <div key={m.id} className="flex items-center gap-2 self-center rounded-full border border-dashed border-orange-300 px-3 py-1 text-xs text-orange-700 dark:border-orange-800 dark:text-orange-400">
                    <span aria-hidden>↗</span>
                    {m.text}
                    {m.undo && !m.undone && (
                      <button onClick={() => restore(m.id, m.undo!)} className="font-medium underline underline-offset-2">
                        Undo
                      </button>
                    )}
                    {m.undone && <span className="text-neutral-400">Undone</span>}
                  </div>
                );
              case "plan":
                return <PlanCard key={m.id} title={m.title} tasks={tasks.filter((t) => m.taskIds.includes(t.id))} setTask={setTask} act={act} />;
            }
          })}
          <div ref={end} />
        </div>
      </div>

      <div className="border-t border-neutral-200 px-5 py-3 dark:border-neutral-800">
        <div className="mx-auto max-w-2xl">
          {offerFrom && (
            <div className="mb-2 flex items-center gap-2 rounded-md bg-neutral-50 px-3 py-2 text-xs dark:bg-neutral-900">
              <Avatar w={offerFrom} size="xs" />
              You were just talking to {offerFrom.name}. Bring that context here?
              <button onClick={onBring} className="ml-auto rounded bg-neutral-900 px-2 py-1 font-medium text-white dark:bg-white dark:text-neutral-900">
                Bring context
              </button>
              <button onClick={onDismissOffer} className="px-1 text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100">
                Not now
              </button>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send(draft);
            }}
            className="flex items-end gap-2 rounded-xl border border-neutral-200 p-2 focus-within:border-neutral-400 dark:border-neutral-800 dark:focus-within:border-neutral-600"
          >
            <textarea
              ref={input}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(draft);
                }
              }}
              rows={1}
              placeholder={`Message ${w.name}`}
              className="max-h-40 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none"
            />
            <button
              type="submit"
              disabled={!draft.trim()}
              className="rounded-lg bg-neutral-900 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-30 dark:bg-white dark:text-neutral-900"
            >
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

function ContextChip({ m, act }: { m: Extract<Message, { kind: "context" }>; act: (a: Action) => void }) {
  const [open, setOpen] = useState(false);
  const from = worker(m.fromId);
  return (
    <div className="self-center rounded-lg border border-neutral-200 text-xs dark:border-neutral-800">
      <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 px-3 py-1.5">
        <Avatar w={from} size="xs" />
        Context from {from.name}
        <span className="text-neutral-400">{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="space-y-1.5 border-t border-neutral-200 px-3 py-2 dark:border-neutral-800">
          <div>{m.summary}</div>
          {m.files.length > 0 && <div className="text-neutral-500">Files passed along: {m.files.join(", ")}</div>}
          {m.withheld.length > 0 && <div className="text-amber-700 dark:text-amber-400">Left out, no access: {m.withheld.join(", ")}</div>}
          <button onClick={() => act({ type: "openWorker", workerId: from.id })} className="font-medium underline underline-offset-2">
            Open {from.name}'s chat
          </button>
        </div>
      )}
    </div>
  );
}

function PlanCard({ title, tasks, setTask, act }: { title: string; tasks: Task[]; setTask: (id: string, s: Task["status"]) => void; act: (a: Action) => void }) {
  return (
    <div className="rounded-xl border border-neutral-200 dark:border-neutral-800">
      <div className="border-b border-neutral-200 px-4 py-2 text-xs text-neutral-500 dark:border-neutral-800">Plan · {title}</div>
      <ul className="divide-y divide-neutral-100 dark:divide-neutral-900">
        {tasks.map((t) => (
          <TaskRow key={t.id} t={t} setTask={setTask} act={act} />
        ))}
      </ul>
    </div>
  );
}

function TaskRow({ t, setTask, act }: { t: Task; setTask: (id: string, s: Task["status"]) => void; act: (a: Action) => void }) {
  const w = worker(t.workerId);
  return (
    <li className="flex items-center gap-3 px-4 py-2.5 text-sm">
      <Avatar w={w} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="truncate">{t.title}</div>
        <div className="text-xs text-neutral-500">
          {w.name} · {fnName(w.functions[0])}
        </div>
      </div>
      <Status s={t.status} />
      {t.status === "Ready for review" && (
        <>
          <button onClick={() => setTask(t.id, "Approved")} className="rounded bg-neutral-900 px-2 py-1 text-xs font-medium text-white dark:bg-white dark:text-neutral-900">
            Approve
          </button>
          <button onClick={() => setTask(t.id, "Sent back")} className="rounded border border-neutral-200 px-2 py-1 text-xs dark:border-neutral-800">
            Send back
          </button>
        </>
      )}
      {t.status === "Waiting" && (
        <button onClick={() => setTask(t.id, "In progress")} className="rounded border border-neutral-200 px-2 py-1 text-xs dark:border-neutral-800">
          Start now
        </button>
      )}
      <button onClick={() => act({ type: "openWorker", workerId: w.id })} className="text-xs font-medium text-orange-600 hover:underline dark:text-orange-400">
        Talk to {w.name}
      </button>
    </li>
  );
}

function Status({ s }: { s: Task["status"] }) {
  const tone: Record<Task["status"], string> = {
    Waiting: "bg-neutral-100 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400",
    "In progress": "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
    "Ready for review": "bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300",
    Approved: "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300",
    "Sent back": "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
  };
  return <span className={cx("shrink-0 rounded px-1.5 py-0.5 text-[11px]", tone[s])}>{s}</span>;
}

/* ------------------------------------------------------------------ catalog */

function Catalog({ w, selected, select, ask }: { w: Worker; selected?: string; select: (id: string) => void; ask: (d: Deliverable) => void }) {
  const d = w.catalog.find((x) => x.id === selected) ?? w.catalog[0];
  return (
    <div className="flex min-h-0 flex-1">
      <ul className="w-80 shrink-0 overflow-y-auto border-r border-neutral-200 p-2 dark:border-neutral-800">
        {w.catalog.map((x) => (
          <li key={x.id}>
            <button
              onClick={() => select(x.id)}
              className={cx(
                "w-full rounded-md px-3 py-2.5 text-left",
                x.id === d?.id ? "bg-neutral-100 dark:bg-neutral-900" : "hover:bg-neutral-50 dark:hover:bg-neutral-900/50",
              )}
            >
              <div className="text-sm font-medium">{x.title}</div>
              <div className="mt-0.5 line-clamp-2 text-xs text-neutral-500">{x.description}</div>
              <div className="mt-1.5 text-[11px] text-neutral-400">{x.phase}</div>
            </button>
          </li>
        ))}
      </ul>
      {d && (
        <div className="flex-1 overflow-y-auto p-8">
          <div className="text-xs text-neutral-500">
            {w.name} makes · {d.phase} phase
          </div>
          <h2 className="mt-1 text-2xl font-semibold">{d.title}</h2>
          <p className="mt-2 max-w-xl text-sm text-neutral-600 dark:text-neutral-400">{d.description}</p>
          <div className="mt-6 text-xs font-medium uppercase tracking-wide text-neutral-400">Example</div>
          <pre className="mt-2 max-w-xl whitespace-pre-wrap rounded-lg border border-neutral-200 bg-neutral-50 p-4 font-mono text-[12px] leading-5 dark:border-neutral-800 dark:bg-neutral-900">
            {d.preview}
          </pre>
          <div className="mt-2 text-xs text-neutral-500">
            Saved as <span className="font-mono">{d.fileName}</span> in {fnName(w.functions[0])} files.
          </div>
          <button onClick={() => ask(d)} className="mt-6 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white dark:bg-white dark:text-neutral-900">
            Ask {w.name} to make this
          </button>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------ files, views */

function FileView({ file, flash, act }: { file?: FileItem; flash: boolean; act: (a: Action) => void }) {
  if (!file) return <Empty text="That file is gone." />;
  const owner = worker(file.ownerId);
  return (
    <div className={cx("flex-1 overflow-y-auto p-8 transition-colors", flash && "bg-orange-50/60 dark:bg-orange-950/20")}>
      <div className="text-xs text-neutral-500">
        Files › {fnName(file.fn)} › <span className="font-mono">{file.name}</span>
      </div>
      <h2 className="mt-1 font-mono text-xl font-semibold">{file.name}</h2>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <button onClick={() => act({ type: "openView", phase: file.phase })} className="rounded bg-neutral-100 px-2 py-0.5 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700">
          Phase: {file.phase}
        </button>
        <span className="text-neutral-500">Updated {file.updated}</span>
        <span className="text-neutral-300 dark:text-neutral-700">·</span>
        <span className="text-neutral-500">Made by</span>
        <button onClick={() => act({ type: "openWorker", workerId: owner.id })} className="flex items-center gap-1 font-medium text-orange-600 hover:underline dark:text-orange-400">
          <Avatar w={owner} size="xs" /> {owner.name}
        </button>
      </div>
      <pre className="mt-6 max-w-2xl whitespace-pre-wrap rounded-lg border border-neutral-200 p-5 font-mono text-[13px] leading-6 dark:border-neutral-800">{file.body}</pre>
    </div>
  );
}

function PhaseView({ phase, files, act }: { phase: Phase; files: FileItem[]; act: (a: Action) => void }) {
  const rows = files.filter((f) => f.phase === phase);
  return (
    <div className="flex-1 overflow-y-auto p-8">
      <div className="text-xs text-neutral-500">View</div>
      <h2 className="mt-1 text-2xl font-semibold">{phase}</h2>
      <p className="mt-1 text-sm text-neutral-500">Every artifact marked {phase}, from every function. A view is a saved filter, so nothing is copied.</p>
      <table className="mt-6 w-full max-w-3xl text-sm">
        <thead className="text-left text-xs text-neutral-500">
          <tr className="border-b border-neutral-200 dark:border-neutral-800">
            <th className="py-2 font-normal">Name</th>
            <th className="py-2 font-normal">Function</th>
            <th className="py-2 font-normal">Made by</th>
            <th className="py-2 font-normal">Updated</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((f) => (
            <tr key={f.id} className="border-b border-neutral-100 dark:border-neutral-900">
              <td className="py-2">
                <button onClick={() => act({ type: "openFile", id: f.id })} className="font-mono text-[13px] hover:underline">
                  {f.name}
                </button>
              </td>
              <td className="py-2 text-neutral-600 dark:text-neutral-400">{fnName(f.fn)}</td>
              <td className="py-2">
                <button onClick={() => act({ type: "openWorker", workerId: f.ownerId })} className="hover:underline">
                  {worker(f.ownerId).name}
                </button>
              </td>
              <td className="py-2 text-neutral-500">{f.updated}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="mt-6 text-sm text-neutral-500">Nothing is marked {phase} yet.</p>}
    </div>
  );
}

/* -------------------------------------------------------------------- tools */

function ToolView({
  id,
  pages,
  togglePage,
  askWebDesigner,
  act,
}: {
  id: string;
  pages: CmsPage[];
  togglePage: (id: string) => void;
  askWebDesigner: (p: CmsPage) => void;
  act: (a: Action) => void;
}) {
  const tool = TOOLS.find((t) => t.id === id)!;
  const users = WORKERS.filter((w) => w.functions.includes(tool.fn));
  return (
    <div className="flex-1 overflow-y-auto p-8">
      <div className="text-xs text-neutral-500">Tools › {fnName(tool.fn)}</div>
      <h2 className="mt-1 text-2xl font-semibold">{tool.name}</h2>
      <p className="mt-1 text-sm text-neutral-500">{tool.description}</p>
      <div className="mt-2 flex flex-wrap items-center gap-1 text-xs text-neutral-500">
        Workers who use it:
        {users.map((w) => (
          <button key={w.id} onClick={() => act({ type: "openWorker", workerId: w.id })} className="rounded bg-neutral-100 px-1.5 py-0.5 hover:bg-neutral-200 dark:bg-neutral-800 dark:hover:bg-neutral-700">
            {w.name}
          </button>
        ))}
      </div>
      {tool.id === "cms" ? (
        <table className="mt-6 w-full max-w-3xl text-sm">
          <thead className="text-left text-xs text-neutral-500">
            <tr className="border-b border-neutral-200 dark:border-neutral-800">
              <th className="py-2 font-normal">Page</th>
              <th className="py-2 font-normal">Path</th>
              <th className="py-2 font-normal">Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {pages.map((p) => (
              <tr key={p.id} className="border-b border-neutral-100 dark:border-neutral-900">
                <td className="py-2">{p.title}</td>
                <td className="py-2 font-mono text-[12px] text-neutral-500">{p.path}</td>
                <td className="py-2">
                  <span className={cx("rounded px-1.5 py-0.5 text-[11px]", p.status === "Published" ? "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300" : "bg-neutral-100 text-neutral-600 dark:bg-neutral-800")}>
                    {p.status}
                  </span>
                </td>
                <td className="space-x-2 py-2 text-right">
                  <button onClick={() => askWebDesigner(p)} className="text-xs text-orange-600 hover:underline dark:text-orange-400">
                    Ask Web designer to edit
                  </button>
                  <button onClick={() => togglePage(p.id)} className="rounded border border-neutral-200 px-2 py-0.5 text-xs dark:border-neutral-800">
                    {p.status === "Draft" ? "Publish" : "Unpublish"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="mt-6 max-w-xl rounded-lg border border-dashed border-neutral-300 p-4 text-sm text-neutral-500 dark:border-neutral-700">
          This prototype only fills in the CMS. In the product, {tool.name} would open here with its own screens.
        </p>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- executive */

function Approvals({ tasks, setTask, act }: { tasks: Task[]; setTask: (id: string, s: Task["status"]) => void; act: (a: Action) => void }) {
  return (
    <div className="flex-1 overflow-y-auto p-8">
      <h2 className="text-2xl font-semibold">Approvals</h2>
      <p className="mt-1 text-sm text-neutral-500">Work your digital workers finished and want you to look at.</p>
      <ul className="mt-6 max-w-3xl divide-y divide-neutral-100 rounded-xl border border-neutral-200 dark:divide-neutral-900 dark:border-neutral-800">
        {tasks.map((t) => (
          <TaskRow key={t.id} t={t} setTask={setTask} act={act} />
        ))}
      </ul>
      {tasks.length === 0 && <p className="mt-4 text-sm text-neutral-500">Nothing is waiting for you.</p>}
    </div>
  );
}

function Assignments({ tasks, act }: { tasks: Task[]; act: (a: Action) => void }) {
  const byWorker = WORKERS.filter((w) => w.kind === "worker")
    .map((w) => ({ w, ts: tasks.filter((t) => t.workerId === w.id && t.status !== "Approved") }))
    .filter((x) => x.ts.length > 0);
  return (
    <div className="flex-1 overflow-y-auto p-8">
      <h2 className="text-2xl font-semibold">Who's doing what</h2>
      <p className="mt-1 text-sm text-neutral-500">Open work by worker. Go straight to whoever is doing it.</p>
      <div className="mt-6 grid max-w-4xl gap-3 md:grid-cols-2">
        {byWorker.map(({ w, ts }) => (
          <div key={w.id} className="rounded-xl border border-neutral-200 p-4 dark:border-neutral-800">
            <div className="flex items-center gap-2">
              <Avatar w={w} size="sm" />
              <div>
                <div className="text-sm font-medium">{w.name}</div>
                <div className="text-xs text-neutral-500">{fnName(w.functions[0])}</div>
              </div>
              <button onClick={() => act({ type: "openWorker", workerId: w.id })} className="ml-auto text-xs font-medium text-orange-600 hover:underline dark:text-orange-400">
                Talk to {w.name}
              </button>
            </div>
            <ul className="mt-3 space-y-1.5">
              {ts.map((t) => (
                <li key={t.id} className="flex items-center gap-2 text-sm">
                  <Status s={t.status} />
                  <span className="truncate">{t.title}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ palette */

function Palette({ close, openWorker, ask }: { close: () => void; openWorker: (id: string) => void; ask: (w: Worker, d: Deliverable) => void }) {
  const [q, setQ] = useState("");
  const [i, setI] = useState(0);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    type R = { key: string; label: string; sub: string; run: () => void; w: Worker };
    const out: R[] = [];
    for (const w of WORKERS) {
      const where = w.functions.map(fnName).join(", ");
      if (!t || w.name.toLowerCase().includes(t) || where.toLowerCase().includes(t)) {
        out.push({ key: w.id, label: w.name, sub: w.kind === "executive" ? `Executive · runs ${where}` : where, run: () => openWorker(w.id), w });
      }
      for (const d of w.catalog) {
        if (t && (d.title.toLowerCase().includes(t) || d.keywords.some((k) => k.includes(t) || t.includes(k)))) {
          out.push({ key: d.id, label: d.title, sub: `${w.name} makes this · ${where}`, run: () => ask(w, d), w });
        }
      }
    }
    // Deliverables first when searching, so "landing page" puts the work ahead of the worker list.
    return t ? [...out.filter((r) => r.key !== r.w.id), ...out.filter((r) => r.key === r.w.id)] : out;
  }, [q, openWorker, ask]);

  useEffect(() => {
    setI(0);
  }, [q]);

  return (
    <div className="fixed inset-0 z-[110] flex items-start justify-center bg-black/30 pt-[12vh]" onClick={close}>
      <div className="w-full max-w-xl overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-950" onClick={(e) => e.stopPropagation()}>
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setI((x) => Math.min(x + 1, results.length - 1));
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setI((x) => Math.max(x - 1, 0));
            }
            if (e.key === "Enter") results[i]?.run();
          }}
          placeholder="Try “landing page”, “budget” or “Sales”"
          className="w-full border-b border-neutral-200 bg-transparent px-4 py-3 text-sm outline-none dark:border-neutral-800"
        />
        <ul className="max-h-96 overflow-y-auto p-1">
          {results.map((r, k) => (
            <li key={`${r.key}-${k}`}>
              <button
                onMouseEnter={() => setI(k)}
                onClick={r.run}
                className={cx("flex w-full items-center gap-3 rounded-md px-3 py-2 text-left", k === i && "bg-neutral-100 dark:bg-neutral-900")}
              >
                <Avatar w={r.w} size="sm" />
                <div className="min-w-0">
                  <div className="truncate text-sm">{r.label}</div>
                  <div className="truncate text-xs text-neutral-500">{r.sub}</div>
                </div>
                {r.key !== r.w.id && <span className="ml-auto shrink-0 text-[11px] text-neutral-400">Ask</span>}
              </button>
            </li>
          ))}
          {results.length === 0 && <li className="px-3 py-6 text-center text-sm text-neutral-500">No worker makes that yet.</li>}
        </ul>
      </div>
    </div>
  );
}

