#!/usr/bin/env node
// Interview coding down the problem tree (EE-219, EE-262, C19 of the Jev inventory). The problem ranking
// (packages/naive/src/engine/problems.ts) counts what interviews say, and each interview's problems entry is coded from
// its transcript the way qualitative research codes to a codebook. This module asks the judge to propose that entry:
//
//   1. a staged Choice down foundation/problem.json: the forms under the root statement and none, then the forms under
//      the one picked and this one, until the judge answers this one or reaches a form with nothing under it;
//   2. three Nouls on the form reached: raised unprompted, ranked first, pays for a workaround.
//
//   stepRequest(nodes, at, transcript)       pure: the Choice for one level
//   descend(nodes, at, answer)               pure: the next level, the form reached, none, or left in the band
//   codesRequest(form, transcript)           pure: the three Nouls
//   decideCodes(form, answers)               pure: the proposed entry, or why it is left uncoded
//   codeInterview(dir, id)                   reads the records, asks through the judge seam, decides
//
//   node packages/naive/src/engine/interview-coding.ts <venture dir> <interview id> [--json]
//
// It writes nothing: a person reads the proposed entry and writes it into validation/interviews/<id>.json, or does
// not. A Choice in the band stops the descent and leaves the interview uncoded; raised in the band leaves the entry
// uncoded; ranked first or a workaround in the band is left out of the entry and named as unsure. Nothing is sent
// when the interview records no consent given. With no judge or no consent the interview stays uncoded and the output
// says the judge was not asked. One form per interview is reached; coding an interview to more than one form is a
// person's (not built).

import { Effect } from "effect";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { runPromise } from "../core/effect/run.ts";
import { noulCall, type JudgeAnswer, type JudgeQuestion } from "../core/judge-protocol.ts";
import { lineOf, question, questionsBeside } from "../core/judge-questions.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { choiceCall } from "./alignment.ts";
import { judge, JudgeWithheld } from "./caching.ts";
import { problemInputs, type Node } from "./problems.ts";
import { redact } from "../platform/redact.ts";
import type { ValidationInterview } from "../records/types/records.d.ts";

const QUESTIONS = questionsBeside(import.meta.url, "interview-coding");
export const LINE = lineOf(QUESTIONS) as { yes: number; no: number };
/** The option at the root that says the interview bears on none of the problems. */
export const NONE = "none";
/** The option below the root that says the interview bears on the problem picked, not a narrower one. */
export const THIS = "this one";

export type Entry = NonNullable<ValidationInterview["problems"]>[number];
export type Step = { next: string } | { reached: string | null } | { left: string };
export type Coded = { entry: Entry; unsure: string[] } | { left: string };

/** The forms directly under a form, or under the root statement when at is null. Pure. */
export const childrenOf = (nodes: readonly Node[], at: string | null): Node[] => nodes.filter((n) => n.parent === at);

/** The judge request for one level of the tree: the transcript, the forms to choose from, and the Choice. Pure. */
export function stepRequest(nodes: readonly Node[], at: string | null, transcript: string): { state: Record<string, unknown>; questions: Record<string, JudgeQuestion> } {
  const kids = childrenOf(nodes, at), here = at === null ? null : nodes.find((n) => n.id === at) ?? null;
  const problems: Record<string, string> = Object.fromEntries(kids.map((k) => [k.id, k.statement]));
  const options: Record<string, string> = Object.fromEntries(kids.map((k) => [k.id, `The problem problems.${k.id}`]));
  if (here) { problems[THIS] = here.statement; options[THIS] = `The problem it sits under, problems.${THIS}, and none narrower`; }
  else options[NONE] = "None of these problems";
  return { state: { transcript, problems }, questions: { pick: question(QUESTIONS, "pick", { options }) } };
}

/** Where one answer takes the descent. Pure: no I/O and no model. */
export function descend(nodes: readonly Node[], at: string | null, answer: JudgeAnswer | undefined, line = LINE): Step {
  const c = choiceCall(answer, line.yes);
  if (!c.sure || !c.choice) return { left: `the judge was not sure which problem ${at === null ? "under the root statement" : `under ${at}`} it bears on${c.p === null ? "" : ` (${c.p.toFixed(2)})`}` };
  if (c.choice === NONE) return { reached: null };
  if (c.choice === THIS) return { reached: at };
  return childrenOf(nodes, c.choice).length ? { next: c.choice } : { reached: c.choice };
}

/** The judge request for the three codes on the form reached. Pure. */
export function codesRequest(form: Node, transcript: string): { state: Record<string, unknown>; questions: Record<string, JudgeQuestion> } {
  return { state: { transcript, problems: { chosen: form.statement } }, questions: { unprompted: question(QUESTIONS, "unprompted"), "ranked-first": question(QUESTIONS, "ranked-first"), workaround: question(QUESTIONS, "workaround") } };
}

/** The proposed entry from the three Nouls. Pure: no I/O and no model. */
export function decideCodes(form: Node, answers: Readonly<Record<string, JudgeAnswer>>, line = LINE): Coded {
  const call = (k: string) => { const a = answers[k]; return a?.type === "noul" ? { call: noulCall(a.noul, line), p: a.noul } : null; };
  const raised = call("unprompted"), first = call("ranked-first"), paid = call("workaround");
  if (!raised || raised.call === "unsure") return { left: `the judge was not sure whether ${form.id} was raised unprompted${raised ? ` (${raised.p.toFixed(2)})` : ""}` };
  const unsure: string[] = [];
  const entry: Entry = { problem: form.id, raised: raised.call === "yes" ? "unprompted" : "prompted" };
  if (first?.call === "yes") entry.ranked_first = true; else if (!first || first.call === "unsure") unsure.push("ranked_first");
  if (paid?.call === "yes") entry.pays_for_workaround = true; else if (!paid || paid.call === "unsure") unsure.push("pays_for_workaround");
  entry.note = `Proposed by the judge (raised ${raised.p.toFixed(2)}${first ? `, ranked first ${first.p.toFixed(2)}` : ""}${paid ? `, workaround ${paid.p.toFixed(2)}` : ""}); a person confirms it from the transcript.`;
  return { entry, unsure };
}

/** The transcript's text: a raw source id or a venture path, read as raw/sources/<id>/text.md or the file itself. */
export function transcriptOf(dir: string, source: string): string | null {
  const tries = [ventureFile(dir, join(source, "text.md")), ventureFile(dir, join("raw/sources", source, "text.md")), ventureFile(dir, source)];
  const f = tries.find((t) => existsSync(t) && !t.endsWith("/"));
  try { return f ? readFileSync(f, "utf8") : null; } catch { return null; }
}

export type InterviewCoding = { interview: string; path: string[]; model: string | null } & ({ entry: Entry; unsure: string[] } | { none: true } | { left: string } | { withheld: string });

/** Codes one interview through the judge seam, one request per level and one for the codes. It writes nothing. */
export async function codeInterview(dir: string, id: string, { cmd, send }: { cmd?: string | string[]; send?: boolean } = {}): Promise<InterviewCoding> {
  const file = ventureFile(dir, `validation/interviews/${id}.json`);
  if (!existsSync(file)) throw new Error(`no interview validation/interviews/${id}.json`);
  const interview = JSON.parse(readFileSync(file, "utf8")) as ValidationInterview;
  const base = { interview: id, path: [] as string[], model: null as string | null };
  if (interview.consent?.given !== true) return { ...base, withheld: "the interview records no consent given, so its transcript is never sent" };
  const text = transcriptOf(dir, interview.transcript.source);
  if (text === null) return { ...base, left: `no transcript at ${interview.transcript.source}` };
  const { nodes } = await runPromise(problemInputs(dir).pipe(Effect.map((i) => ({ nodes: i.nodes }))));
  if (!nodes.length) return { ...base, left: "foundation/problem.json has no forms to code to" };
  const transcript = String(redact(text));
  let at: string | null = null;
  try {
    for (let depth = 0; depth <= nodes.length; depth++) {
      const j = await judge(dir, stepRequest(nodes, at, transcript), { cmd, send, site: "interview-coding" });
      base.model = j.model ?? base.model;
      const s = descend(nodes, at, j.answers.pick);
      if ("left" in s) return { ...base, left: s.left };
      if ("next" in s) { base.path.push(s.next); at = s.next; continue; }
      if (s.reached === null) return { ...base, none: true };
      if (base.path.at(-1) !== s.reached) base.path.push(s.reached);
      const form = nodes.find((n) => n.id === s.reached) as Node;
      const c = await judge(dir, codesRequest(form, transcript), { cmd, send, site: "interview-coding" });
      const coded = decideCodes(form, c.answers);
      return "left" in coded ? { ...base, left: coded.left } : { ...base, entry: coded.entry, unsure: coded.unsure };
    }
    return { ...base, left: "the tree has a cycle, so the descent stopped" };
  } catch (e) {
    if (!(e instanceof JudgeWithheld)) throw e;
    return { ...base, withheld: `${e.reason}: ${e.message}. The interview stays uncoded.` };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, id] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!dir || !id || !existsSync(join(dir, "venture.json"))) { console.error("usage: node packages/naive/src/engine/interview-coding.ts <venture dir> <interview id> [--json]"); process.exit(2); }
  const r = await codeInterview(dir, id);
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else if ("withheld" in r) console.log(`judge not asked: ${r.withheld}`);
  else if ("left" in r) console.log(`left uncoded: ${r.left}${r.path.length ? ` (reached ${r.path.join(" > ")})` : ""}`);
  else if ("none" in r) console.log(`the judge reads ${id} as bearing on none of the problems in the tree`);
  else {
    console.log(`proposed for validation/interviews/${id}.json problems (${r.path.join(" > ")}):`);
    console.log(JSON.stringify(r.entry, null, 2));
    if (r.unsure.length) console.log(`unsure, so left out: ${r.unsure.join(", ")}`);
  }
  if (!process.argv.includes("--json")) console.log("Nothing was written; a person confirms the coding from the transcript.");
}
