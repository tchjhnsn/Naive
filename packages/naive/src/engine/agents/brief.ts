// The brief an MCP client reads to act as a function agent or a lead: the spec from function-spec.ts or lead-spec.ts,
// with the text of the files it points at, so a harness with no plugin can staff the agent. Naive's MCP server answers
// mentura_agent_brief with it. Every path in a brief is relative to the Naive root, never a machine path.
//
//   agentBrief("finance-agent", null)   // { kind: "function-agent", role, spec, instructions: { path, text }, workflows, decisions, rights, tools, env }
//   agentBrief("finance-agent", dir)    // the same, with the venture's activity assignments for finance (EE-173)
//   agentBrief("finance-lead", dir)     // { kind: "lead", role, spec, skill: { path, text }, env, staffed, fix? }
//   agentBrief("finance-worker-dunning", dir)  // { kind: "worker", role, spec (its deployment record and the reach it
//                                       //   still has), instructions (its role's), skills, env, how } (EE-235), with
//                                       //   team (its team's mission, what it owns and its seat) and memory (its own
//                                       //   memory and no other worker's) (EE-277)
//   briefScope(dir)                     // { level, name, means }: the scope level the agent acts at (EE-264), from
//                                       //   scopeOf(dir), and local when there is no folder. Every brief carries it as scope
//   agentRoles()                        // every role a brief exists for: each <function>-agent, then each lead. A
//                                       //   digital worker is not listed: it lives in one venture, not in Naive's data

import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import type { ScopeLevel } from "../../core/scope.ts";
import { SCOPE_NAME, scopeOf } from "../../core/scope.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { roleOf } from "../../platform/access.ts";
import type { AssignedActivity } from "./assignments.ts";
import { assignedSteps, assignmentsFor } from "./assignments.ts";
import type { Phase, TeamPlanRole } from "./function-spec.ts";
import { functionAgent, functionIds, naivePath, teamPlanEntry } from "./function-spec.ts";
import { leadAgent, leadIds, leadTeamPlanEntry } from "./lead-spec.ts";
import { Effect } from "effect";
import { runSync } from "../../core/effect/run.ts";
import { elementWork, shippedGraph } from "../element-graph.ts";
import { WORKERS, functionOfAgent, memoryRoute, readWorker, workerOfAgent, workerReach } from "./reach.ts";
import { rightsOf, toolingOf, type Rights } from "../permissions.ts";
import { readConnections, toolFills, toolGaps, toolReach, toolsOf, type ConnectionFacts, type DeclaredTools, type Need, type ToolsSource } from "../role-tools.ts";
import { readTeam } from "./teams.ts";
import { loadRoles } from "../../roles/roles.ts";
import { nowIso } from "../../platform/clock.ts";

/** A file the brief carries: its path from the Naive root and its whole text. */
export interface BriefFile { readonly path: string, readonly text: string }
/** A JSON file the brief carries: its path from the Naive root and its parsed content. */
export interface BriefJson { readonly path: string, readonly id: string, readonly content: unknown }

/** The scope level an agent acts at (EE-264): the level id, Naive's name for it and one sentence on what it means. */
export interface BriefScope { readonly level: ScopeLevel, readonly name: string, readonly means: string }

/** One tool the role declares (EE-311), with the business's connections that answer it. */
export interface BriefTool {
  readonly need: Need,
  /** The capability cluster the entry names, or null when it names a tool kind. */
  readonly cluster: string | null,
  /** The tool kind the entry names, or null when it names a cluster. A kind is answered by no connection. */
  readonly tool_kind: string | null,
  /** Why the role needs it, where the declaration says so. */
  readonly why: string | null,
  /** The business's connections of that cluster, in id order, whatever their state. */
  readonly connections: readonly string[],
  /** The ones a person has connected (EE-310). */
  readonly connected: readonly string[],
  /** The connected ones the role's permission record admits, which are the only ones it may reach. */
  readonly usable: readonly string[],
  /** Whether a connection the role may use answers it. */
  readonly filled: boolean,
}

/** The tools a role declares and what the business has for them (EE-311). */
export interface BriefTools {
  /** Whether the tools are the role's own, its function's clusters, its portfolio's, or none. */
  readonly source: ToolsSource,
  /** The file they were read from, relative to the Naive root; null when the role declares none. */
  readonly from: string | null,
  readonly entries: readonly BriefTool[],
  /** The required entries nothing the role may use answers, as one sentence each. */
  readonly gaps: readonly string[],
  /** The connection ids the role's permission record names; null when the business has configured none. */
  readonly configured: readonly string[] | null,
  /** Whether a business folder was named. Without one no connection can be read, so nothing is answered and nothing is a gap. */
  readonly business: boolean,
}

export interface AgentBrief {
  readonly kind: "function-agent" | "lead" | "worker",
  readonly role: string,
  /** The scope level the agent acts at, declared before anything else it does. */
  readonly scope: BriefScope,
  /** The spec with every machine path made relative to the Naive root. */
  readonly spec: Record<string, unknown>,
  /** function agent: the module's agent.md. */
  readonly instructions?: BriefFile | null,
  /** function agent: each workflows/<id>.json. With a venture, a step whose activity it has assigned, or whose kind gives a default, carries `assignment`. */
  readonly workflows?: readonly BriefJson[],
  /** function agent, with a venture: the function's activities the venture has assigned and the ones a person performs by default for their kind (EE-179), each with the rule to follow. */
  readonly assignments?: readonly AssignedActivity[],
  /** function agent: the module's decisions.json, the classes its work raises with the examples a founder would say. */
  readonly decisions?: BriefJson | null,
  /** function agent and worker: the decision rights in force (EE-309), from the role's permission record when the business keeps an active one that names them, else the framework's default. `source` says which. */
  readonly rights?: Rights | null,
  /** The tools the role declares beside its skill (EE-311), each with the business's connections that answer it and whether the role may use one. A role that declares and derives none has no entries. */
  readonly tools?: BriefTools | null,
  /** lead: the template's SKILL.md. */
  readonly skill?: BriefFile | null,
  /** worker: the SKILL.md of each skill its deployment named, from its role's function module (EE-235). With an element (EE-302), the skills that element's steps name. */
  readonly skills?: readonly BriefFile[],
  /** worker that names an element (EE-302): the hierarchy id, the skills its steps name and the decision classes they raise, from the element graph. Classes are empty when the steps raise none. */
  readonly element?: { readonly id: string, readonly skills: readonly string[], readonly classes: readonly string[] } | null,
  /** worker on a team (EE-277): the team it works on, its topology, mission, what it owns, its lead, the seat the worker holds and how it works with other teams. */
  readonly team?: { readonly id: string, readonly name: string, readonly topology: string, readonly mission: string, readonly owns: Record<string, readonly string[] | undefined>, readonly lead: Record<string, string | undefined>, readonly seat: string | null, readonly interactions: readonly { team: string, mode: string }[] } | null,
  /** worker: its own memory (EE-277), operations/workers/<id>/memory.json, with its route; null when it has none yet. Never another worker's. */
  readonly memory?: { readonly route: string, readonly path: string, readonly entries: readonly { at: string, by: string, text: string, source: string }[] } | null,
  /** The environment to act under, so every write through the CLI or router is the role's. */
  readonly env: { readonly MENTURA_ACTOR_ID: string },
  /** The team-plan entry a person adds so a venture staffs the role. The agent never writes it. A worker has none: its reach is its deployment record, not the plan. */
  readonly team_plan_entry?: TeamPlanRole,
  /** With a venture: whether its team plan has the role as an agent's. */
  readonly staffed?: boolean,
  readonly how: string,
}

const root = naivePath("");
const rel = (p: string): string => relative(root, p);
const text = (p: string | null): BriefFile | null => (p && existsSync(p) ? { path: rel(p), text: readFileSync(p, "utf8") } : null);
const json = (p: string | null, id: string): BriefJson | null => (p && existsSync(p) ? { path: rel(p), id, content: JSON.parse(readFileSync(p, "utf8")) as unknown } : null);

// One sentence per level: where the agent inherits from, what it may do to an inherited rule and how far its own settings reach.
const SCOPE_MEANS: Readonly<Record<ScopeLevel, string>> = Object.freeze({
  global: "You act for the whole workspace: what you set here flows down to every venture in it, and a venture may tighten it but never loosen it.",
  project: "You act for one venture: it inherits the workspace's settings and rules, you may tighten them for this venture but never loosen them, and what you set flows down to the ventures it holds and to every working copy and session.",
  local: "You act for this working copy or session alone: it inherits every setting and rule from the venture and the workspace above it, you may tighten one for this run but never loosen it, and what you set reaches no wider than this run.",
});

/** The scope level a brief built for dir declares (EE-264). With no folder the agent works in a session of its own, so local. */
export function briefScope(dir: string | null): BriefScope {
  const level: ScopeLevel = dir ? scopeOf(dir) : "local";
  return { level, name: SCOPE_NAME[level], means: SCOPE_MEANS[level] };
}

/**
 * The tools one role declares and what this business has for them (EE-311). `toolsOf` in role-tools.ts has the
 * fallback: the role's own `tools`, else its function's clusters, else its portfolio's, else none. The connections
 * are the business's, and `configured` is its permission record's list, so an entry's `usable` is what the role may
 * actually reach: the connected connections of that cluster the record admits, or every connected one where the
 * business has configured nothing. A tool kind names no connection, so it is never answered: it says what sort of
 * tool the role wants. `toolReach` and `toolGaps` beside them are the rules, so the brief and
 * check-connections.ts say the same thing about the same facts. The declared tools, the connections and `configured`
 * are read by the caller (`toolsOf`, `readConnections` and `toolingOf` in ../permissions.ts) at its own Effect edge; with no business folder there are no connections to read, so there
 * are no gaps either, and `business` says which case it is.
 */
export function briefTools(role: string, dir: string | null, read: { readonly declared: DeclaredTools, readonly connections: readonly ConnectionFacts[], readonly configured: readonly string[] | null }): BriefTools {
  const { declared, configured } = read;
  const reach = toolReach(toolFills(declared, read.connections), configured);
  const entries: BriefTool[] = reach.map((e) => ({
    need: e.need, cluster: e.cluster, tool_kind: e.tool_kind, why: e.entry.why ?? null,
    connections: e.connections, connected: e.connected, usable: e.usable, filled: e.filled,
  }));
  return { source: declared.source, from: declared.from, entries, gaps: dir ? toolGaps(role, reach) : [], configured, business: !!dir };
}

/**
 * What a brief's `how` says about tools (EE-311): which of the role's declared tools it may reach in this business,
 * and that one it cannot reach is work to do in records or for a person. Empty when the role declares none, so a
 * brief says nothing about tools the role never asked for.
 */
export function toolSentence(role: string, tools: BriefTools): string {
  if (!tools.entries.length) return "";
  const declared = [...new Set(tools.entries.map((e) => e.cluster ?? e.tool_kind).filter((t): t is string => !!t))];
  if (!tools.business) return `The tools you need are ${declared.join(", ")} (tools); which of them a business has connected is read in that business, so name it.`;
  const usable = [...new Set(tools.entries.flatMap((e) => e.usable))].sort();
  const have = usable.length
    ? `Of the tools you need, you may reach ${usable.join(", ")} (tools), and no other outside tool.`
    : "You may reach no outside tool in this business (tools).";
  const missing = tools.gaps.length
    ? ` ${tools.gaps.length} tool${tools.gaps.length === 1 ? "" : "s"} ${role} requires ${tools.gaps.length === 1 ? "is" : "are"} not there: say so, do what you can in records, and ask a person to connect one rather than reaching a tool another way.`
    : "";
  return `${have}${missing}`;
}

/** `toolSentence` as a `how` reads it: one space before it, or nothing at all. */
const toolText = (role: string, tools: BriefTools): string => {
  const said = toolSentence(role, tools);
  return said ? ` ${said}` : "";
};

/** Every role a brief exists for: each `<function>-agent` in departments.json order, then each lead. */
export function agentRoles(): string[] {
  return [...functionIds().map((f) => `${f}-agent`), ...leadIds()];
}

const phaseOf = (dir: string | null): Phase => {
  if (!dir) return "discovery";
  try { return (JSON.parse(readFileSync(ventureFile(dir, "venture.json"), "utf8")) as { phase?: Phase }).phase ?? "discovery"; }
  catch { return "discovery"; }
};

/**
 * The brief for one role, or an Error naming every valid role when no function agent or lead has it. With a venture
 * folder, staffed says whether its team plan has the role as an agent's.
 */
export function agentBrief(role: string, dir: string | null): AgentBrief | Error {
  const phase = phaseOf(dir);
  const scope = briefScope(dir);
  const staffing = (r: string): { staffed?: boolean } => (dir ? { staffed: (roleOf(dir, r) as { occupant?: string } | null)?.occupant === "agent" } : {});
  const fn = /^(.+)-agent$/.exec(role)?.[1];
  const isFunctionAgent = !!fn && (functionIds() as string[]).includes(fn);
  // The one edge where this synchronous brief runs Effect programs: the decision rights in force (EE-309) for a function
  // agent or a worker's role, the tooling configured for the role (EE-311), and for a worker deployed for an element
  // the shipped graph it reads its work from.
  const worker = !isFunctionAgent && workerOfAgent(role) ? readWorker(dir, role) : null;
  const rightsRole = isFunctionAgent ? role : worker?.role ?? null;
  const read = runSync(Effect.all({
    rights: rightsRole ? rightsOf(dir, rightsRole) : Effect.succeed(null),
    tooling: toolingOf(dir, worker?.role ?? role),
    declared: toolsOf(worker?.role ?? role, dir),
    connections: readConnections(dir),
    graph: worker?.element ? shippedGraph() : Effect.succeed(null),
  }));
  const toolRead = { declared: read.declared, connections: read.connections, configured: read.tooling.connections };
  if (fn && isFunctionAgent) {
    const s = functionAgent(fn);
    const assigned = dir ? assignmentsFor(dir, fn) : null;
    const tools = briefTools(s.role, dir, toolRead);
    const workflows = s.workflows.map((w) => json(join(s.module, "workflows", `${w}.json`), w)).filter((w): w is BriefJson => !!w)
      .map((w) => (assigned ? { ...w, content: assignedSteps(w.content, assigned.record, assigned.activities) } : w));
    return {
      kind: "function-agent", role: s.role, scope,
      spec: { ...s, module: rel(s.module), instructions: s.instructions ? rel(s.instructions) : null, decisions: s.decisions ? rel(s.decisions) : null },
      instructions: text(s.instructions), workflows, decisions: json(s.decisions, "decisions"), rights: read.rights, tools,
      ...(assigned ? { assignments: assigned.activities } : {}),
      env: { MENTURA_ACTOR_ID: s.role }, team_plan_entry: teamPlanEntry(s, phase), ...staffing(s.role),
      how: `Act as ${s.role}: follow instructions, read foundation/telos and foundation/goals first and name which goal the run serves, run a workflow's steps in order (a step with consider is optional: run it only when its when condition holds or a person asks, and otherwise say you considered it and why you did not run it), reach the workflow's goal and stop only when its done_criteria pass, raise a question in decisions/* when your decision rights say escalate and bring a recommendation to the approver when they say recommend-approve (rights, which are this business's permission configuration for you when it keeps one and the framework's default otherwise), and write only the routes in spec.writes. Ask the person what only they can know; when no one answers, record the gap as an assumption on the record and never write a guess as a fact. Cite the record behind every claim. Skill paths under /function/ are relative to spec.module.${assigned?.activities.length ? " Some of your activities have a rule, from the venture's own assignments or by default from the activity's kind: follow the rule of each entry in assignments, and of a step's assignment." : ""}${toolText(s.role, tools)}`,
    };
  }
  // A digital worker (EE-235): its spec is its deployment record, its instructions its role's, and its reach what the
  // router will still give it now. It is only a deployment in a venture, so without a venture folder there is no brief.
  if (workerOfAgent(role)) {
    const rec = worker;
    if (!rec) return new Error(`no worker ${role}${dir ? ` in this venture: its record would be ${WORKERS}/${role}.json` : ": name the venture it was deployed in with --venture"}`);
    const r = loadRoles(dir ?? undefined).get(rec.role);
    const wfn = functionOfAgent(rec.role) ?? (r?.function && (functionIds() as string[]).includes(r.function) ? r.function : null);
    const p = wfn ? functionAgent(wfn) : null;
    const { writes, gone } = workerReach(rec, dir, nowIso());
    // The element's skills and decision classes are the graph's step facts (EE-302). Skill and decision-class nodes are not built.
    const facts = rec.element && read.graph ? elementWork(read.graph, rec.element) : null;
    const element = rec.element ? { id: rec.element, skills: facts?.skills ?? [], classes: facts?.classes ?? [] } : null;
    const named = new Set(element ? element.skills : (rec.skills ?? []));
    const skills = p ? p.skills.filter((s) => named.has(s.name)).map((s) => text(join(p.module, `${s.path.replace("/function/", "")}SKILL.md`))).filter((f): f is BriefFile => !!f) : [];
    const instructions = functionOfAgent(rec.role) && p ? text(p.instructions) : text(r?.skill ? naivePath(r.skill) : null);
    const task = rec.task?.trim();
    // Its team (EE-277): the one the record names, read fresh. Its memory: its own file, never another worker's.
    const t = rec.team && dir ? readTeam(dir, rec.team) : null;
    const owned = t ? [...(t.owns.functions ?? []).map((f) => `function ${f}`), ...(t.owns.record_types ?? []).map((r) => `record type ${r}`), ...(t.owns.routes ?? []).map((r) => `route ${r}`)] : [];
    const team = t ? { id: t.id, name: t.name, topology: t.topology, mission: t.mission, owns: { ...t.owns }, lead: { ...t.lead },
      seat: t.members.find((m) => m.worker === rec.id)?.why ?? null, interactions: (t.interactions ?? []).map((x) => ({ team: x.team, mode: x.mode })) } : null;
    const memFile = dir ? ventureFile(dir, `${WORKERS}/${rec.id}/memory.json`) : null;
    const memory = memFile && existsSync(memFile)
      ? { route: memoryRoute(rec.id), path: `${WORKERS}/${rec.id}/memory.json`, entries: (JSON.parse(readFileSync(memFile, "utf8")) as { entries?: { at: string, by: string, text: string, source: string }[] }).entries ?? [] } : null;
    const onTeam = t ? ` You are on the ${t.name} team (${t.id}), a ${t.topology} team: ${/[.!?]$/.test(t.mission) ? t.mission : `${t.mission}.`} Work on what the team owns (${owned.join(", ") || "nothing named yet"}) and hand anything outside it to the team or role that owns it.` : "";
    const workerTools = briefTools(rec.role, dir, toolRead);
    const onElement = element ? ` You are element ${element.id}. You raise only the decision classes its steps raise (${element.classes.length ? element.classes.join(", ") : "none"}).${facts ? "" : " The graph has no such element, so it gives you no route."}` : "";
    return {
      kind: "worker", role: rec.id, scope,
      spec: { ...rec, writes, ...(p ? { label: p.label, charter: p.charter, module: rel(p.module) } : {}), ...(gone ? { reach_gone: gone } : {}) },
      instructions, skills, ...(element ? { element } : {}), rights: read.rights, tools: workerTools, team, memory, env: { MENTURA_ACTOR_ID: rec.id }, ...staffing(rec.id),
      how: `Act as ${rec.id}, a digital worker deployed as ${rec.role} by ${rec.deployed_by}, sponsored by ${rec.sponsor}${task ? `, for one task: ${/[.!?]$/.test(task) ? task : `${task}.`} Do that task and nothing else` : ". Do the role's work"}, hand anything beyond it back to ${rec.deployed_by}, and write only the routes in spec.writes and your own memory.${onElement}${onTeam} Read your memory first (${memoryRoute(rec.id)}${memory ? `, ${memory.entries.length} entr${memory.entries.length === 1 ? "y" : "ies"}` : ", empty so far"}); when you learn something your work will need again, add a dated entry there citing its source. It is yours alone: no other worker reads or writes it. ${gone ? `Your reach is gone because ${gone}, so every write is refused: tell ${rec.deployed_by}.` : rec.expires ? `Your reach ends at ${rec.expires}, after which every write is refused.` : "Your reach lasts until a person suspends or ends you."} It is never wider than ${rec.role}'s reach or ${rec.deployed_by}'s${element ? `, or than the routes element ${element.id}'s steps write` : ""}.${toolText(rec.role, workerTools)}`,
    };
  }
  if ((leadIds() as string[]).includes(role)) {
    const l = leadAgent(role);
    const skillFile = l.skill ? join(l.skill, "SKILL.md") : null;
    const leadTools = briefTools(l.role, dir, toolRead);
    return {
      kind: "lead", role: l.role, scope, spec: { ...l, skill: l.skill ? rel(l.skill) : null },
      skill: text(skillFile), tools: leadTools, env: { MENTURA_ACTOR_ID: l.role }, team_plan_entry: leadTeamPlanEntry(l, phase), ...staffing(l.role),
      how: `Act as ${l.role}: read the skill, plan and verify cross-function work for ${l.portfolio.join(", ")} against the telos measures your lead plan binds, hand work to their function agents as handoffs (mentura_route_task says who takes a task), verify what comes back and never your own work, and write only the routes in spec.writes. A one-way door or a never-redelegated class is a person's, however your plan ranks it.${toolText(l.role, leadTools)}`,
    };
  }
  return new Error(`no agent ${role}: the roles are ${agentRoles().join(", ")}`);
}
