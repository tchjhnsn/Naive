// Checks each venture's team plan (operations/team-plan.json) against the agent capability register
// (packages/naive/src/functions/human-capital/capabilities/agent-capabilities.json) and decision rights (EE-029). Rules:
//   roles: ids unique; a role not in the role library has a name; an agent occupies only a role the
//     library does not give to a person, or its own.
//   authority: each delegated class exists in the venture's decision rights; its owner is this
//     role; no agent holds an escalate class (those stay with a person).
//   human loops: every task cites a known capability. An agent's task that is cannot, not-allowed
//     or unknown names a human loop, a person role in the plan; can-with-review names one too.
//   recruiting: an open person role needed by the current phase is a role to recruit now; it needs
//     a recruiting entry, and the entry's brief exists (paths relative to the venture folder).
//   routes (robots, EE-032): each glob a role lists matches at least one route.
//   leads (lead agents design, 2026-11-08): a role with a portfolio is a lead. An agent lead
//     lists write routes, and they reach only its own lead plan (operations/lead/<id>), decisions/* and
//     operations/handoff/*, never a function's records. Every lead has a lead plan
//     (operations/leads/<id>.json) that binds it to at least one telos measure; the plan's measures are
//     telos measure ids, its portfolio is within its template's, each bet cites the plan's measures and
//     handoffs that exist. A lead plan whose lead is not a lead fails.
// Also checks the register: ids unique; an entry with a url has a checked date; not-allowed cites
// a decision class that exists; an eval file exists.
// Teams (EE-276, operations/teams/<id>.json, with or without a team plan): teamErrors in
// packages/naive/src/engine/agents/teams.ts. The topology and each interaction mode are Team Topologies' values; every
// seat and a lead role is a known role; a person is in people/people.json; a seat's worker exists and holds the seat's
// role; what a team owns exists, and a record type or a route is owned by one team at most; an interaction names
// another team, never itself, and two teams that name each other name the same mode; every reference resolves.
// Workers on teams (EE-277): workerTeamErrors in the same file. A worker's team exists and seats it, a seat's worker
// names that team, no worker sits on two teams, and each operations/workers/<id>/memory.json names its own worker.
//
//   node packages/naive/src/checks/check-team.ts <workspace or venture dir>

import { isVentureDir, ventureFile } from "../core/venture-paths.ts";
import { measures } from "../engine/canonical.ts";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { AgentCapability, DecisionRights, LeadPlan, TeamPlan, Venture, Worker, WorkerMemory } from "../records/types/records.d.ts";
import { isPersonRole, knownRoles, loadRoles } from "../roles/roles.ts";
import { readTeams, teamErrors, workerTeamErrors } from "../engine/agents/teams.ts";
import { catalog } from "../engine/departments.ts";
import { readDataModel } from "../records/index.ts";

const dir = process.argv[2];
if (!dir) { console.error("usage: node packages/naive/src/checks/check-team.ts <workspace or venture dir>"); process.exit(2); }
const repo = new URL("../../../..", import.meta.url).pathname;
const load = <T>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const walk = (d: string): string[] => [...(isVentureDir(d) ? [d] : []), ...readdirSync(d, { withFileTypes: true })
  .flatMap((e) => e.name === "node_modules" || e.name.startsWith(".") || !e.isDirectory() ? [] : walk(join(d, e.name)))];
const PHASES = ["discovery", "validation", "beachhead", "scale", "platform"];
// The role library (EE-229): a team plan role in it needs no name, and a person role there takes no agent.
const registry = loadRoles();
const template = load<DecisionRights>(join(repo, "packages/naive/template/governance/decision-rights.json"));
const caps = load<AgentCapability>(join(repo, "packages/naive/src/functions/human-capital/capabilities/agent-capabilities.json"));
const errors: string[] = [], warnings: string[] = [], recruitNow: string[] = [];
const { routes, glob: routeGlob } = await import("../records/routes/routes.ts");
const routeList: string[] = routes().map((r: { route: string }) => r.route.replace("[id]", "x"));
// A glob with no wildcard may name one item of a collection, such as operations/lead/growth-lead.
const items: RegExp[] = routes().filter((r: { route: string }) => r.route.includes("[id]")).map((r: { route: string }) => new RegExp(`^${r.route.replace(/[.+^${}()|\\]/g, "\\$&").replace("[id]", "[a-z0-9-]+")}$`));
const reachesRoute = (g: string) => routeList.some((x) => routeGlob(g).test(x)) || items.some((re) => re.test(g));

// What a lead may write: its own plan, decisions and handoffs. Checked against every route a glob reaches.
const leadMayWrite = (id: string, route: string) => route === `operations/lead/${id}` || /^decisions(\/|$)/.test(route) || /^operations\/handoff(\/|$)/.test(route);
const LEAD_WRITES = (id: string) => `its lead plan (operations/lead/${id}), decisions/* and operations/handoff/*`;

const capIds = caps.capabilities.map((c) => c.id);
if (new Set(capIds).size !== capIds.length) errors.push("agent-capabilities.json: duplicate ids");
const templateClasses = new Set(template.classes.map((c) => c.id));
for (const c of caps.capabilities) for (const b of c.basis) {
  if (b.url && !b.checked) errors.push(`agent-capabilities.json: ${c.id} cites a url with no checked date`);
  if (b.eval && !existsSync(join(repo, b.eval))) errors.push(`agent-capabilities.json: ${c.id} eval ${b.eval} not found`);
  if (b.decision_class && !templateClasses.has(b.decision_class)) errors.push(`agent-capabilities.json: ${c.id} cites unknown decision class ${b.decision_class}`);
}
for (const c of caps.capabilities) if (c.status === "not-allowed" && !c.basis.some((b) => b.decision_class)) errors.push(`agent-capabilities.json: ${c.id} is not-allowed but cites no decision class`);
const cap = new Map(caps.capabilities.map((c) => [c.id, c]));

// What the team rules read once: the functions, the record types and every layer's reference ids.
const functionIds = new Set(catalog().map((d) => d.id));
const recordTypes = new Set(readDataModel().records.map((r: { id: string }) => r.id));
const LAYERS = join(repo, "packages/naive/src/records/layers");
const references = new Set(readdirSync(LAYERS).flatMap((l) => {
  const f = join(LAYERS, l, "references/references.json");
  return existsSync(f) ? load<{ references: { id: string }[] }>(f).references.map((r) => r.id) : [];
}));
const jsonIn = (d: string): string[] => existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".json")) : [];

let checked = 0, teamCount = 0;
for (const root of walk(dir)) {
  const v = load<Venture>(ventureFile(root, "venture.json"));
  const teams = readTeams(root);
  const workersDir = ventureFile(root, "operations/workers");
  const workers = new Map(jsonIn(workersDir).map((f) => load<Worker>(join(workersDir, f))).map((w) => [w.id, w]));
  const memories = existsSync(workersDir) ? readdirSync(workersDir, { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(workersDir, e.name, "memory.json")))
    .map((e) => ({ folder: e.name, worker: load<WorkerMemory>(join(workersDir, e.name, "memory.json")).worker })) : [];
  for (const e of workerTeamErrors(teams.map((t) => t.team), workers, memories)) errors.push(`${v.id}/${e}`);
  if (teams.length) {
    teamCount += teams.length;
    const peopleFile = ventureFile(root, "people/people.json");
    for (const e of teamErrors(teams, {
      roles: knownRoles(root), people: existsSync(peopleFile) ? new Set(load<{ people: { id: string }[] }>(peopleFile).people.map((x) => x.id)) : null,
      workers, functions: functionIds, recordTypes, reachesRoute, references,
    })) errors.push(`${v.id}/${e}`);
  }
  const pPath = [ventureFile(root, "people/team-plan.json"), ventureFile(root, "operations/team-plan.json")].find((p) => existsSync(p)) ?? ventureFile(root, "operations/team-plan.json");
  if (!existsSync(pPath)) continue;
  checked++;
  const plan = load<TeamPlan>(pPath), at = `${v.id}/operations/team-plan.json`;
  // The venture's decision rights: the template, tightened by the venture's own file.
  const classes = new Map(template.classes.map((c) => [c.id, c]));
  const own = ventureFile(root, "governance/decision-rights.json");
  if (existsSync(own)) for (const c of load<DecisionRights>(own).classes) classes.set(c.id, { ...classes.get(c.id), ...c });
  const ids = plan.roles.map((r) => r.id);
  if (new Set(ids).size !== ids.length) errors.push(`${at}: duplicate role ids`);
  const persons = new Set(plan.roles.filter((r) => r.occupant === "person").map((r) => r.id));
  // Roles by id: the role library, overlaid by the venture's own governance/roles (as check-delegation.ts reads them).
  const leads = loadRoles(root);
  for (const [id, r] of leads) if (!r.portfolio) leads.delete(id);
  // Telos measures through the canonical core: the goals' measures, else the unmigrated telos's (telos-to-goals keeps the ids).
  const measureIds = new Set<string>(measures(root).map((m: { id: string }) => m.id));
  const leadsDir = ventureFile(root, "operations/leads");
  for (const f of existsSync(leadsDir) ? readdirSync(leadsDir).filter((f) => f.endsWith(".json")) : []) {
    const id = f.slice(0, -5);
    if (!leads.has(id)) errors.push(`${v.id}/operations/leads/${f}: ${id} is not a lead (a role with a portfolio)`);
  }
  for (const r of plan.roles) {
    const reg = registry.get(r.id);
    if (!reg && !r.name) errors.push(`${at}: ${r.id} is not in the role library, so it needs a name`);
    for (const g of [...(r.routes?.read ?? []), ...(r.routes?.write ?? [])]) if (!reachesRoute(g)) errors.push(`${at}: ${r.id} lists route ${g}, which matches no route`);
    if (isPersonRole(reg) && r.occupant === "agent") errors.push(`${at}: ${r.id} is a person's role in the role library; an agent cannot occupy it`);
    for (const a of r.authority ?? []) {
      const c = classes.get(a);
      if (!c) { errors.push(`${at}: ${r.id} holds unknown decision class ${a}`); continue; }
      if (c.owner !== r.id) errors.push(`${at}: ${r.id} holds ${a}, which decision rights give to ${c.owner}`);
      if (r.occupant === "agent" && c.level === "escalate") errors.push(`${at}: ${r.id} is an agent and holds ${a}, an escalate class; a person decides it`);
    }
    const lead = leads.get(r.id);
    if (lead) {
      if (r.occupant === "agent") {
        if (!r.routes?.write) errors.push(`${at}: ${r.id} is a lead and lists no write routes, so it may write every route; a lead writes only ${LEAD_WRITES(r.id)}`);
        for (const g of r.routes?.write ?? []) {
          const beyond = [...routeList, `operations/lead/${r.id}`].filter((x) => routeGlob(g).test(x) && !leadMayWrite(r.id, x));
          if (beyond.length) errors.push(`${at}: ${r.id} is a lead and lists write route ${g}, which reaches ${beyond.slice(0, 3).join(", ")}${beyond.length > 3 ? ` and ${beyond.length - 3} more` : ""}; a lead writes only ${LEAD_WRITES(r.id)}`);
        }
      }
      const lp = ventureFile(root, `operations/leads/${r.id}.json`);
      const lat = `${v.id}/operations/leads/${r.id}.json`;
      if (!existsSync(lp)) errors.push(`${at}: ${r.id} is a lead with no lead plan (operations/leads/${r.id}.json), so it is bound to no telos measure`);
      else {
        const pl = load<LeadPlan>(lp);
        if (pl.lead !== r.id) errors.push(`${lat}: names lead ${pl.lead}, not ${r.id}`);
        if (!pl.measures?.length) errors.push(`${lat}: ${r.id} is bound to no telos measure; a lead with no outcome has no basis for choosing between tasks`);
        for (const m of pl.measures ?? []) if (!measureIds.has(m)) errors.push(`${lat}: measure ${m} is not a telos measure id${measureIds.size ? "" : " (the venture has no measures)"}`);
        // Only roles with a portfolio stay in leads.
        const portfolio = lead.portfolio ?? [];
        for (const f of pl.portfolio ?? []) if (!portfolio.includes(f)) errors.push(`${lat}: portfolio function ${f} is not in ${r.id}'s portfolio (${portfolio.join(", ")})`);
        for (const b of pl.bets ?? []) {
          for (const m of b.measures ?? []) if (!(pl.measures ?? []).includes(m)) errors.push(`${lat}: bet ${b.id} serves measure ${m}, which the plan does not bind`);
          for (const h of b.handoffs ?? []) if (!existsSync(ventureFile(root, `operations/handoffs/${h}.json`))) errors.push(`${lat}: bet ${b.id} cites handoff ${h}, which does not exist`);
        }
      }
    }
    for (const t of r.tasks ?? []) {
      const c = cap.get(t.capability);
      if (!c) { errors.push(`${at}: ${r.id} task cites unknown capability ${t.capability}`); continue; }
      if (r.occupant === "agent" && c.status !== "can") {
        if (!t.human_loop) errors.push(`${at}: ${r.id} does ${t.capability} (${c.status}), so it names a human loop`);
        else if (!persons.has(t.human_loop)) errors.push(`${at}: ${r.id}'s human loop ${t.human_loop} is not a person role in the plan`);
      }
      if (r.occupant === "agent" && c.status === "not-allowed") warnings.push(`${at}: ${r.id} does ${t.capability}, which agents may not do; the agent prepares and ${t.human_loop ?? "a person"} acts`);
    }
    if (r.occupant === "person" && r.status === "open" && PHASES.indexOf(r.needed_by) <= PHASES.indexOf(v.phase)) {
      recruitNow.push(`${v.id}: ${r.id}`);
      const rec = (plan.recruiting ?? []).find((x) => x.role === r.id);
      if (!rec) errors.push(`${at}: ${r.id} is needed now and open, but has no recruiting entry`);
    }
  }
  for (const rec of plan.recruiting ?? []) {
    if (!ids.includes(rec.role)) errors.push(`${at}: recruiting for unknown role ${rec.role}`);
    if (!existsSync(ventureFile(root, rec.brief))) errors.push(`${at}: recruiting brief ${rec.brief} not found (paths are relative to the venture folder)`);
    if (rec.assisted_by && plan.roles.find((r) => r.id === rec.assisted_by)?.occupant !== "agent") warnings.push(`${at}: recruiting for ${rec.role} is assisted by ${rec.assisted_by}, which is not an agent role in the plan`);
  }
}

for (const w of warnings) console.warn(`warning: ${w}`);
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
console.log(`${checked} ventures with a team plan: every agent task has its human loop${recruitNow.length ? `; recruit now: ${recruitNow.join(", ")}` : ""}.${teamCount ? ` ${teamCount} teams: every topology and mode Team Topologies', every seat a known role, every record type and route owned once.` : ""}`);
