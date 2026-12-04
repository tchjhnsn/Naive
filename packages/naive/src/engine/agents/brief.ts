// The brief an MCP client reads to act as a function agent or a lead: the spec from function-spec.ts or lead-spec.ts,
// with the text of the files it points at, so a harness with no plugin can staff the agent. Naive's MCP server answers
// mentura_agent_brief with it. Every path in a brief is relative to the Naive root, never a machine path.
//
//   agentBrief("finance-agent", null)   // { kind: "function-agent", role, spec, instructions: { path, text }, workflows, decisions, env }
//   agentBrief("finance-agent", dir)    // the same, with the venture's activity assignments for finance (EE-173)
//   agentBrief("finance-lead", dir)     // { kind: "lead", role, spec, skill: { path, text }, env, staffed, fix? }
//   agentBrief("finance-worker-dunning", dir)  // { kind: "worker", role, spec (its deployment record and the reach it
//                                       //   still has), instructions (its role's), skills, env, how } (EE-235), with
//                                       //   team (its team's mission, what it owns and its seat) and memory (its own
//                                       //   memory and no other worker's) (EE-277). With an element (EE-302) it also
//                                       //   carries that element's skills and the decision classes its steps raise.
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
import { shippedElementWork } from "../element-graph.ts";
import { WORKERS, functionOfAgent, memoryRoute, readWorker, workerOfAgent, workerReach } from "./reach.ts";
import { readTeam } from "./teams.ts";
import { loadRoles } from "../../roles/roles.ts";
import { nowIso } from "../../platform/clock.ts";

/** A file the brief carries: its path from the Naive root and its whole text. */
export interface BriefFile { readonly path: string, readonly text: string }
/** A JSON file the brief carries: its path from the Naive root and its parsed content. */
export interface BriefJson { readonly path: string, readonly id: string, readonly content: unknown }

/** The scope level an agent acts at (EE-264): the level id, Naive's name for it and one sentence on what it means. */
export interface BriefScope { readonly level: ScopeLevel, readonly name: string, readonly means: string }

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
  /** function agent: the module's decisions.json. */
  readonly decisions?: BriefJson | null,
  /** lead: the template's SKILL.md. */
  readonly skill?: BriefFile | null,
  /** worker: the SKILL.md of each skill its deployment named, from its role's function module (EE-235). With an element (EE-302), the element's skills, so a skill the element does not have is left out. */
  readonly skills?: readonly BriefFile[],
  /** worker with an element (EE-302): the hierarchy id, the skills loaded for it, and the decision classes its steps raise, each with the row from its function's decisions.json. */
  readonly element?: { readonly id: string, readonly skills: readonly BriefFile[], readonly decision_classes: readonly { readonly class: string, readonly level: string, readonly approver?: string, readonly examples?: readonly string[] }[] },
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

/** The rows of a function's decisions.json whose class the element's steps raise. */
function decisionClasses(file: string | null, classes: readonly string[]): { class: string, level: string, approver?: string, examples?: string[] }[] {
  if (!file || !existsSync(file) || !classes.length) return [];
  const parsed = JSON.parse(readFileSync(file, "utf8")) as { rows?: unknown };
  if (!Array.isArray(parsed.rows)) return [];
  const want = new Set(classes);
  const out: { class: string, level: string, approver?: string, examples?: string[] }[] = [];
  for (const row of parsed.rows) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    if (typeof r.class !== "string" || !want.has(r.class) || typeof r.level !== "string") continue;
    const examples = Array.isArray(r.examples) ? r.examples.filter((e): e is string => typeof e === "string") : [];
    out.push({ class: r.class, level: r.level, ...(typeof r.approver === "string" ? { approver: r.approver } : {}), ...(examples.length ? { examples } : {}) });
  }
  return out.sort((a, b) => (a.class < b.class ? -1 : a.class > b.class ? 1 : 0));
}

/** The scope level a brief built for dir declares (EE-264). With no folder the agent works in a session of its own, so local. */
export function briefScope(dir: string | null): BriefScope {
  const level: ScopeLevel = dir ? scopeOf(dir) : "local";
  return { level, name: SCOPE_NAME[level], means: SCOPE_MEANS[level] };
}

/** Every role a brief exists for: each `<function>-agent` in departments.json order, then each lead. */
export function agentRoles(): string[] {
  return [...functionIds().map((f) => `${f}-agent`), ...leadIds()];
}

const phaseOf = (dir: string | null): Phase => {
  if (!dir) return "discovery";
  try { return (JSON.parse(readFileSync(join(dir, "venture.json"), "utf8")) as { phase?: Phase }).phase ?? "discovery"; }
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
  if (fn && (functionIds() as string[]).includes(fn)) {
    const s = functionAgent(fn);
    const assigned = dir ? assignmentsFor(dir, fn) : null;
    const workflows = s.workflows.map((w) => json(join(s.module, "workflows", `${w}.json`), w)).filter((w): w is BriefJson => !!w)
      .map((w) => (assigned ? { ...w, content: assignedSteps(w.content, assigned.record, assigned.activities) } : w));
    return {
      kind: "function-agent", role: s.role, scope,
      spec: { ...s, module: rel(s.module), instructions: s.instructions ? rel(s.instructions) : null, decisions: s.decisions ? rel(s.decisions) : null },
      instructions: text(s.instructions), workflows, decisions: json(s.decisions, "decisions"),
      ...(assigned ? { assignments: assigned.activities } : {}),
      env: { MENTURA_ACTOR_ID: s.role }, team_plan_entry: teamPlanEntry(s, phase), ...staffing(s.role),
      how: `Act as ${s.role}: follow instructions, read foundation/telos and foundation/goals first and name which goal the run serves, run a workflow's steps in order (a step with consider is optional: run it only when its when condition holds or a person asks, and otherwise say you considered it and why you did not run it), reach the workflow's goal and stop only when its done_criteria pass, raise a question in decisions/* when the decision matrix says escalate, and write only the routes in spec.writes. Ask the person what only they can know; when no one answers, record the gap as an assumption on the record and never write a guess as a fact. Cite the record behind every claim. Skill paths under /function/ are relative to spec.module.${assigned?.activities.length ? " Some of your activities have a rule, from the venture's own assignments or by default from the activity's kind: follow the rule of each entry in assignments, and of a step's assignment." : ""}`,
    };
  }
  // A digital worker (EE-235): its spec is its deployment record, its instructions its role's, and its reach what the
  // router will still give it now. It is only a deployment in a venture, so without a venture folder there is no brief.
  if (workerOfAgent(role)) {
    const rec = readWorker(dir, role);
    if (!rec) return new Error(`no worker ${role}${dir ? ` in this venture: its record would be ${WORKERS}/${role}.json` : ": name the venture it was deployed in with --venture"}`);
    const r = loadRoles(dir ?? undefined).get(rec.role);
    const wfn = functionOfAgent(rec.role) ?? (r?.function && (functionIds() as string[]).includes(r.function) ? r.function : null);
    const p = wfn ? functionAgent(wfn) : null;
    const { writes, gone } = workerReach(rec, dir, nowIso());
    const work = rec.element ? shippedElementWork(rec.element) : null;
    const named = new Set(work ? work.skills : rec.skills ?? []);
    const skills = p ? p.skills.filter((s) => named.has(s.name)).map((s) => text(join(p.module, `${s.path.replace("/function/", "")}SKILL.md`))).filter((f): f is BriefFile => !!f) : [];
    const decision_classes = work && p ? decisionClasses(p.decisions, work.decisionClasses) : [];
    const element = work && rec.element ? { id: rec.element, skills, decision_classes } : undefined;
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
    const onElement = element ? ` You are element ${element.id}. Load its skills (${element.skills.map((s) => s.path).join(", ") || "none named"}) and raise only its decision classes (${element.decision_classes.map((c) => c.class).join(", ") || "none"}).` : "";
    return {
      kind: "worker", role: rec.id, scope,
      spec: { ...rec, writes, ...(p ? { label: p.label, charter: p.charter, module: rel(p.module) } : {}), ...(gone ? { reach_gone: gone } : {}) },
      instructions, skills, ...(element ? { element } : {}), team, memory, env: { MENTURA_ACTOR_ID: rec.id }, ...staffing(rec.id),
      how: `Act as ${rec.id}, a digital worker deployed as ${rec.role} by ${rec.deployed_by}, sponsored by ${rec.sponsor}${task ? `, for one task: ${/[.!?]$/.test(task) ? task : `${task}.`} Do that task and nothing else` : ". Do the role's work"}, hand anything beyond it back to ${rec.deployed_by}, and write only the routes in spec.writes and your own memory.${onElement}${onTeam} Read your memory first (${memoryRoute(rec.id)}${memory ? `, ${memory.entries.length} entr${memory.entries.length === 1 ? "y" : "ies"}` : ", empty so far"}); when you learn something your work will need again, add a dated entry there citing its source. It is yours alone: no other worker reads or writes it. ${gone ? `Your reach is gone because ${gone}, so every write is refused: tell ${rec.deployed_by}.` : rec.expires ? `Your reach ends at ${rec.expires}, after which every write is refused.` : "Your reach lasts until a person suspends or ends you."} It is never wider than ${rec.role}'s reach or ${rec.deployed_by}'s${element ? ` or what element ${element.id} writes` : ""}.`,
    };
  }
  if ((leadIds() as string[]).includes(role)) {
    const l = leadAgent(role);
    const skillFile = l.skill ? join(l.skill, "SKILL.md") : null;
    return {
      kind: "lead", role: l.role, scope, spec: { ...l, skill: l.skill ? rel(l.skill) : null },
      skill: text(skillFile), env: { MENTURA_ACTOR_ID: l.role }, team_plan_entry: leadTeamPlanEntry(l, phase), ...staffing(l.role),
      how: `Act as ${l.role}: read the skill, plan and verify cross-function work for ${l.portfolio.join(", ")} against the telos measures your lead plan binds, hand work to their function agents as handoffs (mentura_route_task says who takes a task), verify what comes back and never your own work, and write only the routes in spec.writes. A one-way door or a never-redelegated class is a person's, however your plan ranks it.`,
    };
  }
  return new Error(`no agent ${role}: the roles are ${agentRoles().join(", ")}`);
}
