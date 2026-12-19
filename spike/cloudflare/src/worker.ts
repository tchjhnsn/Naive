// Spike: one Durable Object per box runs Naive's door (the router) and Strategy 1.1.1's program (EE-344, option B).
//
// The Worker front routes /box/<id>/<action> to the box's Durable Object by name. The object keeps the box's files in
// its own SQLite (table box_files) and the durable workflow engine's tables in the same database, through
// @effect/sql-sqlite-do. Naive still reads and writes a directory, so each request writes the box's files to the
// per-request /tmp of workerd's node:fs, runs, and writes changed files back. That copy is the shim the spike
// measures; the port replaces it with a VentureFs over SQLite.
import { DurableObject } from "cloudflare:workers";
import * as nodeFs from "node:fs";
import { Effect, Layer, ManagedRuntime } from "effect";
import * as ClusterWorkflowEngine from "effect/cluster/ClusterWorkflowEngine";
import * as SingleRunner from "effect/cluster/SingleRunner";
import * as Digest from "effect/crypto/Digest";
import type { WorkflowEngine } from "effect/workflow/WorkflowEngine";
import * as SqliteDo from "@effect/sql-sqlite-do/SqliteClient";
import answers from "../../../packages/naive/src/functions/strategy/programs/fixtures/p1-1-1.json";

/** The same saved answers, except the citation judge never says cited, so 1.1.1.1 uses its three tries and waits on a person. */
const stuck = { ...answers.answers, claimsCited: ["uncited"] };
import { program } from "../../../packages/naive/src/functions/strategy/programs/p1-1-1.ts";
import { programLayer, runProgram, type RunTrace } from "../../../packages/naive/src/engine/program/run.ts";
import { recordRun } from "../../../packages/naive/src/engine/due.ts";
import { fixtureModel, runLine, traceText } from "../../../scripts/run-program.ts";
import "../../../packages/naive/src/router/router.ts";

type Env = { readonly BOX: DurableObjectNamespace<Box> };
const BOX = "/tmp/box";

/** Every file under a directory, by path relative to it. */
const walk = (root: string, at = ""): string[] =>
  nodeFs.readdirSync(`${root}/${at}`, { withFileTypes: true }).flatMap((e) => {
    const rel = at ? `${at}/${e.name}` : e.name;
    return e.isDirectory() ? walk(root, rel) : [rel];
  });

const ms = (t: number) => Math.round((performance.now() - t) * 10) / 10;

export class Box extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS box_files (path TEXT PRIMARY KEY, body BLOB NOT NULL)");
    });
  }

  /** Copies the box's files from SQLite to /tmp/box. */
  private hydrate(): number {
    nodeFs.rmSync(BOX, { recursive: true, force: true });
    nodeFs.mkdirSync(BOX, { recursive: true });
    let n = 0;
    for (const row of this.ctx.storage.sql.exec<{ path: string; body: ArrayBuffer }>("SELECT path, body FROM box_files")) {
      nodeFs.mkdirSync(`${BOX}/${row.path.split("/").slice(0, -1).join("/")}`, { recursive: true });
      nodeFs.writeFileSync(`${BOX}/${row.path}`, new Uint8Array(row.body));
      n++;
    }
    return n;
  }

  /** Writes back every file under /tmp/box that is new or changed, and deletes rows for files that are gone. */
  private persist(): { written: number; deleted: number; bytes: number } {
    const sql = this.ctx.storage.sql;
    const old = new Map<string, Uint8Array>();
    for (const row of sql.exec<{ path: string; body: ArrayBuffer }>("SELECT path, body FROM box_files")) old.set(row.path, new Uint8Array(row.body));
    let written = 0, bytes = 0;
    const now = new Set(walk(BOX));
    for (const p of now) {
      const body = nodeFs.readFileSync(`${BOX}/${p}`);
      const was = old.get(p);
      if (was && was.length === body.length && was.every((b, i) => b === body[i])) continue;
      sql.exec("INSERT INTO box_files (path, body) VALUES (?, ?) ON CONFLICT(path) DO UPDATE SET body = excluded.body", p, body);
      written++; bytes += body.length;
    }
    let deleted = 0;
    for (const p of old.keys()) if (!now.has(p)) { sql.exec("DELETE FROM box_files WHERE path = ?", p); deleted++; }
    return { written, deleted, bytes };
  }

  /** The durable engine Naive's programs run on (D4), over this object's own SQLite instead of a .sqlite file. */
  private engine(): Layer.Layer<WorkflowEngine> {
    return ClusterWorkflowEngine.layer.pipe(
      Layer.provideMerge(SingleRunner.layer({ runnerStorage: "sql" })),
      Layer.provide(SqliteDo.layer({ storage: this.ctx.storage })),
      Layer.provide(Digest.layerWebCrypto),
    ) as Layer.Layer<WorkflowEngine>;
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const action = url.pathname.split("/").pop();
    const sql = this.ctx.storage.sql;
    if (action === "seed") {
      const body = await request.json<{ files: Record<string, string> }>();
      sql.exec("DELETE FROM box_files");
      for (const [p, b64] of Object.entries(body.files)) sql.exec("INSERT INTO box_files (path, body) VALUES (?, ?)", p, Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
      return Response.json({ seeded: Object.keys(body.files).length, databaseSize: sql.databaseSize });
    }
    if (action === "stats") {
      const tables = [...sql.exec<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")].map((r) => r.name);
      const files = sql.exec<{ n: number; bytes: number }>("SELECT count(*) AS n, coalesce(sum(length(body)), 0) AS bytes FROM box_files").one();
      let memory: unknown = null;
      try { memory = (globalThis as { process?: { memoryUsage?: () => unknown } }).process?.memoryUsage?.() ?? null; } catch (e) { memory = String(e); }
      return Response.json({ databaseSize: sql.databaseSize, files, tables, memory });
    }
    if (action === "file") {
      const row = [...sql.exec<{ body: ArrayBuffer }>("SELECT body FROM box_files WHERE path = ?", url.searchParams.get("path") ?? "")][0];
      return row ? new Response(row.body) : new Response("no such file", { status: 404 });
    }
    if (action === "run") {
      const timings: Record<string, number> = {};
      let t = performance.now();
      const boxFiles = this.hydrate(); timings.hydrate = ms(t); t = performance.now();
      const fixtures = url.searchParams.get("fixtures") === "stuck" ? stuck : answers.answers;
      const said = url.searchParams.get("answer")?.split("=");
      const answer = said && (said[1] === "retry" || said[1] === "end") ? { wait: said[0]!, answer: said[1] } as const : undefined;
      const runtime = ManagedRuntime.make(programLayer(program, BOX, { model: fixtureModel(program, fixtures) }, this.engine()));
      try {
        const trace: RunTrace = await runtime.runPromise(runProgram(program, BOX, answer ? { answer } : {}));
        timings.run = ms(t); t = performance.now();
        const line = runLine(program, trace, new Date().toISOString());
        const recorded = line ? await runtime.runPromise(recordRun(BOX, line)) : null;
        timings.record = ms(t); t = performance.now();
        const persisted = this.persist(); timings.persist = ms(t);
        return Response.json({ box: this.ctx.id.name, boxFiles, timings, persisted, recorded, databaseSize: sql.databaseSize, trace: traceText(trace) });
      } catch (e) {
        const err = e as Error;
        return new Response(`${err?.stack ?? String(e)}\ncause: ${String((err as { cause?: unknown })?.cause ?? "")}`, { status: 500 });
      } finally {
        await runtime.dispose();
      }
    }
    return new Response(`unknown action ${action}`, { status: 404 });
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const m = new URL(request.url).pathname.match(/^\/box\/([^/]+)\/[a-z]+$/);
    if (!m) return new Response("use /box/<id>/<seed|run|stats|file>", { status: 404 });
    return env.BOX.getByName(m[1]!).fetch(request);
  },
} satisfies ExportedHandler<Env>;
