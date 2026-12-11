// Tests Naive's own reasoning loop (loop.ts) as one program: a stand-in model and a stand-in router, no network and
// no venture records. The reference is the TLC-checked model docs/design/models/workflows-as-effect/Reason.tla, and
// each of its four invariants has a case here, the ReasonDrop bug path included:
//
//   DoneMeansValid      a loop is done only with an output that passed the step's schema
//   WithinBudget        no model call past the step's budget, and a spent budget ends out of budget
//   EveryRefusalIsSeen  the answer the router gave is the answer the model is told, refusals and holds included
//   NoCallAfterEnd      no end while a tool call is at the router
//
//   node packages/naive/src/engine/agents/loop-test.ts

import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Layer } from "effect";
import { ModelFake, type ModelAsk, type ModelReply } from "../../core/effect/model.ts";
import type { RouterAnswer, RouterArgs, RouterCall } from "../../core/effect/router-port.ts";
import { registerHook } from "../../core/runtime.ts";
import { runWorkflow } from "../workflow-run.ts";
import { VentureLayer, type VentureServices } from "../../core/effect/runtime.ts";
import {
  answerText, checkOutput, concrete, modelTools, outcomeFor, reasoningLoop, reasoningLoopHook, sessionFor, StepOutput,
  toolFor, toolName, toolsForStep, type LoopInput, type LoopResult, type RouteTool,
} from "./loop.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const dir = mkdtempSync(join(tmpdir(), "naive-loop-"));
const TOOLS: readonly RouteTool[] = [
  { route: "purpose/competitor/[id]", actions: ["read", "write"], note: "a competitor" },
  { route: "foundation/problem", actions: ["read"], note: "the customer's problem" },
];
const WRITE = toolName("write", "purpose/competitor/[id]");
const READ = toolName("read", "foundation/problem");

const callTool = (name: string, args: unknown, id = "c1"): ModelReply => ({ text: null, calls: [{ id, name, arguments: args }], usage: null, model: "fake" });
const answers = (text: string): ModelReply => ({ text, calls: [], usage: null, model: "fake" });
const DONE = answers(JSON.stringify({ status: "done" }));

/** A model that answers from a script, and keeps every request it was given. */
const scripted = (...replies: (ModelReply | string)[]): { layer: Layer.Layer<"naive/Model">; asks: ModelAsk[] } => {
  const asks: ModelAsk[] = [];
  const layer = ModelFake((ask, turn) => { asks.push(ask); return replies[Math.min(turn, replies.length - 1)] ?? "the test ran out of replies"; });
  return { layer, asks };
};
/** A router that answers from a function, and keeps every call. */
const router = (answer: (_args: RouterArgs) => RouterAnswer): { call: RouterCall; seen: RouterArgs[] } => {
  const seen: RouterArgs[] = [];
  return { call: (args) => { seen.push(args); return Effect.succeed(answer(args)); }, seen };
};
const wrote: RouterAnswer = { ok: true, result: { written: "purpose/competitor/acme.json", draft: false } };

const loop = (model: Layer.Layer<"naive/Model">, input: Partial<LoopInput> & Pick<LoopInput, "call">): Promise<LoopResult> =>
  Effect.runPromise(Effect.provide(
    reasoningLoop({ dir, run: "r1", step: "identify-competitors", role: "strategy-agent", prompt: "Find the competitors.", tools: TOOLS, budget: 4, ...input }),
    VentureLayer(dir, { model }),
  ) as Effect.Effect<LoopResult, never, never>);
/** The content of every message the model was given on its last request. */
const said = (asks: ModelAsk[]): string => asks.at(-1)?.messages.map((m) => `${m.role}: ${m.content}`).join("\n") ?? "";

// ---- The pure parts.
expect("a tool is named by its action and its route", WRITE === "write__purpose_competitor_id" && READ === "read__foundation_problem", [WRITE, READ]);
expect("the model is offered the step's routes and nothing else", modelTools(TOOLS).map((t) => t.name).join(",") === `read__purpose_competitor_id,${WRITE},${READ}`, modelTools(TOOLS).map((t) => t.name));
expect("a write tool takes the record and an item tool takes an id", (() => {
  const w = modelTools(TOOLS).find((t) => t.name === WRITE)?.parameters as { required?: string[] } | undefined;
  const r = modelTools(TOOLS).find((t) => t.name === READ)?.parameters as { required?: string[] } | undefined;
  return (w?.required ?? []).join(",") === "id,input" && (r?.required ?? []).length === 0;
})());
expect("a tool name resolves to its route and action", toolFor(TOOLS, WRITE)?.action === "write" && toolFor(TOOLS, "write__anything") === null);
expect("an item route takes the id the model gave", concrete("purpose/competitor/[id]", "acme") === "purpose/competitor/acme" && concrete("foundation/problem", null) === "foundation/problem");
expect("a held write is held and a plain write is written", outcomeFor("write", { ok: true, result: { draft: true } }) === "held" && outcomeFor("write", wrote) === "written" && outcomeFor("read", { ok: true }) === "read" && outcomeFor("write", { ok: false, error: "no" }) === "refused");
expect("a refusal goes back with its reason", answerText("refused", { ok: false, error: "the gate holds it" }).includes("the gate holds it"));
expect("the session is the one the run's evidence is gathered by", sessionFor("r1", "identify-competitors") === "run:r1/identify-competitors");

const checked = await Effect.runPromise(checkOutput(StepOutput, '```json\n{"status":"done"}\n```'));
expect("a fenced JSON output passes the step's schema", checked.ok && (checked.value as { status?: string }).status === "done", checked);
const notJson = await Effect.runPromise(checkOutput(StepOutput, "I had a look and it seems fine"));
expect("prose does not pass, and the model is told why", !notJson.ok && notJson.why.includes("not JSON"), notJson);
const wrongShape = await Effect.runPromise(checkOutput(StepOutput, '{"status":"finished"}'));
expect("a JSON object of the wrong shape does not pass", !wrongShape.ok && wrongShape.why.includes("output schema"), wrongShape);

// ---- Rule 1: every tool is a router route, called as the step's role under the step's session.
{
  const model = scripted(callTool(WRITE, { id: "acme", input: { id: "acme", name: "Acme" } }), DONE);
  const seen = router(() => wrote);
  const result = await loop(model.layer, { call: seen.call });
  const first = seen.seen[0];
  expect("a tool call goes to the router on the step's concrete route", first?.route === "purpose/competitor/acme" && first?.action === "write", first);
  expect("it is made as the step's role, under the step's session", first?.actor === "agent" && first?.actor_id === "strategy-agent"
    && first?.provenance?.agent?.session === "run:r1/identify-competitors", first);
  expect("the record the model gave is what is written", JSON.stringify(first?.input) === JSON.stringify({ id: "acme", name: "Acme" }), first?.input);
  expect("the loop ends done with the step's output", result.state === "done" && (result.output as { status?: string }).status === "done", result);
  expect("one tool call and one answer cost two model calls", result.calls === 2, result);
}

// ---- Rule 2: every router answer goes back, written, held, read, refused or failed (EveryRefusalIsSeen).
{
  const model = scripted(callTool(WRITE, { id: "acme", input: {} }), DONE);
  const seen = router(() => ({ ok: true, result: { written: "x", draft: true } }));
  const result = await loop(model.layer, { call: seen.call });
  expect("a held draft is fed back as held", said(model.asks).includes("held as a draft") && result.turns[0]?.outcome === "held", result.turns);
}
{
  const model = scripted(callTool(WRITE, { id: "acme", input: {} }), DONE);
  const seen = router(() => ({ ok: false, error: "the gate holds purpose/competitor for a person" }));
  const result = await loop(model.layer, { call: seen.call });
  expect("a refusal is fed back with the router's own words", said(model.asks).includes("the gate holds purpose/competitor for a person"), said(model.asks));
  expect("a refused call still counts as a turn and the loop carries on", result.turns[0]?.outcome === "refused" && result.state === "done", result);
}
{
  const model = scripted(callTool("write__something_else", { id: "x" }), DONE);
  const seen = router(() => wrote);
  const result = await loop(model.layer, { call: seen.call });
  expect("a tool the step does not have is refused and never reaches the router", seen.seen.length === 0 && result.turns[0]?.outcome === "refused"
    && said(model.asks).includes("is not a tool of this step"), result.turns);
}
{
  const model = scripted(callTool(WRITE, { id: "acme", input: {} }), DONE);
  const call: RouterCall = () => Effect.succeed({ ok: false, error: "cannot write purpose/competitor/acme.json" });
  const result = await loop(model.layer, { call });
  expect("a call that failed is fed back too", result.turns[0]?.outcome === "refused" && said(model.asks).includes("cannot write"), result.turns);
}
{
  const model = scripted({ text: null, calls: [{ id: "a", name: WRITE, arguments: { id: "acme", input: {} } }, { id: "b", name: READ, arguments: {} }], usage: null, model: "fake" }, DONE);
  const seen = router(() => wrote);
  await loop(model.layer, { call: seen.call });
  expect("one reply carries one call: the rest are told, not run", seen.seen.length === 1 && said(model.asks).includes("call one tool at a time"), seen.seen.length);
}

// ---- Rule 3: a final output counts only once it passes the step's output schema (DoneMeansValid).
{
  const model = scripted(answers("all done, I think"), DONE);
  const seen = router(() => wrote);
  const result = await loop(model.layer, { call: seen.call });
  expect("an output that does not pass is given back and costs a call", result.state === "done" && result.calls === 2 && said(model.asks).includes("not JSON"), result);
}
{
  const model = scripted(answers("never JSON"));
  const seen = router(() => wrote);
  const result = await loop(model.layer, { call: seen.call, budget: 3 });
  expect("a model that never passes the schema ends out of budget, never done", result.state === "out-of-budget" && result.calls === 3 && result.output === null, result);
}

// ---- Rule 4: the budget is never passed (WithinBudget).
{
  const model = scripted(callTool(WRITE, { id: "a", input: {} }), callTool(WRITE, { id: "b", input: {} }), DONE);
  const seen = router(() => wrote);
  const result = await loop(model.layer, { call: seen.call, budget: 2 });
  expect("a spent budget ends the loop out of budget, with no third ask", result.state === "out-of-budget" && result.calls === 2 && model.asks.length === 2, result);
  expect("out of budget says so, which fails the step", (result.why ?? "").includes("budget"), result.why);
}
{
  const model = scripted(DONE);
  const result = await loop(model.layer, { call: router(() => wrote).call, budget: 0 });
  expect("a budget of nothing asks nothing and ends out of budget", result.state === "out-of-budget" && result.calls === 0 && model.asks.length === 0, result);
}

// ---- Rule 5: only a person stops a loop.
{
  const model = scripted(callTool(WRITE, { id: "a", input: {} }), DONE);
  const seen = router(() => wrote);
  let turns = 0;
  const result = await loop(model.layer, { call: seen.call, stopped: () => Effect.succeed(turns++ === 0 ? null : "Torian") });
  expect("a person's stop ends the loop before the next model call", result.state === "stopped" && model.asks.length === 1, result);
  expect("the stop names the person who made it", (result.why ?? "").includes("Torian"), result.why);
}

// ---- NoCallAfterEnd: a loop never ends with a call still at the router. The program feeds every answer back before
// it asks again, so `pending` is null at every end, which the kind's guards hold it to (reasoning-loop-test.ts).
{
  const model = scripted(callTool(WRITE, { id: "a", input: {} }), DONE);
  const seen = router(() => wrote);
  const result = await loop(model.layer, { call: seen.call, budget: 2 });
  expect("the call was answered and fed back before the loop ended", result.turns.filter((t) => t.outcome).length === 1 && result.state === "done", result);
}

// ---- The model and the router as ports.
{
  const result = await Effect.runPromise(Effect.provide(
    reasoningLoop({ dir, run: "r1", step: "s", role: "strategy-agent", prompt: "p", tools: TOOLS, budget: 2, call: router(() => wrote).call }),
    VentureLayer(dir, { model: ModelFake(() => "no model answered") }),
  ).pipe(Effect.catch((e) => Effect.succeed(e.message))) as Effect.Effect<LoopResult | string, never, never>);
  expect("a model that cannot be reached fails the loop, it does not end it", typeof result === "string" && result === "no model answered", result);
}

expect("the hook a host registers says the loop runs generate steps", reasoningLoopHook(3).loop === true && reasoningLoopHook(3).budget === 3);
expect("a step's tools are the routes it writes and the routes its workflow reads", (() => {
  const made = toolsForStep({ reads: ["foundation/problem"] }, { writes: ["purpose/competitor/[id]"] });
  return made.length === 2 && made[0]?.actions.join(",") === "read,write" && made[1]?.actions.join(",") === "read";
})(), toolsForStep({ reads: ["foundation/problem"] }, { writes: ["purpose/competitor/[id]"] }));

// ---- The runner: with no harness and the `agent` hook registered as the loop, a generate step runs through it.
// The venture configures no model, so the loop refuses before it asks anything, which is what the step then says.
{
  process.env.NAIVE_RUNTIME = "hosted";
  for (const k of ["NAIVE_AGENT_CMD", "NAIVE_MODEL", "NAIVE_MODEL_BASE_URL"]) Reflect.deleteProperty(process.env, k);
  registerHook("agent", reasoningLoopHook(2));
  const venture = join(mkdtempSync(join(tmpdir(), "naive-loop-run-")), "v");
  mkdirSync(venture, { recursive: true });
  writeFileSync(join(venture, "venture.json"), JSON.stringify({ id: "v", name: "V", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["strategy"] }));
  const seen = router(() => wrote);
  const ran = await runWorkflow(venture, "strategy/intake", { call: seen.call, log: () => {} });
  const first = ran.run?.results?.[0];
  expect("the runner took the generate step to the loop and not to a harness", (first?.why ?? "").includes("the reasoning loop could not run"), first);
  expect("it says what to set, naming no key", (first?.why ?? "").includes("no model is configured") && !(first?.why ?? "").includes("NAIVE_MODEL_KEY="), first?.why);
  Reflect.deleteProperty(process.env, "NAIVE_RUNTIME");
}

process.exit(failed ? 1 : 0);
