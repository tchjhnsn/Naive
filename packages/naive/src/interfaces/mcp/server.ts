#!/usr/bin/env node
// The MCP server over the router (EE-030): stdio, newline-delimited JSON-RPC 2.0, no dependencies.
// Tools are the router's actions; resources are the route table and each venture's records.
// Every caller here is an agent: write never takes an actor, so a gated record (ownership, board,
// founder agreement, exit, telos, decision rights, publication policy) is always written as a
// draft for a person to accept. Nothing an agent sends through this server can approve itself.
//
//   claude mcp add mentura -- node <repo>/interface/mcp/server.mjs
//   MENTURA_WORKSPACE=<dir> sets the workspace; the default is the current directory.

import { createInterface } from "node:readline";
import { call, lockRoutes, routes, routesMd, ventureDir, ventures, type CallArgs } from "../../router/router.ts";
import { runStreaming } from "../../router/context.ts";
import { propose, type ProposeInput } from "../../engine/decisions.ts";
import { refusal as betaRefusal } from "../beta-gate.ts";
import { refusal as capabilityRefusal } from "../../engine/capabilities.ts";

// The route locks, asked in order (packages/naive/src/router/router.ts): the plugin beta's gate, off unless
// beta.enabled in naive.config.json, and the capability registry, which refuses the doing of a capability no
// checkpoint has unlocked yet (packages/naive/src/engine/capabilities.ts).
lockRoutes(betaRefusal, capabilityRefusal);

const PROTOCOL = "2025-06-18";
const venture = { type: "string", description: "The venture's id, or its folder path for a nested venture (see mentura_ventures)" };
const route = { type: "string", description: "A route from mentura_routes, such as purpose/validation/problem" };
export const TOOLS = [
  { name: "mentura_routes", description: "The route table: every record and command a venture has, with its actions, decision classes and groups. A collection item is <route>/<id>, such as purpose/product/kettle.", inputSchema: { type: "object", properties: { group: { type: "string", description: "Only the routes need-now suggests in this phase: discovery, validation, beachhead, scale or platform" } } } },
  { name: "mentura_layout", description: "The context for a route before you act on it: the system, layer and kit purpose, skills and references, the schema and template, the gate, and what need-now says about the record.", inputSchema: { type: "object", properties: { venture, route }, required: ["route"] } },
  { name: "mentura_view", description: "A route as a Markdown page for a person. system/overview shows the venture at a glance.", inputSchema: { type: "object", properties: { venture, route }, required: ["venture", "route"] } },
  { name: "mentura_ventures", description: "The ventures in the workspace, with their phase.", inputSchema: { type: "object", properties: {} } },
  { name: "mentura_read", description: "Read one record of a venture, header first: the header (what it is, its state, owner and size in tokens), the budget, the layout (in a session, only the parts you have not seen), the template (need-now and open decisions, fresh), the record as result (null when the venture has no such record yet), and prefetch: short summaries of the routes you are likely to need next. Pass header_only to stop after the header. A list returns only the items your role may read.", inputSchema: { type: "object", properties: { venture, route,
    session: { type: "string", description: "Your session id: the layout is sent once per session, then only the parts that changed" },
    task: { type: "string", description: "What you are doing; a route it names is prefetched in full" },
    prefetch: { description: "false turns prefetch off; a list of routes prefetches those in full", oneOf: [{ type: "boolean" }, { type: "array", items: { type: "string" } }] },
    header_only: { type: "boolean", description: "Return only the header, to decide whether to read on" },
    where: { type: "object", description: "For a list: keep only records whose fields match these values" },
    agent_id: { type: "string", description: "Your role in the team plan, so its read routes apply" } }, required: ["venture", "route"] } },
  { name: "mentura_write", description: "Write one record of a venture. The record must match its schema. A gated record is written as a draft under _drafts/ for a person to accept. Every write is logged in the venture's provenance log: say what the content came from and the decision it acts under.", inputSchema: { type: "object", properties: { venture, route, record: { type: "object", description: "The whole record" },
    derived_from: { type: "array", items: { type: "string" }, description: "What the content came from: venture-relative paths, URLs or decision ids" },
    decision: { type: "string", description: "The decision the write acts under, such as EE-026" },
    model: { type: "string", description: "Your model, for the provenance log" }, note: { type: "string" },
    agent_id: { type: "string", description: "Your role in the team plan, so its routes and unlocks apply" },
    // Gate group hook (X-4): a score computed before the write; the gate's confidence rules read it and never compute one.
    confidence: { type: "number", description: "Your confidence in this record, 0 to 1, if you computed one. Below the venture's threshold, a gate rule may send the write to its function owner" } }, required: ["venture", "route", "record"] } },
  { name: "mentura_decisions", description: "The decisions a venture owes (EE-054): each with its parent, boundary, phase, due time and whether it renders now, is overdue, waits, comes later, is stale or deferred. Work on what renders now or overdue; a decision that waits is held by an open fail-closed decision above it. A route a pending decision unlocks is refused until a person decides it.", inputSchema: { type: "object", properties: { venture,
    render: { type: "array", items: { type: "string" }, description: "Only these states, such as [\"overdue\", \"now\"]" } }, required: ["venture"] } },
  { name: "mentura_propose_decision", description: "Propose a decision, or new wording for an open one. It stays open until a person approves it in the CLI (mentura decide); you can never mark a decision decided. Put it beside what it decides with at (a venture folder such as operations) and name (<record>[.<topic>]).", inputSchema: { type: "object", properties: { venture,
    decision: { type: "object", description: "id, question, and optionally answer (your proposed wording), decides, layer, parent, needed_in, due, outcomes, unlocks, note, plus at and name for where it goes" },
    agent_id: { type: "string", description: "Your role in the team plan" }, model: { type: "string" } }, required: ["venture", "decision"] } },
  // Setup (EE-083, packages/naive/src/interfaces/skills/naive-setup): the questions that establish a new venture, in order, and an artifact of the progress.
  { name: "mentura_setup", description: "Where a new venture's setup stands: its people and hats, the source of truth for each function, the foundation and first decisions (the docket), the goal for discovery, and which steps are done. artifact is that state as one self-contained HTML page: render it as an artifact where your harness has artifacts, and again after every answer. Ask the founder the next open question, one at a time, in order.", inputSchema: { type: "object", properties: { venture }, required: ["venture"] } },
  { name: "mentura_setup_answer", description: "Write down the founder's answer to one setup question (a docket id from mentura_setup, or discovery-goal), exactly in their words. It is proposed with their words as its wording and stays open until the founder confirms it at the keyboard (naive setup confirm): you never decide for them.", inputSchema: { type: "object", properties: { venture,
    id: { type: "string", description: "The question's id from mentura_setup's docket, or discovery-goal" },
    answer: { type: "string", description: "The founder's answer, verbatim" },
    agent_id: { type: "string", description: "Your role in the team plan" }, model: { type: "string" } }, required: ["venture", "id", "answer"] } },
  { name: "mentura_setup_point", description: "Point one function of the venture at the system that holds its truth (from mentura_setup's catalog), as the founder said, such as finance at rho or products at github with address acme/app. Naive keeps a pointer, never a copy; Rho is synced at once.", inputSchema: { type: "object", properties: { venture,
    function: { type: "string", description: "A function, such as products, finance or legal" },
    system: { type: "string", description: "A system the catalog offers for that function" },
    address: { type: "string", description: "Where in that system, such as acme/app" },
    agent_id: { type: "string", description: "Your role in the team plan" } }, required: ["venture", "function", "system"] } },
  // The decision library (packages/naive/src/engine/frames.ts): a founder's problem matched to a frame, its premises judged, its decisions proposed.
  { name: "mentura_frame", description: "When the founder states a problem in their own words (\"I need investors to scale but I don't want to give up control\"), match it to a frame in the decision library, judge the premises their sentence assumes against the venture's records, and propose the decisions hidden in it, open, with options. The result says which premises hold, whether the trade is false, real or a sequence, and the better question to ask. Never pick an option for the founder, and never name an instrument as the answer: options for how to do something come from a dated, cited lookup.", inputSchema: { type: "object", properties: { venture,
    text: { type: "string", description: "The founder's words, verbatim" },
    frame: { type: "string", description: "A frame id, when you already know it; otherwise the founder's words pick one" },
    lookup: { type: "object", description: "Options a lookup found: { options: [{ option, source, as_of }] }; only dated, cited options within the frame's freshness are kept" },
    agent_id: { type: "string", description: "Your role in the team plan" }, model: { type: "string" } } } },
  { name: "mentura_check", description: "Run the checks for one record of a venture.", inputSchema: { type: "object", properties: { venture, route }, required: ["venture", "route"] } },
  { name: "mentura_template", description: "The fill-in template for a record, where its kit has one.", inputSchema: { type: "object", properties: { route }, required: ["route"] } },
  { name: "mentura_run", description: "Run a command route for a venture: system/need-now (what to work on now), system/time-to-ready, purpose/validation/assess (what the problem's evidence is strong enough for), governance/payouts, knowledge/catalog (index every source the venture keeps records in), knowledge/search (find items in any of them). A result with needs_input lists what is missing: ask the person whether to fill it in or run as is, and only then call again with as_is.", inputSchema: { type: "object", properties: { venture, route, value: { type: ["number", "string"], description: "governance/payouts: a sale value; knowledge/search: the query" },
    as_is: { type: "boolean", description: "purpose/validation/assess: run even though the record is incomplete. Set it only after the person chose to run as is" },
    agent_id: { type: "string", description: "Your role in the team plan" } }, required: ["venture", "route"] } },
  // Agents (EE-124, packages/naive/src/engine/agents/): any MCP client staffs a function agent or lead from these, with no harness plugin.
  { name: "mentura_agent_brief", description: "How to act as one of Naive's agents: for <function>-agent, the function agent spec with the full text of its agent.md, its workflows and decision matrix; for a lead id (such as finance-lead), the lead spec and its skill. scope is the level the agent acts at (EE-264): global (the workspace), project (a venture) or local (no venture, a working copy or session), with what that level means. env is what to act under (MENTURA_ACTOR_ID), team_plan_entry is what a person adds so a venture staffs the role, and with a venture, staffed says whether it is. Paths are relative to the Naive root. An unknown role is an error naming every role. With task, the venture's judge suggests the skills the task needs and the brief carries only those, with their text, and skill_suggestion says which; with no judge or no consent it keeps every skill and says why (EE-263).", inputSchema: { type: "object", properties: {
    role: { type: "string", description: "A function agent's role, such as finance-agent, or a lead id, such as finance-lead" },
    task: { type: "string", description: "The task in plain words, for the judge to suggest the skills it needs" }, venture }, required: ["role"] } },
  { name: "mentura_route_task", description: "Who takes a task: a function agent, a lead or a person (Naive's routing rule). A one-way door or a never-redelegated class goes to a person, one function to its agent, functions in one lead's portfolio to that lead, and functions across portfolios to the lead whose plan binds the measure. Give functions, or give the task in plain words as task and the venture's judge labels it (EE-257; a possible one-way door then always goes to a person); with no judge or no judge consent, functions are needed. The answer has to, role, tool, staffed (and the team-plan entry a person adds when not), why, and classified when the judge labelled it. Then call mentura_agent_brief for the role.", inputSchema: { type: "object", properties: {
    functions: { type: "array", items: { type: "string" }, description: "The functions the task touches, such as [\"finance\", \"risk-and-compliance\"]" },
    task: { type: "string", description: "The task in plain words, for the judge to label when functions is not given" },
    measure: { type: "string", description: "The telos measure the task serves, when there is one" },
    classes: { type: "array", items: { type: "string" }, description: "The decision classes the task needs, such as spend-money" }, venture } } },
  // Memory search (packages/naive/src/engine/memory-search.ts): the memory the business holds, narrowed to the caller.
  { name: "mentura_memory_search", description: "Search the memory the business holds across runs: every digital worker's own dated entries (operations/workers/<id>/memory.json, EE-277) and every closed meeting's takeaways (EE-263). The matching is plain terms, lower-cased, a term matching a word that is it or starts with it, ranked by how many distinct terms matched; there is no vector search. Each hit cites the record path and the entry inside it, so you can check it. You are given only the memory that is yours: your own worker memory and the takeaways addressed to your role, never another worker's, which is the rule your brief follows. Call it before a run to pick up what an earlier run learned.", inputSchema: { type: "object", properties: {
    venture, q: { type: "string", description: "The words to find, such as pricing objections" },
    worker: { type: "string", description: "Only this worker's memory, by its id" }, meeting: { type: "string", description: "Only this closed meeting's takeaways, by its id" },
    agent_id: { type: "string", description: "The role you act as; with none the server reads MENTURA_ACTOR_ID, and an agent in no role is given nothing" } }, required: ["venture", "q"] } },
  // The reference library (packages/naive/src/interfaces/api/library.ts): observed companies from public filings, read-only, from NAIVE_LIBRARY_DIR.
  { name: "mentura_run_events", description: "One workflow run's events, in the order the venture's one timeline holds them: each line a step wrote under its session as a wrote event, then, once the run line lands, the workflow-run kind's own events (start, step-done, await-person, step-fail, finish, abandon) with the state each left. It is cursor-based, because MCP over HTTP has no Server-Sent Events here: pass the last cursor you saw as after and call again for the rest. The answer carries the run's state, whether it ended (done, so nothing more is coming) and the last cursor. It writes nothing. The HTTP API serves the same events as a live stream at GET /ventures/<venture>/runs/<run>/events.", inputSchema: { type: "object", properties: { venture, run: { type: "string", description: "A run id, as naive runs lists it" }, after: { type: "number", description: "Send only the events past this cursor. 0, the default, sends every event of the run" } }, required: ["venture", "run"] } },
  { name: "mentura_library_search", description: "Search the reference library of observed companies built from public filings: companies, people in public roles, statements quoted from filings, XBRL measure names and the text of annual reports, prospectuses and press releases. Each hit names its company and the document or record it came from; open a document with mentura_library_facts.", inputSchema: { type: "object", properties: {
    q: { type: "string", description: "The words to find" }, kind: { enum: ["company", "person", "fact", "measure", "document"], description: "Only hits of this kind" },
    company: { type: "string", description: "Only this company's hits, by its library id such as nvidia" }, limit: { type: "number", description: "At most this many hits, 30 by default" } }, required: ["q"] } },
  { name: "mentura_library_facts", description: "A company's data room from the reference library: with company alone, the overview, the 13 functions with their documents and the gaps; with document, that document's tables and statements, each value citing the filing it came from; with concept, every reported value of one XBRL concept such as us-gaap:Revenues. A gap means the public record does not show it: say so rather than fill it.", inputSchema: { type: "object", properties: {
    company: { type: "string", description: "The company's library id, from mentura_library_search or kind company" }, document: { type: "string", description: "A document id from the data room, such as income-statement" },
    concept: { type: "string", description: "An XBRL concept, such as us-gaap:NetIncomeLoss" } }, required: ["company"] } },
  { name: "mentura_library_person", description: "A person named in a public role in the reference library (director, officer, auditor partner), with every company and role, each citing its filing. Names and public roles only. Give person, an id from a search hit of kind person.", inputSchema: { type: "object", properties: {
    person: { type: "string", description: "The person's id from a search hit" } }, required: ["person"] } },
];

let client: string | null = null; // the harness, as it named itself at initialize

/** A tool call's arguments as the client sent them. The router and the engine check each one. */
type Args = {
  group?: string, venture?: string, route?: string, agent_id?: string, where?: Record<string, unknown>, session?: string, task?: string,
  prefetch?: boolean | string[], header_only?: boolean, record?: unknown, derived_from?: string[], decision?: unknown, note?: string,
  confidence?: number, model?: string, id?: string, answer?: string, function?: string, system?: string, address?: string, frame?: string,
  text?: string, lookup?: unknown, render?: string[], value?: number | string, as_is?: boolean, role?: string, functions?: unknown,
  measure?: string, classes?: string[], q?: string, kind?: string, company?: string, limit?: number, document?: string, concept?: string, person?: string,
  run?: string, after?: number, worker?: string, meeting?: string,
};
/** A JSON-RPC 2.0 message from the client: only the fields this server reads. */
export type Message = {
  jsonrpc?: string, id?: number | string | null, method?: string,
  params?: { clientInfo?: { name?: string, version?: string }, arguments?: Args, _meta?: { progressToken?: number | string }, name?: string, uri?: string },
};
/** What a tool call returns before it is sent back: the router's answer or one made here. */
type Reply = { ok: boolean, result?: unknown, error?: unknown, fix?: unknown, [k: string]: unknown };
/** A call made from a tool's arguments as the client sent them. The router checks them, so a missing route or an odd
 * provenance field reaches it unchanged, as it did before the types: the one cast is here, at the client boundary. */
type ToolCall = Omit<CallArgs, "route" | "provenance"> & { route?: string, provenance?: Record<string, unknown> };
const ask = (args: ToolCall) => call(args as CallArgs);
/** A venture's folder for an engine call. An unknown venture passes null on to the engine, as the JavaScript did; the
 * engine's own reads refuse it. The cast is at the client boundary. */
const dirArg = (venture: string | undefined) => ventureDir(venture) as string;
type Progress = (p: { progress?: number, total?: number, message: string }) => void;

// notify sends a notification to the client; progress for a call that carries _meta.progressToken (N-5).
/** The server's answer to one message: a result or an error, or null for a notification. */
export type Answer = { jsonrpc: "2.0", id: Message["id"], result?: unknown, error?: { code: number, message: string | undefined } } | null;

/** Who an HTTP request acts as. `token` is the token id from `acting()`, never the bearer secret.
 *  Stdio omits this argument, so initialize still records the harness on `client` for that process. */
export type HandleCtx = { actor?: { id: string; token: string } };

export async function handle(msg: Message, notify: (m: unknown) => void = () => {}, ctx?: HandleCtx): Promise<Answer> {
  const { id, method, params = {} } = msg;
  const reply = (result: unknown): Answer => ({ jsonrpc: "2.0", id, result });
  const fail = (code: number, message: string | undefined): Answer => ({ jsonrpc: "2.0", id, error: { code, message } });
  // The worker a bearer token names is the actor. With no token, the tool's agent_id stands, as on stdio.
  const actorOf = (fallback: string | undefined): string | undefined => ctx?.actor ? ctx.actor.id : fallback;
  // Spread only when HTTP named a worker, so a stdio call keeps using the environment's actor.
  const asWorker = ctx?.actor ? { actor_id: ctx.actor.id } : {};
  // Provenance names the stdio harness only. HTTP passes ctx so one request cannot change, or borrow, that name.
  const harness = ctx === undefined ? client : undefined;
  switch (method) {
    case "initialize":
      if (ctx === undefined) client = params.clientInfo ? [params.clientInfo.name, params.clientInfo.version].filter(Boolean).join(" ") : null;
      return reply({ protocolVersion: PROTOCOL, capabilities: { tools: {}, resources: {} }, serverInfo: { name: "mentura", version: "0.1.0" },
        instructions: "Start with mentura_decisions to see which decisions are due and what is held, then mentura_run on system/need-now to see what a venture needs now, so you build only that. Read before you write. Gated records are drafts until a person accepts them." });
    case "notifications/initialized": case "notifications/cancelled": return null;
    case "ping": return reply({});
    case "tools/list": return reply({ tools: TOOLS });
    case "tools/call": {
      const a = params.arguments ?? {};
      const token = params._meta?.progressToken;
      let step = 0;
      const progress: Progress | null = token === undefined ? null : (({ progress: p, total, message }) => notify({ jsonrpc: "2.0", method: "notifications/progress", params: { progressToken: token, progress: Math.max(p ?? 0, ++step), ...(total ? { total } : {}), message } }));
      let r: Reply;
      switch (params.name) {
        case "mentura_routes": r = { ok: true, result: a.group ? routes().filter((x: { groups: string[] }) => x.groups.includes(`(${a.group})`)) : routes() }; break;
        case "mentura_ventures": r = { ok: true, result: ventures().map(({ id, name, phase, path }) => ({ id, name, phase, path })) }; break;
        case "mentura_layout": r = await ask({ venture: a.venture, route: a.route, action: "layout", ...asWorker }); break;
        case "mentura_view": r = await ask({ venture: a.venture, route: a.route, action: "view", ...asWorker }); break;
        // Context hook (packages/naive/src/router/context.ts): a read is a navigation, header first, its parts streamed as progress.
        // A filtered list (where) is a plain read (packages/naive/src/router/writes.ts); anything else is a navigation.
        case "mentura_read": r = a.where ? await ask({ venture: a.venture, route: a.route, action: "read", actor_id: actorOf(a.agent_id), via: "mcp", input: { where: a.where } }) : await ask({ venture: a.venture, route: a.route, action: "navigate", actor_id: actorOf(a.agent_id), via: "mcp",
          input: { session: a.session, task: a.task, prefetch: a.prefetch, header_only: a.header_only, ...(progress ? { onPart: ({ part, data }: { part: string, data: unknown }) => progress({ message: `${part}: ${JSON.stringify(data)}` }) } : {}) } }); break;
        case "mentura_write": r = await ask({ venture: a.venture, route: a.route, action: "write", input: a.record, actor: "agent", actor_id: actorOf(a.agent_id), via: "mcp",
          provenance: { derived_from: a.derived_from, decision: a.decision, note: a.note, confidence: a.confidence, agent: Object.fromEntries(Object.entries({ harness, model: a.model, token: ctx?.actor?.token }).filter(([, v]) => v)) } }); break;
        // Setup (EE-083): packages/naive/src/router/orchestration/setup.ts holds the questions; answers are proposals the founder confirms.
        case "mentura_setup": { const m = await import("../../router/orchestration/setup.ts"); const dir = dirArg(a.venture); r = { ok: true, result: { state: await m.state(dir), artifact: await m.artifact(dir) } }; break; }
        case "mentura_setup_answer": r = await (await import("../../router/orchestration/setup.ts")).relay(dirArg(a.venture), { id: a.id, answer: a.answer, agentId: actorOf(a.agent_id), harness, model: a.model } as Parameters<typeof import("../../router/orchestration/setup.ts").relay>[1]); break;
        case "mentura_setup_point": r = await (await import("../../router/orchestration/setup.ts")).point(dirArg(a.venture), { fn: a.function, system: a.system, address: a.address, via: "mcp", actor: "agent", agentId: actorOf(a.agent_id) } as Parameters<typeof import("../../router/orchestration/setup.ts").point>[1]); break;
        case "mentura_frame": r = await (await import("../../engine/frames.ts")).run(dirArg(a.venture), { id: a.frame, text: a.text, lookup: a.lookup, agentId: actorOf(a.agent_id) ?? "frames", harness: harness ?? undefined, model: a.model } as Parameters<typeof import("../../engine/frames.ts").run>[1]); break;
        case "mentura_decisions": {
          r = await ask({ venture: a.venture, route: "governance/decisions", action: "run", actor_id: actorOf(a.agent_id) });
          if (r.ok && a.render?.length) { const render = a.render, res = r.result as { decisions: { render: string }[] }; r.result = { ...res, decisions: res.decisions.filter((d) => render.includes(d.render)) }; }
          break;
        }
        case "mentura_propose_decision": {
          const dir = ventureDir(a.venture);
          r = dir ? propose(dir, a.decision as ProposeInput, { agentId: actorOf(a.agent_id), via: "mcp", harness: harness ?? undefined, model: a.model }) : { ok: false, error: `no venture ${a.venture}` };
          break;
        }
        case "mentura_check": r = await ask({ venture: a.venture, route: a.route, action: "check", ...asWorker }); break;
        case "mentura_template": r = await ask({ route: a.route, action: "template", ...asWorker }); break;
        case "mentura_run": r = progress && a.route !== "system/overview" && a.route !== "system/robots"
          ? await runStreaming({ venture: a.venture, route: a.route, input: { value: a.value, as_is: a.as_is }, actor_id: actorOf(a.agent_id) } as Parameters<typeof runStreaming>[0], progress)
          : await ask({ venture: a.venture, route: a.route, action: "run", actor_id: actorOf(a.agent_id), input: a.value !== undefined || a.as_is ? { ...(a.value !== undefined ? { value: a.value } : {}), ...(a.as_is ? { as_is: true } : {}) } : undefined }); break;
        // The agent specs are TypeScript; Node strips their types here as it does for the router's recipes.ts.
        case "mentura_agent_brief": {
          const dir = a.venture ? ventureDir(a.venture) : null;
          if (a.venture && !dir) { r = { ok: false, error: `no venture ${a.venture}` }; break; }
          const b = (await import("../../engine/agents/brief.ts")).agentBrief(String(a.role ?? ""), dir);
          if (b instanceof Error) { r = { ok: false, error: b.message }; break; }
          if (typeof a.task !== "string" || !a.task.trim()) { r = { ok: true, result: b }; break; }
          const { suggestSkills, withSuggestedSkills } = await import("../../engine/agents/skill-suggest.ts");
          r = { ok: true, result: withSuggestedSkills(b, await suggestSkills(dir, b.role, a.task)) };
          break;
        }
        case "mentura_route_task": {
          const dir = a.venture ? ventureDir(a.venture) : null;
          if (a.venture && !dir) { r = { ok: false, error: `no venture ${a.venture}` }; break; }
          if (Array.isArray(a.functions) && a.functions.length) { r = { ok: true, result: (await import("../../engine/agents/lead-spec.ts")).routeFor({ functions: a.functions, measure: a.measure ?? null, classes: a.classes ?? [] }, dir) }; break; }
          if (typeof a.task !== "string" || !a.task.trim()) { r = { ok: false, error: "give functions, a list of at least one function id, or task, the task in plain words for the judge to label" }; break; }
          // Rule 1 on the judge (EE-257): with no judge or no consent the caller labels the task, as before, and the
          // answer says so. The site's program carries the judge under it (EE-252), and this server is the edge that runs it.
          const { routeTextEffect } = await import("../../engine/classify-task.ts");
          const { runPromise } = await import("../../core/effect/run.ts");
          const { JudgeWithheld } = await import("../../engine/caching.ts");
          try { r = { ok: true, result: await runPromise(routeTextEffect(a.task, dir, { measure: a.measure ?? null })) }; }
          catch (e) { r = { ok: false, error: e instanceof JudgeWithheld ? `the task was not labelled: ${e.message}. Give functions (and classes) yourself, as without a judge` : (e as Error).message }; }
          break;
        }
        case "mentura_run_events": {
          const dir = ventureDir(a.venture);
          if (!dir) { r = { ok: false, error: `no venture ${a.venture}` }; break; }
          const { readRunEvents } = await import("../../engine/run-events.ts");
          const { runPromise } = await import("../../core/effect/run.ts");
          r = { ok: true, result: await runPromise(readRunEvents(dir, String(a.run), Number(a.after ?? 0))) };
          break;
        }
        // Memory search (packages/naive/src/engine/memory-search.ts, build item 10). Every caller here is an agent, so
        // the reach rule applies: the role it acts as is the worker token's, else the one it names, else the
        // environment's, and an agent in no role is given nothing.
        case "mentura_memory_search": {
          const dir = ventureDir(a.venture);
          if (!dir) { r = { ok: false, error: `no venture ${a.venture}` }; break; }
          const { askerFromEnv, searchMemory } = await import("../../engine/memory-search.ts");
          const { runPromise } = await import("../../core/effect/run.ts");
          const asker = { kind: "agent" as const, id: actorOf(a.agent_id) ?? askerFromEnv().id };
          r = { ok: true, result: await runPromise(searchMemory(dir, a.q ?? "", { asker, worker: a.worker ?? null, meeting: a.meeting ?? null })) };
          break;
        }
        case "mentura_library_search": case "mentura_library_facts": case "mentura_library_person": {
          const { libraryRoute } = await import("../api/library.ts");
          const { runPromise } = await import("../../core/effect/run.ts");
          const q = new URLSearchParams(Object.entries({ q: a.q, kind: a.kind, company: a.company, limit: a.limit, concept: a.concept })
            .filter(([, v]) => v !== undefined && v !== "").map(([k, v]): [string, string] => [k, String(v)]));
          const company = encodeURIComponent(a.company ?? "");
          const path = params.name === "mentura_library_search" ? "/library/search"
            : params.name === "mentura_library_person" ? `/library/people/${encodeURIComponent(a.person ?? "")}`
            : a.document ? `/library/companies/${company}/documents/${encodeURIComponent(a.document)}`
            : a.concept ? `/library/companies/${company}/measures` : `/library/companies/${company}`;
          const [, body] = (await runPromise(libraryRoute(path, q))) ?? [404, { ok: false, error: "no library endpoint" }];
          r = body as Reply;
          break;
        }
        default: return fail(-32602, `unknown tool ${params.name}`);
      }
      // A run that needs the person first answers needs_input with the question to ask (packages/naive/src/router/context.ts).
      const needs = r.needs_input as { ask: string } | undefined;
      if (r.ok && needs) return reply({ content: [{ type: "text", text: `Ask the person before running. ${needs.ask}\n${JSON.stringify(r.needs_input, null, 2)}` }], isError: false });
      const extra = ["not_found", "pending_draft", "fix", "deprecated"].some((k) => r[k]);
      const text = r.ok ? (typeof r.result === "string" && !extra ? r.result : JSON.stringify(extra ? r : r.result, null, 2)) : JSON.stringify({ error: r.error, ...(r.fix ? { fix: r.fix } : {}), ...(r.result ? { result: r.result } : {}) }, null, 2);
      return reply({ content: [{ type: "text", text }], isError: !r.ok });
    }
    case "resources/list":
      return reply({ resources: [
        { uri: "mentura://routes", name: "Route table", mimeType: "text/markdown" },
        ...ventures().map((v: { id: string }) => ({ uri: `mentura://${v.id}`, name: `${v.id}: overview`, mimeType: "text/markdown" })),
        ...ventures().flatMap((v: { id: string }) => routes().filter((x: { kind: string, route: string }) => x.kind === "record" && !x.route.endsWith("]")).map((x: { route: string }) => ({ uri: `mentura://${v.id}/${x.route}`, name: `${v.id}: ${x.route}`, mimeType: "application/json" }))),
      ] });
    case "resources/read": {
      const uri = params.uri ?? "";
      if (uri === "mentura://routes") return reply({ contents: [{ uri, mimeType: "text/markdown", text: routesMd() }] });
      const o = uri.match(/^mentura:\/\/([^/]+)$/);
      if (o) { const r = await call({ venture: o[1], route: "system/overview", action: "view", ...asWorker }); return r.ok ? reply({ contents: [{ uri, mimeType: "text/markdown", text: r.result }] }) : fail(-32602, r.error); }
      const m = uri.match(/^mentura:\/\/([^/]+)\/(.+)$/);
      if (!m) return fail(-32602, `unknown resource ${uri}`);
      const r = await call({ venture: m[1], route: m[2], action: "read", ...asWorker });
      if (!r.ok) return fail(-32602, r.error);
      return reply({ contents: [{ uri, mimeType: "application/json", text: JSON.stringify(r.result, null, 2) }] });
    }
    default:
      return id === undefined ? null : fail(-32601, `method not found: ${method}`);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const rl = createInterface({ input: process.stdin });
  // Answers go out in the order requests came in: each line waits for the one before.
  let queue = Promise.resolve();
  rl.on("line", (line) => {
    if (!line.trim()) return;
    queue = queue.then(async () => {
      let msg: Message;
      try { msg = JSON.parse(line) as Message; } catch { process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "parse error" } }) + "\n"); return; }
      let res: unknown;
      try { res = await handle(msg, (n: unknown) => process.stdout.write(JSON.stringify(n) + "\n")); } catch (e) { res = { jsonrpc: "2.0", id: msg.id ?? null, error: { code: -32603, message: String((e as Error).message ?? e) } }; }
      if (res) process.stdout.write(JSON.stringify(res) + "\n");
    });
  });
}
