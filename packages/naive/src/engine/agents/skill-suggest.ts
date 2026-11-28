// Skill suggestion for an agent's brief (EE-263, Typesafe's skill_suggestion pattern, docs/design/JEV_IN_NAIVE_2026-11-28.md
// "Agent cost"). Naive ships about 150 skills in the 13 function modules. A brief that lists every skill of a function
// makes the agent pick, and a wrong or needless skill load costs tokens on every run. So the judge suggests, in two
// staged requests through the one judge seam (judge() in packages/naive/src/engine/caching.ts), with the questions in
// skill-suggestion.questions.json beside this module:
//
//   request 1   group, a Choice over the skill groups the role may use (each a function, with its label and APQC
//               category), and group-none, a companion Noul that no group fits. Skipped when the role has one group,
//               as a function agent or a worker does.
//   request 2   skill, a Choice over the picked group's skills (each with its SKILL.md description) and none, and
//               skill-none, a companion Noul that no skill fits.
//
// The suggestion is the top skill when its confidence is at or above the yes line and the companion Noul at or below the
// no line, with at most MAX - 1 more whose probability is at or above the no line. Anything else, no judge, no consent or
// a judge that fails keeps the full list, and the result says why. Only the brief changes: withSuggestedSkills sets the
// brief's spec.skills to the suggested ones and carries their SKILL.md text, so the agent reads only those.
//
//   skillGroups(role)                    the groups a role may use, each with its skills and their descriptions
//   suggestSkills(dir, role, task)       asks through the seam; { kind: "suggested", ... } or { kind: "all", why }
//   withSuggestedSkills(brief, s, role)  pure: the brief carrying only the suggested skills, or as it was

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { ChoiceAnswer, JudgeAnswer, NoulAnswer } from "../../core/judge-protocol.ts";
import { lineOf, question, questionsBeside } from "../../core/judge-questions.ts";
import { judge } from "../caching.ts";
import { withheldWhy } from "../step-judge.ts";
import type { AgentBrief, BriefFile } from "./brief.ts";
import { functionAgent, functionIds, naivePath } from "./function-spec.ts";
import { leadAgent, leadIds } from "./lead-spec.ts";
import { functionOfAgent } from "./reach.ts";

const QUESTIONS = questionsBeside(import.meta.url, "skill-suggestion");
export const LINE = { yes: lineOf(QUESTIONS).yes, no: lineOf(QUESTIONS).no ?? 1 - lineOf(QUESTIONS).yes };
/** At most this many skills go in a brief. */
export const MAX = 3;
const NONE = "none";

export type SkillEntry = { name: string; path: string; file: string; description: string };
export type SkillGroup = { id: string; label: string; apqc: string; skills: SkillEntry[] };
export type Suggestion = { kind: "suggested"; group: string; skills: string[]; p: number; lines: string[] } | { kind: "all"; why: string; lines: string[] };

/** The description in a SKILL.md's frontmatter, folded onto one line, or "". Pure on the text. */
export function skillDescription(text: string): string {
  const m = /^---\n([\s\S]*?)\n---/.exec(text);
  if (!m) return "";
  const rows = m[1].split("\n");
  const i = rows.findIndex((r) => /^description:/.test(r));
  if (i < 0) return "";
  const first = rows[i].replace(/^description:\s*/, "").replace(/^[>|]-?\s*$/, "");
  const rest: string[] = [];
  for (const r of rows.slice(i + 1)) { if (/^\S/.test(r)) break; rest.push(r.trim()); }
  return [first, ...rest].filter(Boolean).join(" ").replace(/^["']|["']$/g, "").trim();
}

/** One function's skill group: each skill with its SKILL.md and description. */
function group(fn: string): SkillGroup {
  const s = functionAgent(fn);
  const skills = s.skills.map((k) => {
    const file = join(s.module, `${k.path.replace("/function/", "")}SKILL.md`);
    return { name: k.name, path: k.path, file, description: existsSync(file) ? skillDescription(readFileSync(file, "utf8")) : "" };
  });
  return { id: fn, label: s.label, apqc: s.charter.apqc, skills };
}

/** The skill groups a role may use: a function agent's or a worker's own function, a lead's portfolio, else every function. */
export function skillGroups(role: string | null): SkillGroup[] {
  const fn = functionOfAgent(role);
  if (fn && (functionIds() as string[]).includes(fn)) return [group(fn)];
  if (role && (leadIds() as string[]).includes(role)) return leadAgent(role).portfolio.map((f) => group(f));
  return (functionIds() as string[]).map(group);
}

const choiceOf = (a: Readonly<Record<string, JudgeAnswer>>, k: string) => a[k] as ChoiceAnswer | undefined;
const noulOf = (a: Readonly<Record<string, JudgeAnswer>>, k: string) => a[k] as NoulAnswer | undefined;

/** The group the first request picked, or why none was. Pure. */
export function pickedGroup(a: Readonly<Record<string, JudgeAnswer>>, line = LINE): { group: string } | { why: string } {
  const g = choiceOf(a, "group"), n = noulOf(a, "group-none");
  if (!g || !n) return { why: "the judge did not answer which skill group fits" };
  if (g.choice === NONE || n.noul > line.no || g.confidence < line.yes) return { why: `the judge picked no skill group with confidence (top ${g.choice} at ${g.confidence.toFixed(2)}, none fits at ${n.noul.toFixed(2)})` };
  return { group: g.choice };
}

/** The skills the second request picked, best first, or why none were. Pure. */
export function pickedSkills(a: Readonly<Record<string, JudgeAnswer>>, line = LINE): { skills: string[]; p: number } | { why: string } {
  const s = choiceOf(a, "skill"), n = noulOf(a, "skill-none");
  if (!s || !n) return { why: "the judge did not answer which skill fits" };
  if (s.choice === NONE || n.noul > line.no || s.confidence < line.yes) return { why: `the judge picked no skill with confidence (top ${s.choice} at ${s.confidence.toFixed(2)}, none fits at ${n.noul.toFixed(2)})` };
  const more = Object.entries(s.probabilities ?? {}).filter(([k, p]) => k !== s.choice && k !== NONE && p >= line.no).sort((x, y) => y[1] - x[1]).map(([k]) => k);
  return { skills: [s.choice, ...more].slice(0, MAX), p: s.confidence };
}

/**
 * Asks the judge which skills a task needs, in at most two requests. Never throws for a missing judge or consent: the
 * answer is then the full list with why.
 */
export async function suggestSkills(dir: string | null, role: string | null, task: string, { send }: { send?: boolean } = {}): Promise<Suggestion> {
  const groups = skillGroups(role).filter((g) => g.skills.length);
  const lines: string[] = [];
  if (!groups.length) return { kind: "all", why: "the role has no skills to choose from", lines };
  const ask = async (questions: Record<string, ReturnType<typeof question>>) => {
    const r = await judge(dir, { state: { task }, questions }, { site: "skill-suggestion", ...(send ? { send } : {}) });
    if (r.line) lines.push(r.line);
    return r.answers;
  };
  try {
    let g = groups[0];
    if (groups.length > 1) {
      const options = Object.fromEntries([...groups.map((x) => [x.id, `${x.label} (APQC ${x.apqc}): ${x.skills.map((k) => k.name).join(", ")}`]), [NONE, "No group's skills fit the task"]]);
      const first = pickedGroup(await ask({ group: question(QUESTIONS, "group", { groups: options }), "group-none": question(QUESTIONS, "group-none") }));
      if ("why" in first) return { kind: "all", why: first.why, lines };
      g = groups.find((x) => x.id === first.group) ?? g;
    }
    const options = Object.fromEntries([...g.skills.map((k) => [k.name, k.description || k.name]), [NONE, "No skill fits the task"]]);
    const second = pickedSkills(await ask({ skill: question(QUESTIONS, "skill", { skills: options }), "skill-none": question(QUESTIONS, "skill-none") }));
    if ("why" in second) return { kind: "all", why: second.why, lines };
    return { kind: "suggested", group: g.id, skills: second.skills, p: second.p, lines };
  } catch (e) {
    return { kind: "all", why: withheldWhy(e), lines };
  }
}

/**
 * The brief carrying only the suggested skills: spec.skills narrowed to them (a lead, which lists none, gets them
 * listed), and each skill's SKILL.md text in skills, so the prompt holds only those. With the full list kept, the
 * brief is returned as it was, with skill_suggestion saying why. Pure but for reading the suggested SKILL.md files.
 */
export function withSuggestedSkills(brief: AgentBrief, s: Suggestion, role: string | null = brief.role): AgentBrief {
  if (s.kind === "all") return { ...brief, spec: { ...brief.spec, skill_suggestion: { kept: "all", why: s.why } } };
  const g = skillGroups(role).find((x) => x.id === s.group);
  const chosen = (g?.skills ?? []).filter((k) => s.skills.includes(k.name));
  const files: BriefFile[] = chosen.filter((k) => existsSync(k.file)).map((k) => ({ path: k.file.slice(naivePath("").length).replace(/^\//, ""), text: readFileSync(k.file, "utf8") }));
  const known = new Set((brief.skills ?? []).map((f) => f.path));
  return {
    ...brief,
    spec: { ...brief.spec, skills: chosen.map((k) => ({ name: k.name, path: k.path })), skill_suggestion: { kept: "suggested", group: s.group, skills: s.skills, p: s.p } },
    skills: [...(brief.skills ?? []), ...files.filter((f) => !known.has(f.path))],
  };
}
