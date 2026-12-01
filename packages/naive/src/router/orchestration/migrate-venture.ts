#!/usr/bin/env node
// naive migrate: brings an existing project into a new venture by rewriting it into the Naive
// convention (EE-076). An agent reads the project's text and proposes records in the shape of
// Naive's own schemas; nothing lands until a person decides, one decision per function; then each
// record is written through the router, so its schema, gates and provenance all apply. Port (files
// kept as they are) is the other way in: packages/naive/src/engine/port-venture.ts.
//
//   node packages/naive/src/router/orchestration/migrate-venture.ts --from <project> --venture <new venture dir> [--answer <file>]
//        the agent writes the plan to <venture>/.release/migrate-plan.json and proposes the decisions; with --answer,
//        the agent's answer is read from the file instead of running an agent
//   node packages/naive/src/router/orchestration/migrate-venture.ts --venture <dir> --apply
//        writes what a person decided ("bring in", "point to them" or "leave them"); open decisions wait
//
// The project is only ever read, and the agent gets its text and no tools. Files that look like
// secrets are never opened. The agent is the harness in NAIVE_AGENT_CMD (EE-255), such as
// `claude -p --output-format json --tools ""`: a command that reads the prompt on stdin and prints the answer. With no
// NAIVE_AGENT_CMD, migrate prints the prompt and plans nothing; paste it into any agent and pass its answer with --answer.
// Every file the agent would read first passes the guardrail screen (engine/screen.ts, EE-259, screenProject): a file it
// quarantines is left behind with why and never reaches the agent's prompt, and a person decides whether to bring it in.
//
// The plan is checked against its source text before any decision is proposed (EE-262, C29 of the Jev inventory):
// groundPlan asks the citation check (engine/citations.ts, supportCheck, the citation-check judge site) whether each
// sentence-like field of each planned record is supported by the files the item cites. The agent's own confidence is
// kept as agent_confidence and confidence becomes the judge's: the least support over the item's fields, 0 for a field
// that is not supported. An item below the yes line is marked in its function's decision note with the fields that
// were not supported, and a person still decides. With no judge or no consent the agent's self-report stands, the
// plan says the check was not asked, and the note says the confidence is the agent's own. Checking each item's route
// with a Choice and each field's meaning against its schema with a Noul are not built.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { call, routes } from "../router.ts";
import { agentFromEnv, record as prov } from "../../core/provenance.ts";
import { propose } from "../../engine/decisions.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { recordPath } from "../../records/index.ts";
import { envCommand, HostedRefusal, isHosted } from "../../core/runtime.ts";
import type { RouteEntry } from "../router.ts";
import { quarantineWhy, screenText } from "../../engine/screen.ts";
import { LINE as SUPPORT_LINE, supportCheck } from "../../engine/citations.ts";
import type { DecisionRecord, KnowledgeSources, Venture } from "../../records/types/records.d.ts";
import { now } from "../../platform/clock.ts";

/** One record the agent proposed, and what became of it. */
type PlanItem = { id: string; from: string[]; route: string; record: unknown; reshaping: string; confidence: number; status: string; why?: string; at?: string;
  /** The agent's own confidence, kept once the judge's replaces it. */
  agent_confidence?: number;
  /** The record's fields the cited files did not support, by the judge. */
  unsupported?: string[] };
type Left = { from: string; why: string };
/** The migrate plan in .release/migrate-plan.json. It is not a record type, so its shape is written here. */
export type MigratePlan = { from: string; venture: string; at: string; items: PlanItem[]; left_behind: Left[];
  /** Who set each item's confidence: the judge's support check, or the agent alone and why. */
  grounding?: { by: "judge"; model: string | null } | { by: "agent"; why: string } };
/** What the agent answered, before it is checked against the routes. */
type AgentAnswer = { items?: { route?: string; from?: string[]; record?: unknown; reshaping?: unknown; confidence?: unknown }[]; left_behind?: ({ from?: string; why?: unknown } | null)[] };

export const PLAN = ".release/migrate-plan.json";
const MAX_FILE = 512 * 1024;
const MAX_PROMPT = 200_000;
const SKIP = new Set(["node_modules", ".git", ".next", ".naive", "dist", "build", ".venv", "venv", "__pycache__"]);
// Never opened: credentials and keys, by name, whatever is in them.
export const SECRET = /(^|\/)(\.env(\..*)?|.*\.(pem|key|p12|pfx|secret)|id_rsa.*|id_ed25519.*|credentials(\.json)?|\.npmrc|\.netrc)$/i;
const ANSWERS = { bring: "bring in", point: "point to them", leave: "leave them" };
const load = (p: string): unknown => JSON.parse(readFileSync(p, "utf8"));
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
const functionOf = (route: string) => route.split("/")[0];

/** The project's readable text files; what it will not read is listed with why. */
export function scan(src: string) {
  const files: { path: string; text: string }[] = [], skipped: Left[] = [];
  const walk = (rel: string) => {
    for (const e of readdirSync(join(src, rel), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const r = rel ? join(rel, e.name) : e.name;
      if (e.isDirectory()) { if (!SKIP.has(e.name) && !e.name.startsWith(".")) walk(r); continue; }
      if (!e.isFile()) continue;
      if (SECRET.test(r)) { skipped.push({ from: r, why: "looks like a secret, so it was not opened" }); continue; }
      if (e.name.startsWith(".")) continue;
      if (statSync(join(src, r)).size > MAX_FILE) { skipped.push({ from: r, why: `larger than ${MAX_FILE / 1024} KB` }); continue; }
      const buf = readFileSync(join(src, r));
      if (buf.includes(0)) { skipped.push({ from: r, why: "not text, so the agent cannot read it" }); continue; }
      files.push({ path: r, text: buf.toString("utf8") });
    }
  };
  walk("");
  return { files, skipped };
}

/** No agent harness is set: the prompt a person can paste into any agent, whose answer migrate then reads with --answer. */
export class NoAgent extends Error {
  readonly prompt: string;
  constructor(prompt: string) { super("No NAIVE_AGENT_CMD is set, so nothing was planned and this is the prompt. Paste it into any agent, save its answer to a file and run again with --answer <file>, or set NAIVE_AGENT_CMD (for example \"claude -p --output-format json\") and run again."); this.name = "NoAgent"; this.prompt = prompt; }
}

/** Runs the agent harness (NAIVE_AGENT_CMD) on a prompt and returns its text. No harness throws NoAgent; a login problem or refusal is an error that says so. */
export function runAgent(prompt: string): string {
  if (isHosted()) throw new HostedRefusal("running the migration agent", "NAIVE_AGENT_CMD is ignored and Naive starts no agent process; pass the host's agent to plan(from, dir, { agent })");
  const harness = envCommand("NAIVE_AGENT_CMD");
  if (!harness) throw new NoAgent(prompt);
  const cmd = harness.trim().split(/\s+/);
  const p = spawnSync(cmd[0], cmd.slice(1), { input: prompt, encoding: "utf8", maxBuffer: 1 << 26 });
  if (p.error) throw new Error(`could not run the agent (${cmd[0]}): ${p.error.message}`);
  let text = p.stdout;
  try { const r = JSON.parse(p.stdout); if (r && typeof r.result === "string") { if (r.is_error) throw new Error(`the agent stopped: ${r.result}`); text = r.result; } }
  catch (e) { if ((e as Error).message.startsWith("the agent stopped")) throw e; }
  if (p.status !== 0) throw new Error(`the agent stopped with status ${p.status}: ${(p.stderr || text).trim().slice(0, 500)}${/login/i.test(p.stderr + text) ? " (run claude, then /login)" : ""}`);
  return text;
}

// The routes a migrated record can be written to: JSON records the router can write.
const writable = (): RouteEntry[] => routes().filter((r: RouteEntry) => r.kind === "record" && r.record && r.actions.includes("write") && r.files?.some((g) => g.endsWith(".json")) && r.collection !== "list" && r.record !== "provenance");

/** The plan for migrating `from` into the venture at `dir`: the agent's records, checked against the routes. */
/**
 * The guardrail screen over a project's readable files: each file it quarantines, as left behind with why, and the
 * screen's note when it ran by code alone. Pass the files to plan as quarantine.
 */
export async function screenProject(from: string, dir: string): Promise<{ quarantine: Left[]; note?: string }> {
  const quarantine: Left[] = [];
  let note: string | undefined;
  for (const f of scan(resolve(from)).files) {
    const s = await screenText(dir, f.text, { site: "migrate", topic: "a file of the project being moved into the venture, such as its notes, plans, specs or code" });
    note ??= s.note;
    if (s.quarantined) quarantine.push({ from: f.path, why: `${quarantineWhy(s)}, so the agent was not given it; a person reads it and brings it in by hand` });
  }
  return { quarantine, ...(note ? { note } : {}) };
}

export function plan(from: string, dir: string, { agent = runAgent, quarantine = [] }: { agent?: (prompt: string) => string; quarantine?: Left[] } = {}): MigratePlan {
  const src = resolve(from);
  if (!existsSync(src) || !statSync(src).isDirectory()) throw new Error(`${from} is not a directory`);
  if (!existsSync(join(dir, "venture.json"))) throw new Error(`${dir} is not a venture: create one first with naive init`);
  if (resolve(dir).startsWith(src + sep) || resolve(dir) === src) throw new Error("the venture cannot sit inside the project it migrates from");
  const held = new Set(quarantine.map((q) => q.from));
  const scanned = scan(src);
  const files = scanned.files.filter((f) => !held.has(f.path));
  const left = [...scanned.skipped, ...quarantine.filter((q) => scanned.files.some((f) => f.path === q.from))], given: { path: string; text: string }[] = [];
  let size = 0;
  for (const f of files) {
    if (size + f.text.length > MAX_PROMPT) { left.push({ from: f.path, why: "past what one agent pass reads; migrate the rest in another pass" }); continue; }
    size += f.text.length; given.push(f);
  }
  const rs = writable();
  const schemaOf = (r: RouteEntry) => { try { if (!r.schema) return null; return load(recordPath(r.schema)); } catch { return null; } };
  const prompt = `You are moving an existing project into Naive, a venture development framework. Read the files below and rewrite what they contain as Naive records.

Rules:
- Use only the routes listed, and make each record match its JSON schema exactly. For a route with [id], put the id in the route (product/kettle).
- Use only what the files say. Do not invent facts; leave out a field you cannot fill from them.
- One file can feed several records, and several files can feed one.
- Every file you do not use goes in left_behind, with why.
Answer with JSON only, no prose: {"items": [{"route": "...", "from": ["path", ...], "record": {...}, "reshaping": "what you changed and why", "confidence": 0.0-1.0}], "left_behind": [{"from": "path", "why": "..."}]}

Routes and schemas: ${JSON.stringify(rs.map((r) => ({ route: r.route, record: r.record, schema: schemaOf(r) })))}

Files: ${JSON.stringify(Object.fromEntries(given.map((f) => [f.path, f.text])))}`;
  const text = agent(prompt);
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0) throw new Error(`the agent did not answer with JSON: ${text.trim().slice(0, 300)}`);
  const answer = JSON.parse(text.slice(start, end + 1)) as AgentAnswer;
  const known = new Map<string | undefined, RouteEntry>(rs.map((r) => [r.route, r]));
  const items: PlanItem[] = [], used = new Set<string>();
  for (const it of answer.items ?? []) {
    const base = it.route?.replace(/\/[a-z0-9-]+$/, "/[id]");
    const r = known.get(it.route) ?? (known.get(base)?.collection === "item" ? known.get(base) : null);
    const cited = (it.from ?? []).filter((p) => given.some((f) => f.path === p));
    if (!r || !cited.length || typeof it.record !== "object" || !it.route) { left.push({ from: (it.from ?? []).join(", ") || "(none)", why: `the agent proposed ${it.route ?? "no route"}, which is not a record route or cites no file it was given` }); continue; }
    cited.forEach((p) => used.add(p));
    items.push({ id: `m-${items.length + 1}`, from: cited, route: it.route, record: it.record, reshaping: String(it.reshaping ?? ""), confidence: Number(it.confidence ?? 0.5), status: "planned" });
  }
  for (const l of answer.left_behind ?? []) if (l?.from) { used.add(l.from); left.push({ from: l.from, why: String(l.why ?? "the agent left it") }); }
  for (const f of given) if (!used.has(f.path)) left.push({ from: f.path, why: "the agent did not place it" });
  return { from: src, venture: (load(join(dir, "venture.json")) as Venture).id, at: now().toISOString(), items, left_behind: left };
}

/** At most this many fields of one record go to the judge, and at most this much of its cited text. */
const MAX_FIELDS = 12, MAX_CITED = 20_000;

/** A record's sentence-like fields, by path: strings with a space in them, which is where a fact sits. Pure. */
export function fieldsOf(record: unknown, at = ""): { field: string; text: string }[] {
  if (typeof record === "string") return /\s/.test(record.trim()) ? [{ field: at, text: record }] : [];
  if (Array.isArray(record)) return record.flatMap((x, i) => fieldsOf(x, `${at}[${i}]`));
  if (record && typeof record === "object") return Object.entries(record).flatMap(([k, v]) => fieldsOf(v, at ? `${at}.${k}` : k));
  return [];
}

/**
 * Checks each planned record against the text of the files it cites, through the citation check, and sets each
 * item's confidence from the answers. It changes the plan in place and writes nothing; with no judge or no consent the
 * agent's confidence stands and the plan's grounding says why.
 */
export async function groundPlan(p: MigratePlan, dir: string | null, { cmd, send, read }: { cmd?: string | string[]; send?: boolean; read?: (path: string) => string } = {}): Promise<MigratePlan> {
  const text = read ?? ((f: string) => readFileSync(join(p.from, f), "utf8"));
  const owner: PlanItem[] = [];
  const asks = p.items.flatMap((it) => {
    const cited = it.from.map((f) => `${f}:\n${text(f)}`).join("\n\n").slice(0, MAX_CITED);
    return fieldsOf(it.record).slice(0, MAX_FIELDS).map((f) => { owner.push(it); return { claim: f.text, field: f.field, ref: it.from.join(", "), cited, why: "a field the migrate agent wrote" }; });
  });
  if (!asks.length) { p.grounding = { by: "agent", why: "no planned record has a sentence for the judge to check" }; return p; }
  const { results, support } = await supportCheck(dir, asks, { cmd, send });
  if (!support.asked) { p.grounding = { by: "agent", why: support.why ?? "the support check was not asked" }; return p; }
  for (const it of p.items) {
    const mine = results.filter((_r, i) => owner[i] === it);
    if (!mine.length) continue;
    it.agent_confidence = it.confidence;
    it.confidence = Math.min(...mine.map((r) => (r.verdict === "supported" ? r.p ?? 0 : 0)));
    const bad = mine.filter((r) => r.verdict !== "supported").map((r) => `${r.field} (${r.verdict})`);
    if (bad.length) it.unsupported = bad; else delete it.unsupported;
  }
  p.grounding = { by: "judge", model: support.model ?? null };
  return p;
}

/** One item in its decision's note: where it comes from, where it goes, and whether its source supports it. Pure. */
export function noteLine(it: PlanItem, grounding: MigratePlan["grounding"]): string {
  const base = `${it.id}: ${it.from.join(", ")} -> ${it.route}`;
  if (grounding?.by !== "judge") return base;
  return it.confidence < SUPPORT_LINE ? `${base} (below the line at ${it.confidence.toFixed(2)}: ${it.unsupported?.join(", ") || "its source does not support it"})` : base;
}

/** Writes the plan into the venture and proposes one open decision per function it touches. */
export function proposeDecisions(dir: string, p: MigratePlan): string[] {
  mkdirSync(join(dir, dirname(PLAN)), { recursive: true });
  writeFileSync(ventureFile(dir, PLAN), JSON.stringify(p, null, 2) + "\n");
  prov(dir, ({ entity: PLAN, activity: "draft", agent: agentFromEnv("agent", "migrate", { id: "naive-migrate" }), note: `migrate plan from ${p.from}: ${p.items.length} records, ${p.left_behind.length} left behind` }) as Parameters<typeof prov>[1]);
  const groups = new Map<string, PlanItem[]>();
  for (const it of p.items) groups.set(functionOf(it.route), [...(groups.get(functionOf(it.route)) ?? []), it]);
  const proposed: string[] = [];
  for (const [fn, its] of groups) {
    const r = propose(dir, {
      id: `migrate-${fn}`,
      question: `Migrate ${its.length} record${its.length === 1 ? "" : "s"} from ${basename(p.from)} into ${fn}, as ${PLAN} plans them?`,
      options: Object.values(ANSWERS), answer: ANSWERS.bring, decides: { path: PLAN },
      note: its.map((it) => noteLine(it, p.grounding)).join("; ") + (p.grounding?.by === "judge" ? "" : `. The confidence in ${PLAN} is the agent's own: ${p.grounding?.why ?? "its source was not checked"}`),
    }, { agentId: "naive-migrate", via: "migrate" } as Parameters<typeof propose>[2]);
    if (!r.ok) throw new Error(r.error);
    proposed.push((r.result as { proposed: string }).proposed);
  }
  return proposed;
}

const answerOf = (d: DecisionRecord | null) => { const a = String(d?.answer ?? "").toLowerCase(); return a.startsWith("point") ? "point" : a.startsWith("leave") ? "leave" : a.startsWith("bring") ? "bring" : null; };

/** Writes what a person decided, through the router. Open decisions wait. */
export async function apply(dir: string) {
  const p = load(ventureFile(dir, PLAN)) as MigratePlan;
  const decisionOf = (fn: string) => { const f = join(ventureFile(dir, "decisions"), `migrate-${fn}.decision.json`); return existsSync(f) ? load(f) as DecisionRecord : null; };
  const done: Record<"brought" | "drafted" | "pointed" | "left" | "waiting" | "failed", number> = { brought: 0, drafted: 0, pointed: 0, left: 0, waiting: 0, failed: 0 };
  let pointed = false;
  for (const it of p.items.filter((x) => x.status === "planned")) {
    const d = decisionOf(functionOf(it.route));
    if (!d || d.status !== "decided") { done.waiting++; continue; }
    const a = answerOf(d);
    if (a === "leave" || !a) { it.status = "left"; done.left++; continue; }
    if (a === "point") { it.status = "pointed"; pointed = true; done.pointed++; continue; }
    const r = await call({ workspace: dirname(dir), venture: basename(dir), route: it.route, action: "write", input: it.record, actor: "agent", actor_id: "naive-migrate", via: "migrate",
      provenance: { note: `migrated from ${it.from.map((f) => join(p.from, f)).join(", ")}: ${it.reshaping}`, decision: d.id, derived_from: it.from.map((f) => `file://${join(p.from, f)}`) } });
    if (!r.ok) { it.status = "failed"; it.why = r.error; done.failed++; continue; }
    // A record write answers what it wrote and whether it is a draft (packages/naive/src/router/router.ts).
    const res = r.result as { written?: string; draft?: boolean } | undefined;
    const landed = res?.draft ? "drafted" : "brought";
    it.status = landed;
    it.at = res?.written;
    done[landed]++;
  }
  if (pointed) {
    const f = join(ventureFile(dir, "knowledge/sources.json"));
    const s: KnowledgeSources = existsSync(f) ? load(f) as KnowledgeSources : { sources: [], records: {} };
    const id = slug(basename(p.from));
    if (!s.sources.some((x) => x.id === id)) s.sources.push({ id, connector: "filesystem", writes: "none", root: p.from, note: "migrate: a person chose to point to these files rather than rewrite them" });
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, JSON.stringify(s, null, 2) + "\n");
    prov(dir, ({ entity: "knowledge/sources.json", activity: "write", agent: agentFromEnv("agent", "migrate", { id: "naive-migrate" }), note: `points to ${p.from}, read-only` }) as Parameters<typeof prov>[1]);
  }
  writeFileSync(ventureFile(dir, PLAN), JSON.stringify(p, null, 2) + "\n");
  return done;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const opt = (k: string) => { const i = args.indexOf(`--${k}`); return i < 0 ? undefined : args[i + 1]; };
  const dir = opt("venture");
  if (!dir || !existsSync(join(dir, "venture.json"))) { console.error("usage: node packages/naive/src/router/orchestration/migrate-venture.ts --from <project> --venture <dir> [--answer <file>] | --venture <dir> --apply"); process.exit(2); }
  try {
    if (args.includes("--apply")) {
      if (!existsSync(ventureFile(dir, PLAN))) { console.error(`no plan at ${ventureFile(dir, PLAN)}: run with --from first`); process.exit(1); }
      const d = await apply(dir);
      console.log(Object.entries(d).filter(([, n]) => n).map(([k, n]) => `${n} ${k}`).join(", ") || "nothing to do");
    } else {
      const from = opt("from");
      if (!from) { console.error("--from <project> is needed to write a plan"); process.exit(2); }
      const answer = opt("answer");
      let p: MigratePlan | null = null;
      // No process.exit after the prompt: exiting at once cuts a long prompt written to a pipe.
      const screened = await screenProject(from, dir);
      if (screened.note) console.error(screened.note);
      try { p = plan(from, dir, { quarantine: screened.quarantine, ...(answer ? { agent: () => readFileSync(answer, "utf8") } : {}) }); }
      catch (e) { if (!(e instanceof NoAgent)) throw e; process.stdout.write(e.prompt); console.error(`\n${e.message}`); }
      if (p) {
        await groundPlan(p, dir);
        if (p.grounding?.by === "agent") console.error(`judge not asked: ${p.grounding.why}. The confidence is the agent's own.`);
        const decisions = proposeDecisions(dir, p);
        for (const i of p.items) console.log(`${i.id}  ${i.from.join(", ")}  ->  ${i.route}   (${i.reshaping})${i.unsupported ? `   not supported by its source: ${i.unsupported.join(", ")}` : ""}`);
        for (const l of p.left_behind) console.log(`left  ${l.from}   (${l.why})`);
        console.log(`\n${p.items.length} records planned, ${p.left_behind.length} left behind. Nothing is written yet.`);
        if (decisions.length) console.log(`Read ${relative(process.cwd(), ventureFile(dir, PLAN))}, then decide ${decisions.join(", ")} with mentura decide (answer "bring in", "point to them" or "leave them"), then run with --apply.`);
      }
    }
  } catch (e) { console.error((e as Error).message); process.exit(1); }
}
