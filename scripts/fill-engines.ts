// Fills the engine of every shipped workflow step (EE-254, packages/naive/src/engine/step-engine.ts) and splits the
// steps whose parts need different engines.
//
//   node scripts/fill-engines.ts [--root <repo copy>] [--dry-run] [--json]
//
// It is a first pass for a person to review by function: it reads the step's words, its activity's kind (EE-179)
// and the classes it raises, and nothing else. A step that already has an engine is left as it is, so a person's
// correction stands and a rerun writes the same bytes. The rules, in order:
//
//   person    the step asks the person, its activity's default kind is a person's (a decision, a value, a commitment
//             or a relationship), it raises a one-way door (delegation.json one_way_doors), or its words say only a
//             person signs, files, registers or decides;
//   code      its verb computes (count, compute, total, reconcile and the like), or its verb would make it a judge
//             or a listing (list, compare, rank, track and the like) and its words need arithmetic or a date
//             comparison (arithmeticIn), which a judgment is weak at;
//   judge     its verb picks from what exists (check, classify, match, route, flag, triage and the like), or it is
//             a listing that flags, matches or decides whether; its question is one Noul whose criteria is the
//             step's sentence, under a detector named for the step, for a person to sharpen;
//   generate  everything else: it writes new words.
//
// Splits:
//   - every feed-decisions step becomes a judge step that matches each finding to the open decision it bears on
//     (W2 of the Jev inventory: a Choice over the open decisions, a Choice over confirms, changes or unrelated, and a
//     Noul for none, under the feed-decisions detector), keeping the id, followed by `feed-decisions-write`, which
//     keeps the sentence, the writes, the raises and the activity and is generate, or person when it raises a
//     one-way door or its activity is a person's;
//   - a generate step whose words cite records is followed by `<id>-check-citations`, a judge step that asks whether
//     each cited record supports, contradicts or is silent on its sentence, unless the next step is already a judge
//     whose words are about citations.
//
// The writer keeps each file's layout: a file written by JSON.stringify(_, null, 2) is written that way again, and
// in any other file each step keeps its own line or lines.

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { kindOf, type Kind } from "../packages/naive/src/engine/activity-kinds.ts";
import { arithmeticIn, citesRecords, type Engine } from "../packages/naive/src/engine/step-engine.ts";

type Question = { id: string, type: "Noul" | "Choice" | "Score" | "Box", options?: string[], options_from?: string, criteria: string };
export type Step = { id: string, do: string, engine?: Engine, judge?: { questions: Question[] | string, detector: string }, ask?: boolean, writes?: string[], raises?: string[], activity?: string, consider?: unknown, requires?: unknown, skill?: string } & Record<string, unknown>;
export type Context = { kinds: readonly Kind[], names: ReadonlyMap<string, string>, oneWayDoors: ReadonlySet<string> };

const PERSON = /\b(only a (named )?person|only the founder|a person (signs|files|registers|decides|approves)|for the founder to (sign|file|register|decide|approve|choose)|the founder (signs|files|registers|decides|approves|chooses))\b/i;
const CODE_VERBS = new Set(["count", "compute", "calculate", "total", "sum", "reconcile", "measure"]);
/** Verbs that pull rows from records: code when the rows are picked by arithmetic or a date, else new words. */
const LIST_VERBS = new Set(["list", "compare", "rank", "track", "keep", "watch", "gather", "collect", "pull"]);
/** Words that make a listing a judgment: it flags, matches or decides whether. */
const PICKS = /\b(flag|flags|whether|duplicat\w*|classif\w*|match|matches)\b/i;
const JUDGE_VERBS = new Set(["check", "classify", "test", "match", "group", "route", "triage", "screen", "flag", "sort", "tag", "verify", "find", "separate", "label", "spot", "detect", "filter", "judge", "score", "mark", "pick", "split", "send"]);

const verbOf = (s: Step) => s.do.trim().split(/\s+/)[0]?.toLowerCase().replace(/[^a-z]/g, "") ?? "";
/** True when the step's deciding part belongs to a person by its activity's kind or a one-way door it raises. */
const personBound = (s: Step, c: Context) => !!(s.activity && c.names.has(s.activity) && kindOf(c.kinds, c.names.get(s.activity) ?? ""))
  || (s.raises ?? []).some((r) => c.oneWayDoors.has(r));

/** The engine the rules give a step that has none. Pure. */
export function engineOf(s: Step, c: Context): Engine {
  if (s.ask || personBound(s, c) || PERSON.test(s.do)) return "person";
  const v = verbOf(s);
  if (CODE_VERBS.has(v)) return "code";
  if (JUDGE_VERBS.has(v) || LIST_VERBS.has(v)) return arithmeticIn(s.do) ? "code" : JUDGE_VERBS.has(v) || PICKS.test(s.do) ? "judge" : "generate";
  return "generate";
}

const detectorOf = (fn: string, wf: string, step: string) => `${fn}.${wf}.${step}`;
const genericJudge = (fn: string, wf: string, s: Step) => ({ questions: [{ id: "meets", type: "Noul" as const, criteria: s.do }], detector: detectorOf(fn, wf, s.id) });

const FEED_JUDGE = {
  do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.",
  judge: {
    questions: [
      { id: "decision", type: "Choice" as const, options_from: "decisions", criteria: "Which open decision in this function's scope does the finding bear on?" },
      { id: "effect", type: "Choice" as const, options: ["confirms", "changes", "unrelated"], criteria: "Does the finding confirm the decision's current answer, change it, or bear on it not at all?" },
      { id: "none", type: "Noul" as const, criteria: "Does the finding bear on none of the open decisions?" },
    ],
    detector: "feed-decisions",
  },
};
const CITATION_JUDGE = {
  do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.",
  judge: {
    questions: [
      { id: "support", type: "Choice" as const, options: ["supports", "contradicts", "silent"], criteria: "Does the cited record support the sentence that cites it, contradict it, or say nothing about it?" },
      { id: "unquoted", type: "Noul" as const, criteria: "Does the sentence paraphrase a record that should have been quoted?" },
    ],
    detector: "citation-check",
  },
};

/** A step with its engine placed after `do`, and its judge after the engine. Pure. */
const withEngine = (s: Step, engine: Engine, judge?: Step["judge"]): Step => ({
  id: s.id, do: s.do, engine, ...(judge ? { judge } : {}),
  ...Object.fromEntries(Object.entries(s).filter(([k]) => !["id", "do", "engine", "judge"].includes(k))),
});
const pick = (s: Step, keys: string[]) => Object.fromEntries(Object.entries(s).filter(([k]) => keys.includes(k)));

/** The step or steps one step becomes. A step with an engine stays as it is. Pure. */
export function fillStep(fn: string, wf: string, s: Step, c: Context): Step[] {
  if (s.engine) return [s];
  if (s.id === "feed-decisions") {
    const match = withEngine({ id: s.id, do: FEED_JUDGE.do, ...pick(s, ["skill", "consider", "requires"]), writes: ["decisions/*"] }, "judge", FEED_JUDGE.judge);
    const rest: Step = { ...s, id: "feed-decisions-write" };
    return [match, withEngine(rest, personBound(rest, c) || PERSON.test(rest.do) ? "person" : "generate")];
  }
  const engine = engineOf(s, c);
  return [withEngine(s, engine, engine === "judge" ? genericJudge(fn, wf, s) : undefined)];
}

/**
 * Every step of a workflow filled, grouped by the step it came from: a generate step whose words cite records gains
 * a citation check after it, unless the step after it is already a judge of citations. Pure.
 */
export function fillWorkflow(fn: string, wf: string, steps: Step[], c: Context): Step[][] {
  const groups = steps.map((s) => fillStep(fn, wf, s, c));
  return groups.map((g, i) => {
    const last = g[g.length - 1], next = groups[i + 1]?.[0];
    const fresh = !steps[i].engine;
    if (!fresh || last.engine !== "generate" || !citesRecords(last.do) || (next?.engine === "judge" && citesRecords(next.do))) return g;
    return [...g, withEngine({ id: `${last.id}-check-citations`, do: CITATION_JUDGE.do, ...pick(last, ["consider", "requires"]), writes: ["decisions/*"] }, "judge", CITATION_JUDGE.judge)];
  });
}

// The writer. Inline renders a value on one line in the hand-written files' style.
const inline = (v: unknown): string => {
  if (Array.isArray(v)) return `[${v.map(inline).join(", ")}]`;
  if (v && typeof v === "object") { const e = Object.entries(v); return e.length ? `{ ${e.map(([k, x]) => `${JSON.stringify(k)}: ${inline(x)}`).join(", ")} }` : "{}"; }
  return JSON.stringify(v);
};
const multiline = (s: Step, indent: string) => `{\n${Object.entries(s).map(([k, v]) => `${indent}  ${JSON.stringify(k)}: ${inline(v)}`).join(",\n")}\n${indent}}`;

/** The spans of the top-level `steps` array's elements in a JSON text: [start, end) of each element. */
function stepSpans(text: string): [number, number][] {
  const key = text.indexOf('\n  "steps": [');
  if (key < 0) throw new Error("no top-level steps array");
  let i = text.indexOf("[", key) + 1, depth = 0, start = -1;
  const spans: [number, number][] = [];
  for (; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') { for (i++; text[i] !== '"'; i++) if (text[i] === "\\") i++; continue; }
    if (ch === "{" || ch === "[") { if (depth === 0) start = i; depth++; }
    else if (ch === "}" || ch === "]") { if (depth === 0) break; depth--; if (depth === 0) spans.push([start, i + 1]); }
  }
  return spans;
}

/** Where a step's `do` string ends in its own text. */
function doEnd(span: string): number {
  const at = span.indexOf('"do":');
  let i = span.indexOf('"', at + 5) + 1;
  for (; span[i] !== '"'; i++) if (span[i] === "\\") i++;
  return i + 1;
}

/**
 * The original step's own text with what the fill added: a new id, and the keys the original lacks (engine, judge)
 * after its `do`, on its line or on lines of their own as the step is written. Pure.
 */
function patch(span: string, original: Step, s: Step): string {
  let out = s.id === original.id ? span : span.replace(`"id": ${JSON.stringify(original.id)}`, `"id": ${JSON.stringify(s.id)}`);
  const added = Object.entries(s).filter(([k]) => !(k in original));
  if (!added.length) return out;
  const end = doEnd(out);
  const one = !out.includes("\n");
  const indent = one ? "" : /\n([ \t]*)"do":/.exec(out)?.[1] ?? "";
  const keys = added.map(([k, v]) => `${JSON.stringify(k)}: ${inline(v)}`);
  out = out.slice(0, end) + keys.map((k) => (one ? `, ${k}` : `,\n${indent}${k}`)).join("") + out.slice(end);
  return out;
}

/**
 * A workflow file's text with its steps replaced, in the file's own layout. Each group holds what one original step
 * became: the element with the original's sentence is the original patched, and any other element is new and is
 * written as the original is, on one line or on several. Pure.
 */
export function rewrite(text: string, groups: Step[][]): string {
  const json = JSON.parse(text) as { steps: Step[] };
  if (text === `${JSON.stringify(json, null, 2)}\n`) return `${JSON.stringify({ ...json, steps: groups.flat() }, null, 2)}\n`;
  const spans = stepSpans(text);
  if (spans.length !== groups.length) throw new Error(`found ${spans.length} step spans for ${groups.length} steps`);
  let out = "", at = 0;
  spans.forEach(([a, b], i) => {
    const lineStart = text.lastIndexOf("\n", a) + 1, indent = text.slice(lineStart, a);
    const span = text.slice(a, b), original = json.steps[i];
    const one = !span.includes("\n");
    out += text.slice(at, a) + groups[i].map((s) => (s.do === original.do ? patch(span, original, s) : one ? inline(s) : multiline(s, indent))).join(`,\n${indent}`);
    at = b;
  });
  return out + text.slice(at);
}

const isMain = import.meta.url === `file://${process.argv[1]}`;
if (isMain) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--root");
  const root = at >= 0 ? args[at + 1] : new URL("..", import.meta.url).pathname;
  const fns = join(root, "packages/naive/src/functions");
  const read = (p: string) => JSON.parse(readFileSync(join(root, p), "utf8"));
  const catalog = read("packages/naive/src/functions/activities.json");
  const names = new Map<string, string>([
    ...(read("packages/naive/src/functions/pcf.json").elements as { id: string, name: string, level: number }[]).filter((e) => e.level === 4).map((e) => [e.id, e.name] as [string, string]),
    ...(catalog.activities as { id: string, statement: string }[]).map((a) => [a.id, a.statement] as [string, string]),
  ]);
  const c: Context = { kinds: catalog.kinds ?? [], names, oneWayDoors: new Set(read("packages/naive/template/governance/delegation.json").one_way_doors ?? []) };
  const counts: Record<string, number> = { code: 0, judge: 0, generate: 0, person: 0 };
  let changed = 0, split = 0, checks = 0;
  for (const fn of readdirSync(fns).filter((d) => !d.includes(".")).sort()) {
    let files: string[] = [];
    try { files = readdirSync(join(fns, fn, "workflows")).filter((f) => f.endsWith(".json")).sort(); } catch { continue; }
    for (const f of files) {
      const p = join(fns, fn, "workflows", f);
      const text = readFileSync(p, "utf8");
      const w = JSON.parse(text) as { id: string, steps: Step[] };
      const grouped = fillWorkflow(fn, w.id, w.steps, c);
      const flat = grouped.flat();
      for (const s of flat) counts[s.engine ?? "generate"]++;
      split += w.steps.filter((s) => !s.engine && s.id === "feed-decisions").length;
      checks += flat.filter((s) => s.id.endsWith("-check-citations") && !w.steps.some((o) => o.id === s.id)).length;
      const next = rewrite(text, grouped);
      if (next !== text) { changed++; if (!args.includes("--dry-run")) writeFileSync(p, next); }
    }
  }
  const summary = { changed, counts, feed_decisions_split: split, citation_checks_added: checks };
  console.log(args.includes("--json") ? JSON.stringify(summary, null, 2) : `${changed} workflow file${changed === 1 ? "" : "s"} ${args.includes("--dry-run") ? "would change" : "changed"}; steps by engine: ${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}; feed-decisions split ${split}; citation checks added ${checks}.`);
}
