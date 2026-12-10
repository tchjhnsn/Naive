// Tests offline sync end to end (packages/naive/src/engine/sync.ts, EE-178, docs/design/OFFLINE_SYNC_2026-11-25.md)
// against a stand-in business store written below with node:http, which implements the sync contract: device
// sign-in, changes since a point, an all-or-none push with base versions, and files by sha256.
//
// Two working copies of one business, as a founder's laptop and a second machine:
//   link       the device flow prints a code, polls at the host's interval, honours slow_down, and keeps the
//              token outside the business folder with mode 0600
//   pull       the store's records land, the sync point moves, and the base of each record is kept
//   offline    both copies edit the same record, one field the same way and one differently
//   push       the first copy's push is accepted
//   409        the second copy's push is refused whole, pulls, merges and is accepted on the retry
//   conflict   the one same-field change is an open decision holding both values; the record keeps the store's
//   files      a file a record names by hash travels once, by hash, in both directions
//   rerun      a pull after a pull writes no file, no provenance line and no state
// and the rules: a private record, a log, a derived file and a .env file never leave the working copy, and every
// command is refused in hosted mode.
//
//   node packages/naive/src/engine/sync-test.ts

import { spawn } from "node:child_process";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { blobHash, hasBlob, readBlob, writeBlob } from "../core/blobs.ts";
import { pathKind } from "../records/index.ts";
import { entries } from "../core/provenance.ts";
import { HostedRefusal } from "../core/runtime.ts";
import type { Json } from "../platform/merge.ts";
import { runPromise, runSync } from "../core/effect/run.ts";
import * as sync from "./sync.ts";
import { syncable, type Http, type PushBody, type SyncState } from "./sync.ts";
import { rechainLines, type LogLine } from "../core/log-sync.ts";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { appendLine } from "../platform/graph/timeline.ts";
/** check-runs over a working copy: the chain holds and every re-chained line names what it was. */
const spawnSyncCheck = (dir: string): boolean => spawnSync("node", [join(new URL("../checks/check-runs.ts", import.meta.url).pathname), dir], { encoding: "utf8" }).status === 0;

// The test is an entry point, so it runs the sync Effects here, as the command line does.
const link = (...a: Parameters<typeof sync.link>) => runPromise(sync.link(...a));
const pull = (...a: Parameters<typeof sync.pull>) => runPromise(sync.pull(...a));
const push = (...a: Parameters<typeof sync.push>) => runPromise(sync.push(...a));
const reset = (...a: Parameters<typeof sync.reset>) => runPromise(sync.reset(...a));
const status = (...a: Parameters<typeof sync.status>) => runSync(sync.status(...a));
const readState = (dir: string) => runSync(sync.readState(dir));
const syncablePaths = (dir: string) => runSync(sync.syncablePaths(dir));
const localChanges = (dir: string, s: SyncState) => runSync(sync.localChanges(dir, s));
const provenanceToSend = (dir: string, after?: string) => runSync(sync.provenanceToSend(dir, after));
import { accountFor, credentialsFile, keychainCli, SERVICE } from "../platform/sync-credentials.ts";
import { glob as routeGlob, routes, type RecordRoute } from "../records/routes/routes.ts";

// The store writes every accepted change through its own router, so it refuses a path no record route takes
// writes for. It reads the route table itself, as the real host does, rather than asking the client's filter.
const takesWrites = routes().filter((r): r is RecordRoute => r.kind === "record" && r.actions.includes("write")).flatMap((r) => (r.files ?? []).map(routeGlob));
const routed = (path: string): boolean => takesWrites.some((re) => re.test(path));

const repo = new URL("../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: unknown, detail?: unknown) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `  ${typeof detail === "string" ? detail : JSON.stringify(detail)}`}`);
  if (!ok) failed++;
};
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Everything this test writes lives under one temporary folder, the credentials file included, so it never
// touches the person's keychain or config.
const root = mkdtempSync(join(tmpdir(), "sync-test-"));
process.env.NAIVE_CONFIG_HOME = join(root, "config");
process.env.NAIVE_CREDENTIALS = "file";
delete process.env.NAIVE_RUNTIME;

// ---------------------------------------------------------------------------------------------------------------
// The stand-in business store.
// ---------------------------------------------------------------------------------------------------------------

type Row = { path: string; version: string; content: Json | null; sha256: string | null; by: string; at: string; seq: number };
type Device = { business: string | null; polls: number };

const text = (c: Json, path = ".json"): string => (!path.endsWith(".json") && typeof c === "string" ? c : JSON.stringify(c, null, 2) + "\n");
/** The anchor of a row, as the host proposes it: the sha256 of its position, path and version. */
const anchorOf = (r: Row): string => createHash("sha256").update(`${r.seq}\n${r.path}\n${r.version}`).digest("hex");

class Store {
  rows = new Map<string, Row>();
  files = new Map<string, Buffer>();
  tokens = new Map<string, string>();
  devices = new Map<string, Device>();
  pushes: PushBody[] = [];
  /** The store's head at each push it refused, so a test can prove a refused push wrote nothing. */
  refusedAt: number[] = [];
  seq = 0;
  interval = 1;
  issued = 0;
  /** Every row the store wrote, by position, so the anchor at a position is checkable after a restore. */
  log = new Map<number, Row>();
  /** The hosted run log, each pushed line re-chained onto it with the working copy it came from. */
  runLog: LogLine[] = [];

  seed(path: string, content: Json, by = "founder"): Row {
    this.seq += 1;
    const row: Row = { path, version: `v${this.seq}`, content, sha256: blobHash(text(content, path)), by, at: new Date().toISOString(), seq: this.seq };
    this.rows.set(path, row);
    this.log.set(this.seq, row);
    return row;
  }
  /** The anchor at a position now, or null when the store holds no row there. */
  anchorAt(seq: number): string | null { const r = this.log.get(seq); return r ? anchorOf(r) : null; }
  /** A restore from a backup taken at `to`: every row past it is gone, and each record is as it stood then. */
  restore(to: number) {
    for (const k of [...this.log.keys()]) if (k > to) this.log.delete(k);
    this.seq = to;
    this.rows.clear();
    for (const r of [...this.log.values()].sort((a, b) => a.seq - b.seq)) this.rows.set(r.path, r);
  }
}

/** The store's HTTP face: the sync contract, and nothing else. */
function serve(store: Store): Promise<{ origin: string; close: () => Promise<void> }> {
  const body = (req: IncomingMessage): Promise<Buffer> => new Promise((ok) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => ok(Buffer.concat(chunks)));
  });
  const send = (res: ServerResponse, status: number, value: unknown) => {
    const out = Buffer.from(JSON.stringify(value));
    res.writeHead(status, { "content-type": "application/json", "content-length": String(out.length) });
    res.end(out);
  };
  const business = (req: IncomingMessage): string | null => {
    const auth = req.headers.authorization ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    return store.tokens.get(token) ?? null;
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    const path = url.pathname;
    try {
      if (path === "/api/naive/device/code" && req.method === "POST") {
        const asked: unknown = JSON.parse((await body(req)).toString("utf8") || "{}");
        const named = asked && typeof asked === "object" && "business" in asked ? (asked as { business?: string | null }).business ?? null : null;
        const device_code = `dc-${store.devices.size + 1}`;
        store.devices.set(device_code, { business: named, polls: 0 });
        return send(res, 200, {
          device_code, user_code: "WXYZ-1234", verification_uri: `${url.origin}/device`,
          verification_uri_complete: `${url.origin}/device?code=WXYZ-1234`, expires_in: 900, interval: store.interval,
        });
      }
      if (path === "/api/naive/device/token" && req.method === "POST") {
        const asked: unknown = JSON.parse((await body(req)).toString("utf8") || "{}");
        const code = asked && typeof asked === "object" ? (asked as { device_code?: string }).device_code ?? "" : "";
        const device = store.devices.get(code);
        if (!device) return send(res, 400, { error: "expired_token" });
        device.polls += 1;
        // The person is still at their browser on the first poll, and the host asks for more space on the second.
        if (device.polls === 1) return send(res, 400, { error: "authorization_pending" });
        if (device.polls === 2) return send(res, 400, { error: "slow_down" });
        store.issued += 1;
        const token = `tok-${store.issued}`;
        const id = device.business ?? "lumen";
        store.tokens.set(token, id);
        return send(res, 200, { access_token: token, token_type: "Bearer", business: id, expires_in: 3600 });
      }

      const who = business(req);
      if (!who) return send(res, 401, { error: "unauthorized" });

      if (path === "/api/naive/sync/changes" && req.method === "GET") {
        const since = Number(url.searchParams.get("since") ?? 0);
        const records = [...store.rows.values()].filter((r) => r.seq > since).sort((a, b) => a.seq - b.seq)
          .map((r) => ({ path: r.path, version: r.version, sha256: r.sha256, content: r.content, by: r.by, at: r.at }));
        const asked = (url.searchParams.get("anchors") ?? "").split(",").filter(Boolean);
        const anchors = Object.fromEntries(asked.map((a) => [a, store.anchorAt(Number(a))]));
        return send(res, 200, { business: who, point: String(store.seq), records, anchor: store.anchorAt(store.seq), anchors,
          ...(store.runLog.length ? { logs: { ".naive/workflow-runs.jsonl": store.runLog } } : {}) });
      }
      if (path === "/api/naive/sync/push" && req.method === "POST") {
        const asked = JSON.parse((await body(req)).toString("utf8")) as PushBody;
        store.pushes.push(asked);
        const unrouted = asked.changes.filter((c) => !routed(c.path));
        if (unrouted.length) return send(res, 422, { error: `no record route takes writes for ${unrouted.map((c) => c.path).join(", ")}` });
        // The position the push stands on: a row the copy saw that the store no longer holds refuses it whole.
        const p = asked.position;
        const diverged = [p?.point && p.anchor ? { seq: p.point, expected: p.anchor } : null, p?.pushed ? { seq: p.pushed.seq, expected: p.pushed.anchor } : null]
          .filter((x): x is { seq: string; expected: string } => x !== null)
          .map((x) => ({ ...x, found: store.anchorAt(Number(x.seq)) })).filter((x) => x.found !== x.expected);
        if (diverged.length) { store.refusedAt.push(store.seq); return send(res, 409, { error: "diverged", diverged }); }
        const stale = asked.changes.flatMap((c) => {
          const cur = store.rows.get(c.path);
          return (cur?.version ?? null) === (c.base ?? null) ? [] : [{ path: c.path, current: cur?.version ?? "none" }];
        });
        // All or none: one stale base and nothing is written.
        if (stale.length) { store.refusedAt.push(store.seq); return send(res, 409, { error: "stale", stale }); }
        const before = String(store.seq);
        const accepted = asked.changes.map((c) => {
          store.seq += 1;
          const row: Row = {
            path: c.path, version: `v${store.seq}`, content: c.content,
            sha256: c.content === null ? null : blobHash(text(c.content, c.path)),
            by: asked.working_copy, at: new Date().toISOString(), seq: store.seq,
          };
          store.rows.set(c.path, row);
          store.log.set(store.seq, row);
          return { path: c.path, version: row.version };
        });
        for (const lines of Object.values(asked.logs ?? {})) {
          const tip = typeof store.runLog.at(-1)?.hash === "string" ? store.runLog.at(-1)?.hash as string : "genesis";
          const r = rechainLines(tip, lines, asked.working_copy);
          if (r.ok === false) return send(res, 422, { error: r.error });
          store.runLog.push(...r.lines);
        }
        return send(res, 200, { point: before, accepted, pushed: { seq: String(store.seq), anchor: store.anchorAt(store.seq) } });
      }
      if (path === "/api/naive/sync/files/missing" && req.method === "POST") {
        const asked = JSON.parse((await body(req)).toString("utf8")) as { hashes?: string[] };
        return send(res, 200, { missing: (asked.hashes ?? []).filter((h) => !store.files.has(h)) });
      }
      const file = /^\/api\/naive\/sync\/files\/([0-9a-f]{64})$/.exec(path);
      if (file && req.method === "PUT") {
        const bytes = await body(req);
        const sha = file[1] as string;
        if (blobHash(bytes) !== sha) return send(res, 400, { error: "the bytes do not hash to that name" });
        store.files.set(sha, bytes);
        return send(res, 200, { stored: sha });
      }
      if (file && req.method === "GET") {
        const bytes = store.files.get(file[1] as string);
        if (!bytes) return send(res, 404, { error: "no such file" });
        res.writeHead(200, { "content-type": "application/octet-stream", "content-length": String(bytes.length) });
        return res.end(bytes);
      }
      return send(res, 404, { error: "no such route" });
    } catch (e) {
      return send(res, 500, { error: e instanceof Error ? e.message : String(e) });
    }
  });

  return new Promise((ok) => server.listen(0, "127.0.0.1", () => {
    const { port } = server.address() as AddressInfo;
    ok({ origin: `http://127.0.0.1:${port}`, close: () => new Promise<void>((done) => server.close(() => done())) });
  }));
}

// ---------------------------------------------------------------------------------------------------------------
// Two working copies of one business.
// ---------------------------------------------------------------------------------------------------------------

const VENTURE: Json = { id: "lumen", name: "Lumen", type: "software-startup", phase: "discovery" };
const PEOPLE: Json = { venture: "lumen", mode: "solo", people: [{ id: "founder", name: "Founder", role: "founder" }] };
const CONSTRAINTS = "foundation/constraints.json";

function workingCopy(name: string): string {
  const dir = join(root, name);
  mkdirSync(join(dir, "people"), { recursive: true });
  mkdirSync(join(dir, "foundation"), { recursive: true });
  writeFileSync(join(dir, "venture.json"), text(VENTURE));
  writeFileSync(join(dir, "people/people.json"), text(PEOPLE));
  return dir;
}

const read = (dir: string, path: string): Json => JSON.parse(readFileSync(join(dir, path), "utf8")) as Json;
const write = (dir: string, path: string, content: Json) => writeFileSync(join(dir, path), text(content));
const constraint = (c: Json, id: string): { [k: string]: Json } | undefined => {
  const list = (c as { must_not?: { id: string }[] }).must_not ?? [];
  return list.find((x) => x.id === id) as { [k: string]: Json } | undefined;
};
const openConflicts = (dir: string): string[] => status(dir).conflicts ?? [];

const store = new Store();
const { origin, close } = await serve(store);

try {
  // The business starts with one record, written by the founder in the browser.
  store.seed(CONSTRAINTS, { venture: "lumen", must_not: [{ id: "no-ads", statement: "never sell ads", source: "founder" }], updated: "2026-11-01" });

  // --- link: the device flow -------------------------------------------------------------------------------------
  const laptop = workingCopy("laptop");
  const desk = workingCopy("desk");
  const lines: string[] = [];
  const waits: number[] = [];
  const linked = await link(laptop, "lumen", {
    host: origin, log: (l) => lines.push(l), sleep: async (ms) => { waits.push(ms); },
  });
  expect("link prints the user code and the page to open", lines.some((l) => l.includes("WXYZ-1234") && l.includes("/device")), lines);
  expect("link polls at the host's interval and slows down when asked", eq(waits, [1000, 1000, 6000]), waits);
  expect("link names the business and a working copy of its own", linked.business === "lumen" && /^wc-[0-9a-f]{12}$/.test(linked.working_copy), linked);
  expect("the token is kept outside the business folder", !credentialsFile().startsWith(laptop) && existsSync(credentialsFile()));
  expect("the credentials file is readable only by its owner", (statSync(credentialsFile()).mode & 0o777) === 0o600, (statSync(credentialsFile()).mode & 0o777).toString(8));
  expect("no token is written into the working copy", !syncablePaths(laptop).some((p) => readFileSync(join(laptop, p), "utf8").includes("tok-")));
  expect("the sync state names the host, the business and no point yet", eq({ ...readState(laptop), working_copy: "", bases: {} }, { host: origin, business: "lumen", working_copy: "", point: null, bases: {}, provenance_pushed: undefined }), readState(laptop));

  await link(desk, "lumen", { host: origin, log: () => {}, sleep: async () => {} });
  expect("each working copy gets its own id", readState(laptop)?.working_copy !== readState(desk)?.working_copy);

  // --- pull: the store's records land ---------------------------------------------------------------------------
  const first = await pull(laptop, {});
  expect("the first pull writes the store's record", first.written.some((w) => w.path === CONSTRAINTS && w.how === "store"), first.written);
  expect("the record on disk is the store's", eq(read(laptop, CONSTRAINTS), store.rows.get(CONSTRAINTS)?.content), read(laptop, CONSTRAINTS));
  expect("the sync point moved to the store's point", readState(laptop)?.point === String(store.seq), readState(laptop)?.point);
  const base = readState(laptop)?.bases[CONSTRAINTS];
  expect("the base version and the base bytes are kept", base?.version === "v1" && Boolean(base && readBlob(laptop, base.sha256)), base);
  await pull(desk, {});
  expect("the second working copy pulled the same record", eq(read(desk, CONSTRAINTS), read(laptop, CONSTRAINTS)));

  // --- offline: both copies edit, one field the same way and one differently -------------------------------------
  const onLaptop = read(laptop, CONSTRAINTS) as { [k: string]: Json };
  write(laptop, CONSTRAINTS, {
    ...onLaptop,
    must_not: [{ id: "no-ads", statement: "never sell advertising", source: "founder" }, { id: "no-tracking", statement: "never track a reader" }],
  });
  const onDesk = read(desk, CONSTRAINTS) as { [k: string]: Json };
  write(desk, CONSTRAINTS, {
    ...onDesk,
    must_not: [{ id: "no-ads", statement: "no advertising, ever", source: "founder" }],
    updated: "2026-11-25",
  });

  // What must never travel: a secret, a private record, a sensitive record, a log, a derived file, and the
  // records a working copy keeps for itself even though the data model calls them records.
  mkdirSync(join(laptop, "_private"), { recursive: true });
  writeFileSync(join(laptop, "_private/founder.json"), text({ private: true, id: "founder", name: "Founder" }));
  writeFileSync(join(laptop, ".env"), "NAIVE_TOKEN=not-a-real-token\n");
  mkdirSync(join(laptop, ".naive"), { recursive: true });
  writeFileSync(join(laptop, ".naive/triggers.json"), text({ triggers: [] }));
  mkdirSync(join(laptop, "money/_streams/bank"), { recursive: true });
  writeFileSync(join(laptop, "money/_streams/bank/stream.json"), text({ id: "bank", sensitive: true, summary: "the business bank feed" }));
  expect("a .env file is never syncable", !syncable(".env") && !syncable("foundation/.env.local"));
  expect("a log and a derived file are never syncable", !syncable("provenance.jsonl") && !syncable(".naive/sync.json") && !syncable(".naive/decision-index.json"));
  expect("a record the working copy keeps for itself is never syncable, whatever the data model calls it",
    !syncable(".naive/triggers.json") && !syncable(".naive/beta.json") && !syncable("_eval/abc/eval-set.json") && !syncable(".release/records.json"));
  const stream = "money/_streams/bank/stream.json";
  expect("a private folder is never syncable, and a sensitive record is a record the data model owns and still never travels",
    !syncable("_private/founder.json") && pathKind(stream) === "record" && !syncable(stream, read(laptop, stream)), pathKind(stream));
  expect("a file the data model does not name is never syncable", !syncable("package.json") && !syncable("notes/scratch.json"));
  expect("a record is syncable", syncable(CONSTRAINTS) && syncable("people/people.json") && syncable("money/transactions.json"));
  // The host writes each change through its own router, so a path no record route takes writes for would be
  // refused whole. The client reads the same route table and never sends one.
  expect("a record the route table does not take writes for is never syncable",
    !syncable("venture.json") && !syncable("foundation/decisions/sync-conflict-abc.decision.json") && syncable("decisions/d.decision.json"));

  // --- push: the first copy is accepted -------------------------------------------------------------------------
  const pointBefore = String(store.seq);
  const sent = await push(laptop, {});
  expect("the push was accepted with no retry", sent.retries === 0 && sent.pushed.some((p) => p.path === CONSTRAINTS), sent);
  expect("the host now holds the laptop's statement", constraint(store.rows.get(CONSTRAINTS)?.content as Json, "no-ads")?.statement === "never sell advertising");
  expect("the point the host answered is where the pull will start", sent.point === pointBefore, { got: sent.point, pointBefore });
  const headAfterLaptop = store.seq;
  expect("the base version of each accepted record moved", readState(laptop)?.bases[CONSTRAINTS]?.version === store.rows.get(CONSTRAINTS)?.version);
  const body = store.pushes.at(-1) as PushBody;
  expect("the push carried the base version of the record it changed", body.changes.find((c) => c.path === CONSTRAINTS)?.base === "v1", body.changes);
  expect("a record the store has never seen is pushed with no base", body.changes.find((c) => c.path === "people/people.json")?.base === null, body.changes);
  expect("the push sent no secret, no private or sensitive record, no log and nothing the working copy keeps for itself",
    !body.changes.some((c) => /\.env|_private|_streams|provenance\.jsonl|\.naive\/|_eval\//.test(c.path)) && !JSON.stringify(body).includes("not-a-real-token"), body.changes.map((c) => c.path));
  expect("the push carried the working copy's provenance, oldest first", body.provenance.length > 0
    && body.provenance.every((l, i) => i === 0 || Date.parse(l.at) >= Date.parse(body.provenance[i - 1]?.at ?? l.at))
    && body.provenance.every((l) => syncable(l.entity)), body.provenance.map((l) => l.entity));
  expect("a second push with nothing changed sends nothing, and asks the host nothing", (await push(laptop, {})).pushed.length === 0 && store.pushes.length === 1, store.pushes.length);

  // --- 409: the second copy is refused whole, pulls, merges and retries ------------------------------------------
  const retried = await push(desk, {});
  expect("the refused push pulled, merged and was accepted on the retry", retried.retries === 1 && retried.pushed.length > 0, retried);
  const refused = store.pushes.find((p) => p.working_copy === readState(desk)?.working_copy);
  expect("the refused push named the stale base", refused?.changes.find((c) => c.path === CONSTRAINTS)?.base === "v1", refused?.changes);
  expect("the refusal was whole: the store's head did not move for it",
    store.refusedAt.length === 1 && store.refusedAt[0] === headAfterLaptop, { refusedAt: store.refusedAt, headAfterLaptop });

  // --- the conflict is one open decision, and the record keeps the store's value ---------------------------------
  const conflicts = openConflicts(desk);
  expect("the one same-field change is one open decision", conflicts.length === 1, conflicts);
  const decision = read(desk, conflicts[0] as string) as { status?: string; note?: string; options?: Json; sync_conflict?: { file?: string; path?: string[]; local?: Json; store?: Json; base?: Json; working_copy?: string } };
  expect("the decision is open and names the field", decision.status === "open" && decision.sync_conflict?.file === CONSTRAINTS
    && eq(decision.sync_conflict?.path, ["must_not", "[id=no-ads]", "statement"]), decision.sync_conflict);
  expect("the decision holds both values and the base", decision.sync_conflict?.local === "no advertising, ever"
    && decision.sync_conflict?.store === "never sell advertising" && decision.sync_conflict?.base === "never sell ads", decision.sync_conflict);
  expect("the decision names the working copy the local value came from", decision.sync_conflict?.working_copy === readState(desk)?.working_copy, decision.sync_conflict?.working_copy);
  const merged = read(desk, CONSTRAINTS);
  expect("the record keeps the store's value for the conflicted field", constraint(merged, "no-ads")?.statement === "never sell advertising", merged);
  expect("the field only one side changed merged without asking", (merged as { updated?: string }).updated === "2026-11-25" && Boolean(constraint(merged, "no-tracking")), merged);
  expect("the merged record is what the store now holds", eq(store.rows.get(CONSTRAINTS)?.content, merged), store.rows.get(CONSTRAINTS)?.content);

  // The laptop pulls the merge down: its own copy is unchanged since its base, so this is a fast-forward.
  const back = await pull(laptop, {});
  expect("the other copy fast-forwards with no new conflict", back.conflicts.length === 0 && eq(read(laptop, CONSTRAINTS), merged), back);
  // A conflict decision sits in the venture's top-level decisions/, which a route takes, so it travels like any
  // other decision and a person can resolve it at either copy (EE-175).
  expect("the conflict decision travelled as a record", openConflicts(laptop).length === 1 && eq(openConflicts(laptop), openConflicts(desk)), { laptop: openConflicts(laptop), desk: openConflicts(desk) });

  // --- a file travels by hash, both ways ------------------------------------------------------------------------
  const bytes = Buffer.from("the founder's note on advertising\n");
  const sha = writeBlob(desk, bytes);
  const withFile = read(desk, CONSTRAINTS) as { [k: string]: Json };
  write(desk, CONSTRAINTS, { ...withFile, must_not: [...(withFile.must_not as Json[]), { id: "no-dark-patterns", statement: "never use a dark pattern", source: sha }] });
  const withFiles = await push(desk, {});
  expect("the push sent the file the record names, by hash", eq(withFiles.files, [sha]) && store.files.get(sha)?.equals(bytes), withFiles.files);
  expect("the laptop does not have that file yet", !hasBlob(laptop, sha));
  const down = await pull(laptop, {});
  expect("the pull copied the missing file down by hash", eq(down.files, [sha]) && readBlob(laptop, sha)?.equals(bytes), down.files);
  const again = await push(desk, {});
  expect("a file the host already has is not sent again", again.files.length === 0, again);
  // A host may answer a push with the store head as it was before the push, so a write that landed beside this
  // one is not skipped. The next pull then replays this copy's own records, where all three copies agree.
  const replay = await pull(desk, {});
  expect("a pull after a push replays this copy's own records and writes nothing",
    replay.written.length === 0 && replay.conflicts.length === 0 && replay.unchanged.includes(CONSTRAINTS), replay);

  // --- a pull after a pull writes nothing -----------------------------------------------------------------------
  const stateBefore = readFileSync(join(laptop, ".naive/sync.json"), "utf8");
  const recordBefore = readFileSync(join(laptop, CONSTRAINTS), "utf8");
  const linesBefore = entries(laptop).length;
  const rerun = await pull(laptop, {});
  expect("the rerun found nothing to write", rerun.written.length === 0 && rerun.conflicts.length === 0 && rerun.files.length === 0, rerun);
  expect("the rerun left the record, the state and the provenance log alone",
    readFileSync(join(laptop, CONSTRAINTS), "utf8") === recordBefore
    && readFileSync(join(laptop, ".naive/sync.json"), "utf8") === stateBefore
    && entries(laptop).length === linesBefore, { lines: entries(laptop).length, linesBefore });

  // --- status, the CLI, and the refusals ------------------------------------------------------------------------
  const s = status(laptop);
  expect("status says where this copy stands, with no network", s.linked && s.business === "lumen" && s.signed_in === true
    && s.point === String(store.seq) && (s.changed ?? []).length === 0, s);
  expect("status on a copy that was never linked says so", status(workingCopy("fresh")).linked === false);

  // The CLI runs in another process and talks to the server in this one, so it is never waited for with
  // spawnSync: that would block this process's event loop and the server could not answer.
  const runAs = (env: NodeJS.ProcessEnv, script: string, ...a: string[]): Promise<{ status: number; stdout: string; stderr: string }> => new Promise((ok) => {
    const child = spawn(process.execPath, [join(repo, script), ...a], { env, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "", stderr = "";
    child.stdout.on("data", (c: Buffer) => { stdout += c.toString("utf8"); });
    child.stderr.on("data", (c: Buffer) => { stderr += c.toString("utf8"); });
    child.on("close", (code) => ok({ status: code ?? 1, stdout, stderr }));
  });
  const run = (script: string, ...a: string[]) => runAs(process.env, script, ...a);
  const cli = (dir: string, ...a: string[]) => run("packages/naive/src/interfaces/cli/naive.ts", "sync", ...a, "--venture", dir);
  const ran = await cli(laptop, "status");
  expect("naive sync status runs the engine behind the CLI", ran.status === 0 && ran.stdout.includes("lumen") && ran.stdout.includes(origin), (ran.stdout + ran.stderr).trim());
  const badCommand = await cli(laptop, "fetch");
  expect("naive sync with no such command says what there is", badCommand.status === 2 && /link <business>/.test(badCommand.stderr), badCommand.stderr.trim());
  const json = await cli(laptop, "pull", "--json");
  expect("naive sync pull --json answers one JSON object", json.status === 0 && Array.isArray(JSON.parse(json.stdout).written), (json.stdout + json.stderr).slice(0, 300));

  // naive sync reset is a person's: an agent the environment names is refused by the kind, and a person's reset clears the point.
  const west = workingCopy("west");
  await link(west, "lumen", { host: origin, log: () => {}, sleep: async () => {} });
  await pull(west, {});
  const westPoint = readState(west)?.point ?? null;
  const asAgent = await runAs({ ...process.env, MENTURA_ACTOR_ID: "strategy-agent" }, "packages/naive/src/interfaces/cli/naive.ts", "sync", "reset", "--by", "Torian", "--venture", west);
  expect("naive sync reset by an acting agent is refused and the point stays", asAgent.status === 1 && /only a person moves the sync point back/.test(asAgent.stderr)
    && westPoint !== null && readState(west)?.point === westPoint, { status: asAgent.status, stderr: asAgent.stderr.trim(), point: readState(west)?.point });
  const unnamed = await cli(west, "reset");
  expect("naive sync reset with no person named is refused", unnamed.status === 1 && /--by/.test(unnamed.stderr) && readState(west)?.point === westPoint, unnamed.stderr.trim());
  const byPerson = await cli(west, "reset", "--by", "Torian");
  expect("naive sync reset --by a person clears the point and says to pull", byPerson.status === 0 && /naive sync pull/.test(byPerson.stdout) && readState(west)?.point === null, (byPerson.stdout + byPerson.stderr).trim());

  // Every write a sync made is an ordinary line in the working copy's log, so the log still holds.
  const chain = await run("packages/naive/src/platform/check-provenance.ts", laptop);
  expect("the provenance log a sync wrote passes check-provenance", chain.status === 0 && /chain/.test(chain.stdout + chain.stderr), (chain.stdout + chain.stderr).trim().split("\n").slice(-3).join(" | "));

  // A token the host does not know is said plainly, and nothing is written.
  let refusedToken = "";
  try { await pull(laptop, { token: "tok-not-issued" }); } catch (e) { refusedToken = e instanceof Error ? e.message : String(e); }
  expect("an unknown token is refused with a line that says what to do", /refused this token/.test(refusedToken) && /naive sync link/.test(refusedToken), refusedToken);

  process.env.NAIVE_RUNTIME = "hosted";
  const hosted: string[] = [];
  for (const run of [() => pull(laptop, {}), () => push(laptop, {}), () => link(laptop, "lumen", { host: origin }), async () => status(laptop)]) {
    try { await run(); hosted.push("not refused"); } catch (e) { hosted.push(e instanceof HostedRefusal ? "refused" : `other: ${e instanceof Error ? e.message : String(e)}`); }
  }
  delete process.env.NAIVE_RUNTIME;
  expect("every sync command is refused in hosted mode", hosted.every((h) => h === "refused"), hosted);

  // A host that never approves, driven through the injectable HTTP client with no server and a clock of our own:
  // the client stops at the host's own expiry instead of polling for ever.
  let polls = 0, clock = 0;
  const stalling: Http = async (req) => req.url.endsWith("/device/code")
    ? { status: 200, body: Buffer.from(JSON.stringify({ device_code: "dc", user_code: "AAAA-BBBB", verification_uri: "https://example.test/device", expires_in: 10, interval: 1 })) }
    : (polls += 1, { status: 400, body: Buffer.from(JSON.stringify({ error: "slow_down" })) });
  let expired = "";
  try {
    await link(workingCopy("stalled"), "lumen", { host: "https://example.test", http: stalling, log: () => {}, sleep: async (ms) => { clock += ms; }, now: () => clock });
  } catch (e) { expired = e instanceof Error ? e.message : String(e); }
  expect("a sign-in that is never approved ends at the host's expiry and says to run link again",
    /expired before it was approved/.test(expired) && /naive sync link/.test(expired) && polls > 1, { expired, polls });

  // --- a push never moves the point past a write this copy has not pulled ---------------------------------------
  // The shortest bug path TLC found in the sync model (docs/design/OFFLINE_SYNC_2026-11-25.md, Runtime view,
  // scenario 4): one copy pushes record x; another copy, which never pulled since, pushes record y. Its push is
  // accepted, because y's base still matches, and the host answers the head read before the push. If the client
  // took that as its sync point, its next pull would ask for changes after x's write and never see x.
  const north = workingCopy("north"), south = workingCopy("south");
  await link(north, "lumen", { host: origin, log: () => {}, sleep: async () => {} });
  await link(south, "lumen", { host: origin, log: () => {}, sleep: async () => {} });
  await pull(north, {});
  await pull(south, {});
  write(north, CONSTRAINTS, { ...(read(north, CONSTRAINTS) as { [k: string]: Json }), updated: "2026-12-06" });
  await push(north, {});
  const people = "people/people.json";
  write(south, people, { ...(read(south, people) as { [k: string]: Json }), updated: "2026-12-06" });
  const southBefore = readState(south)?.point ?? null;
  const southPush = await push(south, {});
  expect("the second copy's push of another record is accepted", southPush.pushed.some((p) => p.path === people), southPush);
  expect("an accepted push whose host answers a head above the copy's point keeps the point and saves the new base",
    southBefore !== null && Number(store.pushes.length) > 0 && readState(south)?.point === southBefore && southPush.point === southBefore
    && readState(south)?.bases[people]?.version === southPush.pushed.find((p) => p.path === people)?.version, { southBefore, after: readState(south)?.point, southPush });
  await pull(south, {});
  expect("after its own push, a copy still receives the record another copy pushed before it",
    (read(south, CONSTRAINTS) as { updated?: string }).updated === "2026-12-06", read(south, CONSTRAINTS));

  // --- a store that went back -----------------------------------------------------------------------------------
  // A host restored from a backup answers a point below the copy's. The pull stops before it writes anything, names
  // the step that recovers, and the point stays; a person's reset clears it, and the next pull reads the store whole.
  const east = workingCopy("east");
  await link(east, "lumen", { host: origin, log: () => {}, sleep: async () => {} });
  await pull(east, {});
  const eastPoint = readState(east)?.point ?? null;
  const headSeq = store.seq;
  store.seq = headSeq - 3;
  store.seed(CONSTRAINTS, { ...(read(east, CONSTRAINTS) as { [k: string]: Json }), updated: "2026-12-07" }).version = "restored-1";
  const eastLines = entries(east).length;
  let wentBack = "";
  try { await pull(east, {}); } catch (e) { wentBack = e instanceof Error ? e.message : String(e); }
  expect("a pull from a store whose point went back writes nothing, keeps the point and names the step that recovers",
    /below this working copy's/.test(wentBack) && /naive sync reset --by/.test(wentBack) && entries(east).length === eastLines
    && readState(east)?.point === eastPoint && (read(east, CONSTRAINTS) as { updated?: string }).updated !== "2026-12-07", { wentBack, point: readState(east)?.point, eastPoint });
  let relinked = "";
  await link(east, "lumen", { host: origin, log: () => {}, sleep: async () => {} }).catch((e: unknown) => { relinked = String(e); });
  expect("signing in again keeps the copy's state as it was", relinked === "" && readState(east)?.point === eastPoint, { relinked, point: readState(east)?.point });
  let noName = "";
  try { await reset(east, " "); } catch (e) { noName = e instanceof Error ? e.message : String(e); }
  expect("a reset names the person who makes it", /--by/.test(noName) && readState(east)?.point === eastPoint, noName);
  const cleared = await reset(east, "Torian");
  const basesKept = Object.keys(readState(east)?.bases ?? {}).length > 0;
  expect("a person's reset clears the point and keeps every base", cleared.was === eastPoint && readState(east)?.point === null && basesKept, { cleared, s: readState(east) });
  const recovered = await pull(east, {});
  expect("after the reset the next pull reads the store from the start and lands its records",
    recovered.point === String(store.seq) && readState(east)?.point === String(store.seq)
    && (read(east, CONSTRAINTS) as { updated?: string }).updated === "2026-12-07", { recovered: recovered.point, point: readState(east)?.point });
  // The store went back and took a write at a position the laptop already saw, so the laptop's position no longer
  // holds either: its pull stops, and a person's reset brings it current, so the checks below start from a current copy.
  let laptopMoved = "";
  try { await pull(laptop, {}); } catch (e) { laptopMoved = e instanceof Error ? e.message : String(e); }
  expect("a copy whose point the restored store wrote over again is stopped too, and names the reset", /no longer holds/.test(laptopMoved) && /naive sync reset --by/.test(laptopMoved), laptopMoved);
  await reset(laptop, "Torian");
  await pull(laptop, {});

  // --- the pieces the flow above does not reach -----------------------------------------------------------------
  const darwin = keychainCli("darwin"), linux = keychainCli("linux");
  expect("macOS uses security and Linux secret-tool, under Naive's own service name",
    darwin?.cli === "security" && linux?.cli === "secret-tool" && darwin?.read("a").includes(SERVICE) && linux?.read("a").includes(SERVICE), { darwin: darwin?.cli, linux: linux?.cli });
  expect("the Linux recipe sends the token on standard input, never in the process list",
    linux?.write("a", "s3cret").input === "s3cret" && !JSON.stringify(linux?.write("a", "s3cret").args).includes("s3cret"), linux?.write("a", "s3cret"));
  expect("a platform with no keychain Naive knows falls back to the file", keychainCli("sunos") === null);
  expect("a token is filed under the business and the host", accountFor("https://example.test", "lumen") === "lumen@https://example.test");

  // A host that offers a path a working copy would never send is ignored, not written.
  store.seed("../escape.json", { bad: true });
  store.seed(".naive/decision-index.json", { bad: true });
  const guarded = await pull(laptop, {});
  expect("a pull writes nothing the push would refuse to send", guarded.skipped.length === 2 && guarded.written.length === 0
    && !existsSync(join(root, "escape.json")) && !existsSync(join(laptop, ".naive/decision-index.json")), guarded);

  // A provenance cursor that the log no longer holds offers every line again, rather than skipping them.
  const copy = readState(laptop) as SyncState;
  expect("a provenance cursor the log does not hold offers every line again",
    provenanceToSend(laptop, "a-hash-that-is-not-in-the-log").length === provenanceToSend(laptop).length
    && provenanceToSend(laptop, entries(laptop).at(-1)?.hash).length === 0, copy.provenance_pushed);

  // A base whose bytes are gone from the blob store is treated as no base, so the merge asks instead of guessing.
  rmSync(join(laptop, ".naive/blobs"), { recursive: true, force: true });
  write(laptop, CONSTRAINTS, { ...(read(laptop, CONSTRAINTS) as { [k: string]: Json }), updated: "2026-11-26" });
  expect("a record whose bytes differ from its base is what a push would send", localChanges(laptop, readState(laptop) as SyncState).some((c) => c.path === CONSTRAINTS));
  // --- a store restored past the copy's head: a counter cannot see it, a position can -----------------------------
  // SyncPosition.tla's bug path on a counter: west pushes and pulls; the store is restored to before west's row; another
  // copy pushes, so the store's point is back where west's was, with another row there. A bare counter says nothing
  // moved and west's next pull would skip the other copy's write for good. The anchor at west's point says otherwise.
  const westy = workingCopy("westy"), easty = workingCopy("easty");
  for (const c of [westy, easty]) { await link(c, "lumen", { host: origin, log: () => {}, sleep: async () => {} }); await pull(c, {}); }
  const beforeWest = store.seq;
  write(westy, people, { ...(read(westy, people) as { [k: string]: Json }), updated: "2026-12-08" });
  await push(westy, {});
  await pull(westy, {});
  const westyPoint = readState(westy)?.point;
  expect("a pull keeps the anchor of the row at its point", westyPoint === String(store.seq) && readState(westy)?.anchor === store.anchorAt(store.seq), readState(westy));
  store.restore(beforeWest);
  write(easty, CONSTRAINTS, { ...(read(easty, CONSTRAINTS) as { [k: string]: Json }), updated: "2026-12-09" });
  await push(easty, {});
  expect("the restored store's point is back at west's, with another row there", String(store.seq) === westyPoint && store.anchorAt(store.seq) !== readState(westy)?.anchor, { seq: store.seq, westyPoint });
  const westyLines = entries(westy).length;
  let restored = "";
  try { await pull(westy, {}); } catch (e) { restored = e instanceof Error ? e.message : String(e); }
  expect("a pull from a store that holds another row at the copy's point writes nothing, keeps the point and names the reset",
    /no longer holds/.test(restored) && /naive sync reset --by/.test(restored) && entries(westy).length === westyLines && readState(westy)?.point === westyPoint, restored);
  write(westy, people, { ...(read(westy, people) as { [k: string]: Json }), updated: "2026-12-10" });
  const refusedBefore = store.refusedAt.length;
  let pushRefused = "";
  try { await push(westy, {}); } catch (e) { pushRefused = e instanceof Error ? e.message : String(e); }
  expect("a push from that copy is refused whole by the host, and names the reset", /no longer holds/.test(pushRefused) && store.refusedAt.length === refusedBefore + 1, pushRefused);
  await reset(westy, "Torian");
  expect("a reset clears the point, its anchor and the pushed position", readState(westy)?.point === null && readState(westy)?.anchor === undefined && !readState(westy)?.pushed, readState(westy));
  await pull(westy, {});
  expect("after the reset the copy receives the write the counter would have skipped", (read(westy, CONSTRAINTS) as { updated?: string }).updated === "2026-12-09", read(westy, CONSTRAINTS));
  expect("its own edit to a record the restore wrote over is an open decision for a person, not lost",
    openConflicts(westy).some((c) => (read(westy, c) as { sync_conflict?: { file?: string; local?: unknown } }).sync_conflict?.local === "2026-12-10"), openConflicts(westy));

  // --- a record that is not JSON syncs as text ------------------------------------------------------------------
  const pager = "documents/one-pager.md";
  expect("a text record a route writes is syncable", syncable(pager) && !syncable("README.md"));
  mkdirSync(join(westy, "documents"), { recursive: true });
  writeFileSync(join(westy, pager), "# One pager\n\nWhat Lumen is.\n");
  await push(westy, {});
  expect("a text record is pushed as its text", store.rows.get(pager)?.content === "# One pager\n\nWhat Lumen is.\n", store.rows.get(pager));
  await pull(easty, {});
  expect("a text record is pulled as its own bytes", readFileSync(join(easty, pager), "utf8") === "# One pager\n\nWhat Lumen is.\n");
  writeFileSync(join(westy, pager), "# One pager\n\nWhat Lumen is, from the west.\n");
  writeFileSync(join(easty, pager), "# One pager\n\nWhat Lumen is, from the east.\n");
  await push(easty, {});
  const textMerge = await push(westy, {});
  const textConflict = (await pull(westy, {})).conflicts.concat(textMerge.retries ? [{ path: pager, field: "", decision: "" }] : []);
  expect("the same text changed on both sides keeps the store's text and files a whole-record conflict",
    readFileSync(join(westy, pager), "utf8").includes("from the east") && openConflicts(westy).some((c) => read(westy, c) && (read(westy, c) as { sync_conflict?: { file?: string } }).sync_conflict?.file === pager), { textConflict, open: openConflicts(westy) });

  // --- the gate on a merged record ------------------------------------------------------------------------------
  // A venture whose gate holds an agent's write of its constraints: a merge of both sides' changes is held as a
  // draft, and the file keeps the store's value until a person accepts the merged record.
  const gated = workingCopy("gated");
  writeFileSync(join(gated, "naive.config.json"), text({ gate: { fail_closed: ["foundation/constraints"] } }));
  await link(gated, "lumen", { host: origin, log: () => {}, sleep: async () => {} });
  await pull(gated, {});
  const gatedNow = read(gated, CONSTRAINTS) as { must_not: Json[] };
  write(gated, CONSTRAINTS, { ...gatedNow, must_not: [...gatedNow.must_not, { id: "no-spam", statement: "never send spam" }] });
  write(easty, CONSTRAINTS, { ...(read(easty, CONSTRAINTS) as { [k: string]: Json }), updated: "2026-12-11" });
  await pull(easty, {}).catch(() => undefined);
  await push(easty, {});
  const heldPull = await pull(gated, {});
  const draft = join(gated, "_drafts/foundation__constraints.json.draft");
  expect("a merged record the gate holds keeps the store's value in the file", (read(gated, CONSTRAINTS) as { updated?: string }).updated === "2026-12-11" && !JSON.stringify(read(gated, CONSTRAINTS)).includes("no-spam"), read(gated, CONSTRAINTS));
  expect("and waits as a draft holding both sides' changes", heldPull.held?.some((h) => h.path === CONSTRAINTS) && existsSync(draft)
    && /no-spam/.test(readFileSync(draft, "utf8")) && /"updated": "2026-12-11"/.test(readFileSync(draft, "utf8")), heldPull.held);

  // --- the run log syncs, once each, both ways ------------------------------------------------------------------
  const runLine = (wf: string) => runSync(appendLine(westy, "runs", { workflow: wf, outcome: "done", by: "strategy-agent", at: "2026-12-08T10:00:00Z" }, [], `test:${wf}`));
  runLine("strategy/intake");
  await push(westy, {});
  expect("a push sends this copy's own run lines, and the host re-chains them", store.runLog.length === 1 && (store.runLog[0]?.rechained_from as { working_copy?: string })?.working_copy === readState(westy)?.working_copy, store.runLog);
  const runsOf = (dir: string): LogLine[] => existsSync(join(dir, ".naive/workflow-runs.jsonl")) ? readFileSync(join(dir, ".naive/workflow-runs.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as LogLine) : [];
  const easyPull = await pull(easty, {});
  expect("a pull appends another copy's run line to this copy's log, keeping where it came from",
    runsOf(easty).length === 1 && runsOf(easty)[0]?.workflow === "strategy/intake" && Boolean(runsOf(easty)[0]?.rechained_from) && easyPull.logs?.[0]?.appended === 1, { runs: runsOf(easty), logs: easyPull.logs });
  await pull(easty, {});
  expect("a second pull appends nothing twice", runsOf(easty).length === 1, runsOf(easty).length);
  await pull(westy, {});
  expect("a copy never imports its own line back", runsOf(westy).length === 1, runsOf(westy).length);
  await push(westy, {});
  expect("a push sends a line once", store.runLog.length === 1, store.runLog.length);
  expect("the imported line passes the run log's checks", spawnSyncCheck(easty), "");

} finally {
  await close();
  if (!failed) rmSync(root, { recursive: true, force: true });
}

console.log(failed ? `\n${failed} failing (the working copies are at ${root})` : "\nall passing");
process.exit(failed ? 1 : 0);
