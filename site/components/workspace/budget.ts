// Token budget for the workspace prototype, after the FinOps Foundation's practices for cloud
// spend: allocate a cap, show who spent what, alert at thresholds. Every rule here is plain code,
// so asking for more budget costs no model tokens. Numbers are mock data.

import { EPICS, FEATURES, STORIES, WORKERS, workersIn, type FunctionId, type Story, type Worker } from "./data";

export const BUDGET = {
  month: "December",
  /** The business's monthly token cap. Nothing runs past it. */
  cap: 6_000_000,
  alerts: [0.8, 1] as const,
};

/** The Budget allocator's split, approved by the CFO. */
export const FUNCTION_ALLOCATION: Partial<Record<FunctionId, number>> = {
  strategy: 600_000,
  product: 900_000,
  marketing: 1_500_000,
  sales: 800_000,
  finance: 500_000,
};

export const EPIC_ALLOCATION: Record<string, number> = { e1: 1_200_000 };

/** The factors behind each function's line, shown on the budget page. Example values. */
export const ALLOCATION_FACTORS: { fn: FunctionId; phaseWeight: number; wsjf: number; lastMonth: number }[] = [
  { fn: "strategy", phaseWeight: 0.12, wsjf: 3.1, lastMonth: 540_000 },
  { fn: "product", phaseWeight: 0.2, wsjf: 5.2, lastMonth: 820_000 },
  { fn: "marketing", phaseWeight: 0.3, wsjf: 8.4, lastMonth: 1_380_000 },
  { fn: "sales", phaseWeight: 0.18, wsjf: 6.0, lastMonth: 610_000 },
  { fn: "finance", phaseWeight: 0.1, wsjf: 2.7, lastMonth: 430_000 },
];

export interface Contingency {
  /** Tokens the executive holds back for mid-task requests. */
  reserve: number;
  /** The most one request may take without a person approving it. */
  perRequestMax: number;
}

export const CONTINGENCY: Record<string, Contingency> = {
  ceo: { reserve: 200_000, perRequestMax: 250_000 },
  cmo: { reserve: 300_000, perRequestMax: 200_000 },
  cfo: { reserve: 150_000, perRequestMax: 100_000 },
};

/** Tokens spent so far this month, per worker. */
export const SPENT: Record<string, number> = {
  "brand-writer": 610_000,
  "web-designer": 790_000,
  "seo-analyst": 240_000,
  "account-researcher": 380_000,
  "sales-writer": 150_000,
  "financial-analyst": 420_000,
  bookkeeper: 90_000,
  "budget-allocator": 40_000,
  "market-researcher": 310_000,
  "product-manager": 260_000,
  "ux-designer": 180_000,
  ceo: 120_000,
  cmo: 210_000,
  cfo: 80_000,
};

/** What one story used on average last month. A forecast multiplies this by the stories left. */
export const AVG_TOKENS_PER_STORY = 150_000;

/** What making one catalog item costs. */
export const COST_PER_DELIVERABLE = 180_000;

export function fmt(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 2).replace(/\.?0+$/, "")}M`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k`;
  return String(n);
}

function epicOf(st: Story) {
  return FEATURES.find((f) => f.id === st.featureId)?.epicId;
}

/** A worker's allocation: an even share of its function's line, plus its share of each epic by story count. */
export function allocationOf(w: Worker, stories: Story[] = STORIES): { fromFunction: number; fromEpics: number; total: number } {
  if (w.kind === "executive") {
    const fromFunction = 250_000;
    return { fromFunction, fromEpics: 0, total: fromFunction };
  }
  const fn = w.functions[0];
  const peers = workersIn(fn).filter((x) => x.kind === "worker").length || 1;
  const fromFunction = Math.round((FUNCTION_ALLOCATION[fn] ?? 0) / peers);
  let fromEpics = 0;
  for (const [epicId, tokens] of Object.entries(EPIC_ALLOCATION)) {
    const inEpic = stories.filter((s) => epicOf(s) === epicId);
    const mine = inEpic.filter((s) => s.assigneeId === w.id).length;
    if (inEpic.length) fromEpics += Math.round((tokens * mine) / inEpic.length);
  }
  return { fromFunction, fromEpics, total: fromFunction + fromEpics };
}

/** The executive whose contingency covers a worker: the one over its function, if any. */
export function coveringExecutive(w: Worker): Worker | undefined {
  if (w.kind === "executive") return w;
  return WORKERS.find((x) => x.kind === "executive" && x.functions.includes(w.functions[0]));
}

export type TopUpDecision =
  | { kind: "auto-approved"; by: string; tokens: number; rule: string }
  | { kind: "escalated"; to: string; tokens: number; rule: string }
  | { kind: "refused"; tokens: number; rule: string };

/**
 * The rule for a worker that runs out mid-task. Plain code, so it spends no tokens.
 * Within the executive's per-request limit and reserve, and under the business cap: approved at once.
 * Past the business cap: refused, because only a person raises the cap.
 * Anything else: sent to a person to approve.
 */
export interface BudgetRules {
  cap: number;
  contingency: Record<string, Contingency>;
}

export const DEFAULT_RULES: BudgetRules = { cap: BUDGET.cap, contingency: CONTINGENCY };

export function decideTopUp(input: {
  worker: Worker;
  tokens: number;
  reserveLeft: Record<string, number>;
  businessSpent: number;
  rules?: BudgetRules;
}): TopUpDecision {
  const { worker, tokens, reserveLeft, businessSpent } = input;
  const rules = input.rules ?? DEFAULT_RULES;
  if (businessSpent + tokens > rules.cap) {
    return { kind: "refused", tokens, rule: `It would pass the business cap of ${fmt(rules.cap)}. Only a person can raise the cap.` };
  }
  const exec = coveringExecutive(worker);
  if (!exec) return { kind: "escalated", to: "you", tokens, rule: "This function has no executive, so you approve budget directly." };
  const c = rules.contingency[exec.id];
  const left = reserveLeft[exec.id] ?? 0;
  if (c && tokens <= c.perRequestMax && tokens <= left) {
    return { kind: "auto-approved", by: exec.id, tokens, rule: `Up to ${fmt(c.perRequestMax)} per request from the ${exec.name}'s contingency, which had ${fmt(left)} left.` };
  }
  const why = !c ? "has no contingency" : tokens > c.perRequestMax ? `allows at most ${fmt(c.perRequestMax)} per request` : `has only ${fmt(left)} of contingency left`;
  return { kind: "escalated", to: "you", tokens, rule: `The ${exec.name} ${why}, so a person approves this one.` };
}

/** Forecast an epic before or during it: spent so far plus the stories left times the average. */
export function forecastEpic(epicId: string, stories: Story[]): { stories: number; left: number; needed: number; allocated: number } | null {
  const inEpic = stories.filter((s) => epicOf(s) === epicId);
  if (!inEpic.length) return null;
  const left = inEpic.filter((s) => s.status !== "Done").length;
  return { stories: inEpic.length, left, needed: inEpic.length * AVG_TOKENS_PER_STORY, allocated: EPIC_ALLOCATION[epicId] ?? 0 };
}

/** Forecast an iteration: the stories still open times the average, against what the assignees have left. */
export function forecastIteration(stories: Story[], spent: Record<string, number>, extra: Record<string, number>) {
  const open = stories.filter((s) => s.status !== "Done");
  const needed = open.length * AVG_TOKENS_PER_STORY;
  const assignees = [...new Set(open.map((s) => s.assigneeId))];
  const available = assignees.reduce((sum, id) => {
    const w = WORKERS.find((x) => x.id === id)!;
    return sum + Math.max(0, allocationOf(w, stories).total + (extra[id] ?? 0) - (spent[id] ?? 0));
  }, 0);
  return { open: open.length, needed, available };
}

export function epicTitle(id: string) {
  return EPICS.find((e) => e.id === id)?.title ?? id;
}
