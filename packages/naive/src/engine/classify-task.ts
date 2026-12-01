// Task routing rule 1 on the judge (EE-257): a task written in plain words is labelled by the judge, and the pure
// routing rules 2 to 5 (packages/naive/src/engine/route-task.ts) pick who takes it, as before. One request per task,
// the three questions in route-task.questions.json beside this module:
//
//   function       a Choice over the 13 function ids (departments.json) and none
//   class          a Choice over the decision classes the delegation names and none
//   one-way-door   a Noul: could the task be impossible or very costly to undo
//
// Reading the answers is code, at the file's line (Typesafe's default, yes 0.7 and no 0.3):
//
//   - every function and every class whose probability is at or above the no line is a label (with no probabilities,
//     the answer's own option when its confidence clears the no line); none is never a label;
//   - a lone function below the yes line is uncertain, so the route widens to the lead whose portfolio holds it;
//   - a one-way door above the no line, or one the judge left unanswered, always goes to a person (rule 2).
//
// The task's words are redacted (platform/redact.ts) before they are sent. With no judge or no consent, classifyTask
// throws JudgeWithheld and the caller keeps today's behaviour: the functions are given by whoever asks, and it says so.
//
//   naive agent route "<task>" [--venture <dir>] [--functions a,b] [--measure <id>] [--send] [--json]

import { question, questionsBeside } from "../core/judge-questions.ts";
import type { ChoiceAnswer, JudgeAnswer } from "../core/judge-protocol.ts";
import { judge } from "./caching.ts";
import { redact } from "../platform/redact.ts";
import { departments } from "./agents/function-spec.ts";
import { answerFor, routeContext, type RouteAnswer } from "./agents/lead-spec.ts";
import { routeTask, type Context, type Task } from "./route-task.ts";

const QUESTIONS = questionsBeside(import.meta.url, "route-task");
export const SITE = QUESTIONS.site;
export const LINE = { yes: QUESTIONS.line.yes, no: QUESTIONS.line.no ?? QUESTIONS.line.yes };
export const NONE = "none";

/** What the judge said about one task, read at the line. */
export type Classified = {
  task: Task;
  /** A lone function below the yes line: the route widens to its lead. */
  uncertain: boolean;
  one_way_door: number | null;
  model: string | null;
  /** Each label with its probability, for the answer a person reads. */
  labels: { functions: Record<string, number>; classes: Record<string, number> };
};

/** The options a task is labelled from: the function ids with what each governs and runs, and the delegation's classes. */
export function optionsOf(ctx: Context): { functions: Record<string, string>; classes: Record<string, string> } {
  const fns: Record<string, string> = {};
  for (const d of departments()) if (!ctx.functions || ctx.functions.includes(d.id)) fns[d.id] = [d.label, d.governance, d.operations].filter(Boolean).join(": ");
  fns[NONE] = "The task belongs to no function of the business";
  const classes: Record<string, string> = {};
  for (const c of classesOf(ctx)) classes[c] = c.replace(/-/g, " ");
  classes[NONE] = "The task needs no decision beyond doing the work";
  return { functions: fns, classes };
}

/** Every decision class the routing context knows: its grants' classes, its one-way doors and its never-redelegated classes. */
const classesOf = (ctx: Context): string[] => [...new Set([...(ctx.classes ?? []), ...(ctx.one_way_doors ?? []), ...(ctx.never_redelegated ?? [])])].sort();

/** The judge request for one task. Pure. */
export function classifyRequest(text: string, ctx: Context) {
  const o = optionsOf(ctx);
  return {
    state: { task: { text: redact(text) } },
    questions: { function: question(QUESTIONS, "function", { functions: o.functions }), class: question(QUESTIONS, "class", { classes: o.classes }), "one-way-door": question(QUESTIONS, "one-way-door") },
  };
}

/** The labels a Choice answer gives at the no line, with their probabilities; none is never one. Pure. */
export function labelsOf(a: JudgeAnswer | undefined, no = LINE.no): Record<string, number> {
  if (a?.type !== "choice") return {};
  const c = a as ChoiceAnswer;
  const ps = c.probabilities && Object.keys(c.probabilities).length ? c.probabilities : { [c.choice]: c.confidence };
  return Object.fromEntries(Object.entries(ps).filter(([k, p]) => k !== NONE && p >= no).sort(([, a1], [, b1]) => b1 - a1));
}

/** Reads the judge's answers into a task for the routing rules. Pure. */
export function readClassification(answers: Record<string, JudgeAnswer>, { measure = null, model = null }: { measure?: string | null; model?: string | null } = {}): Classified {
  const functions = labelsOf(answers.function), classes = labelsOf(answers.class);
  const door = answers["one-way-door"];
  const ids = Object.keys(functions);
  return {
    task: { functions: ids, measure, classes: Object.keys(classes) },
    uncertain: ids.length === 1 && functions[ids[0]] < LINE.yes,
    one_way_door: door?.type === "noul" ? door.noul : null,
    model,
    labels: { functions, classes },
  };
}

/** Asks the judge to label a task. Throws JudgeWithheld with no judge or no consent, so the caller keeps its rule. */
export async function classifyTask(dir: string | null, text: string, { measure = null, send, cmd }: { measure?: string | null; send?: boolean; cmd?: string | string[] } = {}): Promise<Classified> {
  const j = await judge(dir, classifyRequest(text, routeContext(dir)), { site: SITE, send, ...(cmd ? { cmd } : {}) });
  return readClassification(j.answers, { measure, model: j.model });
}

/** A routed task with how it was labelled. */
export type RoutedText = RouteAnswer & { classified: Classified; widened?: boolean };

/**
 * Routes a classified task by code: a possible one-way door goes to a person (rule 2); a lone uncertain function widens
 * to the lead whose portfolio holds it; everything else is Naive's routing rule (routeFor). Pure but for reading the
 * venture's routing context.
 */
export function routeClassified(c: Classified, dir: string | null): RoutedText {
  if (c.one_way_door === null) return { to: "person", role: null, rule: 2, why: "the judge left the one-way door question unanswered, so a person takes the task", tool: null, staffed: true, classified: c };
  if (c.one_way_door > LINE.no) return { to: "person", role: null, rule: 2, why: `the task may be a one-way door (${c.one_way_door} above the no line ${LINE.no}), so a person takes it`, tool: null, staffed: true, classified: c };
  const ctx = routeContext(dir);
  if (c.uncertain) {
    const fn = c.task.functions[0];
    const lead = ctx.leads.find((l) => l.portfolio.includes(fn));
    const base = routeTask(c.task, ctx);
    if (lead && base.to !== "person") return { ...answerFor({ to: "lead", role: lead.id, rule: 4, why: `the task most likely belongs to ${fn}, but only at ${c.labels.functions[fn]}, below the yes line ${LINE.yes}, so it widens to ${lead.id}, whose portfolio holds ${fn}` }, dir), classified: c, widened: true };
  }
  return { ...answerFor(routeTask(c.task, ctx), dir), classified: c };
}

/** Labels a task in plain words with the judge, then routes it. Throws JudgeWithheld with no judge or no consent. */
export async function routeText(text: string, dir: string | null, o: { measure?: string | null; send?: boolean; cmd?: string | string[] } = {}): Promise<RoutedText> {
  return routeClassified(await classifyTask(dir, text, o), dir);
}
