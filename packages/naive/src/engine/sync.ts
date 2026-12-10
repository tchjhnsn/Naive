// Offline sync between a working copy and a business store (EE-178, docs/design/OFFLINE_SYNC_2026-11-25.md).
// A working copy is a folder of a business's records as files; a business store is the same business kept by a
// host. A founder who worked for days with no network runs `naive sync pull` and `naive sync push`, and the two
// copies come back together with nothing lost.
//
//   naive sync link <business> [--host <url>]   device sign-in, and the token into the operating system's keychain
//   naive sync pull                             what the store changed since the sync point, merged into the files
//   naive sync push                             what the working copy changed since its base versions, with provenance
//   naive sync status                           where this working copy stands, and what is waiting
//
// Pull reads the base copy of each record from the blob store (packages/naive/src/core/blobs.ts) by the hash the
// last sync recorded, merges base, local and store with mergeRecord (merge.ts), writes the merged record, files
// each same-field conflict as an open decision for a person (sync-conflicts.ts, EE-175), copies down the files
// records point at by hash, and only then moves the sync point, so a pull that stopped halfway runs again and
// ends in the same place. Push collects every record whose bytes differ from its base, uploads the file hashes
// the host is missing, and sends the batch with each record's base version; the host writes it all or none, so a
// store that moved answers 409 and push pulls, merges and tries again, at most twice. A host may answer a push
// with the store head as it was before the push, so that a write which landed beside the push is not skipped; the
// next pull then replays this copy's own records, where base, local and store agree, and writes nothing.
//
// What never leaves the working copy: anything the data model does not call a record (so `.naive/`, every derived
// path, `provenance.jsonl` and every other log, `_private/`, `package.json` and code), any path no record route
// takes writes for (`venture.json`, and a decision beside a record in a subfolder), `.env` files, git internals,
// a record marked private or sensitive, and a nested venture's files. The same filter guards the writes a pull
// makes, so a host cannot push a path into a working copy that the working copy would never send.
//
// Naive names no vendor: the host is `--host <url>` at link time, or `sync.host` in naive.config.json, and it is
// then kept in the working copy's own sync state. A hosted run (NAIVE_RUNTIME=hosted) refuses every command here,
// because a hosted store is the store and reaching another host would leave the tenant.
//
// The HTTP client is injectable (the `http` option), so a test drives the whole flow against a stand-in server
// and nothing here reaches the network on its own.
//
// The sync point is a position, not a bare counter (docs/design/models/sync/SyncPosition.tla, which TLC checks): a
// pull keeps the anchor of the row at its point, a push keeps the position and anchor of the last row it wrote, and
// both ask the host whether it still holds those rows. A store restored from a backup that then took new writes past
// the old head holds a different row at the copy's point, so the pull stops before it writes anything (and a push is
// refused 409 with `diverged`), and a person recovers with `naive sync reset`. A host that sends no anchors is read
// as a counter, as before.
//
// A record that is not JSON (a document's passages, a README a record route writes) syncs as text: it merges whole,
// so the same file changed on both sides keeps the store's text and files a whole-record conflict. The run log syncs
// too (core/log-sync.ts): a push sends this copy's own lines, the host re-chains them, and a pull appends the lines
// of other copies through the timeline once each, keeping where each came from. A merged record that combines both
// sides meets the gate as the sync agent's write would: a refusal keeps the store's value and files a whole-record
// conflict, and a hold keeps the store's value and holds the merged record as a draft for a person to accept.
//
// A file that is no record, no synced log and named by no record's hash is not the business's data, so it stays in
// the working copy by rule: code, notes and folders a person keeps beside the records are git's to carry.

import { Effect } from "effect";
import { blobHash, hasBlobEffect, readBlobEffect, writeBlobEffect } from "../core/blobs.ts";
import { IoError, NotFound, ParseError, Refused, SchemaInvalid } from "../core/effect/errors.ts";
import { VentureFs } from "../core/effect/fs.ts";
import { runPromise } from "../core/effect/run.ts";
import { actingAgent, entriesEffect, recordEffect, type Entry } from "../core/provenance.ts";
import { HostedRefusal, isHosted } from "../core/runtime.ts";
import { logicalFiles, ventureFile } from "../core/venture-paths.ts";
import { globRegExp, pathKind, schemaNameOf, VENTURE_PREFIX, venturePaths, readDataModel } from "../records/index.ts";
import { glob as routeGlob, routes, type RecordRoute } from "../records/routes/routes.ts";
import { validateValue } from "../records/validate.ts";
import { writeRecordEffect } from "../store/record-write.ts";
import { mergeRecord, type Json } from "../platform/merge.ts";
import { forward, phaseOf, transition, type Phase } from "./kinds/sync-copy.ts";
import { readConfig } from "./naive-config.ts";
import { fileConflicts } from "./sync-conflicts.ts";
import { quarantineWhy, screenText } from "./screen.ts";
import { readToken, saveToken, type TokenStore } from "../platform/sync-credentials.ts";
import { importableLines, ownLinesAfter, SYNCED_LOGS, type LogLine } from "../core/log-sync.ts";
import { appendLine } from "../platform/graph/timeline.ts";
import { evaluate } from "./gate.ts";
import { draftFile, writeHeld } from "./gate-drafts.ts";
import { configFor } from "./naive-config.ts";
import { nowMs, wallClock } from "../platform/clock.ts";

/** The working copy's sync state, <venture>/.naive/sync.json. Local to one working copy and never synced. */
export const STATE = ".naive/sync.json";
/** The agent id a sync writes under, the same one conflict decisions are proposed by. */
export const SYNC_AGENT = "sync";
/** The version and content hash a working copy last saw for one record. */
export type Base = { version: string; sha256: string };
export type SyncState = {
  host: string;
  business: string;
  working_copy: string;
  point: string | null;
  /** The anchor of the row at the point: what the store held there when this copy last pulled (SyncPosition.tla). */
  anchor?: string | null;
  /** The position and anchor of the last row this copy's own push wrote, which a push keeps past the point. */
  pushed?: Position | null;
  bases: { [path: string]: Base };
  /** The hash of the last provenance line the host has, so a push sends only what is new. */
  provenance_pushed?: string;
  /** For each synced log (core/log-sync.ts), the hash of the last line of this copy's own the host has. */
  logs_pushed?: { [path: string]: string };
};
/** A place in the store's log: its position and the anchor of the row there. */
export type Position = { seq: string; anchor: string };

// ---------------------------------------------------------------------------------------------------------------
// The HTTP boundary. One request shape, one reply shape, so a stand-in client is a function.
// ---------------------------------------------------------------------------------------------------------------

export type HttpRequest = { method: "GET" | "POST" | "PUT"; url: string; headers: { [name: string]: string }; body?: string | Buffer };
export type HttpReply = { status: number; body: Buffer };
export type Http = (req: HttpRequest) => Promise<HttpReply>;

/** The default client: the platform's fetch. Nothing else in this module reaches the network. */
export const httpFetch: Http = async (req) => {
  const r = await fetch(req.url, { method: req.method, headers: req.headers, body: req.body });
  return { status: r.status, body: Buffer.from(await r.arrayBuffer()) };
};

/**
 * A host that refused, or answered something this client cannot read, as Naive's tagged `Refused` (EE-125). The
 * rule is `sync`, or `sync-host-<status>` when the host answered with an HTTP status, so a caller tells a 409 or a
 * 401 apart by its rule, and every message says what to do next.
 */
export const syncRefused = (message: string, status = 0): Refused => new Refused({ rule: status ? `sync-host-${status}` : "sync", message });
/** What a pull or a push fails with. A hosted run is refused with the runtime's own HostedRefusal. */
export type SyncFailure = Refused | IoError | NotFound | ParseError | SchemaInvalid | HostedRefusal;

/** One record as the host sends it. `content` and `sha256` null mean the record was removed there. */
export type StoreRecord = { path: string; version: string; sha256: string | null; content: Json | null; by?: string; at?: string };
/**
 * What a host says about its log beside the records: `anchor` names the row at `point`, and `anchors` answers, for
 * each position the copy asked about, the anchor of the row the store holds there now, or null when it holds none.
 * `logs` carries the lines of each synced log, each re-chained by the host with the working copy it came from.
 */
export type ChangesReply = { business: string; point: string; records: StoreRecord[]; anchor?: string | null; anchors?: { [seq: string]: string | null }; logs?: { [path: string]: LogLine[] } };
/** One record as a push sends it. `base` null means the working copy believes the record is new. */
export type PushChange = { path: string; base: string | null; content: Json | null };
/** The copy's position as a push carries it, so a host refuses a push from a copy whose store went back. */
export type PushPosition = { point: string | null; anchor: string | null; pushed: Position | null };
export type PushBody = { working_copy: string; changes: PushChange[]; provenance: Entry[]; position?: PushPosition; logs?: { [path: string]: LogLine[] } };
export type Accepted = { path: string; version: string };
export type StaleRow = { path: string; current: string };
/** What a push came back with. A string tag, so the union narrows with and without strict mode. */
/** A position the host no longer holds as the push named it: the anchor the copy expected and the one there now. */
export type DivergedRow = { seq: string; expected: string; found: string | null };
export type PushReply = { status: "accepted"; point: string; accepted: Accepted[]; pushed?: Position | null } | { status: "stale"; stale: StaleRow[] } | { status: "diverged"; diverged: DivergedRow[] };
export type DeviceCode = { device_code: string; user_code: string; verification_uri: string; verification_uri_complete?: string; expires_in: number; interval: number };

const json = (b: Buffer): unknown => { try { return JSON.parse(b.toString("utf8")); } catch { return null; } };
const isObj = (v: unknown): v is { [k: string]: unknown } => typeof v === "object" && v !== null && !Array.isArray(v);
const errorOf = (body: Buffer): string => { const b = json(body); return isObj(b) && typeof b.error === "string" ? b.error : body.toString("utf8").slice(0, 200); };
const base = (host: string): string => host.replace(/\/+$/, "");

/** Everything this client asks a host for, with the token on every call. Each answer is an Effect failing with `Refused`. */
export type Api = {
  changes: (since: string | null, ask?: readonly string[]) => Effect.Effect<ChangesReply, Refused>;
  push: (body: PushBody) => Effect.Effect<PushReply, Refused>;
  missingFiles: (hashes: string[]) => Effect.Effect<string[], Refused>;
  getFile: (sha256: string) => Effect.Effect<Buffer, Refused>;
  putFile: (sha256: string, bytes: Buffer) => Effect.Effect<void, Refused>;
};

/** The sync API of one host, for one business's token. The HTTP client stays a plain function a test stands in for. */
export function api(host: string, token: string, http: Http = httpFetch): Api {
  const at = (path: string) => `${base(host)}/api/naive/sync${path}`;
  const headers = { authorization: `Bearer ${token}` };
  /** One request. A client that throws (no network, a refused connection) is a refusal naming what was asked. */
  const call = (req: HttpRequest, what: string): Effect.Effect<HttpReply, Refused> =>
    Effect.tryPromise({ try: () => http(req), catch: (cause) => syncRefused(`${what} could not reach the host: ${cause instanceof Error ? cause.message : String(cause)}`) });
  const sent = Effect.fnUntraced(function* (req: HttpRequest, what: string): Effect.fn.Return<HttpReply, Refused> {
    const r = yield* call(req, what);
    if (r.status === 401) return yield* Effect.fail(syncRefused(`the host refused this token: sign in again with naive sync link`, 401));
    if (r.status < 200 || r.status >= 300) return yield* Effect.fail(syncRefused(`${what} was refused by the host (${r.status}): ${errorOf(r.body)}`, r.status));
    return r;
  });
  const postJson = (path: string, body: unknown): HttpRequest =>
    ({ method: "POST", url: at(path), headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(body) });
  return {
    changes: Effect.fnUntraced(function* (since: string | null, ask: readonly string[] = []): Effect.fn.Return<ChangesReply, Refused> {
      const query = [...(since ? [`since=${encodeURIComponent(since)}`] : []), ...(ask.length ? [`anchors=${ask.map(encodeURIComponent).join(",")}`] : [])];
      const r = yield* sent({ method: "GET", url: at(`/changes${query.length ? `?${query.join("&")}` : ""}`), headers }, "reading what changed");
      const b = json(r.body);
      if (!isObj(b) || typeof b.point !== "string" || !Array.isArray(b.records)) return yield* Effect.fail(syncRefused("the host's changes answer has no point and records"));
      const bad = b.records.findIndex((row) => !isObj(row) || typeof row.path !== "string" || !row.path || !("content" in row));
      if (bad >= 0) return yield* Effect.fail(syncRefused(`the host's changes answer has a row with no path or no content (row ${bad + 1}), so this pull wrote nothing`));
      return b as unknown as ChangesReply;
    }),
    push: Effect.fnUntraced(function* (body: PushBody): Effect.fn.Return<PushReply, Refused> {
      const r = yield* call(postJson("/push", body), "the push");
      if (r.status === 409) {
        const b = json(r.body);
        if (isObj(b) && Array.isArray(b.diverged) && b.diverged.length) return { status: "diverged", diverged: b.diverged as DivergedRow[] };
        const stale = isObj(b) && Array.isArray(b.stale) ? (b.stale as StaleRow[]) : [];
        if (!stale.length) return yield* Effect.fail(syncRefused(`the push was refused by the host (409): ${errorOf(r.body)}`, 409));
        return { status: "stale", stale };
      }
      if (r.status === 401) return yield* Effect.fail(syncRefused(`the host refused this token: sign in again with naive sync link`, 401));
      if (r.status < 200 || r.status >= 300) return yield* Effect.fail(syncRefused(`the push was refused by the host (${r.status}): ${errorOf(r.body)}`, r.status));
      const b = json(r.body);
      if (!isObj(b) || typeof b.point !== "string" || !Array.isArray(b.accepted)) return yield* Effect.fail(syncRefused("the host's push answer has no point and accepted"));
      const pushed = isObj(b.pushed) && typeof b.pushed.seq === "string" && typeof b.pushed.anchor === "string" ? { seq: b.pushed.seq, anchor: b.pushed.anchor } : null;
      return { status: "accepted", point: b.point, accepted: b.accepted as Accepted[], pushed };
    }),
    missingFiles: Effect.fnUntraced(function* (hashes: string[]): Effect.fn.Return<string[], Refused> {
      if (!hashes.length) return [];
      const r = yield* sent(postJson("/files/missing", { hashes }), "asking which files the host is missing");
      const b = json(r.body);
      if (!isObj(b) || !Array.isArray(b.missing)) return yield* Effect.fail(syncRefused("the host's missing-files answer has no missing"));
      return b.missing.filter((h): h is string => typeof h === "string");
    }),
    getFile: Effect.fnUntraced(function* (sha256: string): Effect.fn.Return<Buffer, Refused> {
      const r = yield* sent({ method: "GET", url: at(`/files/${sha256}`), headers }, `reading the file ${sha256.slice(0, 12)}`);
      if (blobHash(r.body) !== sha256) return yield* Effect.fail(syncRefused(`the host's bytes for ${sha256.slice(0, 12)} do not hash to that name`));
      return r.body;
    }),
    putFile: Effect.fnUntraced(function* (sha256: string, bytes: Buffer): Effect.fn.Return<void, Refused> {
      yield* sent({ method: "PUT", url: at(`/files/${sha256}`), headers: { ...headers, "content-type": "application/octet-stream" }, body: bytes }, `sending the file ${sha256.slice(0, 12)}`);
    }),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// What is syncable, and what a record's bytes are.
// ---------------------------------------------------------------------------------------------------------------

const ENV = /(^|\/)\.env($|\.)/;
const NEVER = [".git/", ".naive/", ".release/", "_eval/", "_private/", "node_modules/"];

let writable: RegExp[] | null = null;
/**
 * Does a record route that takes writes own this path? The host writes every accepted change through its own
 * router, so a path no route owns cannot be written there and is refused whole. Reading the same route table the
 * host reads keeps the two ends in agreement, instead of a second list here that could drift. `venture.json` and
 * a decision beside a record in a subfolder are records the data model owns and no route claims, so they stay in
 * the working copy.
 */
function routeTakes(path: string): boolean {
  writable ??= routes()
    .filter((r): r is RecordRoute => r.kind === "record" && r.actions.includes("write"))
    .flatMap((r) => (r.files ?? []).map(routeGlob));
  return writable.some((re) => re.test(path));
}

/** Is this record kept as JSON? Every other record a route writes is text (form markdown, a brief). */
export const isJsonPath = (path: string): boolean => path.endsWith(".json");
/**
 * A record's bytes as this client writes them: the one canonical form both sides compare. A text record (a path that
 * is not `.json`) is its own text.
 */
export const bytesOf = (content: Json, path?: string): Buffer =>
  path !== undefined && !isJsonPath(path) && typeof content === "string" ? Buffer.from(content, "utf8") : Buffer.from(JSON.stringify(content, null, 2) + "\n", "utf8");

/**
 * May this logical path be sent to a host, or written by a pull? A record the data model owns that a record route
 * takes writes for, JSON or text, and nothing else: no log, no derived file, no `.env`, no git internals, no private record and no file the data model does
 * not name. `content` is checked too when it is given, so a record marked private or sensitive never travels.
 */
export function syncable(path: string, content?: Json): boolean {
  if (!path || path.startsWith("/") || path.split("/").includes("..")) return false;
  if (ENV.test(path) || NEVER.some((n) => path === n.slice(0, -1) || path.startsWith(n))) return false;
  let kind: string | null = null;
  try { kind = pathKind(path); } catch { return false; }
  if (kind !== "record") return false;
  if (!routeTakes(path)) return false;
  if (isObj(content) && (content.private === true || content.sensitive === true)) return false;
  return true;
}

/**
 * Every logical path of a working copy. The walk is `logicalFiles` in core/venture-paths.ts, which reads the layout
 * and the folder tree with node:fs and has no Effect version; it runs here inside Effect.sync so the walk stays one rule.
 */
const pathsOf = (dir: string): Effect.Effect<string[]> => Effect.sync(() => logicalFiles(dir));

/** Every record of a working copy that may be synced, by logical path, in a stable order. */
export const syncablePaths = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<string[], IoError, "naive/VentureFs"> {
  const out: string[] = [];
  for (const p of yield* pathsOf(dir)) if (syncable(p, yield* readRecord(dir, p))) out.push(p);
  return out.sort();
});

/** The bytes at a logical path through VentureFs, or null when there is no such file. */
const fileBytes = Effect.fnUntraced(function* (dir: string, path: string): Effect.fn.Return<Buffer | null, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  return yield* Effect.catchTag(fs.readBytes(ventureFile(dir, path)), "NotFound", () => Effect.succeed(null));
});

/**
 * The record at a logical path, through VentureFs, or undefined when the file is missing or a `.json` file is not
 * JSON. A text record is its text.
 */
export const readRecord = Effect.fnUntraced(function* (dir: string, path: string): Effect.fn.Return<Json | undefined, IoError, "naive/VentureFs"> {
  const bytes = yield* fileBytes(dir, path);
  if (bytes === null) return undefined;
  if (!isJsonPath(path)) return bytes.toString("utf8");
  try { return JSON.parse(bytes.toString("utf8")) as Json; } catch { return undefined; }
});

/** The schema name that governs a logical path, from the data model, or null when no record type claims it. */
export function schemaForPath(path: string): string | null {
  for (const r of readDataModel().records) {
    if (!r.schema) continue;
    if (venturePaths(r).some((v) => globRegExp(VENTURE_PREFIX + v).test(`instance/${path}`))) return schemaNameOf(r.schema);
  }
  return null;
}

const HEX = /^[0-9a-f]{64}$/;

/**
 * Every sha256 a record names, anywhere in it: the files it points at (design rule 6). Any string of 64 lowercase
 * hex characters counts, because a record says where a file hash sits in its own schema, not here. A string that
 * looks like a hash and is not one costs one question to the host, which answers that it has no such file.
 */
export function fileHashes(content: Json | null | undefined): string[] {
  const out = new Set<string>();
  const walk = (v: Json | undefined) => {
    if (typeof v === "string") { if (HEX.test(v)) out.add(v); return; }
    if (Array.isArray(v)) { for (const x of v) walk(x); return; }
    if (isObj(v)) for (const x of Object.values(v)) walk(x as Json);
  };
  walk(content ?? undefined);
  return [...out];
}

// ---------------------------------------------------------------------------------------------------------------
// The sync state.
// ---------------------------------------------------------------------------------------------------------------

/**
 * The working copy's sync state through VentureFs, or null when it was never linked. The sync-copy kind reads the
 * same file (`phaseOf` in packages/naive/src/engine/kinds/sync-copy.ts) to say whether the copy is linked.
 */
export const readState = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<SyncState | null, IoError | Refused, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const text = yield* Effect.catchTag(fs.readText(ventureFile(dir, STATE)), "NotFound", () => Effect.succeed(null));
  if (text === null) return null;
  let p: unknown = null;
  try { p = JSON.parse(text); }
  catch (e) { return yield* Effect.fail(syncRefused(`${STATE} is not valid JSON (${e instanceof Error ? e.message : String(e)}): run naive sync link <business> again`)); }
  if (!isObj(p) || typeof p.host !== "string" || typeof p.business !== "string") {
    return yield* Effect.fail(syncRefused(`${STATE} is not a sync state: run naive sync link <business> again`));
  }
  const bases: { [path: string]: Base } = {};
  if (isObj(p.bases)) for (const [k, v] of Object.entries(p.bases)) {
    if (isObj(v) && typeof v.version === "string" && typeof v.sha256 === "string") bases[k] = { version: v.version, sha256: v.sha256 };
  }
  return {
    host: p.host, business: p.business,
    working_copy: typeof p.working_copy === "string" ? p.working_copy : "",
    point: typeof p.point === "string" ? p.point : null,
    provenance_pushed: typeof p.provenance_pushed === "string" ? p.provenance_pushed : undefined,
    ...(typeof p.anchor === "string" ? { anchor: p.anchor } : p.anchor === null ? { anchor: null } : {}),
    ...(isObj(p.pushed) && typeof p.pushed.seq === "string" && typeof p.pushed.anchor === "string" ? { pushed: { seq: p.pushed.seq, anchor: p.pushed.anchor } } : {}),
    ...(isObj(p.logs_pushed) ? { logs_pushed: Object.fromEntries(Object.entries(p.logs_pushed).filter((e): e is [string, string] => typeof e[1] === "string")) } : {}),
    bases,
  };
});


/** Writes the sync state through VentureFs, and only when it changed, so a pull that found nothing writes nothing. */
export const writeState = Effect.fnUntraced(function* (dir: string, s: SyncState): Effect.fn.Return<boolean, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const f = ventureFile(dir, STATE);
  const text = JSON.stringify({ host: s.host, business: s.business, working_copy: s.working_copy, point: s.point, anchor: s.anchor, pushed: s.pushed ?? undefined,
    provenance_pushed: s.provenance_pushed, logs_pushed: s.logs_pushed, bases: s.bases }, null, 2) + "\n";
  const was = yield* Effect.catchTag(fs.readText(f), "NotFound", () => Effect.succeed(null));
  if (was === text) return false;
  yield* fs.writeText(f, text);
  return true;
});


/** The open conflict decisions a pull filed, by logical path. A person settles each one (the decision kind). */
export const openConflicts = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<string[], IoError, "naive/VentureFs"> {
  const out: string[] = [];
  for (const p of yield* pathsOf(dir)) {
    if (!/(^|\/)decisions\/sync-conflict-[0-9a-f]+\.decision\.json$/.test(p)) continue;
    const d = yield* readRecord(dir, p);
    if (isObj(d) && d.status === "open") out.push(p);
  }
  return out.sort();
});

/** Where the copy stands on the sync-copy kind's machine: its state, from the sync file and the open conflicts, and its point. */
const standing = Effect.fnUntraced(function* (s: SyncState | null, dir: string): Effect.fn.Return<{ s: Phase; point: string | null }, IoError, "naive/VentureFs"> {
  return { s: phaseOf(s, s ? (yield* openConflicts(dir)).length : 0), point: s?.point ?? null };
});

const NOT_LINKED = `this working copy is not linked to a business store: run naive sync link <business> --host <url>`;

/** The host for a link: --host, else sync.host in naive.config.json. Naive ships no host of its own. */
export function configuredHost(dir: string, flag?: string): string | null {
  if (flag) return flag;
  const cfg: { sync?: { host?: string } } = readConfig(dir);
  return cfg.sync?.host ?? null;
}

/**
 * The keychain reads and writes are platform/sync-credentials.ts, which runs the operating system's keychain command
 * with spawnSync and is left as it is; each call runs here inside Effect.try, so a failure is a tagged Refused.
 */
const credential = <A>(what: string, f: () => A): Effect.Effect<A, Refused> =>
  Effect.try({ try: f, catch: (cause) => syncRefused(`could not ${what}: ${cause instanceof Error ? cause.message : String(cause)}`) });

/** A working copy's own id, as the host sees it. Random, so no machine name leaves the laptop. */
export const newWorkingCopy = (): string => `wc-${blobHash(`${wallClock()}:${Math.random()}`).slice(0, 12)}`;

type Options = { http?: Http; token?: string; log?: (line: string) => void };
const quiet = () => {};

const tokenFor = Effect.fnUntraced(function* (s: SyncState, o: Options): Effect.fn.Return<string, Refused> {
  const token = o.token ?? (yield* credential("read the sign-in token", () => readToken(s.host, s.business)));
  if (!token) return yield* Effect.fail(syncRefused(`no sign-in token for ${s.business}: run naive sync link ${s.business}`));
  return token;
});

const HOSTED_WHY = "offline sync reaches a host outside the tenant, and a hosted working copy already writes to its own store through the router";
/** Every command here is refused in hosted mode: a hosted store is the store. */
const hostedRefusal = (command: string): Effect.Effect<void, HostedRefusal> =>
  Effect.suspend(() => (isHosted() ? Effect.fail(new HostedRefusal(`naive sync ${command}`, HOSTED_WHY)) : Effect.void));

/** One question to the sync-copy kind. A refusal is the kind's own reason, as a tagged `Refused`. */
const ask = (from: { s: Phase; point: string | null }, event: Parameters<typeof transition>[1], by: Parameters<typeof transition>[2], payload: Parameters<typeof transition>[3] = {}): Effect.Effect<{ s: Phase; point: string | null }, Refused> =>
  Effect.suspend(() => {
    const out = transition(from, event, by, payload);
    if (!out.refused) return Effect.succeed({ s: out.to, point: out.point });
    return Effect.fail(from.s === "unlinked" ? syncRefused(NOT_LINKED) : new Refused({ rule: `sync-copy-${out.refused.rule}`, message: out.refused.why }));
  });

// ---------------------------------------------------------------------------------------------------------------
// Pull.
// ---------------------------------------------------------------------------------------------------------------

export type PullResult = {
  point: string;
  /** Records whose file the pull wrote, with how each one landed. */
  written: { path: string; how: "store" | "merged" | "removed" }[];
  unchanged: string[];
  skipped: { path: string; why: string }[];
  conflicts: { path: string; field: string; decision: string }[];
  files: string[];
  /** Records whose incoming text the guardrail screen held back: the local copy stands and a decision holds the store's (EE-259). */
  quarantined?: { path: string; why: string; decision?: string }[];
  /** Set when the screen ran by code alone, saying what it did not screen. */
  screen_note?: string;
  /** Merged records the gate held: the store's value stands in the file and the merged record waits as a draft for a person. */
  held?: { path: string; draft: string; why: string }[];
  /** For each synced log, the lines of other working copies appended, and the ones left out. */
  logs?: { path: string; appended: number; mine: number; held: number; refused: { line: number; why: string }[] }[];
};

/**
 * The positions the host no longer holds as this copy saw them (SyncPosition.tla, Holds): the row at the point and
 * the row this copy's last push wrote, each compared with the anchor the host gives for it now. A host that sends no
 * anchor for a position says nothing about it, so nothing is found there. Pure.
 */
export function positionProblem(s: Pick<SyncState, "point" | "anchor" | "pushed">, got: Pick<ChangesReply, "anchors">): DivergedRow[] {
  const out: DivergedRow[] = [];
  const check = (seq: string | null | undefined, expected: string | null | undefined) => {
    if (!seq || typeof expected !== "string" || !got.anchors || !Object.hasOwn(got.anchors, seq)) return;
    const found = got.anchors[seq] ?? null;
    if (found !== expected) out.push({ seq, expected, found });
  };
  check(s.point, s.anchor);
  check(s.pushed?.seq, s.pushed?.anchor);
  return out;
}

/** Why a pull or a push stopped on a store that no longer holds this copy's position, with the one step that recovers. */
const diverged = (rows: DivergedRow[]): Refused =>
  new Refused({ rule: "sync-diverged", message: `the store no longer holds what it held at ${rows.map((r) => `position ${r.seq}`).join(" and ")}: it went back (a store restored from a backup) and took other writes since, so nothing was written. ` +
    `A person runs naive sync reset --by <your name>, and the next pull reads the store from the start and merges it with the records here` });

/** The record route that takes writes for a logical path, or null. */
function writeRouteOf(path: string): RecordRoute | null {
  for (const r of routes()) if (r.kind === "record" && r.actions.includes("write") && (r.files ?? []).some((f) => routeGlob(f).test(path))) return r;
  return null;
}

/**
 * What the gate says about a merged record: the sync agent wrote a combination of both sides that no one has seen,
 * so it meets the venture's gate rules, pins and one-writer rules as that agent's write would. A record's decision
 * class alone does not hold it: each side met its class when it was written, and fields only one side changed merge
 * without asking (decided 2026-11-25), so only a rule the venture or the data model sets can stop the combination. `pass` writes it, `hold` keeps the store's value and holds the
 * merged record as a draft, and `refuse` keeps the store's value and files a whole-record conflict. Code decides;
 * the gate calls no model.
 */
/** The gate's answer as the held draft keeps it (gate-drafts.ts). */
type Verdict = { then: string; rule?: string | null; why?: string; source?: string | null; owner?: string; function?: string | null; variants?: boolean };
const mergeVerdict = (dir: string, path: string): Effect.Effect<{ then: "pass" | "hold" | "refuse"; why: string; route: string; verdict: Verdict | null }, Refused> =>
  Effect.try({
    try: () => {
      const r = writeRouteOf(path);
      if (!r) return { then: "refuse" as const, why: "no route takes writes for it", route: path, verdict: null };
      const v: Verdict = evaluate({ config: configFor(dir), dir, route: r.route, table: r.route, record: r.record, actor: "agent", exists: true, writer: r.writer, writerFunction: r.function });
      if (v.then === "refuse") return { then: "refuse" as const, why: v.why ?? `the gate refuses it (${v.rule})`, route: r.route, verdict: v };
      if (v.then !== "pass") return { then: "hold" as const, why: v.why ?? `the gate holds it (${v.rule})`, route: r.route, verdict: v };
      return { then: "pass" as const, why: "", route: r.route, verdict: null };
    },
    catch: (cause) => syncRefused(`the gate could not read ${path}: ${cause instanceof Error ? cause.message : String(cause)}`),
  });

/** The lines of a synced log, through VentureFs, oldest first. A line that is not JSON is skipped, as check-runs reports it. */
const readLog = Effect.fnUntraced(function* (dir: string, path: string): Effect.fn.Return<LogLine[], IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const text = yield* Effect.catchTag(fs.readText(ventureFile(dir, path)), "NotFound", () => Effect.succeed(""));
  const out: LogLine[] = [];
  for (const raw of text.split("\n")) {
    if (!raw.trim()) continue;
    try { const v: unknown = JSON.parse(raw); if (isObj(v)) out.push(v as LogLine); } catch { /* a broken line is check-runs' to report */ }
  }
  return out;
});

/** Appends the lines of other working copies the host sent, once each, through the timeline (core/log-sync.ts). */
const importLogs = Effect.fnUntraced(function* (dir: string, s: SyncState, got: ChangesReply): Effect.fn.Return<NonNullable<PullResult["logs"]>, SyncFailure, "naive/VentureFs"> {
  const out: NonNullable<PullResult["logs"]> = [];
  for (const l of SYNCED_LOGS) {
    const incoming = got.logs?.[l.path];
    if (!incoming?.length) continue;
    const plan = importableLines(yield* readLog(dir, l.path), incoming, s.working_copy);
    for (const [i, line] of plan.append.entries()) {
      yield* appendLine(dir, l.journal, line, [], plan.keys[i] ?? "").pipe(Effect.mapError((e): SyncFailure =>
        e._tag === "Refused" || e._tag === "IoError" || e._tag === "ParseError" ? e : syncRefused(`${l.path} could not take a line from the store: ${e.message}`)));
    }
    out.push({ path: l.path, appended: plan.append.length, mine: plan.mine, held: plan.held, refused: plan.refused });
  }
  return out;
});

/** Every string in a record that is new or changed against its base, at its own path. Pure. */
export function newText(base: Json | undefined, value: Json | undefined): string[] {
  const out: string[] = [];
  const at = (b: unknown, v: unknown): void => {
    if (typeof v === "string") { if (v !== b) out.push(v); return; }
    if (Array.isArray(v)) { v.forEach((x, i) => at(Array.isArray(b) ? b[i] : undefined, x)); return; }
    if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) at(b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>)[k] : undefined, x);
  };
  at(base, value);
  return out;
}

/**
 * Files conflict decisions. The filing is `fileConflicts` in sync-conflicts.ts, which goes through the decision door
 * (`propose` in decisions.ts, the decision kind's module) and has no Effect version yet; a failure there is a tagged Refused.
 */
const fileConflictsIn = <A>(f: () => A): Effect.Effect<A, Refused> =>
  Effect.try({ try: f, catch: (cause) => syncRefused(`could not file a conflict decision: ${cause instanceof Error ? cause.message : String(cause)}`) });

/** The last writer of a record in this working copy, for the note on a conflict decision. */
function lastWriter(log: Entry[], path: string): string | undefined {
  for (let i = log.length - 1; i >= 0; i--) if (log[i]?.entity === path) return log[i]?.agent?.id;
  return undefined;
}

/**
 * The body of a pull, once the sync-copy kind has the copy in `pulling`: what the store changed since the point,
 * merged into the files, and the point moved last, to where the kind's `pull-done` says. Each record is merged from
 * its base (the bytes the last sync recorded, read from the blob store), the local copy and the store copy. A field
 * only one side changed lands; the same field changed on both sides keeps the store's value and becomes an open
 * decision.
 */
const pulled = Effect.fnUntraced(function* (dir: string, o: Options, s: SyncState, a: Api): Effect.fn.Return<PullResult, SyncFailure, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const log = o.log ?? quiet;
  const got = yield* a.changes(s.point, [s.point, s.pushed?.seq].filter((x): x is string => typeof x === "string"));
  // A host whose point is below the copy's went back (a store restored from a backup). Merging its answer would
  // write records the point can never cover, so the pull stops here, before it writes anything, and says how a
  // person recovers. The kind's `pull-done` refuses the same move; this is that rule asked early, not a second one.
  if (!forward(s.point, got.point)) return yield* Effect.fail(behind(s.point, got.point));
  // A host whose point is past the copy's may still have gone back and taken other writes since: the row at the
  // point, or the row this copy pushed, is another row now (SyncPosition.tla's bug path on a counter). Same rule.
  const moved = positionProblem(s, got);
  if (moved.length) return yield* Effect.fail(diverged(moved));
  const out: PullResult = { point: got.point, written: [], unchanged: [], skipped: [], conflicts: [], files: [] };
  const bases = { ...s.bases };
  const provenanceLog = yield* entriesEffect(dir);

  for (const r of got.records) {
    if (!syncable(r.path, r.content)) { out.skipped.push({ path: r.path, why: "not a record this working copy syncs" }); continue; }
    const file = ventureFile(dir, r.path);
    const had = bases[r.path];
    const baseCopy = had ? yield* baseContent(dir, had, r.path) : undefined;
    const local = yield* readRecord(dir, r.path);
    const store = r.content === null ? undefined : r.content;
    const { merged, conflicts } = mergeRecord(baseCopy, local, store);

    // Guardrail hook (engine/screen.ts, EE-259): the text the store brings that this copy has not seen is untrusted. When
    // the screen quarantines it, the local copy stands, nothing is written, and an open decision holds the store's copy
    // for a person, as a conflict does.
    const incoming = store === undefined ? [] : newText(baseCopy, store);
    const screen = incoming.length
      ? yield* Effect.tryPromise({ try: () => screenText(dir, incoming.join("\n\n"), { site: "sync", topic: `a ${r.path} record another working copy of this business wrote` }), catch: (cause) => syncRefused(`the guardrail screen could not read ${r.path}: ${cause instanceof Error ? cause.message : String(cause)}`) })
      : null;
    if (screen?.note) out.screen_note = screen.note;
    if (screen?.quarantined) {
      const filed = yield* fileConflictsIn(() => fileConflicts(dir, r.path, [{ path: [], base: baseCopy, local, store }], { store_by: r.by, found_at: r.at, working_copy: s.working_copy, local_by: lastWriter(provenanceLog, r.path) }));
      for (const c of filed) out.conflicts.push({ path: r.path, field: c.path, decision: c.id });
      (out.quarantined ??= []).push({ path: r.path, why: quarantineWhy(screen), ...(filed[0] ? { decision: filed[0].id } : {}) });
      log(`  ${r.path}: ${quarantineWhy(screen)}, so the local copy stands and a decision holds the store's`);
      if (store !== undefined) bases[r.path] = { version: r.version, sha256: yield* writeBlobEffect(dir, bytesOf(store, r.path)) };
      continue;
    }

    // A merge that brought local fields in must still pass the record's schema; one that did not is the store's
    // own value, which the store already accepted.
    let value = merged;
    let how: "store" | "merged" | "removed" = value === undefined ? "removed"
      : store !== undefined && bytesOf(value, r.path).equals(bytesOf(store, r.path)) ? "store" : "merged";
    const schema = how === "merged" && isJsonPath(r.path) ? schemaForPath(r.path) : null;
    if (schema && value !== undefined) {
      const checked = validateValue(schema, value);
      if (checked.status === 1) {
        conflicts.push({ path: [], base: baseCopy, local, store });
        value = store;
        how = "store";
        log(`  ${r.path}: the merged record does not match ${schema}, so the store's value stands and a decision holds the local one`);
      }
    }

    // The gate on a merged record: a value that is neither the store's nor the local copy is a write no one has
    // seen, so it meets the gate as the sync agent's write. Only the local copy, or only the store's, was gated already.
    const combined = how === "merged" && value !== undefined && !(local !== undefined && bytesOf(local, r.path).equals(bytesOf(value, r.path)));
    if (combined && value !== undefined) {
      const gate = yield* mergeVerdict(dir, r.path);
      if (gate.then === "refuse") {
        conflicts.push({ path: [], base: baseCopy, local, store });
        log(`  ${r.path}: the gate refuses the merged record (${gate.why}), so the store's value stands and a decision holds the local one`);
        value = store;
        how = store === undefined ? "removed" : "store";
      } else if (gate.then === "hold") {
        const draft = draftFile(r.path);
        const text = bytesOf(value, r.path).toString("utf8");
        const held = yield* Effect.try({ try: () => writeHeld(dir, { draft, file: r.path, text, verdict: gate.verdict, route: gate.route, agent: { kind: "agent", id: SYNC_AGENT } }),
          catch: (cause) => syncRefused(`could not hold the merged ${r.path} as a draft: ${cause instanceof Error ? cause.message : String(cause)}`) });
        (out.held ??= []).push({ path: r.path, draft: held.written ?? draft, why: gate.why });
        log(`  ${r.path}: the gate holds the merged record (${gate.why}), so the store's value stands and the merged one waits as a draft`);
        value = store;
        how = store === undefined ? "removed" : "store";
      }
    }

    const filed = yield* fileConflictsIn(() => fileConflicts(dir, r.path, conflicts, {
      store_by: r.by, found_at: r.at, working_copy: s.working_copy, local_by: lastWriter(provenanceLog, r.path),
    }));
    for (const c of filed) out.conflicts.push({ path: r.path, field: c.path, decision: c.id });

    // Write only a real difference, so a pull that runs twice writes nothing the second time.
    const bytes = value === undefined ? null : bytesOf(value, r.path);
    const current = yield* fileBytes(dir, r.path);
    if (bytes === null ? current === null : current !== null && current.equals(bytes)) {
      out.unchanged.push(r.path);
    } else {
      const agent = { kind: "agent", via: "cli", id: SYNC_AGENT };
      const note = `naive sync pull from the business store ${s.business}: ${how === "merged" ? `merged with the local copy${conflicts.length ? `, ${conflicts.length} conflict(s) for a person` : ""}` : how === "removed" ? "removed in the store" : "the store's value"}`;
      if (bytes === null) {
        yield* fs.remove(file);
        yield* recordEffect(dir, { entity: r.path, activity: "write", agent, content: "", note });
      } else {
        // A record is a JSON value; one that is a bare string is passed as its JSON text, so the bytes stay bytesOf's.
        yield* writeRecordEffect(dir, r.path, typeof value === "string" ? bytes.toString("utf8") : value, { agent, note });
      }
      out.written.push({ path: r.path, how });
    }

    // The base is the store's copy at the version just seen, whatever the file now holds.
    if (store === undefined) Reflect.deleteProperty(bases, r.path);
    else bases[r.path] = { version: r.version, sha256: yield* writeBlobEffect(dir, bytesOf(store, r.path)) };
  }

  // The lines of the synced logs other copies wrote, once each, before the point moves.
  const logs = yield* importLogs(dir, s, got);
  if (logs.length) out.logs = logs;

  // The files records point at, by hash (design rule 6): a file never conflicts, so a missing one is copied down.
  for (const r of got.records) {
    if (!syncable(r.path, r.content)) continue;
    for (const h of fileHashes(r.content)) {
      if (yield* hasBlobEffect(dir, h)) continue;
      yield* writeBlobEffect(dir, yield* a.getFile(h));
      out.files.push(h);
    }
  }

  // The loop has ended, so every record of the answer was written, already current, skipped or held back: a record
  // that could not be handled failed the pull above, before this line, and kept the point. The kind moves the point
  // forward only. The state after it is linked, or conflicted while a conflict decision is still open.
  const open = (yield* openConflicts(dir)).length;
  const done = yield* ask({ s: "pulling", point: s.point }, "pull-done", "sync", { before: s.point, after: got.point, conflicts: open, held: true });
  // The anchor at the new point, when the host names one; a push's own row stops mattering once the point passes it,
  // because a store that still holds the row at the point holds every row below it.
  const anchor = got.anchor !== undefined ? got.anchor : undefined;
  const pushed = s.pushed && anchor !== undefined && forward(s.pushed.seq, done.point) ? null : s.pushed;
  yield* writeState(dir, { ...s, bases, point: done.point, anchor, pushed });
  return { ...out, point: done.point ?? got.point };
});

/** Brings the store's changes down: the kind's `pull-start`, then the body. The sync point moves last, as the kind says. */
export const pull = Effect.fnUntraced(function* (dir: string, o: Options = {}): Effect.fn.Return<PullResult, SyncFailure, "naive/VentureFs"> {
  yield* hostedRefusal("pull");
  const s = yield* readState(dir);
  yield* ask(yield* standing(s, dir), "pull-start", "agent");
  if (!s) return yield* Effect.fail(syncRefused(NOT_LINKED));
  return yield* pulled(dir, o, s, api(s.host, yield* tokenFor(s, o), o.http));
});


/** The base copy of a record: the bytes the last sync recorded, from the blob store, or undefined when gone. */
const baseContent = Effect.fnUntraced(function* (dir: string, b: Base, path: string): Effect.fn.Return<Json | undefined, IoError, "naive/VentureFs"> {
  const bytes = yield* Effect.catchTags(readBlobEffect(dir, b.sha256), { NotFound: () => Effect.succeed(null), ParseError: () => Effect.succeed(null) });
  if (!bytes) return undefined;
  if (!isJsonPath(path)) return bytes.toString("utf8");
  try { return JSON.parse(bytes.toString("utf8")) as Json; } catch { return undefined; }
});

// ---------------------------------------------------------------------------------------------------------------
// Push.
// ---------------------------------------------------------------------------------------------------------------

export type PushResult = { point: string; pushed: Accepted[]; files: string[]; retries: number; /** Run lines of this copy the host took. */ lines?: number };

/** Every record whose bytes differ from the base version the store gave, and every record removed since. */
export const localChanges = Effect.fnUntraced(function* (dir: string, s: SyncState): Effect.fn.Return<PushChange[], IoError, "naive/VentureFs"> {
  const out: PushChange[] = [];
  const here = new Set<string>();
  for (const p of yield* syncablePaths(dir)) {
    here.add(p);
    const content = yield* readRecord(dir, p);
    if (content === undefined) continue;
    const b = s.bases[p];
    if (b && b.sha256 === blobHash(bytesOf(content, p))) continue;
    out.push({ path: p, base: b?.version ?? null, content });
  }
  for (const [p, b] of Object.entries(s.bases)) if (!here.has(p)) out.push({ path: p, base: b.version, content: null });
  return out.sort((x, y) => (x.path < y.path ? -1 : 1));
});

/** The provenance lines the host does not have yet, oldest first, and only for records this working copy syncs. */
export const provenanceToSend = Effect.fnUntraced(function* (dir: string, after?: string): Effect.fn.Return<Entry[], IoError | ParseError, "naive/VentureFs"> {
  return provenanceAfter(yield* entriesEffect(dir), after);
});
/** The lines of a log after a hash. A hash the log no longer holds means the chain was rebuilt, so every line is offered again. */
const provenanceAfter = (all: Entry[], after?: string): Entry[] => {
  const from = after ? all.findIndex((l) => l.hash === after) : -1;
  return all.slice(from >= 0 ? from + 1 : 0).filter((l) => syncable(l.entity));
};

/**
 * A push as an Effect. Every change names its base version, so the host writes the batch only if the store did not
 * move. A store that moved answers 409, and the sync-copy kind's `push-stale` sends the copy back to pulling while
 * retries are left; after the last one the push fails. An accepted push keeps the point (the kind's `point-kept`).
 */
export const push = Effect.fnUntraced(function* (dir: string, o: Options = {}): Effect.fn.Return<PushResult, SyncFailure, "naive/VentureFs"> {
  yield* hostedRefusal("push");
  const log = o.log ?? quiet;
  let s = yield* readState(dir);
  let at = yield* standing(s, dir);
  yield* ask(at, "push-start", "agent");
  if (!s) return yield* Effect.fail(syncRefused(NOT_LINKED));
  const a = api(s.host, yield* tokenFor(s, o), o.http);
  const files: string[] = [];

  for (let attempt = 0; ; attempt++) {
    const linked: SyncState = s;
    const changes = yield* localChanges(dir, linked);
    // This copy's own run lines the host does not have yet travel with the records, or alone when no record changed.
    const logs: { [path: string]: LogLine[] } = {};
    for (const l of SYNCED_LOGS) {
      const lines = ownLinesAfter(yield* readLog(dir, l.path), linked.logs_pushed?.[l.path]);
      if (lines.length) logs[l.path] = lines;
    }
    if (!changes.length && !Object.keys(logs).length) return { point: linked.point ?? "", pushed: [], files, retries: attempt };

    // The files those records point at, by hash: the host takes the bytes before the records that name them.
    const hashes: string[] = [];
    for (const h of new Set(changes.flatMap((c) => fileHashes(c.content)))) if (yield* hasBlobEffect(dir, h)) hashes.push(h);
    for (const h of yield* a.missingFiles(hashes)) {
      const bytes = yield* Effect.catchTags(readBlobEffect(dir, h), { NotFound: () => Effect.succeed(null), ParseError: () => Effect.succeed(null) });
      if (!bytes) continue;
      yield* a.putFile(h, bytes);
      files.push(h);
    }

    const provenance = provenanceAfter(yield* entriesEffect(dir), linked.provenance_pushed);
    // The position the push stands on, so a host that went back refuses the push instead of taking it over rows
    // this copy never saw.
    const position: PushPosition = { point: linked.point, anchor: linked.anchor ?? null, pushed: linked.pushed ?? null };
    const reply = yield* a.push({ working_copy: linked.working_copy, changes, provenance, position, ...(Object.keys(logs).length ? { logs } : {}) });
    const open = (yield* openConflicts(dir)).length;
    if (reply.status === "accepted") {
      const bases = { ...linked.bases };
      for (const acc of reply.accepted) {
        const sent = changes.find((c) => c.path === acc.path);
        if (!sent) continue;
        if (sent.content === null) Reflect.deleteProperty(bases, acc.path);
        else bases[acc.path] = { version: acc.version, sha256: yield* writeBlobEffect(dir, bytesOf(sent.content, acc.path)) };
      }
      // The point the kind leaves is the one this copy writes. The host's point is its head before this push, which
      // may sit above a write another copy pushed since this copy's last pull; taking it would make the next pull
      // skip that write for good (the shortest bug path of the sync model, docs/design/OFFLINE_SYNC_2026-11-25.md).
      // The kind is told the host's answer as it came, and its reduce keeps the point. The next pull brings this
      // push's own records back, and they merge to nothing.
      const kept = yield* ask({ s: "pushing", point: linked.point }, "push-accepted", "sync", { before: linked.point, after: reply.point, conflicts: open });
      const logsPushed = { ...linked.logs_pushed };
      for (const [path, lines] of Object.entries(logs)) { const h = lines.at(-1)?.hash; if (typeof h === "string") logsPushed[path] = h; }
      yield* writeState(dir, { ...linked, bases, point: kept.point, pushed: reply.pushed ?? linked.pushed, provenance_pushed: provenance.at(-1)?.hash ?? linked.provenance_pushed,
        ...(Object.keys(logsPushed).length ? { logs_pushed: logsPushed } : {}) });
      return { point: kept.point ?? "", pushed: reply.accepted, files, retries: attempt, lines: Object.values(logs).reduce((n, l) => n + l.length, 0) };
    }

    if (reply.status === "diverged") {
      yield* ask({ s: "pushing", point: linked.point }, "push-failed", "sync", { before: linked.point, after: linked.point, conflicts: open });
      return yield* Effect.fail(diverged(reply.diverged));
    }
    const stale = reply.stale.map((x) => x.path).join(", ");
    const back = transition({ s: "pushing", point: linked.point }, "push-stale", "sync", { retries: attempt });
    if (back.refused) {
      yield* ask({ s: "pushing", point: linked.point }, "push-failed", "sync", { before: linked.point, after: linked.point, conflicts: open });
      return yield* Effect.fail(syncRefused(`the store moved again while pushing (${stale}): pull, look at the conflicts, and push again`, 409));
    }
    log(`  the store moved (${stale}), pulling and trying again`);
    const again = yield* pulled(dir, o, linked, a);
    if (again.conflicts.length) log(`  ${again.conflicts.length} conflict(s) are open decisions for a person; the store's value stands in the record`);
    s = yield* readState(dir);
    at = yield* standing(s, dir);
    yield* ask(at, "push-start", "agent");
    if (!s) return yield* Effect.fail(syncRefused(NOT_LINKED));
  }
});

// ---------------------------------------------------------------------------------------------------------------
// Reset: a person moves the point back after the host's own point went back.
// ---------------------------------------------------------------------------------------------------------------

/** Why a pull stopped on a host whose point is below the copy's, with the one step that recovers. */
const behind = (mine: string | null, theirs: string): Refused =>
  syncRefused(`the store's sync point (${theirs}) is below this working copy's (${mine}): the store went back, so this pull wrote nothing. ` +
    `A person runs naive sync reset --by <your name>, and the next pull reads the store from the start and merges it with the records here`);

export type ResetResult = { business: string; was: string | null; point: null };

/**
 * The sync-copy kind's `reset`, which only a person fires: the point, its anchor and the pushed position are cleared
 * and every base is kept, so the next
 * pull asks the store for everything and merges each record against the base this copy last agreed on. Nothing
 * reaches the host.
 */
export const reset = Effect.fnUntraced(function* (dir: string, by: string): Effect.fn.Return<ResetResult, SyncFailure, "naive/VentureFs"> {
  yield* hostedRefusal("reset");
  if (!by.trim()) return yield* Effect.fail(syncRefused(`only a person resets the sync point: pass --by <your name>`));
  // Who is acting: a process that says an agent is acting fires the kind's reset as an agent, and the kind refuses it.
  const acting = yield* Effect.sync(() => actingAgent(by));
  const s = yield* readState(dir);
  const moved = yield* ask(yield* standing(s, dir), "reset", acting ? "agent" : "person");
  if (!s) return yield* Effect.fail(syncRefused(NOT_LINKED));
  yield* writeState(dir, { ...s, point: moved.point, anchor: undefined, pushed: null });
  return { business: s.business, was: s.point, point: null };
});

// ---------------------------------------------------------------------------------------------------------------
// Link: the device sign-in.
// ---------------------------------------------------------------------------------------------------------------

export type LinkResult = { host: string; business: string; working_copy: string; stored: TokenStore };
type LinkOptions = Options & { host?: string; sleep?: (ms: number) => Promise<void>; now?: () => number };

const wait = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));

/**
 * Signs this working copy in to a business store with the device authorization grant (RFC 8628): the host gives a
 * short code, the person approves it in their browser, and the token that comes back goes into the keychain, never
 * into the business folder. `business` null lets the person pick in the browser. A new link is the sync-copy
 * kind's `link`, with no point yet; signing a linked copy in again keeps its state as it was and replaces the token.
 * A copy whose store went back recovers with `reset`, not with a new link.
 */
export const link = Effect.fnUntraced(function* (dir: string, business: string | null, o: LinkOptions = {}): Effect.fn.Return<LinkResult, SyncFailure, "naive/VentureFs"> {
  yield* hostedRefusal("link");
  const host = configuredHost(dir, o.host);
  if (!host) return yield* Effect.fail(syncRefused(`no host: pass --host <url>, or set sync.host in naive.config.json. Naive ships no host of its own`));
  const http = o.http ?? httpFetch;
  const log = o.log ?? quiet;
  const sleep = o.sleep ?? wait;
  const now = o.now ?? (() => nowMs());
  const post = (path: string, body: unknown): Effect.Effect<HttpReply, Refused> => Effect.tryPromise({
    try: () => http({ method: "POST", url: `${base(host)}/api/naive/device/${path}`, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }),
    catch: (cause) => syncRefused(`could not reach ${host}: ${cause instanceof Error ? cause.message : String(cause)}`),
  });
  const pause = (ms: number): Effect.Effect<void, Refused> => Effect.tryPromise({ try: () => sleep(ms), catch: () => syncRefused(`the wait for the sign-in stopped`) });

  const started = yield* post("code", { business, client: "naive-cli" });
  if (started.status < 200 || started.status >= 300) return yield* Effect.fail(syncRefused(`${host} refused a device code (${started.status}): ${errorOf(started.body)}`, started.status));
  const code = json(started.body);
  if (!isObj(code) || typeof code.device_code !== "string" || typeof code.user_code !== "string" || typeof code.verification_uri !== "string") {
    return yield* Effect.fail(syncRefused(`${host} answered no device code`));
  }
  const device = code as unknown as DeviceCode;
  log(`Open ${device.verification_uri_complete ?? device.verification_uri} and enter the code ${device.user_code}`);
  log(`Waiting for you to approve it. Ctrl-C to stop.`);

  let interval = Math.max(1, device.interval || 5) * 1000;
  const until = now() + Math.max(1, device.expires_in || 900) * 1000;
  for (;;) {
    yield* pause(interval);
    const r = yield* post("token", { device_code: device.device_code });
    const b = json(r.body);
    if (r.status >= 200 && r.status < 300 && isObj(b) && typeof b.access_token === "string") {
      const token = b.access_token;
      const id = typeof b.business === "string" ? b.business : business;
      if (!id) return yield* Effect.fail(syncRefused(`${host} returned a token for no business`));
      const stored = yield* credential("keep the sign-in token", () => saveToken(host, id, token));
      const was = yield* readState(dir);
      const keep = was && was.host === host && was.business === id ? was : null;
      // Signing a linked copy in again changes only the token: its state, point and bases stay as they are, and
      // the kind has no move for it. A new link is the kind's `link`, from unlinked.
      const s: SyncState = keep ?? { host, business: id, working_copy: newWorkingCopy(), point: (yield* ask({ s: "unlinked", point: null }, "link", "agent")).point, bases: {} };
      if (!keep) yield* writeState(dir, s);
      log(`Linked to ${id} at ${host}. The token is in the ${stored.kind === "keychain" ? "operating system keychain" : `file ${stored.where} (mode 0600)`}, never in this folder.`);
      log(keep ? `Working copy ${s.working_copy}, sync point ${s.point ?? "none yet"}. Run naive sync pull.` : `Working copy ${s.working_copy}. Run naive sync pull.`);
      return { host, business: id, working_copy: s.working_copy, stored };
    }
    const why = isObj(b) && typeof b.error === "string" ? b.error : `status ${r.status}`;
    // Pending and slow_down both mean keep waiting, and both stop at the host's own expiry, so a host that
    // only ever says slow_down cannot hold the loop open.
    if (why === "authorization_pending" || why === "slow_down") {
      if (now() > until) return yield* Effect.fail(syncRefused(`the code expired before it was approved: run naive sync link again`));
      if (why === "slow_down") interval += 5000;
      continue;
    }
    if (why === "expired_token") return yield* Effect.fail(syncRefused(`the code expired before it was approved: run naive sync link again`));
    if (why === "access_denied") return yield* Effect.fail(syncRefused(`the sign-in was declined at ${host}`));
    return yield* Effect.fail(syncRefused(`${host} refused the sign-in: ${why}`, r.status));
  }
});

// ---------------------------------------------------------------------------------------------------------------
// Status.
// ---------------------------------------------------------------------------------------------------------------

export type Status = {
  linked: boolean;
  /** The copy's state on the sync-copy kind's machine: unlinked, linked or conflicted, since no pull or push runs here. */
  state: Phase;
  host?: string;
  business?: string;
  working_copy?: string;
  point?: string | null;
  signed_in?: boolean;
  records?: number;
  changed?: PushChange[];
  conflicts?: string[];
};

/** Where this working copy stands. Reads nothing from the host, so it works with no network. */
export const status = Effect.fnUntraced(function* (dir: string, o: Options = {}): Effect.fn.Return<Status, SyncFailure, "naive/VentureFs"> {
  yield* hostedRefusal("status");
  const s = yield* readState(dir);
  const at = yield* standing(s, dir);
  if (!s) return { linked: false, state: at.s };
  const token = o.token ?? (yield* credential("read the sign-in token", () => readToken(s.host, s.business)));
  return {
    linked: true, state: at.s, host: s.host, business: s.business, working_copy: s.working_copy, point: s.point,
    signed_in: Boolean(token),
    records: (yield* syncablePaths(dir)).length,
    changed: yield* localChanges(dir, s),
    conflicts: yield* openConflicts(dir),
  };
});

// ---------------------------------------------------------------------------------------------------------------
// The command line, behind `naive sync`. The one place here that runs an Effect.
// ---------------------------------------------------------------------------------------------------------------

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, sub = "status", ...rest] = process.argv.slice(2);
  const opt = (n: string): string | undefined => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : undefined; };
  const asJson = rest.includes("--json");
  const say = (line: string) => { if (!asJson) console.log(line); };
  if (!dir) { console.error("usage: node packages/naive/src/engine/sync.ts <venture dir> link <business> [--host <url>] | pull | push | reset --by <person> | status [--json]"); process.exit(2); }
  try {
    if (sub === "link") {
      const named = rest.find((a, i) => !a.startsWith("--") && rest[i - 1] !== "--host") ?? null;
      const r = await runPromise(link(dir, named, { host: opt("host"), log: say }));
      if (asJson) console.log(JSON.stringify({ ...r, stored: r.stored.kind }, null, 2));
    } else if (sub === "pull") {
      const r = await runPromise(pull(dir, { log: say }));
      if (asJson) console.log(JSON.stringify(r, null, 2));
      else {
        for (const w of r.written) say(`  ${w.how === "merged" ? "merged " : w.how === "removed" ? "removed" : "updated"}  ${w.path}`);
        for (const c of r.conflicts) say(`  decide  ${c.path} ${c.field}: ${c.decision}`);
        for (const k of r.skipped) say(`  skipped ${k.path}: ${k.why}`);
        for (const q of r.quarantined ?? []) say(`  held    ${q.path}: ${q.why}${q.decision ? `; decide ${q.decision}` : ""}`);
        if (r.screen_note) say(`  note    ${r.screen_note}`);
        for (const h of r.held ?? []) say(`  held    ${h.path}: ${h.why}; the merged record waits at ${h.draft}`);
        for (const l of r.logs ?? []) say(`  log     ${l.path}: ${l.appended} line(s) from other working copies${l.refused.length ? `, ${l.refused.length} refused` : ""}`);
        say(`${r.written.length} record(s) written, ${r.unchanged.length} already current, ${r.conflicts.length} conflict(s) for a person, ${r.files.length} file(s) copied down. Sync point ${r.point}.`);
      }
    } else if (sub === "push") {
      const r = await runPromise(push(dir, { log: say }));
      if (asJson) console.log(JSON.stringify(r, null, 2));
      else say(r.pushed.length || r.lines
        ? `${r.pushed.length} record(s) accepted, ${r.lines ?? 0} run line(s) and ${r.files.length} file(s) sent${r.retries ? `, after ${r.retries} retry(s)` : ""}. Sync point ${r.point}.`
        : `nothing to push: every record matches its base version in the store.`);
    } else if (sub === "reset") {
      const r = await runPromise(reset(dir, opt("by") ?? ""));
      if (asJson) console.log(JSON.stringify(r, null, 2));
      else say(`Sync point ${r.was ?? "none"} cleared for ${r.business}. Run naive sync pull to read the store from the start.`);
    } else if (sub === "status") {
      const r = await runPromise(status(dir));
      if (asJson) console.log(JSON.stringify(r, null, 2));
      else if (!r.linked) say(`not linked: run naive sync link <business> --host <url>`);
      else {
        say(`business ${r.business} at ${r.host}`);
        say(`working copy ${r.working_copy}, sync point ${r.point ?? "none yet (run naive sync pull)"}, ${r.signed_in ? "signed in" : "no token: run naive sync link"}`);
        say(`${r.records} record(s) here, ${r.changed?.length ?? 0} changed since their base version`);
        for (const c of r.changed ?? []) say(`  ${c.content === null ? "removed" : c.base ? "changed" : "new    "}  ${c.path}`);
        if (r.conflicts?.length) say(`${r.conflicts.length} open conflict decision(s): run naive decisions`);
      }
    } else { console.error(`no sync command ${sub}: link, pull, push, reset or status`); process.exit(2); }
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
}
