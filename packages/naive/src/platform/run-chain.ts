// The run log's hash chain. Each line of <venture>/.naive/workflow-runs.jsonl that recordRun writes carries `prev`,
// the hash of the chained line before it ("genesis" for the first), and `hash`, lineHash(prev, line) from
// packages/naive/src/core/provenance.ts, the same rule as the provenance log. A line rewritten, removed or put in
// between after it was written breaks the chain at that line. Lines written before the chain carry neither field and
// are counted as before the chain; a line with no hash after the first chained line is a break.
//
// Pure: no I/O. recordRun in packages/naive/src/engine/due.ts chains a line under the log's lock, and
// packages/naive/src/checks/check-runs.ts fails on a break.

import { lineHash } from "../core/provenance.ts";

/** A run line as the log holds it, chained or not. */
export type RunLine = Record<string, unknown> & { prev?: string; hash?: string };
/** Where the chain breaks: the line number (1-based) and why. */
export type ChainBreak = { line: number; why: string };
export type ChainVerdict = { ok: boolean; chained: number; before_chain: number; breaks: ChainBreak[]; last: string | null };

/** The `prev` a new line takes: the last chained line's hash, or genesis. */
export function chainTip(lines: readonly RunLine[]): string {
  for (let i = lines.length - 1; i >= 0; i--) { const h = lines[i]?.hash; if (typeof h === "string") return h; }
  return "genesis";
}

/** A run line with its place in the chain. Any `prev` or `hash` it brought is replaced. */
export function chainLine<T extends Record<string, unknown>>(tip: string, line: T): T & { prev: string; hash: string } {
  const fields: Record<string, unknown> = Object.fromEntries(Object.entries(line).filter(([k]) => k !== "prev" && k !== "hash"));
  fields.prev = tip;
  return { ...fields, hash: lineHash(tip, fields) } as T & { prev: string; hash: string };
}

/** Check every line of the log in order. */
export function checkRunChain(lines: readonly RunLine[]): ChainVerdict {
  const breaks: ChainBreak[] = [];
  let tip: string | null = null, chained = 0, before = 0;
  lines.forEach((l, i) => {
    const n = i + 1;
    if (typeof l.hash !== "string") {
      if (tip === null) before++;
      else breaks.push({ line: n, why: "a line with no hash after the chain began" });
      return;
    }
    chained++;
    const expected: string = tip ?? "genesis";
    if (l.prev !== expected) breaks.push({ line: n, why: `prev is ${String(l.prev)}, the line before it hashes to ${expected}` });
    const { hash, ...fields } = l;
    if (lineHash(typeof l.prev === "string" ? l.prev : "", fields) !== hash) breaks.push({ line: n, why: "the line does not hash to its hash: it was changed after it was written" });
    tip = hash;
  });
  return { ok: !breaks.length, chained, before_chain: before, breaks, last: tip };
}

/** One sentence a person can read. */
export function chainText(v: ChainVerdict): string {
  if (!v.chained && !v.before_chain) return "run log: no runs recorded";
  const head = `run log: ${v.chained} lines chained${v.before_chain ? `, ${v.before_chain} written before the chain` : ""}`;
  return v.ok ? `${head}, the chain holds` : `${head}; the chain breaks at ${v.breaks.map((b) => `line ${b.line} (${b.why})`).join(", ")}`;
}
