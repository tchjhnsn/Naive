// The venture's premise graph and the cells that attack it (moved out of packages/naive/src/checks/premise-lint.ts,
// EE-264). The linter's rules, its judge and its CLI stay there; what lives here is pure and reads the venture's own
// records: the graph (goals, measures, requirements, bets, exit criteria, constraints, decisions), the cells
// state(record, field, aspect) whose state is a premise to attack, and the ambiguity rate the phase gate reads, which
// is why this half sits in the engine: packages/naive/src/engine/phase-gate.ts may not import a check.
//
// Each aspect attacks one quality characteristic of ISO/IEC/IEEE 29148:2018: 5.2.5 for a characteristic of an
// individual requirement, 5.2.6 for one of a set (CHARACTERISTICS below). The two whose failure leaves a record
// readable in more than one way, unambiguous and consistent, are the ambiguity class, and ambiguityRates() reports,
// per record type, the share of the records walked that hold at least one of them.
//
// Nothing here calls a model: the judge's answers reach cells() as data (Judged), and with no judge the word list and
// Jaccard decide as they did before.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ventureFile } from "../core/venture-paths.ts";
import { decisions, decisionFiles } from "./decisions.ts";
import { claimGaps, statusOf } from "./bets.ts";
import type { Bet, Constraints, DecisionRecord, ExitCriteria, Goal, Requirement, Venture } from "../records/types/records.d.ts";
import { nowMs } from "../platform/clock.ts";

/** One aspect of a premise: the rule ids of the premise lint. */
export type Aspect = "undefined-term" | "unmeasurable" | "no-owner" | "unsupported-premise" | "no-counter-evidence" | "orphan" | "conflict" | "dependency" | "phase-mismatch";
/** The kinds of record the walk attacks. */
export type Kind = "goal" | "requirement" | "criterion" | "constraint" | "decision" | "bet";
// Where a graph node came from: its logical path, and whether it is a held draft.
type Mark = { _rel: string, _draft: boolean };
type Measure = NonNullable<Goal["measures"]>[number] & { goal: string };
type Criterion = ExitCriteria["criteria"][number] & { phase: ExitCriteria["phase"] } & Mark;
/** The venture's premise graph, as graph() builds it from the records. */
export type PremiseGraph = {
  goals: (Goal & Mark)[],
  measures: Map<string, Measure>,
  requirements: (Requirement & Mark)[],
  // Deleted requirements: kept so a child can say who deleted its parent, never linted.
  deleted: (Requirement & Mark)[],
  bets: (Bet & Mark)[],
  criteria: Criterion[],
  constraints: (Constraints["must_not"][number] & Mark)[],
  decisions: (DecisionRecord & { _rel: string })[],
  functions: unknown[],
  decisionIds: Set<string>,
  phase: Venture["phase"] | undefined,
};
// What a cell needs from the record it is about.
type Node = { id: string, phase?: string, _draft?: boolean };
// The values a cell is filled with, beyond its record, field and aspect.
type Fill = { term?: string, detail?: string, claim?: string, expected?: string, phase?: string, other?: string, later?: string, deleted_by?: string | null };
/** One state(record, field, aspect) whose state is a premise to attack. */
export type Cell = { kind: Kind, record: string, field: string, aspect: Aspect } & Fill & { links: string[], draft: boolean } & Asked;
/** Whether the judge made a cell (EE-262): its probability, and band when it fell between the lines, which caps the finding at warn. */
export type Asked = { by?: "judge", p?: number, band?: boolean };
/** One statement the vague Noul is asked about. */
export type Statement = { key: string, record: string, field: string, text: string, parents: string };
/** One pair on the Jaccard short list that the pair Choice is asked about. */
export type PairCandidate = { key: string, a: string, b: string, textA: string, textB: string, overlap: number };
/** The judge's answers, as cells() reads them: by statement key and by pair key. Empty when no judge was asked. */
export type Judged = {
  vague: ReadonlyMap<string, { call: "yes" | "no" | "unsure", p: number, term: string | null }>,
  pairs: ReadonlyMap<string, { choice: string | null, p: number | null, sure: boolean }>,
};
export const NO_JUDGE: Judged = { vague: new Map(), pairs: new Map() };
/** Pairs at or above this Jaccard are asked about; the code rule with no judge stays 0.6. */
export const SHORTLIST = 0.3;
type Entry = { rel: string, rec: unknown, draft: boolean };

export const PHASES = ["discovery", "validation", "beachhead", "scale", "platform"];

// The aspects, each a rule id. ask(cell) is the formula that turns a filled cell into a question.
export const ASPECTS: Record<Aspect, { description: string, ask: (c: Cell) => string }> = {
  "undefined-term": { description: "A vague word with no definition or threshold in the record or its parents", ask: (c) => c.term ? `What exactly does "${c.term}" mean in ${c.record}.${c.field}, and what threshold separates it from its opposite?` : `Which term in ${c.record}.${c.field} has no definition or threshold, and what threshold separates it from its opposite?` },
  "unmeasurable": { description: "No verified_by, measure or evidence path", ask: (c) => `How would anyone know ${c.record}.${c.field} holds? ${c.detail}` },
  "no-owner": { description: "No owner or decider", ask: (c) => `Who owns ${c.record}${c.field ? ` (${c.field})` : ""}, and who decides when it changes?` },
  "unsupported-premise": { description: "A claim with no evidence or reason cited", ask: (c) => `What evidence or reason supports ${c.record}.${c.field}: "${c.claim}"?` },
  "no-counter-evidence": { description: "A claim nobody looked for evidence against, or with no rival considered", ask: (c) => `What evidence against ${c.record} was looked for, and ${c.detail}` },
  "orphan": { description: "No parent link where one is expected", ask: (c) => `Which ${c.expected} does ${c.record} serve? ${c.field} links to none.` },
  "conflict": { description: "Disagrees with a sibling or parent", ask: (c) => `${c.detail} Which one is wrong?` },
  "dependency": { description: "A circular or missing dependency", ask: (c) => `${c.record}.${c.field} ${c.detail}: what should it depend on instead?` },
  "phase-mismatch": { description: "Must hold later than an exit criterion that relies on it", ask: (c) => `${c.record} is needed to leave ${c.phase}, but ${c.other} only must hold by ${c.later}. Which phase is right?` },
};

// Vague words: grading or sufficiency language that needs a definition or a number to be checkable.
export const VAGUE = ["moderate", "enough", "sufficient", "stable", "good", "reliable", "rely", "confident", "significant", "strong", "many", "few", "adequate", "reasonable", "robust", "fast", "quickly", "scalable", "simple", "easy", "mature", "solid", "near-term", "soon", "large", "small", "meaningful", "regularly", "month over month"];

/** The ids the premise lint gives its own decisions, which are its output and not premises of the venture. */
export const OWN_ID = /^premise-[0-9a-f]{10}$/;

const load = (f: string): unknown => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasWord = (text: string | undefined, w: string) => new RegExp(`(^|[^\\p{L}\\p{N}-])${esc(w)}(?=$|[^\\p{L}\\p{N}-])`, "iu").test(text ?? "");
/** The distinct words of three letters or more in a value, lowercased. */
export const words = (s: unknown) => new Set(String(s ?? "").toLowerCase().match(/[a-z0-9]{3,}/g) ?? []);
const listed = (xs: string[]) => xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs.join("");
const jaccard = (a: unknown, b: unknown) => { const A = words(a), B = words(b); if (!A.size || !B.size) return 0; let n = 0; for (const x of A) if (B.has(x)) n++; return n / (A.size + B.size - n); };

// ---- Records ---------------------------------------------------------------------------------

// Drafts are held in _drafts/ as <logical path with / as __>.draft.
function drafts(dir: string): Entry[] {
  const d = ventureFile(dir, "_drafts");
  if (!existsSync(d)) return [];
  return readdirSync(d).filter((f) => f.endsWith(".draft")).map((f) => ({ rel: f.replace(/\.draft$/, "").split("__").join("/"), rec: load(join(d, f)), draft: true })).filter((x) => x.rec);
}
function canonical(dir: string): Entry[] {
  const out: Entry[] = [];
  const add = (rel: string) => { const r = load(ventureFile(dir, rel)); if (r) out.push({ rel, rec: r, draft: false }); };
  for (const sub of ["foundation/goals", "foundation/requirements", "foundation/exit-criteria", "foundation/bets"]) {
    const d = ventureFile(dir, sub);
    if (existsSync(d)) for (const f of readdirSync(d).filter((f) => f.endsWith(".json")).sort()) add(`${sub}/${f}`);
  }
  if (existsSync(ventureFile(dir, "foundation/constraints.json"))) add("foundation/constraints.json");
  return out;
}
/** The venture's premise graph: goals, measures, requirements, exit criteria, constraints and decisions. */
export function graph(dir: string, { includeDrafts = false }: { includeDrafts?: boolean } = {}): PremiseGraph {
  const byRel = new Map<string, Entry>();
  for (const x of canonical(dir)) byRel.set(x.rel, x);
  if (includeDrafts) for (const x of drafts(dir)) if (/^foundation\//.test(x.rel)) byRel.set(x.rel, x); // a draft stands for the record it would become
  // decisionIds and phase are filled in below, after the records.
  const g: PremiseGraph = { goals: [], measures: new Map(), requirements: [], deleted: [], bets: [], criteria: [], constraints: [], decisions: [], functions: [], decisionIds: new Set(), phase: undefined };
  // Each record is read as the type its folder holds.
  for (const { rel, rec, draft } of byRel.values()) {
    if (rel.startsWith("foundation/goals/")) { const goal = rec as Goal; g.goals.push({ ...goal, _rel: rel, _draft: draft }); for (const m of goal.measures ?? []) g.measures.set(`${goal.id}/${m.id}`, { ...m, goal: goal.id }); }
    else if (rel.startsWith("foundation/requirements/")) { const req = rec as Requirement; (req.status === "deleted" ? g.deleted : g.requirements).push({ ...req, _rel: rel, _draft: draft }); } // a deleted requirement is no premise
    else if (rel.startsWith("foundation/bets/")) g.bets.push({ ...(rec as Bet), _rel: rel, _draft: draft });
    else if (rel.startsWith("foundation/exit-criteria/")) { const exit = rec as ExitCriteria; for (const c of exit.criteria ?? []) g.criteria.push({ ...c, phase: exit.phase, _rel: rel, _draft: draft }); }
    else if (rel === "foundation/constraints.json") for (const c of (rec as Constraints).must_not ?? []) g.constraints.push({ ...c, _rel: rel, _draft: draft });
  }
  // Decisions this linter drafted are its own output, not premises of the venture.
  for (const rel of decisionFiles(dir)) {
    const rec = load(ventureFile(dir, rel)) as DecisionRecord | null;
    if (rec?.id && !OWN_ID.test(rec.id)) g.decisions.push({ ...rec, _rel: rel });
  }
  // A parent may be any decision decisions.ts resolves: the linter's own, the roots, a foundation statement.
  g.decisionIds = new Set(decisions(dir, nowMs()).decisions.map((d: { id: string }) => d.id));
  const v = (load(ventureFile(dir, "venture.json")) ?? {}) as Partial<Venture>;
  // An older venture.json lists its functions as an array of ids or { id } objects.
  const fns: unknown = v.functions;
  g.functions = Array.isArray(fns) ? fns.map((f: unknown) => (f as { id?: unknown }).id ?? f) : Object.keys(v.functions ?? {});
  g.phase = v.phase;
  return g;
}

// A route per record, so a finding names what it is about and `naive lint premises <route>` can filter.
export const routeOf: Record<Kind, (r: Node) => string> = {
  goal: (r) => `foundation/goals/${r.id}`,
  requirement: (r) => `foundation/requirements/${r.id}`,
  criterion: (r) => `foundation/exit-criteria/${r.phase}#${r.id}`,
  constraint: (r) => `foundation/constraints#${r.id}`,
  bet: (r) => `foundation/bets/${r.id}`,
  decision: (r) => `decisions/${r.id}`,
};

// ---- Cells and the formula -------------------------------------------------------------------

/** Generates the cells: every (record, field, aspect) whose state is a premise to attack, reading the judge's answers as data. No model. */
export const cells = (g: PremiseGraph, judged: Judged = NO_JUDGE): Cell[] => walk(g, judged).cells;
/** The statements and the short-listed pairs the judge is asked about, from the same walk as cells(). Pure. */
export const asked = (g: PremiseGraph): { statements: Statement[], pairs: PairCandidate[] } => { const w = walk(g, NO_JUDGE); return { statements: w.statements, pairs: w.pairs }; };
/** One record the walk read, whether or not it holds a cell. */
export type Walked = { kind: Kind, record: string, draft: boolean };
/** Every record the walk reads, once each: the denominator of a rate over the records. Pure. */
export const walked = (g: PremiseGraph): Walked[] => walk(g, NO_JUDGE).records;

function walk(g: PremiseGraph, judged: Judged): { cells: Cell[], statements: Statement[], pairs: PairCandidate[], records: Walked[] } {
  const out: Cell[] = [], statements: Statement[] = [], pairs: PairCandidate[] = [], records: Walked[] = [], seen = new Set<string>();
  const cell = (kind: Kind, rec: Node, field: string, aspect: Aspect, fill: Fill = {}, links: string[] = [], by: Asked = {}) => out.push({ kind, record: routeOf[kind](rec), field, aspect, ...fill, links, draft: !!rec._draft, ...by });
  // The roster: one entry per record read, so a rate has a denominator even where there is no cell.
  const note = (kind: Kind, rec: Node) => { const record = routeOf[kind](rec); if (seen.has(`${kind}|${record}`)) return; seen.add(`${kind}|${record}`); records.push({ kind, record, draft: !!rec._draft }); };
  const goalOf = (id: string | undefined) => g.goals.find((x) => x.id === id);
  // Measures are keyed <goal>/<measure>. A bare measure id resolves only when exactly one goal has it.
  const measuresNamed = (id: string): Measure[] => { const m = g.measures.get(id); return m ? [m] : [...g.measures.values()].filter((x) => x.id === id); };
  const measureOf = (id: string) => { const ms = measuresNamed(id); return ms.length === 1 ? ms[0] : undefined; };
  // One spelling per measure, so a/count and a unique bare count compare equal. An ambiguous id stays as written.
  const measureKey = (id: string) => { const m = measureOf(id); return m ? `${m.goal}/${m.id}` : id; };
  const ambiguity = (route: string, verb: string, id: string) => `${route} ${verb} measure ${id}, which goals ${listed(measuresNamed(id).map((m) => m.goal))} share; name it as <goal>/${id}.`;
  const resolves = (id: string) => !!(goalOf(id) || measuresNamed(id).length || g.requirements.some((r) => r.id === id));

  // The text a record inherits from its parents: a vague word defined there is defined here.
  const parentsText = (ids: string[] | undefined) => (ids ?? []).map((id) => { const goal = goalOf(id) ?? goalOf(measureOf(id)?.goal); const m = measureOf(id); return JSON.stringify(goal ?? {}) + JSON.stringify(m ?? {}); }).join(" ");
  const defined = (term: string, ownText: string, parentText: string) => {
    const both = `${ownText} ${parentText}`;
    // A definition says what the term means, or puts a number or unit beside it.
    return new RegExp(`${esc(term)}[^.]{0,40}(means|is defined|=|:\\s*\\d|\\d+\\s*(%|percent|of \\d))`, "i").test(both)
      || new RegExp(`\\b(define|definition of)\\b[^.]{0,20}${esc(term)}`, "i").test(both);
  };
  const vague = (kind: Kind, rec: Node, field: string, text: string | undefined, parentIds: string[] | undefined) => {
    let listed = false;
    for (const term of VAGUE) if (hasWord(text, term) && !defined(term, JSON.stringify(rec), parentsText(parentIds))) { listed = true; cell(kind, rec, field, "undefined-term", { term }, parentIds ?? []); }
    if (!text) return;
    const key = `${routeOf[kind](rec)}|${field}`;
    statements.push({ key, record: routeOf[kind](rec), field, text, parents: parentsText(parentIds) });
    // The judge adds what the word list missed; a clear no or a listed word leaves the list's answer.
    const j = judged.vague.get(key);
    if (!listed && j && j.call !== "no") cell(kind, rec, field, "undefined-term", j.term ? { term: j.term } : {}, parentIds ?? [], { by: "judge", p: j.p, ...(j.call === "unsure" ? { band: true } : {}) });
  };
  // A pair of statements: on the short list at SHORTLIST, settled by the judge when it is sure, else by Jaccard 0.6.
  const pair = (a: { route: string, text: string | undefined }, b: { route: string, text: string | undefined }, restates: () => void, contradicts: (p: number) => void) => {
    const overlap = jaccard(a.text, b.text);
    if (overlap < SHORTLIST) return;
    const key = `${a.route}|${b.route}`;
    pairs.push({ key, a: a.route, b: b.route, textA: a.text ?? "", textB: b.text ?? "", overlap });
    const j = judged.pairs.get(key);
    if (j?.sure) { if (j.choice === "same") restates(); else if (j.choice === "contradicts") contradicts(j.p ?? 0); return; }
    if (overlap >= 0.6) restates();
  };

  // Goals
  for (const goal of g.goals) {
    note("goal", goal);
    vague("goal", goal, "statement", goal.statement, []);
    if (!goal.owner) cell("goal", goal, "owner", "no-owner");
    if (!(goal.measures ?? []).length) cell("goal", goal, "measures", "unmeasurable", { detail: "It has no measures, so no exit criterion can serve it and no requirement can be checked against it." });
    for (const m of goal.measures ?? []) if (m.target === undefined) cell("goal", goal, `measures.${m.id}`, "unmeasurable", { detail: `Measure ${m.id} has no target.` });
    if (!goal.why && !goal.decision) cell("goal", goal, "statement", "unsupported-premise", { claim: goal.statement });
    if (typeof goal.horizon === "string" && !/^\d{4}(-\d\d){0,2}$/.test(goal.horizon) && !PHASES.includes(goal.horizon) && goal.horizon !== "open") cell("goal", goal, "horizon", "undefined-term", { term: goal.horizon }, []);
  }

  // Requirements
  const goalText = g.goals.map((x) => JSON.stringify(x)).join(" ").toLowerCase();
  const reqGraph = new Map(g.requirements.map((r): [string, string[]] => [r.id, (r.derives_from ?? []).filter((d) => g.requirements.some((x) => x.id === d))]));
  for (const r of g.requirements) {
    note("requirement", r);
    const parents = r.derives_from ?? [];
    vague("requirement", r, "statement", r.statement, parents);
    if (!parents.length) cell("requirement", r, "derives_from", "orphan", { expected: "goal or measure" });
    const missing = parents.filter((d) => !resolves(d));
    const allMissing = missing.length > 0 && missing.length === parents.length;
    if (allMissing) cell("requirement", r, "derives_from", "orphan", { expected: "goal or measure" }, missing);
    // A deleted parent always says who deleted it, even when it was the only parent; any other missing parent is a
    // dependency only when some parent survives (the orphan above already covers the rest).
    for (const d of missing) {
      const gone = g.deleted.find((x) => x.id === d);
      if (gone) cell("requirement", r, "derives_from", "dependency", { detail: `derives from ${d}, which ${gone.deleted?.by ?? "someone"} deleted: ${gone.deleted?.why ?? ""}`.trim(), deleted_by: gone.deleted?.by ?? null }, [d]);
      else if (!allMissing) cell("requirement", r, "derives_from", "dependency", { detail: `derives from ${d}, which is no goal, measure or requirement` }, [d]);
    }
    if (missing.length === parents.length && parents.length) cell("requirement", r, "statement", "unsupported-premise", { claim: r.statement }, parents);
    for (const d of parents) if (!goalOf(d) && !g.requirements.some((x) => x.id === d) && measuresNamed(d).length > 1) cell("requirement", r, `derives_from.${d}`, "conflict", { detail: ambiguity(routeOf.requirement(r), "derives from", d) }, [d]);
    if (!r.verified_by) cell("requirement", r, "verified_by", "unmeasurable", { detail: "It has no verified_by: no check, evidence or person." });
    else if (!r.verified_by.ref) cell("requirement", r, "verified_by", "unmeasurable", { detail: `verified_by is a ${r.verified_by.kind} with no ref.` });
    else if (r.verified_by.kind === "person") cell("requirement", r, "verified_by", "unmeasurable", { detail: `Only ${r.verified_by.ref}'s judgment verifies it; what would ${r.verified_by.ref} look at?` }, [r.verified_by.ref]);
    if (r.verified_by?.kind === "person" && !r.verified_by.ref) cell("requirement", r, "verified_by", "no-owner");
    if (!r.owner) cell("requirement", r, "owner", "no-owner");
    if (!r.must_hold_by) cell("requirement", r, "must_hold_by", "unmeasurable", { detail: "It has no must_hold_by, so no phase gate checks it." });
    // A weight-3 requirement constraining a function no goal names.
    if (r.weight === 3) for (const f of r.constrains ?? []) if (!hasWord(goalText, f)) cell("requirement", r, `constrains.${f}`, "conflict", { detail: `${routeOf.requirement(r)} has weight 3 and constrains ${f}, but no goal names ${f}.` }, [f]);
    for (const f of r.constrains ?? []) if (g.functions.length && !g.functions.includes(f)) cell("requirement", r, `constrains.${f}`, "dependency", { detail: `constrains ${f}, which is not a function in venture.json` }, [f]);
    // Cycle through requirement-to-requirement derivations.
    const seen = new Set<string>(); const stack = [...(reqGraph.get(r.id) ?? [])];
    while (stack.length) { const x = stack.pop(); if (x === undefined) break; if (x === r.id) { cell("requirement", r, "derives_from", "dependency", { detail: "derives, through other requirements, from itself" }); break; } if (seen.has(x)) continue; seen.add(x); stack.push(...(reqGraph.get(x) ?? [])); }
  }

  // Bets (EE-221). A bet is a claim the strategy rests on, so every aspect that attacks a premise attacks it: the
  // words it uses, whether anyone could tell it was wrong, what it rests on, and whether anybody looked for
  // evidence against it. Nothing here supplies a threshold or a probability, and nothing here rules on whether a
  // bet is true: each cell is a question for the person who owns it.
  const betIds = new Set(g.bets.map((b) => b.id));
  for (const b of g.bets) {
    note("bet", b);
    const premises = b.premises ?? [];
    vague("bet", b, "statement", b.statement, premises);
    if (!b.owner) cell("bet", b, "owner", "no-owner");
    const gaps = claimGaps(b);
    if (gaps.length) cell("bet", b, b.kind === "selection-rule" ? "rule" : "claim", "unmeasurable", { detail: `${gaps.join("; ")}.` });
    if (b.kind !== "selection-rule" && !b.falsified_by) cell("bet", b, "falsified_by", "unmeasurable", { detail: "Nothing is named that would show it wrong, so no observation can count against it." });
    if (!(b.confidence ?? []).length) cell("bet", b, "confidence", "unmeasurable", { detail: "Nobody has put odds on it, so nothing can be scored afterwards; only a person sets them (naive bets confidence)." });
    if (!(b.evidence ?? []).length && !premises.length) cell("bet", b, "statement", "unsupported-premise", { claim: b.statement });
    // The attack: evidence against, and a rival the evidence could separate it from (Platt 1964, Heuer).
    const against = (b.evidence ?? []).filter((e) => !e.supports);
    if (!against.length || !(b.rivals ?? []).length) {
      const what = !against.length && !(b.rivals ?? []).length ? "which rival claim was ruled out? It has no evidence against it and no rival."
        : !against.length ? `which rival claim was ruled out? It names ${(b.rivals ?? []).length} rival(s) and no evidence against it.`
        : "which rival claim was ruled out? It has evidence against it and names no rival.";
      cell("bet", b, "evidence", "no-counter-evidence", { detail: what });
    }
    if (!(b.used_by ?? []).length && !g.bets.some((x) => (x.premises ?? []).includes(b.id))) cell("bet", b, "used_by", "orphan", { expected: "goal, requirement or bet" });
    for (const p of premises) {
      if (!betIds.has(p)) { cell("bet", b, "premises", "dependency", { detail: `rests on ${p}, which is no bet here` }, [p]); continue; }
      const premise = g.bets.find((x) => x.id === p);
      const stands = premise ? statusOf(premise) : null;
      if (stands === "weakened" || stands === "refuted") cell("bet", b, "premises", "conflict", { detail: `${routeOf.bet(b)} rests on ${p}, which a person found ${stands}.` }, [p]);
    }
    // Cycle through premises.
    const seen = new Set<string>(); const stack = [...premises];
    while (stack.length) { const x = stack.pop(); if (x === undefined) break; if (x === b.id) { cell("bet", b, "premises", "dependency", { detail: "rests, through other bets, on itself" }); break; } if (seen.has(x)) continue; seen.add(x); stack.push(...(g.bets.find((y) => y.id === x)?.premises ?? [])); }
  }
  // One claim per bet: two bets whose statements restate each other mean one of them is not singular.
  for (let i = 0; i < g.bets.length; i++) for (let j = i + 1; j < g.bets.length; j++) {
    const a = g.bets[i], b = g.bets[j], ja = judged.pairs.get(`${routeOf.bet(a)}|${routeOf.bet(b)}`);
    const by: Asked = ja?.sure ? { by: "judge", p: ja.p ?? 0 } : ja ? { band: true } : {};
    pair({ route: routeOf.bet(a), text: a.statement }, { route: routeOf.bet(b), text: b.statement },
      () => cell("bet", b, "statement", "conflict", { detail: `${routeOf.bet(b)} restates ${routeOf.bet(a)}, so one of the two is not one claim, or one of them is the other's premise.` }, [routeOf.bet(a)], by),
      () => cell("bet", b, "statement", "conflict", { detail: `${routeOf.bet(b)} contradicts ${routeOf.bet(a)}, so both cannot hold.` }, [routeOf.bet(a)], by));
  }

  // Exit criteria
  for (const c of g.criteria) {
    note("criterion", c);
    const serves = c.serves ?? [];
    vague("criterion", c, "statement", c.statement, serves);
    if (!serves.length) cell("criterion", c, "serves", "orphan", { expected: "goal measure" });
    for (const s of serves) if (!measureOf(s)) {
      const goal = goalOf(s);
      cell("criterion", c, `serves.${s}`, "conflict", { detail: measuresNamed(s).length > 1 ? ambiguity(routeOf.criterion(c), "serves", s) : goal ? `${routeOf.criterion(c)} serves ${s}, a goal, not one of its measures.` : `${routeOf.criterion(c)} serves measure ${s}, but no goal has that measure.` }, [s]);
    }
    const targets = serves.map(measureOf).filter((m) => m?.target !== undefined);
    // An ambiguous id already has its conflict: which target applies is unknown, not missing.
    const ambiguous = serves.some((s) => measuresNamed(s).length > 1);
    if (!c.evidence && !c.met?.evidence && !targets.length && !ambiguous) cell("criterion", c, "statement", "unmeasurable", { detail: "It names no evidence, and the measures it serves have no target." }, serves);
    // Phase mismatch: a requirement it relies on (shared measure, or the same claim in other words) must hold later.
    const served = new Set(serves.map(measureKey)), at = PHASES.indexOf(c.phase);
    for (const r of g.requirements) {
      if (!r.must_hold_by || at < 0) continue;
      const relies = (r.derives_from ?? []).some((d) => served.has(measureKey(d))) || serves.includes(r.id) || jaccard(c.statement, r.statement) >= 0.5;
      if (relies && PHASES.indexOf(r.must_hold_by) > at) cell("criterion", c, "phase", "phase-mismatch", { phase: c.phase, other: routeOf.requirement(r), later: r.must_hold_by }, [routeOf.requirement(r)]);
    }
  }
  // Sibling conflict: two criteria in different phases stating the same thing.
  for (let i = 0; i < g.criteria.length; i++) for (let j = i + 1; j < g.criteria.length; j++) {
    const a = g.criteria[i], b = g.criteria[j];
    if (a.phase === b.phase) continue;
    const ja = judged.pairs.get(`${routeOf.criterion(a)}|${routeOf.criterion(b)}`);
    const by: Asked = ja?.sure ? { by: "judge", p: ja.p ?? 0 } : ja ? { band: true } : {};
    pair({ route: routeOf.criterion(a), text: a.statement }, { route: routeOf.criterion(b), text: b.statement },
      () => cell("criterion", b, "statement", "conflict", { detail: `${routeOf.criterion(b)} restates ${routeOf.criterion(a)} in a different phase.` }, [routeOf.criterion(a)], by),
      () => cell("criterion", b, "statement", "conflict", { detail: `${routeOf.criterion(b)} contradicts ${routeOf.criterion(a)}, an exit criterion of another phase, so both cannot hold.` }, [routeOf.criterion(a)], by));
  }

  // Constraints
  for (const k of g.constraints) {
    note("constraint", k);
    if (!k.why && !k.source) cell("constraint", k, "statement", "unsupported-premise", { claim: k.statement });
    else if (!k.why) cell("constraint", k, "why", "unsupported-premise", { claim: k.statement }, k.source ? [k.source] : []);
    vague("constraint", k, "statement", k.statement, []);
  }

  // Decisions
  const ids = new Map(g.decisions.map((d): [string, PremiseGraph["decisions"][number]] => [d.id, d]));
  for (const d of g.decisions) {
    note("decision", d);
    if (d.status === "decided" && !(d.decided_by ?? d.provenance?.approved_by)) cell("decision", d, "decided_by", "no-owner");
    if (d.status === "decided" && !(d.reasons ?? []).length) cell("decision", d, "answer", "unsupported-premise", { claim: typeof d.answer === "string" ? d.answer : JSON.stringify(d.answer ?? null) });
    vague("decision", d, "question", d.question, []);
    if (d.parent && !g.decisionIds.has(d.parent)) cell("decision", d, "parent", "dependency", { detail: `names parent ${d.parent}, which is no decision here` }, [d.parent]);
    for (const u of d.unlocks ?? []) if (typeof u === "string" && !g.decisionIds.has(u)) cell("decision", d, "unlocks", "dependency", { detail: `unlocks ${u}, which is no decision here` }, [u]);
    const seen = new Set([d.id]); let p = d.parent;
    while (p && ids.has(p)) { if (seen.has(p)) { cell("decision", d, "parent", "dependency", { detail: "is, through its parents, its own ancestor" }); break; } seen.add(p); p = ids.get(p)?.parent; }
  }
  return { cells: out, statements, pairs, records };
}

// ---- The ambiguity rate (EE-264) -------------------------------------------------------------

/**
 * The quality characteristic each aspect attacks, from ISO/IEC/IEEE 29148:2018: a characteristic of an individual
 * requirement (5.2.5) or of a set of requirements (5.2.6). `no-owner` maps to none, because ownership is a
 * requirement attribute there and not a quality characteristic; the aspect still holds, it is just not the
 * standard's.
 */
export const CHARACTERISTICS: Readonly<Record<Aspect, { characteristic: string | null, scope: "individual" | "set" | null }>> = Object.freeze({
  "undefined-term": { characteristic: "unambiguous", scope: "individual" },
  "conflict": { characteristic: "consistent", scope: "set" },
  "unmeasurable": { characteristic: "verifiable", scope: "individual" },
  "orphan": { characteristic: "necessary", scope: "individual" },
  "unsupported-premise": { characteristic: "correct", scope: "individual" },
  "no-counter-evidence": { characteristic: "able to be validated", scope: "set" },
  "dependency": { characteristic: "complete", scope: "set" },
  "phase-mismatch": { characteristic: "feasible", scope: "set" },
  "no-owner": { characteristic: null, scope: null },
});

/** The characteristics whose failure leaves a record readable in more than one way. */
export const AMBIGUOUS_CHARACTERISTICS: readonly string[] = ["unambiguous", "consistent"];
/** The aspects an ambiguity rate counts: a word with no definition, and a statement or an id that disagrees with another. */
export const AMBIGUITY: readonly Aspect[] = Object.keys(CHARACTERISTICS).filter((a) => AMBIGUOUS_CHARACTERISTICS.includes(CHARACTERISTICS[a as Aspect].characteristic ?? "")) as Aspect[];

/** The ambiguity class as a report names it: each aspect with the characteristic it attacks and where the standard states it. */
export const AMBIGUITY_CLASS: readonly { aspect: Aspect, characteristic: string, clause: string }[] =
  AMBIGUITY.map((a) => ({ aspect: a, characteristic: CHARACTERISTICS[a].characteristic ?? "", clause: CHARACTERISTICS[a].scope === "set" ? "ISO/IEC/IEEE 29148:2018 5.2.6" : "ISO/IEC/IEEE 29148:2018 5.2.5" }));

/** The data-model record type each kind of record the walk reads is written as, so a rate is named per record type. */
export const RECORD_TYPES: Readonly<Record<Kind, string>> = Object.freeze({
  goal: "goal", requirement: "requirement", bet: "bet", criterion: "exit-criteria", constraint: "constraints", decision: "decision-record",
});

/** One record type's ambiguity rate. `rate` is null when the venture holds no record of the type. */
export type AmbiguityRate = { record_type: string, kind: Kind, linted: number, ambiguous: number, rate: number | null, aspects: Aspect[] };

/** A rate rounded the way it is reported, so the number read is the number compared. */
export const rateOf = (ambiguous: number, linted: number): number | null => linted ? Math.round((ambiguous / linted) * 1000) / 1000 : null;

/**
 * Per record type, the share of the records read that hold at least one ambiguity-class cell: `ambiguous` over
 * `linted`, rounded to three places. Pure: `cs` are the cells the caller already has, so the count follows whatever
 * the caller asked (the judge's cells included when it was asked) and no rule level enters it, which means a rule set
 * off under `premise_lint.rules` does not lower the rate. A record type with no record reads null, not zero.
 */
export function ambiguityRates(g: PremiseGraph, cs: readonly { record: string, aspect: Aspect }[]): AmbiguityRate[] {
  const hit = new Map<string, Set<Aspect>>();
  for (const c of cs) {
    if (!AMBIGUITY.includes(c.aspect)) continue;
    const at = hit.get(c.record) ?? new Set<Aspect>();
    at.add(c.aspect);
    hit.set(c.record, at);
  }
  const roster = walked(g);
  return (Object.keys(RECORD_TYPES) as Kind[]).map((kind) => {
    const mine = roster.filter((r) => r.kind === kind);
    const aspects = new Set<Aspect>();
    let ambiguous = 0;
    for (const r of mine) { const at = hit.get(r.record); if (!at) continue; ambiguous++; for (const a of at) aspects.add(a); }
    return { record_type: RECORD_TYPES[kind], kind, linted: mine.length, ambiguous, rate: rateOf(ambiguous, mine.length), aspects: [...aspects].sort() };
  });
}
