// Entity alignment, the shared part of the judge sites that match records across a venture (EE-262): code draws a
// short list of pairs that share words, and the judge answers one Choice per pair (same, related, different, or the
// site's own options). Code never decides a match by words alone when a judge answers, and a judge never sees every
// pair: the short list keeps the state to what the question needs.
//
//   shortlist(items, text, { max })          pure: the pairs within one list that share a term, most shared first
//   crossShortlist(as, bs, textA, textB)     pure: the same across two lists
//   choiceCall(answer, line)                 pure: a Choice answer read against the yes line
//
// Used by decision duplicates (decision-duplicates.ts) and spend matching (spend-match.ts). The premise lint keeps its
// own Jaccard, because its rule with no judge is that Jaccard.

import type { JudgeAnswer } from "../core/judge-protocol.ts";
import { terms } from "./workspace.ts";

/** Two items that share words, with the share of their terms in common (Jaccard over terms). */
export type Pair<A, B = A> = { a: A; b: B; overlap: number; shared: string[] };
/** How many pairs one request asks about, unless a site says otherwise. */
export const MAX_PAIRS = 40;

const share = (x: Set<string>, y: Set<string>): { overlap: number; shared: string[] } => {
  const shared = [...x].filter((w) => y.has(w));
  const union = x.size + y.size - shared.length;
  return { overlap: union ? shared.length / union : 0, shared };
};
const byOverlap = <A, B>(p: Pair<A, B>, q: Pair<A, B>) => q.overlap - p.overlap || q.shared.length - p.shared.length;

/** Every unordered pair within one list whose texts share at least `min` terms, most overlap first, at most `max`. Pure. */
export function shortlist<T>(items: readonly T[], text: (t: T) => string, { max = MAX_PAIRS, min = 1 }: { max?: number; min?: number } = {}): Pair<T>[] {
  const ts = items.map((t) => terms(text(t)));
  const out: Pair<T>[] = [];
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const s = share(ts[i], ts[j]);
    if (s.shared.length >= min) out.push({ a: items[i], b: items[j], ...s });
  }
  return out.sort(byOverlap).slice(0, max);
}

/** Every pair across two lists whose texts share at least `min` terms, most overlap first, at most `max`. Pure. */
export function crossShortlist<A, B>(as: readonly A[], bs: readonly B[], textA: (a: A) => string, textB: (b: B) => string, { max = MAX_PAIRS, min = 1 }: { max?: number; min?: number } = {}): Pair<A, B>[] {
  const tb = bs.map((b) => terms(textB(b)));
  const out: Pair<A, B>[] = [];
  for (const a of as) {
    const ta = terms(textA(a));
    bs.forEach((b, j) => { const s = share(ta, tb[j]); if (s.shared.length >= min) out.push({ a, b, ...s }); });
  }
  return out.sort(byOverlap).slice(0, max);
}

/** A Choice answer read against the yes line: the option, its confidence, and whether it is sure. Anything else is not sure. Pure. */
export function choiceCall(a: JudgeAnswer | undefined, yes: number): { choice: string | null; p: number | null; sure: boolean } {
  if (!a || a.type !== "choice") return { choice: null, p: null, sure: false };
  return { choice: a.choice, p: a.confidence, sure: a.confidence >= yes };
}
