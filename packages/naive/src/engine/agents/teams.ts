// Teams (EE-276): a venture's teams as Team Topologies defines them, one record each at
// <venture>/operations/teams/<id>.json (record type team, route operations/teams/[id]). A team has one of four
// topologies, a mission, what it owns (its bounded context), a lead, its seats and its interactions with other teams in
// one of three modes. This file reads the records and holds the rules over them, pure, so check-team.ts and anything
// that seats a worker read one list.
//
//   readTeams(dir)                 // [{ file, team }] in file order; none when the folder is missing
//   readTeam(dir, "record-store")  // one team, or null
//   teamErrors(teams, ctx)         // every rule a set of teams breaks, as one line each
//   vacantSeat(team, role, ended)  // the index of a seat of that role no one holds (or an ended worker held), or -1
//   workerTeamErrors(teams, workers, memories)  // a worker and its team agree, and each memory is its worker's (EE-277)

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ventureFile } from "../../core/venture-paths.ts";
import type { Team, Worker } from "../../records/types/records.d.ts";

/** Where a venture keeps its teams. */
export const TEAMS = "operations/teams";

/** Team Topologies' four team types and three interaction modes, as the schema lists them. */
export const TOPOLOGIES = ["stream-aligned", "platform", "enabling", "complicated-subsystem"] as const;
export const MODES = ["collaboration", "x-as-a-service", "facilitating"] as const;

/** One venture's team, or null when it has none by that id. Read fresh. */
export function readTeam(dir: string | null | undefined, id: string): Team | null {
  if (!dir) return null;
  const file = ventureFile(dir, `${TEAMS}/${id}.json`);
  if (!existsSync(file)) return null;
  const t = JSON.parse(readFileSync(file, "utf8")) as Team;
  return t.id === id ? t : null;
}

/** The venture's teams with their file names, sorted by file. A missing folder is none. */
export function readTeams(dir: string): { file: string, team: Team }[] {
  const folder = ventureFile(dir, TEAMS);
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((f) => f.endsWith(".json")).sort()
    .map((file) => ({ file, team: JSON.parse(readFileSync(join(folder, file), "utf8")) as Team }));
}

/** What the rules need to know, read before them so they are pure. */
export interface TeamContext {
  /** Every role id the library and the venture's governance/roles hold. */
  readonly roles: ReadonlySet<string>,
  /** The ids in people/people.json, or null when the venture keeps none. */
  readonly people: ReadonlySet<string> | null,
  /** The venture's digital workers, by id. */
  readonly workers: ReadonlyMap<string, Worker>,
  /** The function ids in departments.json. */
  readonly functions: ReadonlySet<string>,
  /** The record type ids in the data model. */
  readonly recordTypes: ReadonlySet<string>,
  /** Whether a glob matches at least one route. */
  readonly reachesRoute: (glob: string) => boolean,
  /** Every reference id the layers hold. */
  readonly references: ReadonlySet<string>,
}

/**
 * Every rule the teams break, one line each, prefixed by the team's file: the id is the file name; the topology and
 * each interaction mode are Team Topologies' values; every seat and a lead role is a known role; a person is in
 * people/people.json; a seat's worker exists and holds the seat's role; what a team owns exists, and a record type or a
 * route is owned by one team at most; an interaction names another team that exists, never itself, once, and two
 * teams that name each other name the same mode; every reference resolves.
 */
export function teamErrors(teams: readonly { file: string, team: Team }[], ctx: TeamContext): string[] {
  const errors: string[] = [];
  const byId = new Map(teams.map(({ team }) => [team.id, team]));
  const person = (at: string, what: string, id: string) => {
    if (!ctx.people) errors.push(`${at}: ${what} names person ${id}, but the venture keeps no people/people.json`);
    else if (!ctx.people.has(id)) errors.push(`${at}: ${what} names person ${id}, who is not in people/people.json`);
  };
  const owner = new Map<string, string>();
  for (const { file, team: t } of teams) {
    const at = `${TEAMS}/${file}`;
    if (`${t.id}.json` !== file) errors.push(`${at}: id ${t.id} is not the file name`);
    if (!(TOPOLOGIES as readonly string[]).includes(t.topology)) errors.push(`${at}: topology ${String(t.topology)} is not one of ${TOPOLOGIES.join(", ")}`);
    if (t.lead.role !== undefined && !ctx.roles.has(t.lead.role)) errors.push(`${at}: lead ${t.lead.role} is not a role in the library or the venture`);
    if (t.lead.person !== undefined) person(at, "the lead", t.lead.person);
    for (const [i, m] of t.members.entries()) {
      const seat = `seat ${i + 1} (${m.seat})`;
      if (!ctx.roles.has(m.seat)) errors.push(`${at}: ${seat} is not a role in the library or the venture`);
      if (m.person !== undefined) person(at, seat, m.person);
      if (m.worker !== undefined) {
        const w = ctx.workers.get(m.worker);
        if (!w) errors.push(`${at}: ${seat} names worker ${m.worker}, which has no operations/workers/${m.worker}.json`);
        else if (w.role !== m.seat) errors.push(`${at}: ${seat} names worker ${m.worker}, which was deployed as ${w.role}, not ${m.seat}`);
      }
    }
    for (const f of t.owns.functions ?? []) if (!ctx.functions.has(f)) errors.push(`${at}: owns function ${f}, which is not in departments.json`);
    for (const r of t.owns.record_types ?? []) {
      if (!ctx.recordTypes.has(r)) errors.push(`${at}: owns record type ${r}, which is not in the data model`);
      const prior = owner.get(`record type ${r}`);
      if (prior) errors.push(`${at}: owns record type ${r}, which ${prior} owns too; a record type belongs to one team`);
      else owner.set(`record type ${r}`, t.id);
    }
    for (const g of t.owns.routes ?? []) {
      if (!ctx.reachesRoute(g)) errors.push(`${at}: owns route ${g}, which matches no route`);
      const prior = owner.get(`route ${g}`);
      if (prior) errors.push(`${at}: owns route ${g}, which ${prior} owns too; a route belongs to one team`);
      else owner.set(`route ${g}`, t.id);
    }
    const named = new Set<string>();
    for (const x of t.interactions ?? []) {
      if (!(MODES as readonly string[]).includes(x.mode)) errors.push(`${at}: interaction with ${x.team} has mode ${String(x.mode)}, not one of ${MODES.join(", ")}`);
      if (x.team === t.id) { errors.push(`${at}: interacts with itself; an interaction is between two teams`); continue; }
      if (named.has(x.team)) errors.push(`${at}: names ${x.team} twice; two teams interact in one mode at a time`);
      named.add(x.team);
      const other = byId.get(x.team);
      if (!other) { errors.push(`${at}: interacts with ${x.team}, which is not a team of the venture`); continue; }
      const back = (other.interactions ?? []).find((y) => y.team === t.id);
      if (back && back.mode !== x.mode && t.id < other.id) errors.push(`${at}: names ${x.team} as ${x.mode}, but ${x.team} names it as ${back.mode}; two teams interact in one mode`);
    }
    for (const r of t.references ?? []) if (!ctx.references.has(r)) errors.push(`${at}: reference ${r} is not a reference id in a layer's references.json`);
  }
  return errors;
}

/**
 * The first seat of `role` on the team that no one holds, or that a worker now ended held, so a new worker of the
 * role may take it; -1 when there is none. Pure.
 */
export function vacantSeat(team: Team, role: string, ended: ReadonlySet<string>): number {
  return team.members.findIndex((m) => m.seat === role && m.person === undefined && (m.worker === undefined || ended.has(m.worker)));
}

/**
 * Every way the workers, their teams and their memories disagree (EE-277), one line each: a worker that names a team
 * names one that exists and, unless it has ended, holds a seat on it; a seat that names a worker names one whose team is this team, so the
 * worker's record and the team's seat say the same thing; no worker holds seats on two teams; a memory file sits in its
 * worker's folder, names that worker, and the worker exists. Pure.
 */
export function workerTeamErrors(teams: readonly Team[], workers: ReadonlyMap<string, Worker>, memories: readonly { folder: string, worker: string }[]): string[] {
  const errors: string[] = [];
  const byId = new Map(teams.map((t) => [t.id, t]));
  const seated = new Map<string, string[]>();
  for (const t of teams) for (const m of t.members) if (m.worker !== undefined) seated.set(m.worker, [...(seated.get(m.worker) ?? []), t.id]);
  for (const w of workers.values()) {
    if (w.team === undefined) continue;
    const t = byId.get(w.team);
    // An ended worker keeps the team it worked on, and its seat may be someone else's now.
    if (t && w.status === "ended") continue;
    if (!t) errors.push(`operations/workers/${w.id}.json: team ${w.team} is not a team of the venture`);
    else if (!t.members.some((m) => m.worker === w.id)) errors.push(`operations/workers/${w.id}.json: names team ${w.team}, but holds no seat on it; a seat of ${w.role} on ${w.team} names it`);
  }
  for (const [id, on] of seated) {
    const w = workers.get(id);
    if (on.length > 1) errors.push(`worker ${id} holds seats on ${on.join(" and ")}; a worker belongs to one team`);
    if (w && w.team !== on[0]) errors.push(`${TEAMS}/${on[0]}.json: seats worker ${id}, whose record names ${w.team === undefined ? "no team" : `team ${w.team}`}; it names ${on[0]}`);
  }
  for (const m of memories) {
    const at = `operations/workers/${m.folder}/memory.json`;
    if (m.worker !== m.folder) errors.push(`${at}: names worker ${m.worker}; a memory sits in its own worker's folder`);
    if (!workers.has(m.folder)) errors.push(`${at}: there is no worker ${m.folder} (operations/workers/${m.folder}.json)`);
  }
  return errors;
}
