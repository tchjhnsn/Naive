// Drafting a saved view from a person's words (docs/design/WORKSPACE_KNOWLEDGE_REPOSITORIES_2026-11-30.md, enhancement 2).
// The model sees only the viewed record type's columns, the saved-view schema and the request: never a record, so no
// record's value, private or not, can reach it. Its answer is parsed, stamped as an agent's draft and checked against
// the saved-view schema and viewProblems. Nothing is written here: saving is a PUT to views/<id>, which meets the gate.
// The prompt, the parse and the check are pure; askHarness is the one call out, to the person's own harness
// (NAIVE_AGENT_CMD, ignored in hosted mode) through the process service, and with none the caller hands the prompt
// back to run elsewhere.

import { Effect } from "effect";
import { HostRuntime } from "../core/effect/host-runtime.ts";
import { NaiveProcess } from "../core/effect/process.ts";
import { columnsOf, type Column } from "../records/tables.ts";
import { validateValue } from "../records/validate.ts";
import { viewProblems, type ViewProblem } from "../records/views.ts";
import type { SavedView } from "../records/types/records.d.ts";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Schema = { [k: string]: Json };

/** What a draft request asks for: the record type to view, the person's words and, if they chose one, the layout. */
export interface DraftRequest {
  record: string;
  request: string;
  layout?: SavedView["layout"];
}

/** The column facts the model may see: no record, no value. */
export type PromptColumn = Pick<Column, "key" | "title" | "type" | "options" | "description">;

/** The columns of a record type as the prompt shows them. */
export function promptColumns(schema: Schema): PromptColumn[] {
  return columnsOf(schema).map(({ key, title, type, options, description }) => ({ key, title, type, ...(options ? { options } : {}), ...(description ? { description } : {}) }));
}

/** The prompt that asks a model for one saved view. It holds the columns, the saved-view schema and the request only. */
export function draftPrompt(ask: DraftRequest, columns: readonly PromptColumn[], viewSchema: Schema): string {
  return [
    `Draft one saved view over the record type ${ask.record}, from the request below.`,
    "Answer with one JSON object and nothing else: a saved view that passes the saved-view schema below. Name only fields from the columns below. A board groups by a select column; a calendar's date_field and a timeline's start_field and end_field are date or datetime columns; each filter's op must suit its column's type. Use scope personal unless the request names a function.",
    ...(ask.layout ? [`Use the layout ${ask.layout}.`] : []),
    "",
    "## Request",
    "",
    ask.request,
    "",
    `## Columns of ${ask.record}`,
    "",
    JSON.stringify(columns, null, 2),
    "",
    "## The saved-view schema",
    "",
    JSON.stringify(viewSchema, null, 2),
  ].join("\n");
}

export type HarnessAnswer = { ok: true; text: string | null } | { ok: false; error: string };

/** The harness's answer to the prompt, null when no harness is set, or why it failed. It never fails: a harness
 *  that did not start, that a hosted run refuses or that exited non-zero is an error the caller shows. */
export const askHarness = Effect.fnUntraced(function* (prompt: string, cwd: string): Effect.fn.Return<HarnessAnswer, never, "naive/HostRuntime" | "naive/NaiveProcess"> {
  const harness = yield* (yield* HostRuntime).envCommand("NAIVE_AGENT_CMD");
  if (!harness) return { ok: true, text: null };
  const [bin, ...args] = harness.trim().split(/\s+/);
  const p = yield* Effect.catch(
    (yield* NaiveProcess).run({ feature: "drafting a saved view", command: bin, args, input: prompt, cwd }),
    (e) => Effect.succeed({ failed: `NAIVE_AGENT_CMD did not start: ${e.message}` } as const),
  );
  if ("failed" in p) return { ok: false, error: p.failed };
  if (p.status !== 0) return { ok: false, error: `NAIVE_AGENT_CMD failed: ${(p.stderr || p.stdout || "").trim().slice(0, 400)}` };
  return { ok: true, text: p.stdout };
});

/** The object in a model's answer, which may wrap it in prose or a code fence, or why there is none. */
export function parseDraft(text: string): { ok: true; value: { [k: string]: Json } } | { ok: false; error: string } {
  const body = text.replace(/```(?:json)?/g, "");
  const start = body.indexOf("{"), end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return { ok: false, error: "the harness answered no JSON object" };
  try {
    const value = JSON.parse(body.slice(start, end + 1)) as Json;
    return value && typeof value === "object" && !Array.isArray(value) ? { ok: true, value } : { ok: false, error: "the harness answered no JSON object" };
  } catch (e) {
    return { ok: false, error: `the harness's JSON does not parse: ${(e as Error).message}` };
  }
}

/**
 * The drafted view, stamped with what the request fixes (the record type, the layout when one was asked for, the owner
 * when the caller named one, and drafted_by an agent with the request as its prompt), and every problem: the schema's
 * lines first, then viewProblems once the shape passes. Empty problems mean it can be saved as it is.
 */
export function checkDraft(drafted: { [k: string]: Json }, ask: DraftRequest, schema: Schema, owner?: string): { view: SavedView; problems: (ViewProblem | string)[] } {
  const view = { ...drafted, record: ask.record, ...(ask.layout ? { layout: ask.layout } : {}), ...(owner ? { owner } : {}), drafted_by: { kind: "agent", prompt: ask.request } } as unknown as SavedView;
  const shape = validateValue("saved-view.schema.json", view);
  if (shape.status !== 0) return { view, problems: (shape.stdout + shape.stderr).trim().split("\n").filter(Boolean) };
  return { view, problems: viewProblems(view, schema) };
}
