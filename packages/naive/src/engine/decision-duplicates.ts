#!/usr/bin/env node
// Duplicate decisions in the queue (EE-262, C15 of the Jev inventory). A person keeps one question per issue by
// withdrawing a decision as a duplicate of another (mentura withdraw <id> --by <person> --duplicate-of <other>,
// EE-185). This module finds the pairs worth a person's look, so nobody reads every pair:
//
//   1. code puts on a short list the open and deferred decisions whose questions share at least two terms
//      (shortlist in alignment.ts), at most MAX_PAIRS, most shared first;
//   2. one request through the judge seam (EE-252) asks a same question, related or different Choice per pair, with
//      its words in decision-duplicates.questions.json beside this module;
//   3. a same answer at or above the yes line proposes withdrawing the second decision of the pair as a duplicate of
//      the first, with the command a person runs; a related answer is listed beside the queue's themes; anything
//      below the line is left as it is.
//
//   duplicatesRequest(pairs)            pure: the judge request
//   decideDuplicates(pairs, answers)    pure: the proposals
//   findDuplicates(dir)                 reads the decisions, asks through the seam, decides
//
//   node packages/naive/src/engine/decision-duplicates.ts <venture dir> [--json]
//
// It writes nothing and withdraws nothing: only a person withdraws a decision. The decision index and its queue
// (decision-index.ts, decision-queue.ts) never call the judge; this is a separate command. With no judge or no
// consent nothing is proposed, the short list is printed, and the output says the judge was not asked.

import { existsSync } from "node:fs";
import { join } from "node:path";
import type { JudgeAnswer, JudgeQuestion } from "../core/judge-protocol.ts";
import { lineOf, question, questionsBeside } from "../core/judge-questions.ts";
import { judge, JudgeWithheld } from "./caching.ts";
import { choiceCall, shortlist, type Pair } from "./alignment.ts";
import { decisions } from "./decisions.ts";

const QUESTIONS = questionsBeside(import.meta.url, "decision-duplicates");
export const LINE = lineOf(QUESTIONS).yes;
/** How many terms two questions share before the pair is worth asking about. */
export const MIN_SHARED = 2;
export const MAX_PAIRS = 40;

export type OpenDecision = { id: string; question: string };
export type Proposal = { keep: string; withdraw: string; p: number; command: string };
export type Duplicates = {
  pairs: { a: string; b: string; shared: string[] }[];
  /** Pairs the judge called the same question: withdraw the second as a duplicate of the first, if a person agrees. */
  same: Proposal[];
  /** Pairs the judge called related: each still needs its own answer. */
  related: { a: string; b: string; p: number }[];
  /** Pairs below the line, left as they are. */
  left: { a: string; b: string }[];
};

const keyOf = (p: Pair<OpenDecision>) => `pair:${p.a.id}:${p.b.id}`;

/** The pairs worth asking about: open decisions whose questions share at least MIN_SHARED terms. Pure. */
export const pairsOf = (open: readonly OpenDecision[]): Pair<OpenDecision>[] => shortlist(open, (d) => d.question, { min: MIN_SHARED, max: MAX_PAIRS });

/** The judge request: each listed decision's question once, and one Choice per pair. Pure. */
export function duplicatesRequest(pairs: readonly Pair<OpenDecision>[]): { state: Record<string, unknown>; questions: Record<string, JudgeQuestion> } {
  const listed: Record<string, string> = {}, questions: Record<string, JudgeQuestion> = {};
  for (const p of pairs) {
    listed[p.a.id] = p.a.question;
    listed[p.b.id] = p.b.question;
    questions[keyOf(p)] = question(QUESTIONS, "pair", { a: p.a.id, b: p.b.id });
  }
  return { state: { decisions: listed }, questions };
}

/** What the answers propose. Pure: no I/O and no model. */
export function decideDuplicates(pairs: readonly Pair<OpenDecision>[], answers: Readonly<Record<string, JudgeAnswer>>, line = LINE): Duplicates {
  const out: Duplicates = { pairs: pairs.map((p) => ({ a: p.a.id, b: p.b.id, shared: p.shared })), same: [], related: [], left: [] };
  for (const p of pairs) {
    const c = choiceCall(answers[keyOf(p)], line);
    if (c.sure && c.choice === "same question") out.same.push({ keep: p.a.id, withdraw: p.b.id, p: c.p ?? 0, command: `mentura withdraw ${p.b.id} --by <person> --duplicate-of ${p.a.id}` });
    else if (c.sure && c.choice === "related") out.related.push({ a: p.a.id, b: p.b.id, p: c.p ?? 0 });
    else if (!(c.sure && c.choice === "different")) out.left.push({ a: p.a.id, b: p.b.id });
  }
  return out;
}

/** The venture's open and deferred decision records, by id and question. */
export const openDecisions = (dir: string): OpenDecision[] => decisions(dir).decisions
  .filter((d) => (d.status === "open" || d.status === "deferred") && d.source === "file")
  .map((d) => ({ id: d.id, question: d.question }));

/** Finds the duplicate pairs of a venture through the judge seam. It writes nothing; withheld says why nothing was asked. */
export async function findDuplicates(dir: string, { cmd, send }: { cmd?: string | string[]; send?: boolean } = {}): Promise<Duplicates & { model: string | null; withheld?: string }> {
  const pairs = pairsOf(openDecisions(dir));
  if (!pairs.length) return { ...decideDuplicates([], {}), model: null };
  try {
    const j = await judge(dir, duplicatesRequest(pairs), { cmd, send, site: "decision-duplicates" });
    return { ...decideDuplicates(pairs, j.answers), model: j.model };
  } catch (e) {
    if (!(e instanceof JudgeWithheld)) throw e;
    return { ...decideDuplicates(pairs, {}), model: null, withheld: `${e.reason}: ${e.message}. Nothing is proposed; read the short list yourself.` };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!dir || !existsSync(join(dir, "venture.json"))) { console.error("usage: node packages/naive/src/engine/decision-duplicates.ts <venture dir> [--json]"); process.exit(2); }
  const r = await findDuplicates(dir);
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else {
    if (r.withheld) console.log(`judge not asked: ${r.withheld}`);
    for (const s of r.same) console.log(`same question (${s.p.toFixed(2)}): ${s.withdraw} and ${s.keep}. If you agree, run: ${s.command}`);
    for (const x of r.related) console.log(`related (${x.p.toFixed(2)}): ${x.a} and ${x.b}, each still needs its own answer`);
    for (const x of r.withheld ? r.pairs : r.left) console.log(`share words, not judged the same: ${x.a} and ${x.b}`);
    console.log(`${r.pairs.length} pair(s) on the short list, ${r.same.length} proposed as duplicates. Nothing was written; only a person withdraws a decision.`);
  }
}
