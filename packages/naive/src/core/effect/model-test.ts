// Tests the model port and its one adapter (model.ts): where the reasoning loop asks a model. No network: the HTTP
// client is a stand-in function, as the sync client's is.
//
//   node packages/naive/src/core/effect/model-test.ts

import { Effect, Layer } from "effect";
import { NaiveConfigOf } from "./config.ts";
import { askModel, chatBody, DEFAULT_KEY_ENV, Model, ModelFake, ModelOpenAi, modelSettings, readCompletion, type HttpPost, type ModelSettings } from "./model.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const dir = "/ventures/relay";
const SETTINGS: ModelSettings = { base_url: "http://localhost:11434/v1", model: "llama3.1", key_env: DEFAULT_KEY_ENV };

// ---- Settings: the config wins, the environment fills in, and the key is a variable name.
expect("the environment alone names a model", JSON.stringify(modelSettings(null, { NAIVE_MODEL_BASE_URL: "http://host/v1", NAIVE_MODEL: "m" }))
  === JSON.stringify({ base_url: "http://host/v1", model: "m", key_env: DEFAULT_KEY_ENV }));
expect("the config wins over the environment", modelSettings({ model: { base_url: "http://config/v1", model: "c" } } as never, { NAIVE_MODEL_BASE_URL: "http://env/v1", NAIVE_MODEL: "e" })?.base_url === "http://config/v1");
expect("a trailing slash is dropped, so one /chat/completions is built", modelSettings(null, { NAIVE_MODEL_BASE_URL: "http://host/v1/", NAIVE_MODEL: "m" })?.base_url === "http://host/v1");
expect("no base URL or no model means no model is configured", modelSettings(null, { NAIVE_MODEL: "m" }) === null && modelSettings(null, { NAIVE_MODEL_BASE_URL: "http://host/v1" }) === null);
expect("the key variable is named, never the key", modelSettings({ model: { base_url: "b", model: "m", key_env: "OPENROUTER_KEY" } } as never, {})?.key_env === "OPENROUTER_KEY");

// ---- The request an OpenAI-compatible endpoint reads.
const body = chatBody(SETTINGS, {
  messages: [
    { role: "system", content: "you are the strategy agent" },
    { role: "assistant", content: "", tool_calls: [{ id: "c1", name: "write__purpose_competitor", arguments: { id: "acme" } }] },
    { role: "tool", content: "held as a draft for a person", tool_call_id: "c1" },
  ],
  tools: [{ name: "write__purpose_competitor", description: "write purpose/competitor/[id]", parameters: { type: "object", properties: {} } }],
}) as { model: string; stream: boolean; tool_choice?: string; tools?: unknown[]; messages: { role: string; tool_calls?: { function: { arguments: string } }[]; tool_call_id?: string }[] };
expect("the body names the model and asks for the whole reply: streaming is not built", body.model === "llama3.1" && body.stream === false);
expect("the tools go as function tools with tool_choice auto", body.tools?.length === 1 && body.tool_choice === "auto");
expect("a tool call goes back as the endpoint expects, with its arguments as a JSON string", body.messages[1].tool_calls?.[0].function.arguments === JSON.stringify({ id: "acme" }));
expect("a tool answer names the call it answers", body.messages[2].tool_call_id === "c1");

// ---- The reply read back.
const completion = {
  model: "llama3.1:8b",
  choices: [{ message: { content: null, tool_calls: [{ id: "c9", type: "function", function: { name: "write__purpose_competitor", arguments: "{\"id\":\"acme\"}" } }] } }],
  usage: { prompt_tokens: 120, completion_tokens: 8 },
};
const read = readCompletion(completion, "llama3.1");
expect("a tool call is read back with its arguments parsed", typeof read !== "string" && read.calls.length === 1 && JSON.stringify(read.calls[0].arguments) === JSON.stringify({ id: "acme" }), read);
expect("usage is read back", typeof read !== "string" && read.usage?.input === 120 && read.usage.output === 8);
expect("the model that answered is the endpoint's own name", typeof read !== "string" && read.model === "llama3.1:8b");
const final = readCompletion({ choices: [{ message: { content: "{\"status\":\"done\"}" } }] }, "llama3.1");
expect("a final output is read back as text with no calls", typeof final !== "string" && final.text === "{\"status\":\"done\"}" && final.calls.length === 0);
expect("arguments that are not JSON read back as null, never as a throw", (() => { const r = readCompletion({ choices: [{ message: { tool_calls: [{ id: "c", function: { name: "n", arguments: "{" } }] } }] }, "m"); return typeof r !== "string" && r.calls[0].arguments === null; })());
expect("an answer with no choices says so", typeof readCompletion({}, "m") === "string" && typeof readCompletion("hello", "m") === "string");
expect("an endpoint's error says what it said", String(readCompletion({ error: { message: "model not found" } }, "m")).includes("model not found"));

// ---- The adapter, over a stand-in client.
const seen: { url: string; headers: Record<string, string>; body: string }[] = [];
const post = (status: number, text: string): HttpPost => (request) => {
  seen.push({ url: request.url, headers: { ...request.headers }, body: request.body });
  return Promise.resolve({ status, text });
};
const run = <A>(effect: Effect.Effect<A, unknown, "naive/Model">, layer: Layer.Layer<"naive/Model">): Promise<A> =>
  Effect.runPromise(Effect.provide(effect, layer) as Effect.Effect<A, unknown, never>);
const config = NaiveConfigOf({ [dir]: { model: { base_url: "http://localhost:11434/v1", model: "llama3.1" } } as never });
const live = (status: number, text: string, env: Record<string, string | undefined> = {}) =>
  Layer.provide(ModelOpenAi(post(status, text), env), config);

const answered = await run(askModel({ dir, messages: [{ role: "user", content: "hello" }] }), live(200, JSON.stringify(completion)));
expect("the adapter posts to <base>/chat/completions and reads the reply", seen[0].url === "http://localhost:11434/v1/chat/completions" && answered.calls.length === 1, seen[0].url);
expect("with no key variable set it sends no Authorization header, which is how Ollama is reached", seen[0].headers["authorization"] === undefined, Object.keys(seen[0].headers));

seen.length = 0;
await run(askModel({ dir, messages: [{ role: "user", content: "hello" }] }), live(200, JSON.stringify(completion), { NAIVE_MODEL_KEY: "sk-secret" }));
expect("the key goes in the Authorization header and nowhere else", seen[0].headers["authorization"] === "Bearer sk-secret" && !seen[0].body.includes("sk-secret") && !seen[0].url.includes("sk-secret"));

const failure = await run(Effect.flip(askModel({ dir, messages: [] })), live(401, "{}", { NAIVE_MODEL_KEY: "sk-secret" })) as { message: string };
expect("a status that is not 2xx fails with what to fix, and never the key", failure.message.includes("401") && !failure.message.includes("sk-secret"), failure.message);
const unreadable = await run(Effect.flip(askModel({ dir, messages: [] })), live(200, "not json")) as { message: string };
expect("an answer this adapter cannot read fails saying so", unreadable.message.includes("cannot read"), unreadable.message);
const none = await run(Effect.flip(askModel({ dir: "/ventures/other", messages: [] })), Layer.provide(ModelOpenAi(post(200, "{}"), {}), config)) as { message: string; _tag: string };
expect("no model configured fails with CannotRun naming what to set", none._tag === "CannotRun" && none.message.includes("NAIVE_MODEL_BASE_URL"), none.message);
const asked = Effect.gen(function* () { return yield* (yield* Model).settings("/ventures/other"); });
expect("settings says whether a model is configured at all", (await run(asked, Layer.provide(ModelOpenAi(post(200, "{}"), {}), config))) === null);

// ---- The stand-in layer the loop's tests use.
const fake = ModelFake((_ask, turn) => (turn === 0 ? { text: null, calls: [{ id: "c1", name: "t", arguments: {} }], usage: null, model: "fake" } : { text: "done", calls: [], usage: null, model: "fake" }));
expect("the fake answers each turn in order", (await run(askModel({ messages: [] }), fake)).calls.length === 1 && (await run(askModel({ messages: [] }), fake)).text === "done");
expect("the fake fails when it answers a sentence", (await run(Effect.flip(askModel({ messages: [] })), ModelFake(() => "the model is down")) as { message: string }).message === "the model is down");

console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
