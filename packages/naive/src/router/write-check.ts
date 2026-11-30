// The independent write check (EE-257): the router asks the judge about an agent's write before the gate, instead of
// trusting the confidence the writing agent gives itself. It runs only when every one of these holds:
//
//   - a person allowed judgments to leave the machine (judge.send with judge.set_by naming a person in naive.config.json);
//   - the writer is an agent (a person's write is never checked, and neither is the signal projector's);
//   - a gate rule with confidence_below covers the write, so the gate will read the number (confidenceCall);
//   - the record is not marked private or sensitive.
//
// It asks the two Nouls in write-check.questions.json beside this module over the record, every string redacted with
// platform/redact.ts first, and sets confidence to the lower of p(satisfies) and 1 - p(unsupported), with confidence_by
// judge. The agent's own number is kept as agent_confidence and never wins over the judge's. With no judge, a judge
// that leaves a question unanswered or a judge that fails, the agent's number stands, marked confidence_by agent, and
// the answer says why. The gate (engine/gate.ts) never calls a model: it reads the number this step left on the write.

import { existsSync } from "node:fs";
import { Effect } from "effect";
import { question, questionsBeside } from "../core/judge-questions.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { judge, judgeConsented, JudgeWithheld } from "../engine/caching.ts";
import { confidenceCall } from "../engine/gate.ts";
import { configFor } from "../engine/naive-config.ts";
import { redact } from "../platform/redact.ts";
import { readSchema, schemaNameOf } from "../records/index.ts";
import type { CallProvenance } from "./router.ts";

const QUESTIONS = questionsBeside(import.meta.url, "write-check");
export const SITE = QUESTIONS.site;

/** What the check did: the judge's number, or why the agent's number stands. */
export type WriteCheck =
  | { by: "judge"; confidence: number; agent_confidence?: number; satisfies: number; unsupported: number; model: string | null }
  | { by: "agent"; confidence?: number; why: string };

/** The parts of a write the check reads. route is the call's route, table the route pattern it matched. */
export type WriteCheckArgs = {
  dir: string; route: string; table?: string; recordType: string; schema?: string; record: Record<string, unknown>; file: string;
  person: boolean; projector: boolean; role?: string; provenance: CallProvenance; cmd?: string | string[];
};

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
/** A value with every string in it redacted. Pure. */
export const redactAll = (v: unknown): unknown => typeof v === "string" ? redact(v) : Array.isArray(v) ? v.map(redactAll) : isObj(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, redactAll(x)])) : v;
const agentNumber = (p: CallProvenance): number | undefined => {
  if (p.confidence === undefined || p.confidence === null || p.confidence === "") return undefined;
  const n = Number(p.confidence);
  return Number.isNaN(n) ? undefined : n;
};
const describe = (schema?: string): string => {
  if (!schema) return "a record of this type.";
  try { const d = (readSchema(schemaNameOf(schema)) as { description?: unknown }).description; return typeof d === "string" && d ? d : "a record of this type."; } catch { return "a record of this type."; }
};

/** The judge request for one write. Pure, apart from reading the record type's schema description. */
export function writeCheckRequest({ route, table, recordType, schema, record }: Pick<WriteCheckArgs, "route" | "table" | "recordType" | "schema" | "record">) {
  const fills = { record: recordType, route: table ?? route, about: describe(schema) };
  return { state: { write: { route, record: redactAll(record) } }, questions: { satisfies: question(QUESTIONS, "satisfies", fills), unsupported: question(QUESTIONS, "unsupported", fills) } };
}

/** The confidence two answers give: the lower of p(satisfies) and 1 - p(unsupported), to three places. Pure. */
export const confidenceOf = (satisfies: number, unsupported: number): number => Math.round(Math.min(satisfies, 1 - unsupported) * 1000) / 1000;

/**
 * Checks one write, or answers null when the check does not apply (see the header). The provenance it returns is the
 * one the gate, the detection ledger and the provenance line read.
 */
export async function checkWrite(a: WriteCheckArgs): Promise<{ provenance: CallProvenance; check: WriteCheck } | null> {
  if (a.person || a.projector || !judgeConsented(a.dir)) return null;
  if (a.record.private === true || a.record.sensitive === true) return null;
  let config;
  try { config = configFor(a.dir); } catch { return null; } // a broken config already holds the write (gate-hooks.ts)
  const exists = existsSync(ventureFile(a.dir, a.file));
  if (!confidenceCall({ config, route: a.route, table: a.table, actor: "agent", role: a.role, confidence: 1, exists })) return null;
  const own = agentNumber(a.provenance);
  const stands = (why: string) => ({ provenance: own === undefined ? a.provenance : { ...a.provenance, confidence: own, confidence_by: "agent" as const }, check: { by: "agent" as const, ...(own !== undefined ? { confidence: own } : {}), why } });
  try {
    const j = await judge(a.dir, writeCheckRequest(a), { site: SITE, ...(a.cmd ? { cmd: a.cmd } : {}) });
    const s = j.answers.satisfies, u = j.answers.unsupported;
    if (s?.type !== "noul" || u?.type !== "noul") return stands("the judge left a write check question unanswered, so the agent's own confidence stands");
    const confidence = confidenceOf(s.noul, u.noul);
    return {
      provenance: { ...a.provenance, confidence, confidence_by: "judge", ...(own !== undefined ? { agent_confidence: own } : {}) },
      check: { by: "judge", confidence, ...(own !== undefined ? { agent_confidence: own } : {}), satisfies: s.noul, unsupported: u.noul, model: j.model },
    };
  } catch (e) {
    if (e instanceof JudgeWithheld) return stands(`no write check: ${e.message}; the agent's own confidence stands`);
    return stands(`the write check failed (${e instanceof Error ? e.message : String(e)}); the agent's own confidence stands`);
  }
}

/** checkWrite as the router's Effect step. It never fails: a failed check leaves the agent's number. */
export const writeCheckEffect = (a: WriteCheckArgs): Effect.Effect<{ provenance: CallProvenance; check: WriteCheck } | null> => Effect.promise(() => checkWrite(a));
