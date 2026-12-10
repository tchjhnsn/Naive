// The router's append action: one line added to the end of a log route, such as the detection ledger
// (governance/detector-trial/<detector>, docs/design/SIGNAL_DETECTION_2026-11-07.md). Only the routes the route table
// gives an append action take one (APPENDS in packages/naive/src/records/routes/routes.ts).
//
//   input   { line, base? }   line: the line without prev and hash; base: the log's version the caller read,
//                             or null for a log it believes is new
//
// The router chains the line: prev is the hash of the log's last line (genesis for the first) and hash is
// lineHash(prev, line), as provenance.jsonl does. The chained line is checked against the record's schema
// before anything is written. The connector appends it with the version the router read as base, so a line
// that another writer added in between is never skipped: without a caller's base the router reads again and
// re-chains, and with one it refuses with the current version so the caller can check again and retry. A line
// whose id the log already holds is refused. The gate's verdict applies: a refusal stops the line, and a rule
// that would hold it as a draft refuses it too, because a log line cannot wait while the chain moves on. Every
// appended line is a provenance entry. It never calls a model.
//
// A detector's ledger is a ledger of the venture's one timeline (packages/naive/src/platform/graph/timeline.ts,
// journal `detection`): a line that is about to be written reserves its sequence number from the one counter, under
// the one lock, and carries it as `seq` with its `timeline_key` inside the chained line. A retry after a version
// conflict keeps the number it reserved, and a line that is never written leaves a gap, which the counter allows.
// A ledger in another source is not on the venture's timeline, so its line takes no number.

import { createHash } from "node:crypto";
import { Effect } from "effect";
import { lineHash } from "../core/provenance.ts";
import { recordProvenance } from "../core/effect/provenance.ts";
import type { NaiveError } from "../core/effect/errors.ts";
import type { VentureServices } from "../core/effect/runtime.ts";
import { address } from "../store/connectors/contract.ts";
import { schemaNameOf } from "../records/index.ts";
import { reserve } from "../platform/graph/timeline.ts";
import { gateWriteEffect } from "./gate-hooks.ts";
import { readItem, schemaFailureEffect, writeItem } from "./write-effects.ts";
import type { Answer, CallProvenance, RouteEntry, Source, Store } from "./router.ts";

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === "object";

const RETRIES = 200;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const pause = () => Effect.sleep(1 + Math.random() * 10);
const message = (e: unknown) => String((isObj(e) ? e.message : undefined) ?? e);

/** The lines of a JSON lines log, in order. Throws on a line that does not parse. */
export const linesOf = (text: string): unknown[] => text.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l));

type Append = {
  dir: string; r: RouteEntry; id?: string; route: string; requested: string; file: string; input: unknown; actor: string; actor_id?: string;
  provenance?: CallProvenance; store: Store; src: Source; agent: Record<string, unknown>; remote: boolean | undefined;
};

/**
 * Appends one line to a log route. Returns { ok, result: { appended, line, version, provenance } }, or
 * { ok: false, error, conflict?: { current } } when the caller's base is stale.
 */
export const appendLineEffect = Effect.fnUntraced(function* ({ dir, r, id, route, requested, file, input, actor, actor_id, provenance = {}, store, src, agent, remote }: Append): Effect.fn.Return<Answer, NaiveError, VentureServices> {
  const inp = isObj(input) ? input : undefined;
  const line = inp?.line;
  if (!isObj(line) || Array.isArray(line)) return { ok: false, error: "append needs one line, as input.line" };
  const pinned = !!inp && Object.hasOwn(inp, "base");
  if (pinned && inp?.base !== null && typeof inp?.base !== "string") return { ok: false, error: "base is the log's version you read, or null for a new log" };
  if (r.record === "detector-trial" && id && line.detector !== id) return { ok: false, error: `${route} is the ledger of detector ${id}, not ${line.detector}` };
  if (store.writes !== "direct") return { ok: false, error: `${route} lives in ${src.id}, which ${store.writes === "none" ? "is read-only" : "takes writes by pull request, so no line can be appended there"}` };
  // Gate group hook (X-1 to X-6): the venture's gate decides on a line as on any write.
  const verdict = remote ? null : yield* gateWriteEffect({ dir, r, route, requested, file, actor, actor_id, provenance, gate: null });
  if (verdict) return { ok: false, gate_rule: verdict.rule, error: verdict.then === "refuse" ? verdict.why : `gate rule ${verdict.rule} (${verdict.source}) would hold this line as a draft, and a log line cannot wait while the chain moves on: nothing was appended` };
  const conflict = (current: unknown) => ({ ok: false, conflict: { current }, error: `${file} changed since version ${inp?.base ?? "(none)"}: it is ${current ?? "missing"} now; read it again and retry` });
  const onTimeline = !remote && r.record === "detector-trial";
  let seq: number | null = null;
  for (let i = 0; ; i++) {
    const read = yield* Effect.result(readItem(store, file));
    if (read._tag === "Failure") return { ok: false, error: `${src.id}: ${read.failure.message}` };
    const cur = read.success;
    const version = cur?.version ?? null;
    if (pinned && inp?.base !== version) return conflict(version);
    let lines: unknown[];
    try { lines = cur ? linesOf(cur.content) : []; } catch (e) { return { ok: false, error: `${file} holds a line that does not parse, so nothing was appended: ${message(e)}` }; }
    if (line.id !== undefined && lines.some((l) => isObj(l) && l.id === line.id)) return { ok: false, error: `${file} already holds a line ${line.id}` };
    const last = lines.at(-1);
    if (last && !(isObj(last) && typeof last.hash === "string")) return { ok: false, error: `${file} ends in a line with no hash, so a new line cannot chain onto it` };
    const prev = isObj(last) && typeof last.hash === "string" ? last.hash : "genesis";
    const { hash: _hash, prev: _prev, seq: _seq, timeline_key: _key, ...rest } = line;
    if (onTimeline && seq === null) seq = (yield* reserve(dir, "detection", 1))[0] ?? null;
    const stamp = onTimeline && seq !== null ? { seq, timeline_key: `${route}#${String(line.id ?? seq)}` } : {};
    const chained: Obj = { ...rest, ...stamp, prev };
    chained.hash = lineHash(prev, chained);
    const failed = yield* schemaFailureEffect(schemaNameOf(String(r.schema)), chained);
    if (failed !== null) return { ok: false, error: `does not match ${r.schema}:\n${failed}` };
    const text = JSON.stringify(chained) + "\n";
    const wrote = yield* Effect.result(writeItem(store, file, text, { append: true, base: version, message: `${route}: appended ${chained.id ?? "a line"}`, title: `Mentura: ${route}` }));
    if (wrote._tag === "Failure") {
      const e = wrote.failure;
      if (e._tag === "VersionConflict") {
        if (pinned) return conflict(e.current);
        if (i < RETRIES) { yield* pause(); continue; }
      }
      return { ok: false, error: `${src.id}: ${e.message}` };
    }
    const w = wrote.success;
    const entity = remote ? address(src.id, file) : file;
    const entry = yield* recordProvenance(dir, { entity, route, activity: "write", agent, derived_from: provenance.derived_from, decision: provenance.decision,
      note: provenance.note ?? `appended ${chained.kind ?? "line"} ${chained.id ?? ""}`.trim(), sha256: sha((cur?.content ?? "") + text),
      ...(remote ? { source: { id: src.id, connector: src.connector, version: w.version } } : {}) });
    return { ok: true, result: { appended: entity, line: chained, version: w.version, provenance: entry.hash } };
  }
});
