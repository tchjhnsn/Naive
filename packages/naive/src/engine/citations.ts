// Fetch-first answers and citation checks (EE-260). A record is fetched, not regenerated: an answer that says what a
// record says quotes it, in this form,
//
//   The weekend rush is why cafes run out.
//   > Owners keep a second paper list for the weekend rush
//   Source: `foundation/problem`#statement
//
// a sentence (the claim), the record's own words on lines that start with "> " (the quote), and a Source line naming a
// route or a venture path and, after #, the field. The artifact form, Source: `<path>` (`<field>`), is read too.
//
//   parseCited(text)                    pure: every claim, quote and source in a text
//   stringCheck(items, read)            pure given read: code first, no model
//   supportCheck(dir, items, opts)      the citation-check judge site, through the seam (EE-252)
//   checkCitations(dir, items, opts)    both, the judge only on what passed the code check
//
// The code check reads the cited record and field. A quote that is not in the field, verbatim up to whitespace, is
// fabricated; a record or field that is missing or holds no text is unresolved. A claim with no quote whose words are
// the field's own, or a quote with no claim around it, is supported by code. Only the rest go to the judge, one
// request for all of them, with the questions in citation-check.questions.json: supported when it answers supports
// at or above the yes line, contradicted when it answers contradicts there, and unsupported otherwise. With no judge or
// no consent the support check is not asked, each such claim says so, and the code check's verdicts stand.

import { existsSync, readFileSync } from "node:fs";
import type { JudgeQuestion } from "../core/judge-protocol.ts";
import { lineOf, question, questionsBeside } from "../core/judge-questions.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { resolve } from "../records/routes/routes.ts";
import { judge, JudgeWithheld } from "./caching.ts";
import { passagesFrom } from "./documents.ts";

const QUESTIONS = questionsBeside(import.meta.url, "citation-check");
export const LINE = lineOf(QUESTIONS).yes;

/** One sentence that cites a record: the claim, the quoted words when it quotes, and the record and field it cites. */
export type Cited = { claim: string; quote?: string; ref: string; field?: string; at?: string };
export type Verdict = "supported" | "contradicted" | "unsupported" | "fabricated" | "unresolved" | "not-asked";
export type Checked = Cited & { verdict: Verdict; why: string; file?: string; cited?: string; p?: number };
/** A record as the code check reads it: its venture path and body, or null when nothing is there. */
export type Read = (ref: string) => { file: string; body: unknown } | null;
export type Support = { asked: boolean; why?: string; model?: string | null };

const SOURCE = /^Source:\s*`?([^`#\s()]+)`?(?:#([A-Za-z0-9_.-]+)|\s*\(`([^`]+)`\))?\s*$/;
const QUOTE = /^>\s?(.*)$/;
const HEADING = /^#{1,6}\s/;

/** Every cited claim in a text, in order. A Source line with neither a claim nor a quote above it is skipped. Pure. */
export function parseCited(text: string): Cited[] {
  const out: Cited[] = [];
  let para: string[] = [], last = "", quote: string[] = [], section: string | undefined;
  const close = () => { if (para.length) last = para.join(" ").trim(); para = []; };
  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const src = SOURCE.exec(line.trim());
    if (src) {
      close();
      const claim = last, q = quote.join(" ").trim();
      if (claim || q) out.push({ claim, ...(q ? { quote: q } : {}), ref: src[1], ...(src[2] ?? src[3] ? { field: src[2] ?? src[3] } : {}), ...(section ? { at: section } : {}) });
      last = ""; quote = [];
      continue;
    }
    const qm = QUOTE.exec(line);
    if (qm) { close(); quote.push(qm[1]); continue; }
    if (HEADING.test(line)) { close(); last = ""; quote = []; section = line.replace(/^#+\s*/, ""); continue; }
    if (!line.trim()) { close(); if (quote.length) quote = []; continue; }
    if (quote.length) quote = [];
    para.push(line.trim());
  }
  return out;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Every string in a value, numbers and booleans as text, in order. Pure. */
export const strings = (v: unknown): string[] => typeof v === "string" ? [v] : typeof v === "number" || typeof v === "boolean" ? [String(v)]
  : Array.isArray(v) ? v.flatMap(strings) : isObj(v) ? Object.values(v).flatMap(strings) : [];
const at = (body: unknown, dotted: string): unknown => dotted.split(".").reduce<unknown>((x, k) => (isObj(x) ? x[k] : undefined), body);
/** Text compared as the reader sees it: whitespace collapsed, a trailing full stop dropped. */
export const normal = (s: string): string => s.replace(/\s+/g, " ").trim().replace(/[.]$/, "");

/** The text of a record's field, or of every string in it when no field is named; null when there is none. Pure. */
export function fieldText(body: unknown, field?: string): string | null {
  // A Markdown record with marked sections (a document's own passages, EE-282) names a section by its id.
  const v = field && typeof body === "string" ? passagesFrom(body).get(field) : field ? at(body, field) : body;
  const s = strings(v).join("\n").trim();
  return s ? s : null;
}

/** The venture path a route, record path or bare path names, the first that exists. */
export function fileOf(dir: string, ref: string): string | null {
  const name = ref.replace(/^\//, "");
  if (/\.(json|md|mdx)$/.test(name)) return existsSync(ventureFile(dir, name)) ? name : null;
  const { r, params } = resolve(name);
  const files = r?.kind === "record" ? r.files.map((f) => (params.id ? f.replace("*", params.id) : f)).filter((f) => !f.includes("*")) : [];
  return [...files, `${name}.json`].find((f) => existsSync(ventureFile(dir, f))) ?? null;
}

/** Reads cited records from a venture's files. */
export const readerFor = (dir: string): Read => (ref) => {
  const file = fileOf(dir, ref);
  if (!file) return null;
  const text = readFileSync(ventureFile(dir, file), "utf8");
  if (!file.endsWith(".json")) return { file, body: text };
  try { return { file, body: JSON.parse(text) }; } catch { return { file, body: text }; }
};

/**
 * The code check. Each item comes back with a verdict when code settles it (fabricated, unresolved, supported) or
 * with none when it goes on to the judge, and with the cited field's text. Pure given read.
 */
export function stringCheck(items: readonly Cited[], read: Read): (Cited & { verdict?: Verdict; why: string; file?: string; cited?: string })[] {
  return items.map((it) => {
    const where = `${it.ref}${it.field ? `#${it.field}` : ""}`;
    const rec = read(it.ref);
    if (!rec) return { ...it, verdict: "unresolved" as const, why: `${it.ref} is not a record this venture holds` };
    const cited = fieldText(rec.body, it.field);
    if (cited === null) return { ...it, file: rec.file, verdict: "unresolved" as const, why: `${where} holds no text to cite` };
    const has = (s: string) => normal(cited).includes(normal(s));
    if (it.quote !== undefined && !has(it.quote)) return { ...it, file: rec.file, cited, verdict: "fabricated" as const, why: `the quote is not in ${where}` };
    if (!it.claim.trim()) return { ...it, file: rec.file, cited, verdict: "supported" as const, why: `the quote is ${where} verbatim` };
    if (it.quote === undefined && has(it.claim)) return { ...it, file: rec.file, cited, verdict: "supported" as const, why: `the words are ${where} verbatim` };
    return { ...it, file: rec.file, cited, why: it.quote === undefined ? `${where} holds text to judge the words against` : `the quote is in ${where}` };
  });
}

/** The judge request for the claims code passed on: one state, one support Choice per claim. Pure. */
export function supportRequest(items: readonly { claim: string; quote?: string; cited?: string }[]): { state: Record<string, unknown>; questions: Record<string, JudgeQuestion> } {
  const claims: Record<string, unknown> = {}, questions: Record<string, JudgeQuestion> = {};
  items.forEach((it, i) => {
    const k = String(i + 1);
    claims[k] = { sentence: it.claim, ...(it.quote ? { quote: it.quote } : {}), cited: it.cited ?? "" };
    questions[`support:${k}`] = question(QUESTIONS, "support", { claim: k });
  });
  return { state: { claims }, questions };
}

/**
 * What the judge's answers to supportRequest say of each item, read at the yes line: supported or contradicted at or
 * above it, unsupported otherwise. Pure.
 */
export function readSupport<T extends Cited & { why: string }>(items: readonly T[], answers: Readonly<Record<string, unknown>>, line = LINE): (T & { verdict: Verdict; why: string; p?: number })[] {
  return items.map((it, i) => {
    const a = answers[`support:${i + 1}`] as { choice?: string; confidence?: number } | undefined;
    const p = a?.confidence;
    if (!a || typeof p !== "number") return { ...it, verdict: "unsupported" as const, why: "the judge gave no answer" };
    if (a.choice === "supports" && p >= line) return { ...it, verdict: "supported" as const, p, why: `the cited record supports it (${p.toFixed(2)})` };
    if (a.choice === "contradicts" && p >= line) return { ...it, verdict: "contradicted" as const, p, why: `the cited record contradicts it (${p.toFixed(2)})` };
    return { ...it, verdict: "unsupported" as const, p, why: `the cited record ${a.choice === "silent" ? "says nothing about it" : `was judged ${a.choice}`} (${p.toFixed(2)}, line ${line})` };
  });
}

/**
 * The support check over items that passed the code check. With no judge, no consent or a judge that fails, nothing is
 * decided by a model: every item is not-asked and support says why.
 */
export async function supportCheck(dir: string | null, items: readonly (Cited & { cited?: string; why: string; file?: string })[], { cmd, send }: { cmd?: string | string[]; send?: boolean } = {}):
  Promise<{ results: Checked[]; support: Support }> {
  if (!items.length) return { results: [], support: { asked: false, why: "no claim needed the judge" } };
  let answers: Record<string, unknown>;
  let model: string | null = null;
  try {
    const j = await judge(dir, supportRequest(items), { cmd, send, site: "citation-check" });
    answers = j.answers; model = j.model;
  } catch (e) {
    const why = e instanceof JudgeWithheld ? `the support check was not asked (${e.reason}): ${e.message}` : `the support check was not asked: the judge failed: ${e instanceof Error ? e.message : String(e)}`;
    return { results: items.map((it) => ({ ...it, verdict: "not-asked", why: `${it.why}; ${why.split(":")[0]}` })), support: { asked: false, why } };
  }
  return { results: readSupport(items, answers), support: { asked: true, model } };
}

/** The code check, then the support check on what passed it. Results keep the items' order. */
export async function checkCitations(dir: string, items: readonly Cited[], opts: { cmd?: string | string[]; send?: boolean; read?: Read } = {}):
  Promise<{ results: Checked[]; support: Support }> {
  const coded = stringCheck(items, opts.read ?? readerFor(dir));
  const pending = coded.filter((c) => c.verdict === undefined);
  const { results: judged, support } = await supportCheck(dir, pending, opts);
  let n = 0;
  return { results: coded.map((c) => (c.verdict === undefined ? judged[n++] : (c as Checked))), support };
}

/** The checked items that failed a check (not supported and not merely not asked), as lines a person reads. Pure. */
export const problems = (results: readonly Checked[]): string[] => results.filter((r) => r.verdict !== "supported" && r.verdict !== "not-asked")
  .map((r) => `${r.verdict}: "${(r.claim || r.quote || "").slice(0, 80)}" cites ${r.ref}${r.field ? `#${r.field}` : ""}: ${r.why}`);
