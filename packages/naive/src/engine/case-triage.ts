// Customer case triage (EE-258): the runtime of the customer-service case-triage workflow's judge steps, classify and
// route. One request per case through the judge seam (EE-252), with its questions in case-triage.questions.json beside
// this module (EE-253):
//
//   severity        a Score on the bug scale, lowest first: P3, P2, P1, P0
//   reason          a Choice over the policy's reasons, or DEFAULT_REASONS when the venture keeps none
//   concerns        a Choice over the venture's live and building capabilities, its open bugs, and none
//   earlier-case    a same, related or different Choice per candidate case; code draws the candidates first, at most
//                   MAX_CANDIDATES, from the other cases that are open or from the same customer, by shared terms
//   escalate        one Noul per entry of the policy's escalate_when list
//   route           a Choice: defect, buying interest or neither
//
//   caseRequest(c, context)            pure: the judge request
//   decideCase(c, answers, context)    pure: the labels, the proposed case record, the route, the escalations
//   caseContext(dir, id)               an Effect over VentureFs: the case and what it is judged against
//   triageCase(dir, id)                asks through the seam and decides
//
// It writes nothing. A label sets a field of the proposed record only when its confidence is at or above the yes line;
// anything less is left for the agent or the founder. An escalation rule at or above the no line, or one the judge did
// not answer, sends the case to a person, who decides the escalation (check-escalation is a person's step). With no
// judge or no consent, nothing is set, every escalation rule is unchecked, and withheld says why: the agent classifies
// the case as it did before this runtime.

import { join } from "node:path";
import { Effect } from "effect";
import { NotFound } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runPromise } from "../core/effect/run.ts";
import type { JudgeAnswer, JudgeQuestion } from "../core/judge-protocol.ts";
import { lineOf, question, questionsBeside } from "../core/judge-questions.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { judge, JudgeWithheld } from "./caching.ts";
import { terms } from "./workspace.ts";
import type { Bug, ProductCapability, SupportCase, SupportPolicy } from "../records/types/records.d.ts";

const QUESTIONS = questionsBeside(import.meta.url, "case-triage");
export const LINE = { yes: lineOf(QUESTIONS).yes, no: lineOf(QUESTIONS).no ?? 1 - lineOf(QUESTIONS).yes };
export const MAX_CANDIDATES = 3;
/** The Score's levels, lowest first, as the bug scale names them. */
export const SEVERITIES = ["P3", "P2", "P1", "P0"] as const;
export const ROUTES = ["defect", "buying interest", "neither"] as const;
export const NONE = "none";
/**
 * The contact reasons asked when the venture's support policy lists none: an unvalidated default, which the policy's
 * own reasons replace whole.
 */
export const DEFAULT_REASONS: Readonly<Record<string, string>> = {
  "how-to": "How to do something with the product",
  "account-access": "Signing in, passwords, seats and account settings",
  "billing": "Charges, invoices, plans, refunds and payment",
  "defect": "Something does not work as it should",
  "feature-request": "Asking for something the product does not do",
  "cancellation": "Leaving, pausing or downgrading",
  "other": "None of the above",
};

/** What a case is judged against. */
export type CaseContext = {
  reasons: Readonly<Record<string, string>>;
  /** Whether the reasons are the policy's own (else DEFAULT_REASONS). */
  reasons_from: "policy" | "default";
  capabilities: readonly Pick<ProductCapability, "id" | "name" | "summary">[];
  bugs: readonly Pick<Bug, "id" | "title" | "capability">[];
  /** The other cases duplicate candidates are drawn from. */
  cases: readonly Pick<SupportCase, "id" | "summary" | "customer" | "status">[];
  escalate_when: readonly string[];
};
export type Request = { state: Record<string, unknown>; questions: Record<string, JudgeQuestion> };
export type CaseLabel = { key: string; kind: JudgeQuestion["type"]; value: string | number | null; p: number | null; sure: boolean };
export type CaseTriage = {
  case: string;
  labels: CaseLabel[];
  /** The case record with every sure label written in. The agent or a person writes it through the router. */
  proposed: SupportCase;
  /** The fields the proposal changed. */
  changed: string[];
  route: (typeof ROUTES)[number] | null;
  /** The escalation rules at or above the no line, or not answered. A person decides each one. */
  escalate: string[];
  toPerson: boolean;
  /** The keys below the line, left for the agent or the founder. */
  left: string[];
};

export const isOpenCase = (c: Pick<SupportCase, "status">): boolean => c.status === "new" || c.status === "open" || c.status === "waiting-on-customer";
const OPEN_BUG = new Set<Bug["status"]>(["open", "in-progress"]);
const words = (id: string): string => id.replace(/-/g, " ");

/** The other cases most likely to be the same issue: the same customer's first, then the most shared terms, none that share nothing. Pure. */
export function candidates(c: Pick<SupportCase, "id" | "summary" | "customer">, cases: CaseContext["cases"]): CaseContext["cases"] {
  const mine = terms(c.summary);
  return cases.filter((x) => x.id !== c.id && (isOpenCase(x) || (!!c.customer && x.customer === c.customer)))
    .map((x) => ({ x, same: !!c.customer && x.customer === c.customer, n: [...terms(x.summary)].filter((w) => mine.has(w)).length }))
    .filter((y) => y.same || y.n > 0)
    .sort((a, b) => Number(b.same) - Number(a.same) || b.n - a.n || a.x.id.localeCompare(b.x.id))
    .slice(0, MAX_CANDIDATES).map((y) => y.x);
}

/** The options of the concerns Choice: each capability and open bug by a prefixed id, and none. Pure. */
export function concerns(ctx: Pick<CaseContext, "capabilities" | "bugs">): Record<string, string> {
  return {
    ...Object.fromEntries(ctx.capabilities.map((c) => [`capability:${c.id}`, c.summary ? `${c.name}: ${c.summary}` : c.name])),
    ...Object.fromEntries(ctx.bugs.map((b) => [`bug:${b.id}`, b.title])),
    [NONE]: "None of these capabilities or bugs",
  };
}

/** The judge request for one case. The customer's id is used to draw candidates and never sent. Pure. */
export function caseRequest(c: SupportCase, ctx: CaseContext): Request {
  const cands = candidates(c, ctx.cases);
  const opts = concerns(ctx);
  const questions: Record<string, JudgeQuestion> = {
    severity: question(QUESTIONS, "severity"),
    reason: question(QUESTIONS, "reason", { reasons: ctx.reasons }),
    concerns: question(QUESTIONS, "concerns", { concerns: opts }),
    route: question(QUESTIONS, "route"),
  };
  for (const x of cands) questions[`earlier-case:${x.id}`] = question(QUESTIONS, "earlier-case", { case: x.id });
  for (const rule of ctx.escalate_when) questions[`escalate:${rule}`] = question(QUESTIONS, "escalate", { rule: words(rule) });
  const state = {
    case: { kind: c.kind, channel: c.channel, summary: c.summary, ...(c.note ? { note: c.note } : {}) },
    reasons: ctx.reasons,
    concerns: opts,
    cases: Object.fromEntries(cands.map((x) => [x.id, x.summary])),
  };
  return { state, questions };
}

const confidence = (a: JudgeAnswer | undefined): number | null => (!a ? null : a.type === "noul" ? a.noul : "confidence" in a ? a.confidence : null);

/** What the answers decide for one case. Pure: no I/O and no model. */
export function decideCase(c: SupportCase, answers: Readonly<Record<string, JudgeAnswer>>, ctx: CaseContext, line = LINE): CaseTriage {
  const cands = candidates(c, ctx.cases);
  const keys = ["severity", "reason", "concerns", "route", ...cands.map((x) => `earlier-case:${x.id}`), ...ctx.escalate_when.map((r) => `escalate:${r}`)];
  const labels: CaseLabel[] = keys.map((key) => {
    const a = answers[key];
    const kind: JudgeQuestion["type"] = key.startsWith("escalate:") ? "noul" : key === "severity" ? "score" : "choice";
    const p = confidence(a);
    const value = !a ? null : a.type === "choice" ? a.choice : a.type === "score" ? (SEVERITIES[a.score] ?? null) : a.type === "noul" ? a.noul : null;
    // An escalation Noul is sure only as a clear no; anything else is a person's to look at.
    const sure = p !== null && value !== null && (kind === "noul" ? p <= line.no : p >= line.yes);
    return { key, kind, value, p, sure };
  });
  const sure = (key: string): string | null => { const l = labels.find((x) => x.key === key); return l?.sure && typeof l.value === "string" ? l.value : null; };
  const proposed: SupportCase = { ...c };
  const set = <K extends keyof SupportCase>(k: K, v: SupportCase[K] | null) => { if (v !== null && v !== undefined && proposed[k] !== v) proposed[k] = v; };
  const reason = sure("reason");
  if (reason && reason in ctx.reasons) set("reason", reason);
  const severity = sure("severity");
  if (severity) set("severity", severity as SupportCase["severity"]);
  const about = sure("concerns");
  if (about?.startsWith("bug:")) set("bug", about.slice(4));
  else if (about?.startsWith("capability:")) set("capability", about.slice(11));
  const repeat = labels.filter((l) => l.key.startsWith("earlier-case:") && l.sure && l.value === "same issue").sort((a, b) => (b.p ?? 0) - (a.p ?? 0))[0];
  if (repeat) set("repeat_of", repeat.key.slice("earlier-case:".length));
  const route = sure("route") as CaseTriage["route"];
  const escalate = labels.filter((l) => l.kind === "noul" && !l.sure).map((l) => l.key.slice("escalate:".length));
  const changed = (Object.keys(proposed) as (keyof SupportCase)[]).filter((k) => proposed[k] !== c[k]);
  return { case: c.id, labels, proposed, changed, route, escalate, toPerson: escalate.length > 0, left: labels.filter((l) => l.kind !== "noul" && !l.sure).map((l) => l.key) };
}

const listJson = Effect.fnUntraced(function*<T>(dir: string, rel: string) {
  const fs = yield* VentureFs;
  const d = ventureFile(dir, rel);
  if (!(yield* fs.exists(d))) return [] as T[];
  const out: T[] = [];
  for (const name of (yield* fs.list(d)).filter((n) => n.endsWith(".json")).sort()) {
    const v = yield* readJson(join(d, name)).pipe(Effect.orElseSucceed(() => null));
    if (v && typeof v === "object") out.push(v as T);
  }
  return out;
});

/** What every case is judged against, read through VentureFs: the reasons, capabilities, open bugs, every case and the escalation rules. */
export const triageContext = Effect.fn("triageContext")(function* (dir: string) {
  const fs = yield* VentureFs;
  const policyFile = ventureFile(dir, "support/policy.json");
  const policy = (yield* fs.exists(policyFile)) ? ((yield* readJson(policyFile).pipe(Effect.orElseSucceed(() => null))) as SupportPolicy | null) : null;
  const own = policy?.reasons?.length ? Object.fromEntries(policy.reasons.map((r) => [r, words(r)])) : null;
  const ctx: CaseContext = {
    reasons: own ?? DEFAULT_REASONS,
    reasons_from: own ? "policy" : "default",
    capabilities: (yield* listJson<ProductCapability>(dir, "product/capabilities")).filter((x) => x.status !== "retired").map((x) => ({ id: x.id, name: x.name, summary: x.summary })),
    bugs: (yield* listJson<Bug>(dir, "product/bugs")).filter((b) => OPEN_BUG.has(b.status)).map((b) => ({ id: b.id, title: b.title, capability: b.capability })),
    cases: (yield* listJson<SupportCase>(dir, "support/cases")).map((x) => ({ id: x.id, summary: x.summary, customer: x.customer, status: x.status })),
    escalate_when: policy?.escalate_when ?? [],
  };
  return ctx;
});

/** Every support case record, read through VentureFs, by file name. */
export const supportCases = (dir: string) => listJson<SupportCase>(dir, "support/cases");

/** The case and what it is judged against, read through VentureFs. A missing case fails with NotFound. */
export const caseContext = Effect.fn("caseContext")(function* (dir: string, id: string) {
  const fs = yield* VentureFs;
  const file = ventureFile(dir, `support/cases/${id}.json`);
  if (!(yield* fs.exists(file))) return yield* Effect.fail(new NotFound({ what: `support case ${id}`, path: file }));
  const c = (yield* readJson(file)) as SupportCase;
  const ctx = yield* triageContext(dir);
  return { case: c, context: { ...ctx, cases: ctx.cases.filter((x) => x.id !== id) } };
});

/**
 * Asks one case's request through the judge seam and decides. It writes no record: the result carries the proposed case
 * for the agent or a person to write through the router. With no judge or no consent, nothing is set, every escalation
 * rule is unchecked and goes to a person, and withheld says why.
 */
export async function triageCase(dir: string, id: string, { cmd, send }: { cmd?: string | string[]; send?: boolean } = {}):
  Promise<CaseTriage & { model: string | null; reasons_from: CaseContext["reasons_from"]; withheld?: string }> {
  const { case: c, context } = await runPromise(caseContext(dir, id));
  try {
    const j = await judge(dir, caseRequest(c, context), { cmd, send, site: "case-triage" });
    return { ...decideCase(c, j.answers, context), model: j.model, reasons_from: context.reasons_from };
  } catch (e) {
    if (!(e instanceof JudgeWithheld)) throw e;
    return { ...decideCase(c, {}, context), model: null, reasons_from: context.reasons_from, withheld: `${e.reason}: ${e.message}. The agent classifies the case and a person checks every escalation rule.` };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, id] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!dir || !id) { console.error("usage: node packages/naive/src/engine/case-triage.ts <venture dir> <case id> [--json]"); process.exit(2); }
  const r = await triageCase(dir, id);
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else {
    if (r.withheld) console.log(`not judged: ${r.withheld}`);
    console.log(`case ${r.case}: ${r.changed.length ? `proposes ${r.changed.map((k) => `${k}=${String(r.proposed[k as keyof SupportCase])}`).join(", ")}` : "proposes no change"}`);
    if (r.route) console.log(`route: ${r.route}`);
    if (r.left.length) console.log(`left for the agent or the founder: ${r.left.join(", ")}`);
    if (r.escalate.length) console.log(`to a person, who decides the escalation: ${r.escalate.join(", ")}`);
    console.log("Nothing was written. Write the proposed case through the router: mentura support/cases/<id> write --input <file>.");
  }
}
