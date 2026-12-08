#!/usr/bin/env node
// Spend matching (EE-262, C28, W7 and W8 of the Jev inventory). A vendor's name on a charge rarely matches the name of
// the tool IT connected, so code alone cannot tell that a spend line pays for a connection, or that two lines pay
// for one tool. This module is entity alignment:
//
//   1. code puts on a short list the pairs that share words (crossShortlist and shortlist in alignment.ts): each
//      active spend line that names no connection against each connected connection that no active line names, and
//      each pair of active spend lines;
//   2. one request through the judge seam (EE-252) asks pays-for (same tool, related, different) for a line and a
//      connection, and same-tool (same tool, overlapping, different) for two lines, with the words in
//      spend-match.questions.json beside this module;
//   3. a sure same tool answer is a link or a duplicate; overlapping is listed; anything below the line is left.
//
//   spendRequest(links, pairs)                 pure: the judge request
//   decideSpend(links, pairs, answers)         pure: links, duplicates, overlaps and what is left
//   matchSpend(dir)                            reads the records, asks through the seam, decides
//
//   node packages/naive/src/engine/spend-match.ts <venture dir> [--json]
//
// The seams run (packages/naive/src/router/orchestration/seams.ts) passes the links to the tools-against-spend
// sensor (packages/naive/src/checks/check-seams.ts), which then reports an unlinked spend line instead of an unpaid
// connection. It is also the runtime of the monthly spend review's find-unused step and the quarterly access review's
// match-spend step, whose judge steps name the question file: the observed runner asks them through the judge seam with
// the spend-match site in packages/naive/src/engine/judge-sites.ts. It writes nothing: a person links a line, cancels or keeps it. With no
// judge or no consent nothing is matched, the short list is still printed, and the output says the judge was not asked.

import { Effect } from "effect";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runPromise } from "../core/effect/run.ts";
import type { JudgeAnswer, JudgeQuestion } from "../core/judge-protocol.ts";
import { lineOf, question, questionsBeside } from "../core/judge-questions.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { choiceCall, crossShortlist, shortlist, type Pair } from "./alignment.ts";
import { judge, JudgeWithheld } from "./caching.ts";
import { isConnected } from "./kinds/connection.ts";
import type { Connection, SpendRegister } from "../records/types/records.d.ts";

const QUESTIONS = questionsBeside(import.meta.url, "spend-match");
export const LINE = lineOf(QUESTIONS).yes;

export type ConnectionFacts = Pick<Connection, "id" | "title" | "system" | "status">;
export type SpendFacts = Pick<SpendRegister, "id" | "vendor" | "purpose" | "status" | "connection">;
/** A spend line the judge matched to a connection it does not name. */
export type SpendLink = { spend: string; connection: string; p: number };
export type SpendMatch = {
  /** Spend lines that name no connection, matched to a connected tool no line pays for. */
  links: SpendLink[];
  /** Two active lines that pay for the same tool. */
  duplicates: { a: string; b: string; p: number }[];
  /** Two active lines whose tools overlap. */
  overlapping: { a: string; b: string; p: number }[];
  /** Pairs on the short list the judge did not settle. */
  left: { a: string; b: string }[];
  /** Every pair asked about, by key. */
  asked: string[];
};

export const active = (s: SpendFacts) => s.status === "active";
const lineText = (s: SpendFacts) => `${s.vendor} ${s.purpose}`;
const toolText = (c: ConnectionFacts) => `${c.id.replace(/-/g, " ")} ${c.title ?? ""} ${c.system ?? ""}`;
const linkKey = (p: Pair<SpendFacts, ConnectionFacts>) => `pays:${p.a.id}:${p.b.id}`;
const dupKey = (p: Pair<SpendFacts>) => `same:${p.a.id}:${p.b.id}`;

/** The line-and-connection pairs worth asking about: an unlinked active line against a connected tool no active line names. Pure. */
export function linkPairs(connections: readonly ConnectionFacts[], spend: readonly SpendFacts[]): Pair<SpendFacts, ConnectionFacts>[] {
  const named = new Set(spend.filter(active).map((s) => s.connection).filter(Boolean));
  const unpaid = connections.filter((c) => isConnected(c.status ?? "declared") && !named.has(c.id));
  return crossShortlist(spend.filter((s) => active(s) && !s.connection), unpaid, lineText, toolText);
}

/** The pairs of active spend lines worth asking about. Pure. */
export const dupPairs = (spend: readonly SpendFacts[]): Pair<SpendFacts>[] => shortlist(spend.filter(active), lineText);

/** The judge request: the listed lines and connections, one Choice per pair. Pure. */
export function spendRequest(links: readonly Pair<SpendFacts, ConnectionFacts>[], pairs: readonly Pair<SpendFacts>[]): { state: Record<string, unknown>; questions: Record<string, JudgeQuestion> } {
  const spend: Record<string, unknown> = {}, connections: Record<string, unknown> = {}, questions: Record<string, JudgeQuestion> = {};
  const line = (s: SpendFacts) => { spend[s.id] = { vendor: s.vendor, purpose: s.purpose }; };
  for (const p of links) {
    line(p.a);
    connections[p.b.id] = { ...(p.b.title ? { title: p.b.title } : {}), ...(p.b.system ? { system: p.b.system } : {}) };
    questions[linkKey(p)] = question(QUESTIONS, "pays-for", { spend: p.a.id, connection: p.b.id });
  }
  for (const p of pairs) { line(p.a); line(p.b); questions[dupKey(p)] = question(QUESTIONS, "same-tool", { spend: p.a.id, other: p.b.id }); }
  return { state: { spend, connections }, questions };
}

/** What the answers settle. A line links to at most one connection, its surest. Pure: no I/O and no model. */
export function decideSpend(links: readonly Pair<SpendFacts, ConnectionFacts>[], pairs: readonly Pair<SpendFacts>[], answers: Readonly<Record<string, JudgeAnswer>>, line = LINE): SpendMatch {
  const out: SpendMatch = { links: [], duplicates: [], overlapping: [], left: [], asked: [...links.map(linkKey), ...pairs.map(dupKey)] };
  const best = new Map<string, SpendLink>();
  for (const p of links) {
    const c = choiceCall(answers[linkKey(p)], line);
    if (c.sure && c.choice === "same tool") { const had = best.get(p.a.id); if (!had || (c.p ?? 0) > had.p) best.set(p.a.id, { spend: p.a.id, connection: p.b.id, p: c.p ?? 0 }); }
    else if (!c.sure) out.left.push({ a: p.a.id, b: p.b.id });
  }
  // A connection is paid by one line: when two lines claim it, the surer keeps it and the other is left.
  const byConnection = new Map<string, SpendLink>();
  for (const l of best.values()) { const had = byConnection.get(l.connection); if (!had || l.p > had.p) { if (had) out.left.push({ a: had.spend, b: had.connection }); byConnection.set(l.connection, l); } else out.left.push({ a: l.spend, b: l.connection }); }
  out.links = [...byConnection.values()];
  for (const p of pairs) {
    const c = choiceCall(answers[dupKey(p)], line);
    if (c.sure && c.choice === "same tool") out.duplicates.push({ a: p.a.id, b: p.b.id, p: c.p ?? 0 });
    else if (c.sure && c.choice === "overlapping") out.overlapping.push({ a: p.a.id, b: p.b.id, p: c.p ?? 0 });
    else if (!c.sure) out.left.push({ a: p.a.id, b: p.b.id });
  }
  return out;
}

const listJson = Effect.fnUntraced(function*<T>(dir: string, rel: string) {
  const fs = yield* VentureFs;
  const d = ventureFile(dir, rel);
  if (!(yield* fs.exists(d))) return [] as T[];
  const out: T[] = [];
  for (const name of (yield* fs.list(d)).filter((n) => n.endsWith(".json")).sort()) {
    const v = yield* readJson(join(d, name)).pipe(Effect.orElseSucceed(() => null));
    if (v && typeof v === "object" && typeof (v as { id?: unknown }).id === "string") out.push(v as T);
  }
  return out;
});

/** A venture's connections and spend lines, read through VentureFs. */
export const spendInputs = Effect.fn("spendInputs")(function* (dir: string) {
  const [connections, spend] = yield* Effect.all([listJson<ConnectionFacts>(dir, "it/connections"), listJson<SpendFacts>(dir, "finance/spend")]);
  return { connections, spend };
});

/** Matches a venture's spend lines through the judge seam. It writes nothing; withheld says why nothing was asked. */
export async function matchSpend(dir: string, { cmd, send }: { cmd?: string | string[]; send?: boolean } = {}): Promise<SpendMatch & { model: string | null; withheld?: string }> {
  const { connections, spend } = await runPromise(spendInputs(dir));
  const links = linkPairs(connections, spend), pairs = dupPairs(spend);
  if (!links.length && !pairs.length) return { ...decideSpend([], [], {}), model: null };
  try {
    const j = await judge(dir, spendRequest(links, pairs), { cmd, send, site: "spend-match" });
    return { ...decideSpend(links, pairs, j.answers), model: j.model };
  } catch (e) {
    if (!(e instanceof JudgeWithheld)) throw e;
    return { ...decideSpend(links, pairs, {}), model: null, withheld: `${e.reason}: ${e.message}. Nothing is matched; the seams check matches by the connection field alone.` };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv.slice(2).find((a) => !a.startsWith("--"));
  if (!dir || !existsSync(join(dir, "venture.json"))) { console.error("usage: node packages/naive/src/engine/spend-match.ts <venture dir> [--json]"); process.exit(2); }
  const r = await matchSpend(dir);
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else {
    if (r.withheld) console.log(`judge not asked: ${r.withheld}`);
    for (const l of r.links) console.log(`link (${l.p.toFixed(2)}): spend line ${l.spend} names no connection and looks like it pays for ${l.connection}; set its connection if that is right`);
    for (const d of r.duplicates) console.log(`duplicate (${d.p.toFixed(2)}): spend lines ${d.a} and ${d.b} pay for the same tool; cancel or keep one`);
    for (const o of r.overlapping) console.log(`overlap (${o.p.toFixed(2)}): spend lines ${o.a} and ${o.b} pay for tools that do much the same job`);
    for (const x of r.left) console.log(`not settled: ${x.a} and ${x.b}`);
    console.log(`${r.asked.length} pair(s) on the short list. Nothing was written; a person links, cancels or keeps each line.`);
  }
}
