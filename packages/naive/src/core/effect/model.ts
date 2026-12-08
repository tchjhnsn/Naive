// The model port (EE-125, the design "workflows as Effect programs", section "A reasoning loop of our own"): where
// Naive's own reasoning loop (packages/naive/src/engine/agents/loop.ts) asks a model, with one adapter, an
// OpenAI-compatible chat completions endpoint with tool calls, which covers Ollama, llama.cpp and most gateways.
//
//   const model = yield* Model;
//   const reply = yield* model.ask({ dir, messages, tools });   // { text, calls, usage, model }
//
// Where the settings come from, in this order: the venture's naive.config.json `model` block (base_url, model,
// key_env), then the environment (NAIVE_MODEL_BASE_URL, NAIVE_MODEL, NAIVE_MODEL_KEY_ENV). The key itself is named
// and never written: `key_env` is the name of the environment variable that holds it, as the cascade's models are
// named (EE-263), so no config, record, log, span or error carries a key. The adapter reads that variable at the
// call and puts it in the Authorization header alone; with no such variable set it sends none, which is how Ollama
// and a local llama.cpp are reached.
//
// `ask` fails with CannotRun when there is no model configured, when the endpoint cannot be reached, when it answers
// anything but 2xx and when its answer is not a chat completion this adapter can read. The message names what to set
// and never the key or the body it sent.
//
// Not built: streaming tokens (the adapter asks for the whole reply, `stream: false`), prompt caching, retries and
// rate limits, usage prices, and any provider but an OpenAI-compatible one. A host registers its own layer
// (VentureOverrides.model) when its models sit behind a gateway of its own.

import { Context, Effect, Layer } from "effect";
import type { NaiveConfig as NaiveConfigRecord } from "../../records/types/records.d.ts";
import { CannotRun, type IoError, type ParseError } from "./errors.ts";
import { NaiveConfig } from "./config.ts";

/** Who said it. `tool` is one tool call's answer going back, named by the call it answers. */
export type ModelRole = "system" | "user" | "assistant" | "tool";
/** One tool call in the model's reply. `arguments` is what the model sent, already parsed, or null when it is not JSON. */
export interface ToolCall { readonly id: string; readonly name: string; readonly arguments: unknown }
export interface ModelMessage {
  readonly role: ModelRole;
  readonly content: string;
  /** On a `tool` message: the call it answers. */
  readonly tool_call_id?: string;
  /** On an `assistant` message: the calls it made, so the next request holds the exchange as the endpoint expects it. */
  readonly tool_calls?: readonly ToolCall[];
}
/** One tool the model may call. `parameters` is a JSON Schema object. */
export interface ModelTool {
  readonly name: string;
  readonly description: string;
  readonly parameters: Readonly<Record<string, unknown>>;
}
export interface ModelAsk {
  /** The business the call is for, whose naive.config.json names the model. Left out, only the environment is read. */
  readonly dir?: string;
  readonly messages: readonly ModelMessage[];
  readonly tools?: readonly ModelTool[];
}
export interface ModelUsage { readonly input: number; readonly output: number }
export interface ModelReply {
  readonly text: string | null;
  readonly calls: readonly ToolCall[];
  readonly usage: ModelUsage | null;
  /** The model that answered, as the endpoint named it. */
  readonly model: string;
}

export type ModelShape = {
  readonly ask: (ask: ModelAsk) => Effect.Effect<ModelReply, CannotRun | IoError | ParseError>;
  /** The settings this run would use, or null when no model is configured. A caller reads it before it starts a loop. */
  readonly settings: (dir?: string) => Effect.Effect<ModelSettings | null, CannotRun | IoError | ParseError>;
};

/** The model service. Yield it inside Effect.gen: `const model = yield* Model`. */
export const Model = Context.Service<"naive/Model", ModelShape>("naive/Model");

/** Where the model is and what it is called. `key_env` is a variable name; the key itself is never held here. */
export interface ModelSettings {
  readonly base_url: string;
  readonly model: string;
  readonly key_env: string;
}
/** The environment variable the key is read from when neither the config nor NAIVE_MODEL_KEY_ENV names another. */
export const DEFAULT_KEY_ENV = "NAIVE_MODEL_KEY";
/** What to do when nothing names a model. Named once, because the loop and the runner both say it. */
export const NO_MODEL = "no model is configured: set model.base_url and model.model in naive.config.json, or NAIVE_MODEL_BASE_URL and NAIVE_MODEL";

const text = (x: unknown): string | null => (typeof x === "string" && x.trim().length > 0 ? x.trim() : null);

/**
 * The settings from a venture's config and the environment, or null when neither names a base URL and a model. Pure,
 * so a test reads it without a venture. The config wins, because a business says which model it runs on.
 */
export function modelSettings(config: NaiveConfigRecord | null, env: Readonly<Record<string, string | undefined>>): ModelSettings | null {
  const block = (config as { model?: { base_url?: unknown; model?: unknown; key_env?: unknown } } | null)?.model ?? null;
  const base = text(block?.base_url) ?? text(env["NAIVE_MODEL_BASE_URL"]);
  const model = text(block?.model) ?? text(env["NAIVE_MODEL"]);
  if (!base || !model) return null;
  return { base_url: base.replace(/\/$/, ""), model, key_env: text(block?.key_env) ?? text(env["NAIVE_MODEL_KEY_ENV"]) ?? DEFAULT_KEY_ENV };
}

/** One POST, as the adapter needs it. A stand-in is a function, so a test reaches no network. */
export type HttpPost = (request: { readonly url: string; readonly headers: Readonly<Record<string, string>>; readonly body: string }) => Promise<{ readonly status: number; readonly text: string }>;

/** The default client: the platform's fetch. Nothing else in this module reaches the network. */
export const fetchPost: HttpPost = (request) =>
  fetch(request.url, { method: "POST", headers: { ...request.headers }, body: request.body })
    .then((r) => r.text().then((body) => ({ status: r.status, text: body })));

/** The request body an OpenAI-compatible chat completions endpoint reads. Pure. */
export function chatBody(settings: ModelSettings, ask: ModelAsk): Readonly<Record<string, unknown>> {
  const messages = ask.messages.map((m) => ({
    role: m.role,
    content: m.content,
    ...(m.tool_call_id ? { tool_call_id: m.tool_call_id } : {}),
    ...(m.tool_calls?.length ? { tool_calls: m.tool_calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.arguments ?? {}) } })) } : {}),
  }));
  return {
    model: settings.model,
    messages,
    stream: false,
    ...(ask.tools?.length ? { tools: ask.tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } })), tool_choice: "auto" } : {}),
  };
}

const asObject = (x: unknown): Record<string, unknown> | null => (x !== null && typeof x === "object" && !Array.isArray(x) ? x as Record<string, unknown> : null);
const asArray = (x: unknown): readonly unknown[] => (Array.isArray(x) ? x : []);
const asNumber = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);

/** A chat completion read back, or a sentence saying what this adapter could not read in it. Pure. */
export function readCompletion(body: unknown, fallbackModel: string): ModelReply | string {
  const top = asObject(body);
  if (!top) return "the endpoint's answer is not a JSON object";
  const error = asObject(top["error"]);
  if (error) return `the endpoint answered an error: ${String(error["message"] ?? JSON.stringify(error))}`;
  const choice = asObject(asArray(top["choices"])[0]);
  if (!choice) return "the endpoint's answer holds no choices";
  const message = asObject(choice["message"]);
  if (!message) return "the endpoint's first choice holds no message";
  const calls: ToolCall[] = [];
  for (const raw of asArray(message["tool_calls"])) {
    const call = asObject(raw);
    const fn = asObject(call?.["function"]);
    if (!call || !fn || typeof fn["name"] !== "string") continue;
    const args = fn["arguments"];
    let parsed: unknown = args;
    if (typeof args === "string") { try { parsed = JSON.parse(args); } catch { parsed = null; } }
    calls.push({ id: typeof call["id"] === "string" ? call["id"] : `call-${calls.length + 1}`, name: fn["name"], arguments: parsed ?? null });
  }
  const usage = asObject(top["usage"]);
  return {
    text: typeof message["content"] === "string" ? message["content"] : null,
    calls,
    usage: usage ? { input: asNumber(usage["prompt_tokens"]), output: asNumber(usage["completion_tokens"]) } : null,
    model: typeof top["model"] === "string" ? top["model"] : fallbackModel,
  };
}

/**
 * The default adapter: an OpenAI-compatible chat completions endpoint. `post` is the HTTP client, the platform's
 * fetch by default and a stand-in in a test; `env` is where the key variable is read, `process.env` by default.
 */
export const ModelOpenAi = (
  post: HttpPost = fetchPost,
  env: Readonly<Record<string, string | undefined>> = process.env,
): Layer.Layer<"naive/Model", never, "naive/NaiveConfig"> => Layer.effect(Model, Effect.gen(function* () {
  const config = yield* NaiveConfig;
  const settings = Effect.fnUntraced(function* (dir?: string) {
    return modelSettings(dir ? yield* config.read(dir) : null, env);
  });
  return {
    settings,
    ask: Effect.fnUntraced(function* (ask: ModelAsk) {
      const found = yield* settings(ask.dir);
      if (!found) return yield* new CannotRun({ message: NO_MODEL });
      const key = found.key_env ? env[found.key_env] : undefined;
      const url = `${found.base_url}/chat/completions`;
      const answer = yield* Effect.tryPromise({
        try: (): Promise<{ status: number; text: string }> => post({
          url,
          // The key is read here and goes nowhere else: no log, no record, no error message.
          headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) },
          body: JSON.stringify(chatBody(found, ask)),
        }),
        catch: (cause) => new CannotRun({ message: `the model at ${url} could not be reached${cause instanceof Error && cause.message ? `: ${cause.message}` : ""}`, cause }),
      });
      if (answer.status < 200 || answer.status >= 300) {
        return yield* new CannotRun({ message: `the model at ${url} answered ${answer.status}${found.key_env && !key ? `, and ${found.key_env} is not set` : ""}` });
      }
      const parsed = yield* Effect.try({ try: (): unknown => JSON.parse(answer.text), catch: () => null }).pipe(Effect.orElseSucceed((): unknown => null));
      const reply = readCompletion(parsed, found.model);
      if (typeof reply === "string") return yield* new CannotRun({ message: `the model at ${url} answered something this adapter cannot read: ${reply}` });
      return reply;
    }),
  };
}));

/** A model that answers from a function, for tests. The function sees each request in order. */
export const ModelFake = (answer: (ask: ModelAsk, turn: number) => ModelReply | string, settings: ModelSettings | null = { base_url: "memory", model: "fake", key_env: DEFAULT_KEY_ENV }): Layer.Layer<"naive/Model"> => {
  let turn = 0;
  return Layer.succeed(Model, {
    settings: () => Effect.succeed(settings),
    ask: (ask) => Effect.suspend(() => {
      const said = answer(ask, turn++);
      return typeof said === "string" ? Effect.fail(new CannotRun({ message: said })) : Effect.succeed(said);
    }),
  });
};

/** Asks through whichever model is provided. */
export const askModel = Effect.fnUntraced(function* (ask: ModelAsk): Effect.fn.Return<ModelReply, CannotRun | IoError | ParseError, "naive/Model"> { return yield* (yield* Model).ask(ask); });
