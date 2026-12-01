// Markdown reflow: one sentence per line, so two changes to different sentences of one bullet do not conflict.
// The only edit it ever makes is replacing a single space with a newline and an indent, so no word changes and
// joining a flow block's lines back with one space gives the original bytes (`join` below, which the test asserts).
//
//   node scripts/md-reflow.ts <file>              rewrite the file, one sentence per line
//   node scripts/md-reflow.ts --check <file>      exit 1 when reflowing would change the file
//   node scripts/md-reflow.ts --same <ref> <file> exit 1 when the file's whitespace-normalized rendered text
//                                                 differs from that of <ref>:<file>
//
// Paths are relative to the repository root, because --same reads <ref>:<file> with `git show`.
// Blank lines, headings, tables and code (fenced or indented) are untouched. A later sentence of a bullet goes on
// its own line indented to the bullet's content column, a lazy paragraph continuation, so Markdown renders the
// same text. A split is taken only between a sentence end and a sentence start, never inside an inline code span,
// never after an abbreviation or an initial, and never where the new line would open a block of its own.
import { execFileSync } from "node:child_process";
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { relative } from "node:path";
import { fileURLToPath } from "node:url";

/** What a line is. Only `bullet` and `paragraph` lines are ever split; the rest are copied through. */
export type Kind = "blank" | "heading" | "table" | "code" | "bullet" | "paragraph";

const FENCE = /^ {0,3}(`{3,}|~{3,})/;
const HEADING = /^ {0,3}#{1,6}(?: |\t|$)/;
/** Indent, marker and the spaces after it, for a bullet with content. */
const BULLET = /^([ \t]*)([-*+])([ \t]+)(?=\S)/;
const ENDS = new Set([".", "?", "!"]);
const CLOSERS = new Set([")", '"', "'", "]"]);
/** What a new sentence may start with. */
const OPENS_SENTENCE = /^[A-Z0-9`[("'<]/;
/** What a continuation line must not start with: it would render as a heading, table, quote or list, not as prose. */
const OPENS_BLOCK = /^(?:#|\||>|[-*+][ \t]|\d+\.[ \t])/;
// Matched case-insensitively, so a sentence ending in the word "no." keeps the following sentence on its line.
const ABBREVIATIONS = new Set(["e.g.", "i.e.", "etc.", "vs.", "cf.", "viz.", "approx.", "ca.", "al.", "no.", "fig.", "mr.", "mrs.", "dr.", "st.", "inc.", "ltd.", "p.", "pp."]);

const leading = (line: string): string => line.slice(0, line.length - line.trimStart().length);

/** Each line's kind. A fence closes only on the same character, at least as long; indented code needs a blank line or more indented code above it. */
export const kinds = (lines: string[]): Kind[] => {
  const out: Kind[] = [];
  let fence: string | null = null;
  let indented = false;
  let blank = true;
  for (const line of lines) {
    const open = FENCE.exec(line)?.[1];
    if (fence) {
      if (open && open[0] === fence[0] && open.length >= fence.length && !line.slice(line.indexOf(open) + open.length).trim()) fence = null;
      out.push("code");
      blank = false;
      continue;
    }
    if (open) { fence = open; out.push("code"); blank = false; continue; }
    const isBlank = !line.trim();
    indented = !isBlank && /^( {4}|\t)/.test(line) && (blank || indented);
    blank = isBlank;
    if (indented) { out.push("code"); continue; }
    if (isBlank) { out.push("blank"); continue; }
    if (HEADING.test(line)) { out.push("heading"); continue; }
    if (line.trimStart().startsWith("|")) { out.push("table"); continue; }
    out.push(BULLET.test(line) ? "bullet" : "paragraph");
  }
  return out;
};

/** The inline code spans of a line as [start, end) over the backticks included; a run of n backticks closes on a run of exactly n. */
const codeSpans = (line: string): [number, number][] => {
  const spans: [number, number][] = [];
  for (let i = 0; i < line.length;) {
    if (line[i] !== "`") { i++; continue; }
    let n = 0;
    while (line[i + n] === "`") n++;
    let close = -1;
    for (let j = i + n; j < line.length;) {
      if (line[j] !== "`") { j++; continue; }
      let m = 0;
      while (line[j + m] === "`") m++;
      if (m === n) { close = j + m; break; }
      j += m;
    }
    if (close < 0) { i += n; continue; } // unclosed backticks are literal text
    spans.push([i, close]);
    i = close;
  }
  return spans;
};

/** The spaces of `line` that end a sentence, in order. */
const splitPoints = (line: string): number[] => {
  const spans = codeSpans(line);
  const inSpan = (i: number) => spans.some(([s, e]) => i >= s && i < e);
  const points: number[] = [];
  for (let i = 1; i < line.length - 1; i++) {
    if (line[i] !== " " || inSpan(i)) continue;
    if (!OPENS_SENTENCE.test(line.slice(i + 1))) continue;
    if (OPENS_BLOCK.test(line.slice(i + 1))) continue;
    // Back over any closing bracket, quote or backtick to the character that ends the sentence, so a sentence
    // ending in a code span (`--check.`) splits while a period inside one, mid-span, never does.
    let k = i - 1;
    while (k >= 0 && (CLOSERS.has(line[k]) || line[k] === "`")) k--;
    if (k < 0 || !ENDS.has(line[k])) continue;
    if (line[k] === ".") {
      const token = line.slice(line.lastIndexOf(" ", k) + 1, k + 1).replace(/^[^A-Za-z0-9]+/, "");
      if (ABBREVIATIONS.has(token.toLowerCase()) || /^[A-Z]\.$/.test(token)) continue;
    }
    points.push(i);
  }
  return points;
};

/** One flow line as one line per sentence, each later line starting with `pad`. */
const splitLine = (line: string, pad: string): string[] => {
  const points = splitPoints(line);
  if (!points.length) return [line];
  const out: string[] = [];
  let start = 0;
  for (const i of points) {
    out.push((out.length ? pad : "") + line.slice(start, i));
    start = i + 1;
  }
  out.push(pad + line.slice(start));
  return out;
};

/** `text` with one sentence per line. Idempotent: the sentences of an already split line hold no split point. */
export const reflow = (text: string): string => {
  const lines = text.split("\n");
  const ks = kinds(lines);
  return lines.flatMap((line, i) => {
    if (ks[i] !== "bullet" && ks[i] !== "paragraph") return [line];
    const m = BULLET.exec(line);
    return splitLine(line, m ? m[1] + " ".repeat(m[2].length + m[3].length) : leading(line));
  }).join("\n");
};

/** The inverse of `reflow`: each flow block's lines joined back with one space. `join(reflow(text)) === join(text)`. */
export const join = (text: string): string => {
  const lines = text.split("\n");
  const ks = kinds(lines);
  const out: string[] = [];
  let open = false;
  lines.forEach((line, i) => {
    if (open && ks[i] === "paragraph") { out[out.length - 1] += ` ${line.trimStart()}`; return; }
    out.push(line);
    open = ks[i] === "bullet" || ks[i] === "paragraph";
  });
  return out.join("\n");
};

/**
 * The rendered text as blocks, so two layouts of the same words compare equal. Blank, heading, table and code
 * lines are their own atoms; the lines of one flow block fold together with their whitespace collapsed.
 */
export const blocks = (text: string): string[] => {
  const lines = text.split("\n");
  const ks = kinds(lines);
  const out: string[] = [];
  let open = false;
  lines.forEach((line, i) => {
    const flat = line.trim().replace(/\s+/g, " ");
    if (open && ks[i] === "paragraph") { out[out.length - 1] = `${out[out.length - 1]} ${flat}`.trim(); return; }
    out.push(ks[i] === "bullet" || ks[i] === "paragraph" ? flat : line.replace(/[ \t]+$/, ""));
    open = ks[i] === "bullet" || ks[i] === "paragraph";
  });
  return out;
};

/** The first block the two texts disagree on, or null. */
export const firstDifference = (a: string[], b: string[]): { index: number, a: string | null, b: string | null } | null => {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) return { index: i, a: a[i] ?? null, b: b[i] ?? null };
  }
  return null;
};

if (process.argv[1] && relative(process.argv[1], fileURLToPath(import.meta.url)) === "") {
  const argv = process.argv.slice(2);
  const show = (s: string | null) => s === null ? "(no block)" : s.length > 160 ? `${s.slice(0, 160)}...` : s;

  if (argv[0] === "--same") {
    const [, ref, file] = argv;
    if (!ref || !file) { console.error("usage: node scripts/md-reflow.ts --same <ref> <file>"); process.exit(2); }
    const was = execFileSync("git", ["show", `${ref}:${file}`], { encoding: "utf8", maxBuffer: 1 << 28 });
    const now = readFileSync(file, "utf8");
    const mine = blocks(now);
    const diff = firstDifference(blocks(was), mine);
    if (diff) {
      console.error(`FAIL  ${file}: the rendered text differs from ${ref}:${file} at block ${diff.index}`);
      console.error(`      ${ref}: ${show(diff.a)}`);
      console.error(`      now:   ${show(diff.b)}`);
      process.exit(1);
    }
    console.log(`pass  ${file} renders the same text as ${ref}:${file} (${mine.length} blocks)`);
  } else if (argv[0] === "--check") {
    const file = argv[1];
    if (!file) { console.error("usage: node scripts/md-reflow.ts --check <file>"); process.exit(2); }
    const text = readFileSync(file, "utf8");
    if (reflow(text) !== text) {
      console.error(`FAIL  ${file} is not one sentence per line; reflow it with node scripts/md-reflow.ts ${file}`);
      process.exit(1);
    }
    console.log(`pass  ${file} is one sentence per line`);
  } else {
    const file = argv[0];
    if (!file || file.startsWith("-")) { console.error("usage: node scripts/md-reflow.ts [--check | --same <ref>] <file>"); process.exit(2); }
    const text = readFileSync(file, "utf8");
    const next = reflow(text);
    if (next === text) console.log(`pass  ${file} is already one sentence per line (${text.split("\n").length} lines)`);
    else {
      writeFileSync(`${file}.reflow`, next);
      renameSync(`${file}.reflow`, file);
      console.log(`wrote ${file}: ${text.split("\n").length} lines to ${next.split("\n").length}`);
    }
  }
}
