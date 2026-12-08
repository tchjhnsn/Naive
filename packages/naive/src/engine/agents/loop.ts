// Naive's own reasoning loop (the design "workflows as Effect programs", docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md,
// section "A reasoning loop of our own"; the headless harness design of 2026-12-07, row 2, which is not in this
// repository). One Effect program that runs one step of a workflow by asking a model, taking each tool call to the
// router and feeding the router's answer back, until the model's final output passes the step's output schema.
//
// It is one implementation of the `agent` host hook and not a replacement for the harnesses: a laptop keeps
// NAIVE_AGENT_CMD (Claude Code, Codex and the rest, EE-255), and this runs a generate step where there is no harness,
// which is a hosted or headless run.
//
//   const result = yield* reasoningLoop({
//     dir, run, step: "identify-competitors", role: "strategy-agent",
//     prompt, tools: [{ route: "purpose/competitor/[id]", actions: ["read", "write"], note: "a competitor" }], budget: 8,
//   });
//   result.state   // done, out-of-budget or stopped
//   result.output  // the step's result, once it passed the step's output schema
//
// The five rules the model `docs/design/models/workflows-as-effect/Reason.tla` checks, and where each one is here:
//
//   1. Every tool is a router route the step may read or write (`tools`), so every write meets the gate and
//      provenance. The loop holds no tool of its own and names no file: `modelTools` builds the model's tool list
//      from the routes alone, and a name the model invents is answered as a refusal and fed back.
//   2. Every router answer goes back to the model as its next input, written, held, read, refused or failed
//      (`answerText`). The kind's `carries-the-answer` guard is what stops a refusal being dropped, which
//      `ReasonDrop.cfg` shows breaks `EveryRefusalIsSeen` in three moves.
//   3. A final output counts only once it passes the step's output schema (`checkOutput`); otherwise the model is
//      told why and asked again, and that costs a call.
//   4. The call budget is never passed: each reply is one call, and a loop with its budget spent ends out of budget,
//      which fails the step.
//   5. Only a person stops a loop: `stopped` answers a person's name, and the stop is fired as that person, so the
//      kind refuses an agent's stop.
//
// Calls go to the router as the step's role, under the session `run:<run>/<step>`, so the step's evidence is
// gathered from the provenance log exactly as a harness run's is (EE-227). The router is reached through the port in
// core (packages/naive/src/core/effect/router-port.ts), because the engine may not import the router.
//
// Not built: streaming tokens, compaction of the transcript, parallel tool calls in one reply (one reply carries one
// call, and the rest of a reply's calls are refused and fed back), retries and rate limits, token budgets and costs,
// a surface that stops a running loop (the `stopped` port is there and nothing calls it yet), and sub-agents.

import { Effect, Schema } from "effect";
import { CannotRun, type IoError, type ParseError } from "../../core/effect/errors.ts";
import { Model, type ModelMessage, type ModelTool, type ToolCall } from "../../core/effect/model.ts";
import { NO_ROUTER, type RouterAnswer, type RouterCall, theRouter } from "../../core/effect/router-port.ts";
import type { VentureServices } from "../../core/effect/runtime.ts";
import { hostHook, loopHook, type AgentLoopHook } from "../../core/runtime.ts";
import { fireLoop, loopStart, LOOP_ENDS, type LoopState, type ToolOutcome } from "../kinds/reasoning-loop.ts";

/** Model calls one step may make when nothing says otherwise. An unvalidated prior. */
export const DEFAULT_BUDGET = 8;

/** One route the step may use, and the actions it may take on it. The loop offers the model these and nothing else. */
export interface RouteTool {
  readonly route: string;
  readonly actions: readonly string[];
  readonly note: string;
}
/** What one turn of the loop did, for the caller's report. */
export interface LoopTurn {
  readonly tool?: string;
  readonly route?: string;
  readonly outcome?: ToolOutcome;
  readonly why?: string;
}
/** What a loop ended as. `output` is set only when the state is done. */
export interface LoopResult {
  readonly state: LoopState;
  readonly calls: number;
  readonly turns: readonly LoopTurn[];
  readonly output: unknown;
  readonly why: string | null;
}
/** The step's output schema: a codec with no decoding services, so the loop needs none of its own. */
export type OutputSchema = Schema.Codec<unknown, unknown, never, never>;
/** What a step reports when it has no schema of its own: the result file a harness writes (packages/naive/src/engine/workflow-run.ts). */
export const StepOutput = Schema.Struct({
  status: Schema.Literals(["done", "not-needed", "nothing-to-record", "skipped"]),
  why: Schema.optional(Schema.String),
});

export interface LoopInput {
  /** The business the step runs in. */
  readonly dir: string;
  /** The run and step ids, which make the session the evidence is gathered by. */
  readonly run: string;
  readonly step: string;
  /** The role the calls are made as, which is what the gate and agent reach rule on. */
  readonly role: string;
  /** The step's prompt, the same one a harness is given. */
  readonly prompt: string;
  readonly tools: readonly RouteTool[];
  /** Model calls. */
  readonly budget: number;
  /** The step's output schema. The step result shape when nothing else is named. */
  readonly output?: OutputSchema;
  /** The router. The registered one (packages/naive/src/core/effect/router-port.ts) when nothing else is given. */
  readonly call?: RouterCall;
  /** Asked before each model call: the name of the person stopping the loop, or null. Only a person stops a loop. */
  readonly stopped?: () => Effect.Effect<string | null>;
}

/** The session a step's writes are made under, the one `run-proof.ts` gathers evidence by. Pure. */
export const sessionFor = (run: string, step: string): string => `run:${run}/${step}`;

/** A tool's name: its action and its route, in the characters a tool name may hold. Pure. */
export const toolName = (action: string, route: string): string =>
  `${action}__${route.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "")}`;

/** Whether a route pattern names one item, so the tool takes its id. Pure. */
const takesId = (route: string): boolean => /\[[^\]]+\]$/.test(route);
/** Whether an action writes. A write, an append and a claim take an input; a read and a view do not. */
const writes = (action: string): boolean => action === "write" || action === "append" || action === "claim" || action === "run";

/** The concrete route one call names: the pattern with its id filled in. Pure. */
export const concrete = (route: string, id: string | null): string =>
  (takesId(route) ? route.replace(/\[[^\]]+\]$/, (id ?? "").trim()) : route);

/** The tools the model is offered, one per route and action. Pure, so a test reads it without a model. */
export function modelTools(tools: readonly RouteTool[]): ModelTool[] {
  const out: ModelTool[] = [];
  for (const tool of tools) {
    for (const action of tool.actions) {
      const properties: Record<string, unknown> = {};
      const required: string[] = [];
      if (takesId(tool.route)) { properties["id"] = { type: "string", description: `the id of the ${tool.route} to ${action}` }; required.push("id"); }
      if (writes(action)) { properties["input"] = { type: "object", description: "the record to write, whole" }; required.push("input"); }
      out.push({
        name: toolName(action, tool.route),
        description: `${action} ${tool.route}: ${tool.note}. It goes through Naive's router, so the gate rules on it and it is written to the provenance log.`,
        parameters: { type: "object", properties, required, additionalProperties: false },
      });
    }
  }
  return out;
}

/** The route and action one tool name stands for, or null when the model named a tool the step does not have. Pure. */
export function toolFor(tools: readonly RouteTool[], name: string): { tool: RouteTool; action: string } | null {
  for (const tool of tools) for (const action of tool.actions) if (toolName(action, tool.route) === name) return { tool, action };
  return null;
}

/** What the router said, as the kind's five outcomes. A held draft is a write a person must accept. Pure. */
export function outcomeFor(action: string, answer: RouterAnswer): ToolOutcome {
  if (!answer.ok) return "refused";
  const result = answer.result;
  const draft = result !== null && typeof result === "object" && (result as { draft?: unknown }).draft === true;
  if (draft) return "held";
  return writes(action) ? "written" : "read";
}

/** The sentence and body the model is given back. Every outcome goes back, which is rule 2. Pure. */
export function answerText(outcome: ToolOutcome, answer: RouterAnswer): string {
  const body = (): string => { try { return JSON.stringify(answer.result ?? null); } catch { return "null"; } };
  switch (outcome) {
    case "written": return `written. ${body()}`;
    case "held": return `held as a draft for a person to accept, so it is not live yet. ${body()}`;
    case "read": return `read. ${body()}`;
    case "refused": return `refused: ${answer.error ?? "no reason given"}. Change course; do not try the same write again.`;
    case "failed": return `the call failed: ${answer.error ?? "no reason given"}.`;
  }
}

/**
 * What the output schema said: `ok`, the value it decoded, and why it did not pass. One shape and not a union,
 * because `Effect.fn.Return` of a union loses the discriminant, so a caller cannot narrow on `ok`.
 */
interface Checked { readonly ok: boolean; readonly value: unknown; readonly why: string }

/** The text of a model's answer with a code fence taken off, so plain JSON is read. Pure. */
export const unfenced = (text: string): string => {
  const fenced = /^\s*```(?:json)?\s*([\s\S]*?)\s*```\s*$/.exec(text);
  return (fenced ? fenced[1] : text).trim();
};

/** The final output read against the step's output schema. Rule 3: nothing counts until this says ok. */
export const checkOutput = Effect.fnUntraced(function* (schema: OutputSchema, text: string | null): Effect.fn.Return<Checked> {
  const said = (text ?? "").trim();
  if (!said) return { ok: false, value: null, why: "you answered nothing. Answer with the step's output as JSON, or call a tool." };
  const parsed = yield* Effect.try({ try: (): unknown => JSON.parse(unfenced(said)), catch: () => null }).pipe(Effect.orElseSucceed((): unknown => undefined));
  if (parsed === undefined) return { ok: false, value: null, why: "your answer is not JSON. Answer with the step's output as one JSON object and nothing else." };
  return yield* Schema.decodeUnknownEffect(schema)(parsed).pipe(
    Effect.map((value): Checked => ({ ok: true, value, why: "" })),
    Effect.catch((error): Effect.Effect<Checked> => Effect.succeed({ ok: false, value: null, why: `your answer did not pass the step's output schema: ${error.message}` })),
  );
});

/** What the model is told at the start: how to use the tools and what to answer. Pure. */
export function opening(input: LoopInput): string {
  const session = sessionFor(input.run, input.step);
  const names = modelTools(input.tools).map((t) => t.name);
  return [
    `You are ${input.role}, running one step of a workflow in Naive.`,
    names.length
      ? `The tools are the router routes this step may use, and there are no others: ${names.join(", ")}. Each call goes through Naive's router as ${input.role}, under the session ${session}, so the gate rules on it and the write is in the provenance log. An answer may be written, held as a draft for a person, read, refused or failed, and you are told which.`
      : "This step has no tools, so answer from what the prompt gives you.",
    `You have ${input.budget} model call${input.budget === 1 ? "" : "s"}, and one reply is one call. Call one tool at a time.`,
    "When the step is done, answer with the step's output as one JSON object and nothing else. An answer that does not pass the step's output schema is given back to you and costs a call.",
  ].join("\n\n");
}

const assistantSaid = (reply: { readonly text: string | null }, call: ToolCall | null): ModelMessage =>
  ({ role: "assistant", content: reply.text ?? "", ...(call ? { tool_calls: [call] } : {}) });

/**
 * One run of Naive's reasoning loop over one step. It ends done with the step's output, out of budget, or stopped by
 * a person, and it fails only when the model itself cannot be reached or there is no router to call.
 */
export const reasoningLoop = Effect.fn("reasoningLoop")(function* (input: LoopInput): Effect.fn.Return<LoopResult, CannotRun | IoError | ParseError, VentureServices> {
  const model = yield* Model;
  const call = input.call ?? theRouter();
  if (!call) return yield* new CannotRun({ message: NO_ROUTER });
  const schema: OutputSchema = input.output ?? StepOutput;
  const session = sessionFor(input.run, input.step);
  const tools = modelTools(input.tools);
  const messages: ModelMessage[] = [{ role: "system", content: input.prompt }, { role: "user", content: opening(input) }];
  const turns: LoopTurn[] = [];
  let state = loopStart(Math.max(0, Math.trunc(input.budget)));
  let output: unknown = null;

  while (!LOOP_ENDS.has(state.s)) {
    const stopper = input.stopped ? yield* input.stopped() : null;
    if (stopper) { state = fireLoop(state, { kind: "stop", payload: { by: stopper } }, { kind: "person", id: stopper, verified: true }).to; continue; }
    if (state.data.calls >= state.data.budget) { state = fireLoop(state, { kind: "budget-out", payload: {} }).to; continue; }

    const reply = yield* model.ask({ dir: input.dir, messages, tools });
    const asked = reply.calls[0] ?? null;
    if (asked) {
      const taken = fireLoop(state, { kind: "call-tool", payload: { tool: asked.name, route: asked.name } });
      if (!taken.moved) { state = fireLoop(state, { kind: "budget-out", payload: { why: taken.refused?.why } }).to; continue; }
      state = taken.to;
      const found = toolFor(input.tools, asked.name);
      const args = (asked.arguments !== null && typeof asked.arguments === "object" ? asked.arguments : {}) as { id?: unknown; input?: unknown };
      const answer: RouterAnswer = found
        ? yield* call({
          venture: input.dir,
          route: concrete(found.tool.route, typeof args.id === "string" ? args.id : null),
          action: found.action,
          ...(writes(found.action) ? { input: args.input } : {}),
          actor: "agent",
          actor_id: input.role,
          via: "loop",
          provenance: { agent: { id: input.role, session } },
        }).pipe(Effect.catch((error) => Effect.succeed({ ok: false, error: error.message })))
        : { ok: false, error: `${asked.name} is not a tool of this step. Its tools are ${tools.map((t) => t.name).join(", ") || "none"}.` };
      const outcome = found ? outcomeFor(found.action, answer) : "refused";
      state = fireLoop(state, { kind: "router-answers", payload: { outcome, ...(answer.error ? { why: answer.error } : {}) } }).to;
      const dropped = reply.calls.length > 1 ? " Your reply held more than one tool call, and only the first was taken: call one tool at a time." : "";
      messages.push(assistantSaid(reply, asked), { role: "tool", tool_call_id: asked.id, content: `${answerText(outcome, answer)}${dropped}` });
      turns.push({ tool: asked.name, ...(found ? { route: concrete(found.tool.route, typeof args.id === "string" ? args.id : null) } : {}), outcome, ...(answer.error ? { why: answer.error } : {}) });
      // Rule 2: the answer the router gave is the answer the model is told, so `feed` carries the same outcome.
      state = fireLoop(state, { kind: "feed", payload: { outcome } }).to;
      continue;
    }

    const checked = yield* checkOutput(schema, reply.text);
    state = fireLoop(state, { kind: "answer", payload: { valid: checked.ok, ...(checked.ok ? {} : { why: checked.why }) } }).to;
    if (checked.ok) { output = checked.value; turns.push({ why: "the output passed the step's schema" }); continue; }
    messages.push(assistantSaid(reply, null), { role: "user", content: checked.why });
    turns.push({ why: checked.why });
  }

  return { state: state.s, calls: state.data.calls, turns, output, why: state.data.why };
});

/**
 * The tools one step may use: the routes it writes, which it may read too, and the routes its workflow reads. Pure,
 * so the runner hands the loop the step's own reach and nothing wider. A route the step writes is read as well,
 * because a write that reads the record first is one tool call cheaper than guessing.
 */
export function toolsForStep(flow: { readonly reads?: readonly string[] }, step: { readonly writes?: readonly string[] }): RouteTool[] {
  const out = new Map<string, RouteTool>();
  for (const route of step.writes ?? []) out.set(route, { route, actions: ["read", "write"], note: "a route this step writes" });
  for (const route of flow.reads ?? []) if (!out.has(route)) out.set(route, { route, actions: ["read"], note: "a route this workflow reads" });
  return [...out.values()];
}

/** The hook a host registers to run generate steps through this loop: `registerHook("agent", reasoningLoopHook())`. */
export const reasoningLoopHook = (budget: number = DEFAULT_BUDGET): AgentLoopHook => ({ loop: true, budget });

/** The loop the registered `agent` hook asks for, or null when the hook is a sandbox alone or there is none. */
export const loopRuns = (): AgentLoopHook | undefined => loopHook(hostHook("agent"));
