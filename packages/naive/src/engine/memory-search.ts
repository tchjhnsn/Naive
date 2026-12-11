#!/usr/bin/env node
// Memory search across runs (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, "Memory across runs", build item 10).
//
// A business already holds two kinds of memory, and nothing searched them. A digital worker keeps its own dated
// entries at operations/workers/<id>/memory.json (EE-277). A closed meeting keeps what each attendee takes away
// (EE-263, the `takeaways` of packages/naive/src/records/meeting.schema.json). Only a closed meeting is read, because
// a closed meeting is what agents read as shared memory and a planned one holds nothing yet.
//
//   naive memory search "<query>" [--worker <id>] [--meeting <id>] [--json]
//   node packages/naive/src/engine/memory-search.ts <venture dir> "<query>" [--worker <id>] [--meeting <id>] [--json]
//   mentura_memory_search, the MCP tool, where the acting role is the caller's own
//
// The matching is plain terms. There is no vector search and no embedding (not built). The query is cut into words
// (`words` in packages/naive/src/store/connectors/contract.ts: lower-cased, split on anything that is not a letter or
// a number, one-letter words dropped), and a term matches a word of the entry that is that term or starts with it, so
// renew matches renewal. An entry that matches at least one term is a hit, ranked by how many distinct terms it
// matches, then how many words matched, then the newer entry, then its citation. Each hit cites the record path and
// the entry inside it (operations/workers/x/memory.json#entries[2]) and names the route that reads that record.
//
// Who is asking decides what it sees, by the rule the brief already follows (packages/naive/src/engine/agents/brief.ts):
// a person sees every memory the business holds, and an agent sees only the
// memory that is its own, its worker memory and the takeaways addressed to it, and no other worker's. The acting role
// is the one the process declares (MENTURA_ACTOR and MENTURA_ACTOR_ID, read by `actingAgent` in core/provenance.ts),
// which is how an agent already acts; these are environment variables anyone can unset, so this catches an honest or
// careless agent and is not signed identity. An agent that declares no id sees nothing. A record marked private or
// sensitive is never returned to an agent: neither schema allows those fields, so a record carrying one was not written
// through the router, and it is kept from every agent all the same.
//
// The router serves no route for it (not built). It runs a command route's script with the venture folder, the input
// value and --json alone and tells it nothing about who is asking (packages/naive/src/router/router.ts), so a route
// would answer every caller as whoever the router's own process says is acting, and the record cache keys on the actor
// only where a route's cache declaration says vary actor. The CLI and the MCP tool know the acting role, so they are
// the surfaces until the router carries the caller into a command.

import { Effect } from "effect";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { actingAgent } from "../core/provenance.ts";
import { runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { words } from "../store/connectors/contract.ts";

// The same routes reach.ts names. This module is layer B and cannot import the agents unit.
const WORKERS = "operations/workers";
const MEMORY = "operations/worker-memory";

/** Where a memory sits: a digital worker's own file, or a closed meeting's takeaways. */
export type MemoryKind = "worker" | "meeting";
/** Who is asking: a person at the keyboard, or an agent acting in a role. */
export type Asker = { readonly kind: "person" | "agent"; readonly id: string | null };

/** One remembered thing, as it sits in a record. */
export type MemoryItem = {
  readonly kind: MemoryKind;
  /** The record it sits in: the worker's id, or the meeting's id. */
  readonly record: string;
  /** Whose memory it is: the worker, or the attendee the takeaway is for. */
  readonly owner: string;
  /** The logical record path, and the route that reads it. */
  readonly path: string;
  readonly route: string;
  /** The path with the entry inside it, so a hit can be checked. */
  readonly cite: string;
  readonly text: string;
  /** When the entry was written, and who wrote it; a takeaway carries neither. */
  readonly at: string | null;
  readonly by: string | null;
  /** Where the entry came from, as the worker cited it; a takeaway carries none. */
  readonly source: string | null;
  /** The record is marked private or sensitive, so no agent is ever given it. */
  readonly hidden: boolean;
};

/** One hit: the memory, the terms it matched and how many words matched. */
export type Hit = { readonly item: MemoryItem; readonly terms: readonly string[]; readonly score: number };

export type SearchReport = {
  readonly venture: string;
  readonly query: string;
  readonly terms: readonly string[];
  readonly asker: Asker;
  /** How many memories the asker may see, which is what was searched. */
  readonly searched: number;
  readonly hits: readonly Hit[];
  readonly note: string;
};

/** What a narrowed search looks at: one worker's memory, one meeting's takeaways, or both when neither is named. */
export type Narrow = { readonly worker?: string | null; readonly meeting?: string | null };

export const MEETINGS = "operations/meetings";
export const NOTE = "plain term matching over the memory records; vector search is not built";

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** The terms of a query: `words` is the one tokeniser, so the catalog search and this one cut text the same way. */
export const termsOf = (query: string): string[] => [...new Set(words(query))];

/**
 * How one memory matches the terms. A term matches a word of the text that is it or starts with it. `terms` are the
 * distinct terms matched and `score` is how many words matched in all. Pure.
 */
export function matchOf(item: MemoryItem, terms: readonly string[]): { terms: string[]; score: number } {
  const found = words(item.text);
  const matched: string[] = [];
  let score = 0;
  for (const term of terms) {
    const hits = found.filter((word) => word === term || word.startsWith(term)).length;
    if (hits === 0) continue;
    matched.push(term);
    score += hits;
  }
  return { terms: matched, score };
}

/**
 * May the asker see this memory? A person sees every memory the business holds. An agent sees only the memory that is
 * its own: its worker memory, and a takeaway addressed to it. A record marked private or sensitive never reaches an
 * agent, and an agent that declares no role sees nothing. Pure, and the rule the brief follows. */
export function visible(asker: Asker, item: MemoryItem): boolean {
  if (asker.kind === "person") return true;
  if (item.hidden || asker.id === null) return false;
  return item.owner === asker.id;
}

/** Does a narrowed search look at this memory? With neither a worker nor a meeting named, every memory. Pure. */
export function wanted(item: MemoryItem, { worker = null, meeting = null }: Narrow = {}): boolean {
  if (!worker && !meeting) return true;
  if (worker && item.kind === "worker" && item.record === worker) return true;
  return Boolean(meeting) && item.kind === "meeting" && item.record === meeting;
}

/**
 * The hits among the memories an asker may see, best first: more distinct terms, then more words matched, then the
 * newer entry (a takeaway, which carries no date, comes after a dated entry), then the citation. Pure.
 */
export function rank(items: readonly MemoryItem[], terms: readonly string[], asker: Asker, narrow: Narrow = {}): { searched: MemoryItem[]; hits: Hit[] } {
  const searched = items.filter((item) => visible(asker, item) && wanted(item, narrow));
  if (terms.length === 0) return { searched, hits: [] };
  const hits: Hit[] = [];
  for (const item of searched) {
    const m = matchOf(item, terms);
    if (m.score > 0) hits.push({ item, terms: m.terms, score: m.score });
  }
  hits.sort((a, b) => b.terms.length - a.terms.length || b.score - a.score || cmp(b.item.at ?? "", a.item.at ?? "") || cmp(a.item.cite, b.item.cite));
  return { searched, hits };
}

const hiddenRecord = (value: Record<string, unknown>): boolean => value.private === true || value.sensitive === true;

/**
 * Every digital worker's memory entries (EE-277). The owner is the folder the file sits in, which is what the route
 * and the reach rule read, so a record naming another worker never counts as that worker's.
 */
const workerMemories = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<MemoryItem[], NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const folder = ventureFile(dir, WORKERS);
  if (!(yield* fs.isDirectory(folder))) return [];
  const out: MemoryItem[] = [];
  for (const name of yield* fs.list(folder)) {
    const path = `${WORKERS}/${name}/memory.json`;
    const file = ventureFile(dir, path);
    if (!(yield* fs.exists(file)) || (yield* fs.isDirectory(file))) continue;
    const value = yield* readJson(file);
    if (!isRecord(value) || !Array.isArray(value.entries)) continue;
    const hidden = hiddenRecord(value);
    const entries: unknown[] = value.entries;
    for (const [i, entry] of entries.entries()) {
      if (!isRecord(entry)) continue;
      const said = text(entry.text);
      if (said === null) continue;
      out.push({
        kind: "worker", record: name, owner: name, path, route: `${MEMORY}/${name}`, cite: `${path}#entries[${i}]`,
        text: said, at: text(entry.at), by: text(entry.by), source: text(entry.source), hidden,
      });
    }
  }
  return out;
});

/** Every closed meeting's takeaways (EE-263). An open or planned meeting is not memory yet, so it is not read. */
const meetingMemories = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<MemoryItem[], NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const folder = ventureFile(dir, MEETINGS);
  if (!(yield* fs.isDirectory(folder))) return [];
  const out: MemoryItem[] = [];
  for (const name of yield* fs.list(folder)) {
    if (!name.endsWith(".json")) continue;
    const path = `${MEETINGS}/${name}`;
    const value = yield* readJson(ventureFile(dir, path));
    if (!isRecord(value) || value.status !== "closed" || !Array.isArray(value.takeaways)) continue;
    const id = text(value.id) ?? name.slice(0, -".json".length);
    const hidden = hiddenRecord(value);
    const closed = text(value.closed_at);
    const takeaways: unknown[] = value.takeaways;
    for (const [i, takeaway] of takeaways.entries()) {
      if (!isRecord(takeaway)) continue;
      const said = text(takeaway.text), attendee = text(takeaway.attendee);
      if (said === null || attendee === null) continue;
      out.push({
        kind: "meeting", record: id, owner: attendee, path, route: `operations/meeting/${id}`, cite: `${path}#takeaways[${i}]`,
        text: said, at: closed, by: null, source: null, hidden,
      });
    }
  }
  return out;
});

/** Every memory the business holds, worker entries then meeting takeaways, each in record order. */
export const memoriesOf = Effect.fn("memoriesOf")(function* (dir: string): Effect.fn.Return<MemoryItem[], NaiveError, "naive/VentureFs"> {
  return [...(yield* workerMemories(dir)), ...(yield* meetingMemories(dir))];
});

/** The acting role this process declares, as the asker: an agent when one is acting, else the person at the keyboard. */
export function askerFromEnv(): Asker {
  const agent = actingAgent();
  return agent === null ? { kind: "person", id: null } : { kind: "agent", id: agent };
}

/** The business's id, or a refusal naming the folder when it is no business. */
const ventureId = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<string, NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const file = ventureFile(dir, "venture.json");
  if (!(yield* fs.exists(file))) return yield* new CannotRun({ message: `${dir} is no business: it has no venture.json` });
  const value = yield* readJson(file);
  return isRecord(value) && typeof value.id === "string" && value.id ? value.id : dir;
});

/** Searches the memory records a business holds. Reads only, and writes nothing. */
export const searchMemory = Effect.fn("searchMemory")(function* (dir: string, query: string, { asker, ...narrow }: Narrow & { asker?: Asker } = {}): Effect.fn.Return<SearchReport, NaiveError, "naive/VentureFs"> {
  const venture = yield* ventureId(dir);
  const who = asker ?? askerFromEnv();
  const terms = termsOf(query);
  const { searched, hits } = rank(yield* memoriesOf(dir), terms, who, narrow);
  return { venture, query, terms, asker: who, searched: searched.length, hits, note: NOTE };
});

const line = (hit: Hit): string =>
  `  ${hit.item.kind.padEnd(7)} ${hit.item.owner}  ${hit.item.cite}${hit.item.at ? `  ${hit.item.at}` : ""}\n    ${hit.item.text}${hit.item.source ? `\n    source: ${hit.item.source}` : ""}`;

/** The report as lines for a person. */
export function format(report: SearchReport): string {
  const who = report.asker.kind === "person" ? "a person, who sees every memory" : `${report.asker.id ?? "an agent with no id"}, which sees only its own memory`;
  const head = `${report.hits.length} of ${report.searched} memories match ${JSON.stringify(report.query)} for ${who} (${report.note}).`;
  if (report.terms.length === 0) return `${head}\n  the query holds no term longer than one letter, so nothing was searched for`;
  return [head, ...report.hits.map(line)].join("\n");
}

const USAGE = 'usage: node packages/naive/src/engine/memory-search.ts <venture dir> "<query>" [--worker <id>] [--meeting <id>] [--json]';

/** The arguments, or the usage when they do not read. Pure, so the CLI's rules are tested without spawning it. */
export function parse(argv: readonly string[]): { dir: string; query: string; narrow: Narrow; json: boolean } | string {
  const valued = new Set(["--worker", "--meeting"]);
  const plain: string[] = [];
  const narrow: { worker?: string; meeting?: string } = {};
  let json = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (arg === "--json") { json = true; continue; }
    if (valued.has(arg)) {
      const value = argv[++i];
      if (!value || value.startsWith("--")) return USAGE;
      if (arg === "--worker") narrow.worker = value; else narrow.meeting = value;
      continue;
    }
    if (arg.startsWith("--")) return USAGE;
    plain.push(arg);
  }
  const [dir, query] = plain;
  if (!dir || query === undefined || plain.length !== 2) return USAGE;
  return { dir, query, narrow, json };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const args = parse(process.argv.slice(2));
    if (typeof args === "string") return yield* new CannotRun({ message: args });
    const report = yield* searchMemory(args.dir, args.query, args.narrow);
    console.log(args.json ? JSON.stringify(report, null, 2) : format(report));
  });
  await runMain(program);
}
