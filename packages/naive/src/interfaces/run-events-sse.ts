// A workflow run's events over HTTP as Server-Sent Events (EE-227, build item 8 of
// docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md). It is a view over the run event stream
// (packages/naive/src/engine/run-events.ts) and writes nothing: no record, no journal line, no file.
//
//   GET /ventures/<venture>/runs/<run>/events[?after=<cursor>&follow=1&for=<ms>]
//
// The handler is layer C, registered with the API by `naive api` (interfaces/cli/api.ts), because the API is part of
// the record store (layer A) and may not import the engine. It is an Effect: the CLI, which is an entry point, runs
// it. Each event goes out as one SSE frame whose `id` is its cursor, so a client that drops the connection resumes
// with `Last-Event-ID` or `?after=`, and the frame's `event` is the event's own name (`wrote`, `start`, `step-done`,
// `await-person`, `step-fail`, `finish`, `abandon`). A `naive` frame ends the stream with the run's state and the
// last cursor, so a client knows whether more is coming.
//
// Not built: no event is sent when nothing happened, so a proxy that drops a quiet connection drops this one too (no
// heartbeat); and a run's children are their own streams, which this endpoint does not gather.

import { Effect, Stream } from "effect";
import type { ServerResponse } from "node:http";
import type { NaiveError } from "../core/effect/errors.ts";
import { describe } from "../core/effect/run.ts";
import { FOR, readRunEvents, runEventStream, type RunEvent } from "../engine/run-events.ts";
import { ventureDir } from "../router/router.ts";
import { acting, type ApiOptions } from "./api/server.ts";

const PATH = /^\/ventures\/(.+)\/runs\/([^/]+)\/events$/;

/** What the API hands a stream handler. The API's own `StreamHandler` type says the same, structurally. */
export interface StreamRequest {
  readonly method: string | undefined;
  readonly url: string | undefined;
  readonly path: string;
  readonly headers: Record<string, string | string[] | undefined>;
  readonly opts: ApiOptions;
  readonly res: ServerResponse;
}

/** The venture and run a path names, or null when the path is not this endpoint's. Pure. */
export function match(path: string): { venture: string; run: string } | null {
  const m = PATH.exec(path);
  return m ? { venture: m[1], run: m[2] } : null;
}

/** How a request says to follow: where to resume, whether to keep reading, and for how long. Pure. */
export function following(url: string | undefined, lastEventId: string | undefined): { after: number; follow: boolean; for: number } {
  const q = new URL(url ?? "/", "http://x").searchParams;
  const num = (v: string | null | undefined, fallback: number): number => {
    const n = Number(v);
    return v !== null && v !== undefined && v !== "" && Number.isFinite(n) && n >= 0 ? Math.trunc(n) : fallback;
  };
  const yes = (v: string | null): boolean => v !== null && v !== "0" && v !== "false";
  return { after: num(q.get("after"), num(lastEventId, 0)), follow: yes(q.get("follow")), for: num(q.get("for"), FOR) };
}

/** One SSE frame. Pure. */
export function frame(name: string, data: unknown, id?: number): string {
  return `${id === undefined ? "" : `id: ${id}\n`}event: ${name}\ndata: ${JSON.stringify(data)}\n\n`;
}

const header = (v: string | string[] | undefined): string | undefined => (typeof v === "string" && v ? v : undefined);
/** True once the client has gone or the response is over: nothing more is written to it. */
const gone = (res: ServerResponse): boolean => res.writableEnded || res.destroyed;
const write = (res: ServerResponse, text: string): Effect.Effect<void> => Effect.sync(() => { if (!gone(res)) res.write(text); });
const end = (res: ServerResponse, status: number, body: unknown): Effect.Effect<boolean> =>
  Effect.sync(() => { res.writeHead(status, { "content-type": "application/json" }); res.end(JSON.stringify(body, null, 2)); return true; });

/** Resolves once the client has gone, so the stream stops reading the journals for a watcher that left. */
const closed = (res: ServerResponse): Effect.Effect<void> =>
  Effect.callback<void>((resume, signal) => {
    const go = (): void => resume(Effect.void);
    res.once("close", go);
    signal.addEventListener("abort", () => res.removeListener("close", go), { once: true });
  });

/**
 * Answers `GET /ventures/<venture>/runs/<run>/events` with the run's events as they land, and says false when the
 * path is not this endpoint's, which leaves the request to the API's JSON path. It never writes a record.
 */
export const runEventsSse = Effect.fnUntraced(function* (input: StreamRequest): Effect.fn.Return<boolean, never, "naive/VentureFs"> {
  const named = match(input.path);
  if (!named) return false;
  if (input.method !== "GET") return yield* end(input.res, 405, { ok: false, error: "this endpoint takes GET" });
  const dir = ventureDir(named.venture);
  if (!dir) return yield* end(input.res, 404, { ok: false, error: `no venture ${named.venture}` });
  // The stream is registered ahead of route(), so it asks who is acting itself. With --require-token a request
  // that carries no bearer token is a 401 and no frame is written.
  const who = acting(dir, input.headers, input.opts);
  if (!who.ok) return yield* end(input.res, 401, who);

  // A client that walks away mid-stream makes the response emit `error`; for a stream that is ordinary, not a fault,
  // and an unheard `error` on a response would take the process down.
  yield* Effect.sync(() => input.res.on("error", () => {}));
  const how = following(input.url, header(input.headers["last-event-id"]));
  // Read once before any frame, so a venture whose journals cannot be read is a JSON error and not a half-open stream.
  const first = yield* Effect.result(readRunEvents(dir, named.run, how.after));
  if (first._tag === "Failure") return yield* end(input.res, 422, { ok: false, error: describe(first.failure as NaiveError) });

  // flushHeaders sends the head before the first frame, so a client's fetch resolves at once and watches the run as
  // it goes. Without it Node holds the head until something is written, and a run with nothing to say yet looks hung.
  yield* Effect.sync(() => {
    input.res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive", "x-accel-buffering": "no" });
    input.res.flushHeaders();
  });
  const sent = yield* Effect.result(
    runEventStream(dir, named.run, { after: how.after, follow: how.follow, for: how.for }).pipe(
      Stream.interruptWhen(closed(input.res)),
      Stream.runForEach((e: RunEvent) => write(input.res, frame(e.event, e, e.cursor))),
    ),
  );
  // A watcher that left is read no further: the last page is read only for a client still there to read it.
  if (sent._tag === "Failure") yield* write(input.res, frame("error", { ok: false, error: describe(sent.failure as NaiveError) }));
  else if (!gone(input.res)) {
    const last = yield* Effect.result(readRunEvents(dir, named.run, 0));
    if (last._tag === "Success") {
      yield* write(input.res, frame("naive", { run: named.run, workflow: last.success.workflow, state: last.success.state, done: last.success.done, cursor: last.success.cursor }));
    }
  }
  return yield* Effect.sync(() => { if (!gone(input.res)) input.res.end(); return true; });
});
