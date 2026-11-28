// The kind of an activity, and who performs it by default (EE-179).
//
//   node packages/naive/src/engine/activity-kinds.ts [--function <id>] [--venture <dir>] [--json]
//   naive activities defaults [--function <id>] [--judge] [--json]
//
// A person performs four kinds of activity at any APQC level: a decision, a value, a commitment and a relationship.
// Agents perform the rest. The activity catalog (packages/naive/src/functions/activities.json) holds the kinds as
// data. A kind is told from the words of an activity's statement, or of an APQC level 4 activity's name: the first
// word is its verb and the words after it are its terms. A clause names verbs, terms or both, and a statement meets
// it when its verb is one of the verbs and one of its terms is one of the terms. The first kind with a clause the
// statement meets is the activity's kind.
//
// A kind is an unvalidated prior and it can be wrong, because it reads words and nothing else. A venture's own
// assignment for the activity (operations/activity-assignments.json) replaces it. The command prints every
// activity that has a kind, by function, and writes nothing.
//
// The judge may read the kind (EE-262, C11 of the Jev inventory): `--venture <dir>` (`naive activities defaults --judge`) asks, for each activity the
// venture has not assigned, a Choice over the kinds and other and a Noul for whether any part of it is a person's,
// through the judge seam with activity-kinds.questions.json. The rule kindOf stays pure and is never replaced: the
// judge's answer is kept beside it by judgedKind. A person-kind answer at or above the no line (0.3) makes a person
// the default performer, failing toward the person; an agent is the default only when the Noul is below the no line
// and the Choice is a sure other; anything else keeps the rule. With no judge or no consent the rule decides and the
// command says so. The agent brief (packages/naive/src/engine/agents/assignments.ts) still reads the rule alone;
// carrying the judged default into it is not built.

import { Effect } from "effect";
import { existsSync, readFileSync } from "node:fs";
import { runMain } from "../core/effect/run.ts";
import { noulCall, type JudgeAnswer, type JudgeQuestion } from "../core/judge-protocol.ts";
import { lineOf, question, questionsBeside } from "../core/judge-questions.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { ASSIGNMENTS, isApqcId, readCatalog, readGroups, readPcf } from "./activity-proposals.ts";
import { judge, JudgeWithheld } from "./caching.ts";
import type { ActivityCatalog, Pcf } from "../records/types/records.d.ts";

const QUESTIONS = questionsBeside(import.meta.url, "activity-kinds");
/** The lines the judge's answers are read against: Typesafe's defaults. */
export const LINE = lineOf(QUESTIONS) as { yes: number; no: number };
/** How many activities one request carries. */
export const BATCH = 50;
/** The option that says an activity is none of the person kinds. */
export const OTHER = "other";

export type Kind = NonNullable<ActivityCatalog["kinds"]>[number];
/** An activity that has a kind: where it is defined, the function that owns its process group, and the kind. */
export type Kinded = { id: string; from: "pcf" | "catalog"; function: string; process_group: string; statement: string; kind: string; performer: Kind["performer"] };

/** A statement's words in lower case: the first is its verb and the rest are its terms. Pure. */
export const wordsOf = (statement: string): string[] => statement.toLowerCase().split(/[^a-z]+/).filter(Boolean);

/** The first kind with a clause the statement meets, or null when it meets none. Pure. */
export function kindOf(kinds: readonly Kind[], statement: string): Kind | null {
  const [verb, ...terms] = wordsOf(statement);
  if (!verb) return null;
  return kinds.find((k) => k.when.some((c) => (!c.verbs || c.verbs.includes(verb)) && (!c.terms || terms.some((t) => c.terms?.includes(t))))) ?? null;
}

/** What is wrong with the kinds beyond their schema: a kind listed twice, or a clause that an earlier clause already covers. Pure. */
export function kindProblems(kinds: readonly Kind[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const verbOnly = new Map<string, string>();
  for (const k of kinds) {
    if (seen.has(k.id)) out.push(`kind ${k.id} is listed twice`);
    seen.add(k.id);
    for (const c of k.when) {
      for (const v of c.verbs ?? []) {
        const first = verbOnly.get(v);
        if (first !== undefined) out.push(`kind ${k.id} names the verb ${v}, which kind ${first} already takes with no terms, so the clause can never apply`);
      }
      if (!c.terms) for (const v of c.verbs ?? []) if (!verbOnly.has(v)) verbOnly.set(v, k.id);
    }
  }
  return out;
}

/** An activity under a function: where it is defined, the function that owns its process group, and its words. */
export type Activity = Omit<Kinded, "kind" | "performer">;

/** Every activity under a function: APQC's level 4 activities in the framework's order, then the catalog's. Pure. */
export function allActivities(catalog: ActivityCatalog, groups: Map<string, string>, pcf: Pcf): Activity[] {
  const one = (id: string, from: Activity["from"], group: string, statement: string): Activity[] => {
    const fn = groups.get(group);
    return fn ? [{ id, from, function: fn, process_group: group, statement }] : [];
  };
  return [
    ...pcf.elements.flatMap((e) => (e.level === 4 && isApqcId(e.id) ? one(e.id, "pcf", e.id.split(".").slice(0, 2).join("."), e.name) : [])),
    ...catalog.activities.flatMap((a) => one(a.id, "catalog", a.process_group, a.statement)),
  ];
}

/** Every activity with a kind: APQC's level 4 activities in the framework's order, then the catalog's. Pure. */
export function kinded(catalog: ActivityCatalog, groups: Map<string, string>, pcf: Pcf): Kinded[] {
  const kinds = catalog.kinds ?? [];
  return allActivities(catalog, groups, pcf).flatMap((a) => { const k = kindOf(kinds, a.statement); return k ? [{ ...a, kind: k.id, performer: k.performer }] : []; });
}

/** What each person kind covers, in the words the judge reads. A kind the catalog adds later is described by its basis. */
const KIND_TEXT: Record<string, string> = {
  decision: "It decides: approves, selects, prioritizes or hires, or sets a policy, limit, target, price or budget",
  value: "It sets or weighs what the business holds to be right or worth pursuing",
  commitment: "It commits the business to someone outside it: signs, promises, negotiates or agrees terms",
  relationship: "It builds or keeps a relationship with a person: a customer, a partner, an investor or a member of staff",
};

/** The judge request for a batch of activities: their statements, a kind Choice and a person-kind Noul each. Pure. */
export function kindsRequest(kinds: readonly Kind[], items: readonly Activity[]): { state: Record<string, unknown>; questions: Record<string, JudgeQuestion> } {
  const options: Record<string, string> = Object.fromEntries(kinds.filter((k) => k.performer === "person").map((k) => [k.id, KIND_TEXT[k.id] ?? k.basis ?? k.id]));
  options[OTHER] = "None of these: work an agent can do and a person can check";
  const activities: Record<string, string> = {}, questions: Record<string, JudgeQuestion> = {};
  items.forEach((x, i) => {
    const a = String(i + 1);
    activities[a] = x.statement;
    questions[`kind:${a}`] = question(QUESTIONS, "kind", { a, kinds: options });
    questions[`person:${a}`] = question(QUESTIONS, "person-kind", { a });
  });
  return { state: { activities }, questions };
}

/** One activity's default as the rule and the judge give it together. */
export type JudgedKind = { id: string; kind: string | null; performer: "person" | "agent"; by: "judge" | "rule"; p?: number; rule: string | null };

/**
 * The default for the activity at position n of its batch (from 1). Pure: no I/O and no model.
 * A person-kind Noul at or above the no line makes a person the performer, with the judge's sure kind, else the
 * rule's, else none named; a Noul below the no line with a sure other makes an agent the performer; anything else,
 * an answer missing included, keeps the rule.
 */
export function judgedKind(kinds: readonly Kind[], item: Activity, n: number, answers: Readonly<Record<string, JudgeAnswer>>, line = LINE): JudgedKind {
  const rule = kindOf(kinds, item.statement);
  const byRule: JudgedKind = { id: item.id, kind: rule?.id ?? null, performer: rule?.performer === "person" ? "person" : "agent", by: "rule", rule: rule?.id ?? null };
  const person = answers[`person:${n}`], choice = answers[`kind:${n}`];
  if (person?.type !== "noul") return byRule;
  const sure = choice?.type === "choice" && choice.confidence >= line.yes ? choice.choice : null;
  if (person.noul >= line.no) return { id: item.id, kind: sure && sure !== OTHER ? sure : rule?.id ?? null, performer: "person", by: "judge", p: person.noul, rule: byRule.rule };
  if (noulCall(person.noul, line) === "no" && sure === OTHER) return { id: item.id, kind: null, performer: "agent", by: "judge", p: person.noul, rule: byRule.rule };
  return byRule;
}

/**
 * Asks the judge for the kinds of the activities, BATCH to a request, through the judge seam. It writes nothing but
 * the seam's own logs; withheld says why nothing was asked, and then every default is the rule's.
 */
export async function judgeKinds(dir: string, kinds: readonly Kind[], items: readonly Activity[], { cmd, send, batch = BATCH }: { cmd?: string | string[]; send?: boolean; batch?: number } = {}): Promise<{ kinds: JudgedKind[]; model: string | null; withheld?: string }> {
  const out: JudgedKind[] = [];
  let model: string | null = null;
  for (let i = 0; i < items.length; i += batch) {
    const part = items.slice(i, i + batch);
    try {
      const j = await judge(dir, kindsRequest(kinds, part), { cmd, send, site: "activity-kinds" });
      model = j.model ?? model;
      part.forEach((x, k) => out.push(judgedKind(kinds, x, k + 1, j.answers)));
    } catch (e) {
      if (!(e instanceof JudgeWithheld)) throw e;
      return { kinds: items.map((x) => judgedKind(kinds, x, 0, {})), model: null, withheld: `${e.reason}: ${e.message}. Every default is the verb rule's.` };
    }
  }
  return { kinds: out, model };
}

/** The activities a venture assigns itself, which no default replaces. */
export function assignedIn(dir: string): Set<string> {
  const f = ventureFile(dir, ASSIGNMENTS);
  if (!existsSync(f)) return new Set();
  const doc: unknown = JSON.parse(readFileSync(f, "utf8"));
  const acts = doc && typeof doc === "object" ? (doc as { activities?: unknown }).activities : undefined;
  return new Set(acts && typeof acts === "object" ? Object.keys(acts) : []);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const at = args.indexOf("--function");
  const only = at < 0 ? undefined : args[at + 1];
  const vAt = args.indexOf("--venture");
  const venture = vAt < 0 ? undefined : args[vAt + 1];
  const read = await runMain(Effect.gen(function* () {
    const groups = yield* readGroups();
    if (only !== undefined && ![...groups.values()].includes(only)) {
      console.error(`no function ${only}: the functions are ${[...new Set(groups.values())].join(", ")}`);
      process.exitCode = 2;
      return null;
    }
    const catalog = yield* readCatalog(), pcf = yield* readPcf();
    if (venture !== undefined) return { catalog, all: allActivities(catalog, groups, pcf).filter((a) => only === undefined || a.function === only) };
    const found = kinded(catalog, groups, pcf).filter((k) => only === undefined || k.function === only);
    if (json) { console.log(JSON.stringify({ defaults: found }, null, 2)); return; }
    for (const fn of [...new Set(found.map((k) => k.function))]) {
      console.log(`\n${fn}`);
      for (const k of found.filter((x) => x.function === fn)) console.log(`  ${k.id}  ${k.statement}  (${k.kind}: a ${k.performer} performs it)`);
    }
    console.log(`\n${found.length} activities have a kind, so a person performs them by default. The words that mark a kind are unvalidated priors, and a business's own assignment replaces a default. Nothing written.`);
    return null;
  }));
  if (read && venture !== undefined) {
    const assigned = assignedIn(venture);
    const open = read.all.filter((a) => !assigned.has(a.id));
    const r = await judgeKinds(venture, read.catalog.kinds ?? [], open);
    const byId = new Map(open.map((a) => [a.id, a]));
    const changed = r.kinds.filter((k) => k.by === "judge" && (k.performer === "person") !== (k.rule !== null));
    if (json) console.log(JSON.stringify({ assigned: assigned.size, model: r.model, ...(r.withheld ? { withheld: r.withheld } : {}), defaults: r.kinds.filter((k) => k.performer === "person"), changed }, null, 2));
    else {
      if (r.withheld) console.log(`judge not asked: ${r.withheld}`);
      for (const k of changed) console.log(`  ${k.id}  ${byId.get(k.id)?.statement ?? ""}  (the judge says a ${k.performer} performs it${k.kind ? `, as a ${k.kind}` : ""}, p ${k.p?.toFixed(2)}; the verb rule says ${k.rule ? "a person" : "an agent"})`);
      console.log(`\n${r.kinds.filter((k) => k.performer === "person").length} of ${open.length} unassigned activities default to a person; ${changed.length} differ from the verb rule; ${assigned.size} the business assigned itself. Nothing written.`);
    }
  }
}
