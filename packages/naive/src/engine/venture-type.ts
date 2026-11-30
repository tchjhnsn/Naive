// Venture types (EE-082): the registry, and a classifier that reads a founder's few words and says
// which type the venture is. The classifier asks a judge one yes-or-no question per type (Noul) and ranks
// the answers; below the threshold it is uncertain, and the founder picks from the list instead. Without a
// judge there is no model call at all: the list is the way to choose.
//
//   node packages/naive/src/engine/venture-type.ts list
//   node packages/naive/src/engine/venture-type.ts classify "<a few words about the venture>"
//
// The judge is the one judge seam (EE-252, judge in packages/naive/src/engine/caching.ts): NAIVE_JUDGE_CMD on a
// laptop, the host's judge hook when hosted. The founder's words are sent only on the founder's own command (send),
// since no venture exists yet to hold a judge.send consent; create-venture and the classify command pass it.
// The question is data in venture-type.questions.json beside this module (EE-253), and so is the line in force,
// THRESHOLD, 0.5, kept from before the seam: below Typesafe's default 0.7 yes line (EE-252), and the founder confirms
// every type it proposes. Tests use a stand-in judge.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { JudgeQuestion } from "../core/judge-protocol.ts";
import { question, questionsBeside } from "../core/judge-questions.ts";
import { judge, judgeAvailable, type Judged, JudgeWithheld } from "./caching.ts";
import { loadRoles, type Role } from "../roles/roles.ts";
import type { VentureTypes } from "../records/types/records.d.ts";

type VentureType = VentureTypes["types"][number];

const repo = new URL("../../../..", import.meta.url).pathname;
const QUESTIONS = questionsBeside(import.meta.url, "venture-type");
export const THRESHOLD = QUESTIONS.line.yes;

export function types(): VentureType[] {
  return JSON.parse(readFileSync(join(repo, "packages/naive/src/engine/venture-types.json"), "utf8")).types;
}
export const typeOf = (id: string) => types().find((t) => t.id === id) ?? null;

/** The roles a person can hold in a venture (EE-082): the role library's person and either roles (EE-229). */
export function roles(): Role[] {
  return [...loadRoles().values()].filter((r) => r.kind !== "agent");
}

/** Whether a model can classify: a judge answers here (NAIVE_JUDGE_CMD, or the host's judge hook when hosted). */
export const canClassify = judgeAvailable;

/** The typed request: for each type, is the venture described this kind of venture? */
export function request(description: string) {
  const ts = types();
  const questions: Record<string, JudgeQuestion> = Object.fromEntries(ts.map((t) => [`type:${t.id}`,
    question(QUESTIONS, "type", { label: t.label.toLowerCase(), about: t.description, examples: t.examples.join(", ") })]));
  return { state: { venture: { description } }, questions };
}

/**
 * Ranked types for a description, most likely first, with uncertain set when none reaches the threshold. send is the
 * founder's own command to send their words; without it, or without a judge, it throws and the founder picks from the list.
 */
export async function classify(description: string, { send, dir = null, cmd }: { send?: boolean; dir?: string | null; cmd?: string | string[] } = {}) {
  let judged: Judged;
  try { judged = await judge(dir, request(description), { site: "venture-type", send, ...(cmd ? { cmd } : {}) }); }
  catch (e) { if (e instanceof JudgeWithheld) throw new Error(`${e.message}; pick a type from the list`); throw e; }
  const ranked = types().map((t) => {
    const a = judged.answers[`type:${t.id}`];
    return { id: t.id, label: t.label, p: a?.type === "noul" ? a.noul : 0 };
  }).sort((a, b) => b.p - a.p);
  return { model: judged.model, ranked, best: ranked[0].p >= THRESHOLD ? ranked[0] : null, uncertain: ranked[0].p < THRESHOLD };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [cmd, ...words] = process.argv.slice(2);
  if (cmd === "list") for (const t of types()) console.log(`${t.id.padEnd(18)} ${t.label}: ${t.description}`);
  else if (cmd === "classify" && words.length) {
    try { console.log(JSON.stringify(await classify(words.join(" "), { send: true }), null, 2)); } catch (e) { console.error((e as Error).message); process.exit(1); }
  } else { console.error('usage: node packages/naive/src/engine/venture-type.ts list | classify "<a few words>"'); process.exit(2); }
}
