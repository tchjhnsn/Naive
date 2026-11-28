// Raw triage (raw capture and triage design, docs/design/RAW_TRIAGE_2026-11-09.md, "The questions" and "Deciding"):
// the questions a System 1 judge is asked about one raw entry, and the code that decides from its answers.
//
//   request(entry, context)       the judge request: { state, questions } in the judge protocol (packages/naive/src/core/judge-protocol.ts),
//                                 naming no model, as the judge seam (EE-252) asks it
//   decide(entry, answers, line)  pure: no I/O and no model; which labels are sure, what is filed, what is held, and
//                                 whether the routed work goes to a person
//   triageEntry(dir, entry, ctx)  asks the request through the judge seam and decides; with no judge or no consent every
//                                 label is held for a person and the result says why
//   lineFor(dir)                  the triage-accept detector's line for a venture, else 0.95
//
// The questions are data in triage.questions.json beside this module (EE-253). The urgency Score has two levels, low
// first, so its answer is still a number from 0 to 1. Where a fragment belongs is one Choice over the destinations the
// caller may file to, with a companion Noul that it fits none of them (EE-258). Duplicates are found in two steps:
// code draws at most MAX_CANDIDATES of the existing records by shared terms, and a Choice per candidate says whether
// the fragment is the same, related or different. The venture and the functions are still one Noul per option, and
// code takes the strongest venture. A Noul is sure when its probability is at or above the line, or at or below one
// minus it; a Choice is sure when its confidence is at or above the line. Everything sure files; anything not sure is
// held for a person. A Score is never a filing decision. The one-way-door Noul at or above one minus the line (not
// sure the step is two-way) sends the routed work to a person whatever else holds. decide calls no model and reads no
// file; triageEntry is the only part that asks, and only through the seam.

import type { JudgeQuestion } from "../core/judge-protocol.ts";
import { question, questionsBeside } from "../core/judge-questions.ts";
import { judge, JudgeWithheld } from "./caching.ts";
import { line } from "./detectors.ts";
import { split, terms } from "./workspace.ts";

/** The questions and the line are data in triage.questions.json beside this module (EE-253). */
const QUESTIONS = questionsBeside(import.meta.url, "triage");
export const ACCEPT = QUESTIONS.line.yes;
/** At most this many existing records go to the judge as duplicate candidates for one fragment. */
export const MAX_CANDIDATES = 3;

/** One raw entry: a capture in the founder's own words, or a reference's text with where it came from. */
export type Entry = {
  /** The venture path: raw/dump/<id>.md or raw/sources/<id>/text.md. */
  path: string;
  text: string;
  /** A reference's title, origin and the founder's note, when the entry is a source. */
  source?: { title?: string; origin?: string; note?: string };
};
export type Venture = { id: string; about?: string };
export type Idea = { id: string; text: string };
export type Context = {
  ventures: readonly Venture[];
  /** The function ids, in departments.json order. */
  functions: readonly string[];
  /** The existing records (the person's ideas and references), the pool duplicate candidates are drawn from. */
  ideas?: readonly Idea[];
  /** Where an entry may be filed: each route or record type the caller may file to, with what it holds. None, and no destination is asked. */
  destinations?: Readonly<Record<string, string>>;
  /** Whether a source's full text may be sent (triage.send in naive.config.json). Off, only its title, origin and note go. */
  send?: boolean;
};
export type Question = JudgeQuestion;
export type Request = { state: Record<string, unknown>; questions: Record<string, Question> };
/** Jev's answers by question key: a Noul's probability of yes (or a boolean), a Score, or a Choice with its confidence. */
export type Answers = Record<string, { noul?: number | boolean; score?: number; choice?: string; confidence?: number } | number | boolean | null | undefined>;
/** One label: for a Choice, p is its confidence and choice the option it picked. */
export type Label = { key: string; kind: "noul" | "score" | "choice"; p: number | null; choice?: string | null; sure: boolean };
export type Fragment = { id: string; text: string; venture: string | null; functions: string[]; destination: string | null; duplicate_of: string | null; related: string[] };
export type Decision = {
  kind: { idea: boolean; reference: boolean };
  fragments: Fragment[];
  labels: Label[];
  /** What to file now: one idea per fragment, and the reference when the entry is one. Empty while anything is held. */
  filings: { kind: "idea" | "reference"; fragment?: string; venture?: string | null; functions?: string[]; destination?: string | null; builds_on?: string | null }[];
  /** The keys of labels held for a person. */
  held: string[];
  /** Whether the routed work goes to a person because the entry may be a one-way door. */
  toPerson: boolean;
  urgency: number | null;
};

/** The fragments of an entry, ids f1, f2, ... in order. */
export function fragments(entry: Entry): { id: string; text: string }[] {
  return (split(entry.text) as string[]).map((text, i) => ({ id: `f${i + 1}`, text }));
}

/** The closest existing records to a fragment by shared terms, at most MAX_CANDIDATES, none that share nothing. Code's prefilter: the judge decides among these only. */
export function candidates(text: string, ideas: readonly Idea[]): Idea[] {
  const mine = terms(text) as Set<string>;
  return ideas.map((idea) => ({ idea, n: [...(terms(idea.text) as Set<string>)].filter((w) => mine.has(w)).length }))
    .filter((x) => x.n > 0).sort((a, b) => b.n - a.n || a.idea.id.localeCompare(b.idea.id)).slice(0, MAX_CANDIDATES).map((x) => x.idea);
}

/** The Jev request for one entry. */
export function request(entry: Entry, context: Context): Request {
  const frags = fragments(entry);
  const isSource = !!entry.source;
  const text = isSource && !context.send ? null : entry.text;
  const questions: Record<string, Question> = {
    "kind:idea": question(QUESTIONS, "kind-idea"),
    "kind:reference": question(QUESTIONS, "kind-reference"),
    "door:one-way": question(QUESTIONS, "door-one-way"),
    urgency: question(QUESTIONS, "urgency"),
  };
  const cands: Record<string, Record<string, string>> = {};
  const dests = context.destinations && Object.keys(context.destinations).length ? context.destinations : null;
  for (const f of frags) {
    for (const v of context.ventures) questions[`venture:${f.id}:${v.id}`] = question(QUESTIONS, "venture", { fragment: f.id, venture: v.id });
    for (const fn of context.functions) questions[`function:${f.id}:${fn}`] = question(QUESTIONS, "function", { fragment: f.id, function: fn });
    if (dests) {
      questions[`destination:${f.id}`] = question(QUESTIONS, "destination", { fragment: f.id, destinations: dests });
      questions[`destination-none:${f.id}`] = question(QUESTIONS, "destination-none", { fragment: f.id });
    }
    const cs = candidates(f.text, context.ideas ?? []);
    if (cs.length) cands[f.id] = Object.fromEntries(cs.map((c) => [c.id, c.text]));
    for (const c of cs) questions[`duplicate:${f.id}:${c.id}`] = question(QUESTIONS, "duplicate", { fragment: f.id, idea: c.id });
  }
  const state: Record<string, unknown> = {
    entry: { path: entry.path, ...(text === null ? {} : { text }), ...(entry.source ? { source: entry.source } : {}) },
    fragments: Object.fromEntries(frags.map((f) => [f.id, text === null ? (entry.source?.note ?? entry.source?.title ?? "") : f.text])),
    ventures: Object.fromEntries(context.ventures.map((v) => [v.id, v.about ?? v.id])),
    ideas: cands,
    ...(dests ? { destinations: dests } : {}),
  };
  return { state, questions };
}

/** A Noul's probability of yes, a Score, or a Choice's confidence, from one answer; null when it is missing or not a number. */
export function probability(a: Answers[string]): number | null {
  if (typeof a === "number") return a;
  if (typeof a === "boolean") return a ? 1 : 0;
  if (a && typeof a === "object") {
    const v = a.noul ?? a.score ?? a.confidence;
    return typeof v === "number" ? v : typeof v === "boolean" ? (v ? 1 : 0) : null;
  }
  return null;
}

/** Sure: at or above the line, or at or below one minus it. A missing answer is never sure. */
export const isSure = (p: number | null, l: number): boolean => p !== null && (p >= l || p <= 1 - l);

/** The questions asked as a Choice: where a fragment belongs, and each duplicate candidate. */
const isChoiceKey = (key: string): boolean => key.startsWith("destination:") || key.startsWith("duplicate:");
/** The option a Choice answer picked, or null. */
const picked = (a: Answers[string]): string | null => (a && typeof a === "object" && typeof a.choice === "string" ? a.choice : null);

/** What the answers decide for one entry. Pure: the caller asked request(entry, context) and passes what Jev answered. */
export function decide(entry: Entry, answers: Answers, l: number, context?: Pick<Context, "ventures" | "functions" | "ideas">): Decision {
  const keys = Object.keys(answers);
  const labels: Label[] = keys.map((key) => {
    const p = probability(answers[key]);
    if (isChoiceKey(key)) { const choice = picked(answers[key]); return { key, kind: "choice", p, choice, sure: choice !== null && p !== null && p >= l }; }
    const kind = key === "urgency" ? "score" : "noul";
    return { key, kind, p, sure: kind === "score" ? true : isSure(p, l) };
  });
  const p = (key: string) => probability(answers[key]);
  const yes = (key: string) => (p(key) ?? 0) >= 0.5;
  const strongest = (prefix: string): string | null => {
    const best = keys.filter((k) => k.startsWith(prefix)).map((k) => [k.slice(prefix.length), p(k) ?? 0] as const).sort((a, b) => b[1] - a[1])[0];
    return best && best[1] >= 0.5 ? best[0] : null;
  };
  /** The candidates a fragment's duplicate Choices answered with one option, most confident first. */
  const answeredAs = (f: string, option: string): string[] => keys.filter((k) => k.startsWith(`duplicate:${f}:`) && picked(answers[k]) === option)
    .sort((a, b) => (p(b) ?? 0) - (p(a) ?? 0) || a.localeCompare(b)).map((k) => k.slice(`duplicate:${f}:`.length));
  const frags = fragments(entry);
  const fragmentsOut: Fragment[] = frags.map((f) => ({
    id: f.id, text: f.text,
    venture: strongest(`venture:${f.id}:`),
    functions: (context?.functions ?? keys.filter((k) => k.startsWith(`function:${f.id}:`)).map((k) => k.split(":")[2] ?? "")).filter((fn) => yes(`function:${f.id}:${fn}`)),
    destination: yes(`destination-none:${f.id}`) ? null : picked(answers[`destination:${f.id}`]),
    duplicate_of: answeredAs(f.id, "same")[0] ?? null,
    related: answeredAs(f.id, "related"),
  }));
  const kind = { idea: yes("kind:idea"), reference: yes("kind:reference") || !!entry.source };
  // A missing one-way-door answer is never sure, so it holds the entry and sends the work to a person.
  const door = p("door:one-way");
  const toPerson = door === null || door > 1 - l;
  const held = labels.filter((x) => !x.sure).map((x) => x.key);
  if (door === null) held.push("door:one-way");
  const filings: Decision["filings"] = held.length ? [] : [
    ...(kind.idea ? fragmentsOut.map((f) => ({ kind: "idea" as const, fragment: f.id, venture: f.venture, functions: f.functions,
      ...(f.destination ? { destination: f.destination } : {}), builds_on: f.duplicate_of ?? f.related[0] ?? null })) : []),
    ...(kind.reference ? [{ kind: "reference" as const }] : []),
  ];
  return { kind, fragments: fragmentsOut, labels, filings, held, toPerson, urgency: p("urgency") };
}

/** The triage-accept line in force for a venture (governance/detectors/triage-accept.json), else ACCEPT. */
export const lineFor = (dir?: string): number => line(dir, "triage-accept", ACCEPT);

/**
 * Asks the triage request through the judge seam (EE-252) and decides from the answers. With no judge, or no person's
 * consent to send, nothing is decided by a model: every label is held for a person, the routed work goes to a person,
 * and withheld says why. It writes no record; the caller files what the decision says through the router.
 */
export async function triageEntry(dir: string | null, entry: Entry, context: Context, { cmd, send }: { cmd?: string | string[]; send?: boolean } = {}):
  Promise<Decision & { model: string | null; withheld?: string }> {
  const l = dir ? lineFor(dir) : ACCEPT;
  try {
    const j = await judge(dir, request(entry, context), { cmd, send, site: "triage" });
    return { ...decide(entry, j.answers as Answers, l, context), model: j.model };
  } catch (e) {
    if (!(e instanceof JudgeWithheld)) throw e;
    return { ...decide(entry, {}, l, context), model: null, withheld: `${e.reason}: ${e.message}. Every label is held for a person.` };
  }
}
