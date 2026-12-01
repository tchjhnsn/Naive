// Doc claims pinned to source lines. A claim pins its evidence with a relative Markdown link whose anchor
// names lines, `[errors.ts](../core/effect/errors.ts#L10-L41)`, and doc-claims.lock.json at the repository
// root keeps a sha256 of those lines as someone last confirmed them. check-docs-claims.ts reads the docs
// and the files; everything here is pure: finding pins, hashing lines and deciding each pin's state.
import { createHash } from "node:crypto";
import { posix } from "node:path";

/** A pin as written in a doc. */
export interface Pin {
  doc: string; // repository-relative path of the doc
  docLine: number; // 1-based line of the doc the link is on
  claim: string; // short hash of the claim's line, with the pins' line numbers left out
  target: string; // repository-relative path of the evidence file
  lines: [number, number]; // 1-based, inclusive
  raw: string; // the link's target as written, such as "(src/a.ts#L3-L9)"
  col: number; // 0-based index of raw in the doc line
}

/** One entry of doc-claims.lock.json: the evidence as someone last confirmed it. */
export interface LockEntry {
  doc: string;
  claim: string;
  target: string;
  lines: [number, number];
  sha256: string;
  confirmed: { by: string; at: string; commit: string | null };
}

/** Fresh and moved pass (moved warns); stale, broken and unlocked fail. */
export type PinState =
  | { kind: "fresh" }
  | { kind: "moved"; lines: [number, number] }
  | { kind: "stale"; rescoped: boolean } // rescoped: the pin's range is not as long as the confirmed one
  | { kind: "broken"; why: string }
  | { kind: "unlocked" };

export const LOCK = "doc-claims.lock.json";
const PIN = /\]\(([^)\s#]+)#L(\d+)(?:-L(\d+))?\)/g;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

/** Lines are compared after CRLF becomes LF and trailing spaces go. Leading spaces count. */
export const normalize = (lines: string[]): string => lines.map((l) => l.replace(/\r$/, "").replace(/[ \t]+$/, "")).join("\n");
export const hashLines = (lines: string[]): string => sha(normalize(lines));
/** A claim's hash leaves out its pins' line numbers, so repinning does not change the claim. */
export const hashClaim = (line: string): string => sha(line.replace(PIN, "]($1)").trim().replace(/\s+/g, " ")).slice(0, 12);

/**
 * Every pin in a doc's text. Links in code are examples, not pins: fenced code (a fence closes only on the
 * same character, at least as long, as CommonMark has it), indented code (four spaces or a tab after a blank
 * line or another indented code line) and inline code.
 */
export const findPins = (doc: string, text: string): Pin[] => {
  const pins: Pin[] = [];
  let fence: string | null = null;
  let indented = false;
  let blank = true;
  text.split("\n").forEach((line, i) => {
    const open = FENCE.exec(line)?.[1];
    if (fence) { if (open && open[0] === fence[0] && open.length >= fence.length && !line.slice(line.indexOf(open) + open.length).trim()) fence = null; return; }
    if (open) { fence = open; return; }
    const isBlank = !line.trim();
    indented = !isBlank && /^( {4}|\t)/.test(line) && (blank || indented);
    blank = isBlank;
    if (indented) return;
    const prose = line.replace(/(`+)[^`]*?\1/g, (span) => " ".repeat(span.length));
    for (const m of prose.matchAll(PIN)) {
      const [raw, path, a, b] = m;
      if (/^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith("/")) continue;
      const start = Number(a), end = b ? Number(b) : start;
      if (start < 1 || end < start) continue;
      let target: string;
      try { target = posix.normalize(posix.join(posix.dirname(doc), decodeURI(path))); } catch { continue; }
      if (target.startsWith("..")) continue;
      pins.push({ doc, docLine: i + 1, claim: hashClaim(line), target, lines: [start, end], raw: raw.slice(1), col: (m.index ?? 0) + 1 });
    }
  });
  return pins;
};

/** The start of the block of `len` lines hashing to `want` nearest to `near`, or null. */
export const findBlock = (file: string[], len: number, want: string, near: number): number | null => {
  let best: number | null = null;
  for (let s = 1; s + len - 1 <= file.length; s++) {
    if (hashLines(file.slice(s - 1, s - 1 + len)) !== want) continue;
    if (best === null || Math.abs(s - near) < Math.abs(best - near)) best = s;
  }
  return best;
};

/** A pin's state against its lock entry and the evidence file's lines now (null when the file is gone). */
export const stateOf = (pin: Pin, entry: LockEntry | undefined, file: string[] | null): PinState => {
  if (!entry) return { kind: "unlocked" };
  if (!file) return { kind: "broken", why: `${pin.target} does not exist` };
  const len = entry.lines[1] - entry.lines[0] + 1;
  const [s, e] = pin.lines;
  // A pin whose range someone widened or narrowed is a new claim about other lines: it needs a confirmation,
  // and is never moved back to the confirmed range.
  if (e - s + 1 !== len) return e > file.length ? { kind: "broken", why: `${pin.target} has ${file.length} lines; the pin cites ${s}-${e}` } : { kind: "stale", rescoped: true };
  if (e <= file.length && hashLines(file.slice(s - 1, e)) === entry.sha256) return { kind: "fresh" };
  const at = findBlock(file, len, entry.sha256, entry.lines[0]);
  if (at !== null) return { kind: "moved", lines: [at, at + len - 1] };
  if (e > file.length) return { kind: "broken", why: `${pin.target} has ${file.length} lines; the pin cites ${s}-${e}` };
  return { kind: "stale", rescoped: false };
};

/** Which lock entry each pin answers to: same doc and target, the same claim first, else the nearest lines. */
export const matchEntries = (pins: Pin[], lock: LockEntry[]): Map<Pin, LockEntry> => {
  const out = new Map<Pin, LockEntry>();
  const free = new Set(lock);
  const pass = (ok: (p: Pin, e: LockEntry) => boolean) => {
    for (const p of pins) {
      if (out.has(p)) continue;
      const cands = [...free].filter((e) => e.doc === p.doc && e.target === p.target && ok(p, e))
        .sort((x, y) => Math.abs(x.lines[0] - p.lines[0]) - Math.abs(y.lines[0] - p.lines[0]));
      if (!cands.length) continue;
      out.set(p, cands[0]);
      free.delete(cands[0]);
    }
  };
  pass((p, e) => e.claim === p.claim);
  pass(() => true);
  return out;
};

/** One pin's link in a doc line rewritten to a new range at the pin's own column, the rest of the line kept. */
export const repin = (line: string, pin: Pin, lines: [number, number]): string => {
  if (line.slice(pin.col, pin.col + pin.raw.length) !== pin.raw) return line;
  const path = pin.raw.slice(1, pin.raw.indexOf("#"));
  const link = `(${path}${lines[0] === lines[1] ? `#L${lines[0]}` : `#L${lines[0]}-L${lines[1]}`})`;
  return line.slice(0, pin.col) + link + line.slice(pin.col + pin.raw.length);
};

/** The lock as written: sorted, one entry per line, so a diff shows each claim that changed. */
export const formatLock = (entries: LockEntry[]): string => {
  const sorted = [...entries].sort((a, b) => a.doc.localeCompare(b.doc) || a.target.localeCompare(b.target) || a.lines[0] - b.lines[0]);
  return sorted.length ? `[\n${sorted.map((e) => JSON.stringify(e)).join(",\n")}\n]\n` : "[]\n";
};

export const failing = (s: PinState): boolean => s.kind === "stale" || s.kind === "broken" || s.kind === "unlocked";
