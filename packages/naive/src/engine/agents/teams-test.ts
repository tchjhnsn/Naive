// Tests the team rules (EE-276, teamErrors in teams.ts) one by one on the relay example's two teams: they pass as
// shipped, and each change below breaks exactly the rule it names. Then the seat and worker rules (EE-277):
// vacantSeat and workerTeamErrors.
//
//   node packages/naive/src/engine/agents/teams-test.ts

import { readTeams, teamErrors, vacantSeat, workerTeamErrors } from "./teams.ts";
import type { TeamContext } from "./teams.ts";
import type { Team, Worker } from "../../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const relay = new URL("../../records/examples/software/ventures/relay", import.meta.url).pathname;
const shipped = readTeams(relay);
const worker = (id: string, role: string): Worker => ({ id, role, mode: "durable", level: 5, sponsor: "ana", writes: ["it/connections/*"], started_at: "2026-11-30T00:00:00.000Z", status: "active", deployed_by: "ana", activated_by: "ana" });
const ctx: TeamContext = {
  roles: new Set(["product-lead", "database-architect", "computer-systems-engineer", "information-security-analyst", "architect", "builder"]),
  people: new Set(["ana"]),
  workers: new Map([["database-architect-worker-records", worker("database-architect-worker-records", "database-architect")]]),
  functions: new Set(["it", "products"]),
  recordTypes: new Set(["connection", "product", "product-capability", "bug", "version-scope"]),
  reachesRoute: (g) => g.startsWith("it/connections"),
  references: new Set(["skelton-pais-team-topologies", "evans-2003-domain-driven-design", "lewis-fowler-2014-microservices"]),
};
/** The shipped teams with one change to a copy, and the errors they give. */
const broken = (change: (teams: Team[]) => void, c: Partial<TeamContext> = {}): string[] => {
  const teams = shipped.map(({ team }) => structuredClone(team));
  change(teams);
  return teamErrors(teams.map((team) => ({ file: `${team.id}.json`, team })), { ...ctx, ...c });
};
const store = (t: Team[]): Team => t.find((x) => x.id === "record-store") as Team;
const cli = (t: Team[]): Team => t.find((x) => x.id === "cli") as Team;
const only = (errors: string[], re: RegExp): boolean => errors.length >= 1 && errors.every((e) => re.test(e));

expect("relay ships a platform team and a stream-aligned team that uses it as x-as-a-service",
  shipped.length === 2 && shipped.some(({ team }) => team.topology === "platform" && team.interactions?.[0]?.mode === "x-as-a-service"), shipped.map(({ team }) => team.id));
expect("the shipped teams break no rule", teamErrors(shipped, ctx).length === 0, teamErrors(shipped, ctx));
expect("the platform team seats the database architect, the engineer and the verifier under the product lead",
  store(shipped.map((x) => x.team)).lead.role === "product-lead" && store(shipped.map((x) => x.team)).members.map((m) => m.seat).join() === "database-architect,computer-systems-engineer,information-security-analyst");

expect("an id that is not the file name fails", teamErrors([{ file: "other.json", team: shipped[0].team }], ctx).some((e) => /id cli is not the file name/.test(e)));
expect("a topology Team Topologies does not name fails", only(broken((t) => { (store(t) as { topology: string }).topology = "squad"; }), /topology squad is not one of stream-aligned, platform, enabling, complicated-subsystem/));
expect("an interaction mode it does not name fails", only(broken((t) => { (store(t).interactions as { mode: string }[])[0].mode = "handoff"; (cli(t).interactions as { mode: string }[])[0].mode = "handoff"; }), /mode handoff, not one of collaboration, x-as-a-service, facilitating/));
expect("a seat that is not a known role fails", only(broken((t) => { store(t).members.push({ seat: "wizard" }); }), /seat 4 \(wizard\) is not a role/));
expect("a lead role that is not a known role fails", only(broken((t) => { store(t).lead = { role: "wizard" }; }), /lead wizard is not a role/));
expect("several seats of one role are allowed", broken((t) => { store(t).members.push({ seat: "database-architect" }); }).length === 0);
expect("a person the venture does not name fails, and so does any person when it keeps no people file",
  only(broken((t) => { store(t).lead = { person: "zed" }; }), /names person zed, who is not in people\/people.json/)
  && only(broken((t) => { store(t).members[0].person = "ana"; }, { people: null }), /keeps no people\/people.json/)
  && broken((t) => { store(t).members[0].person = "ana"; }).length === 0);
expect("a seat's worker must exist and hold the seat's role",
  only(broken((t) => { store(t).members[1].worker = "ghost-worker-x"; }), /names worker ghost-worker-x, which has no operations\/workers\/ghost-worker-x\.json/)
  && only(broken((t) => { store(t).members[1].worker = "database-architect-worker-records"; }), /deployed as database-architect, not computer-systems-engineer/)
  && broken((t) => { store(t).members[0].worker = "database-architect-worker-records"; }).length === 0);
expect("an owned function, record type or route that does not exist fails",
  only(broken((t) => { store(t).owns.functions = ["alchemy"]; }), /owns function alchemy/) && only(broken((t) => { store(t).owns.record_types = ["spell"]; }), /owns record type spell, which is not in the data model/)
  && only(broken((t) => { store(t).owns.routes = ["nowhere/*"]; }), /owns route nowhere\/\*, which matches no route/));
expect("a record type or a route owned by two teams fails, because each belongs to one team",
  only(broken((t) => { cli(t).owns.record_types = ["connection"]; }), /owns record type connection, which (cli|record-store) owns too/)
  && only(broken((t) => { cli(t).owns.routes = ["it/connections/*"]; }), /owns route it\/connections\/\*, which (cli|record-store) owns too/));
expect("a team that interacts with itself fails", only(broken((t) => { store(t).interactions = [{ team: "record-store", mode: "collaboration" }]; }), /interacts with itself/));
expect("an interaction with a team the venture does not have fails", only(broken((t) => { store(t).interactions?.push({ team: "growth", mode: "facilitating" }); }), /interacts with growth, which is not a team of the venture/));
expect("naming one team twice fails", only(broken((t) => { store(t).interactions?.push({ team: "cli", mode: "x-as-a-service" }); }), /names cli twice/));
expect("two teams that name each other in different modes fail, once", (() => { const e = broken((t) => { (cli(t).interactions as { mode: string }[])[0].mode = "collaboration"; }); return e.length === 1 && /two teams interact in one mode/.test(e[0]); })());
expect("a reference no layer holds fails", only(broken((t) => { cli(t).references = ["made-up-2099"]; }), /reference made-up-2099 is not a reference id/));

// Workers on teams (EE-277).
const seated = (): Team[] => shipped.map(({ team }) => structuredClone(team));
const da = { ...worker("database-architect-worker-records", "database-architect"), team: "record-store" };
const withSeat = (t: Team[]): Team[] => { store(t).members[0].worker = da.id; return t; };
expect("a seat no one holds is vacant, and one an ended worker held is vacant again",
  vacantSeat(store(seated()), "database-architect", new Set()) === 0 && vacantSeat(store(withSeat(seated())), "database-architect", new Set()) === -1
  && vacantSeat(store(withSeat(seated())), "database-architect", new Set([da.id])) === 0 && vacantSeat(store(seated()), "release-manager", new Set()) === -1);
expect("a worker on its team's seat, naming that team, breaks no rule", workerTeamErrors(withSeat(seated()), new Map([[da.id, da]]), []).length === 0);
expect("a worker naming a team that does not seat it fails, unless it has ended",
  only(workerTeamErrors(seated(), new Map([[da.id, da]]), []), /names team record-store, but holds no seat on it/) && workerTeamErrors(seated(), new Map([[da.id, { ...da, status: "ended", ended_at: "2026-11-30T01:00:00.000Z" }]]), []).length === 0);
expect("a worker naming a team the venture lacks fails", only(workerTeamErrors(seated(), new Map([[da.id, { ...da, team: "growth" }]]), []), /team growth is not a team of the venture/));
expect("a seat whose worker names no team, or another, fails", only(workerTeamErrors(withSeat(seated()), new Map([[da.id, { ...da, team: undefined }]]), []), /seats worker .* whose record names no team/));
expect("a worker on seats of two teams fails", workerTeamErrors(((t) => { cli(t).members.push({ seat: "database-architect", worker: da.id }); return t; })(withSeat(seated())), new Map([[da.id, da]]), []).some((e) => /holds seats on cli and record-store/.test(e)));
expect("a memory sits in its worker's folder, names it, and the worker exists",
  workerTeamErrors([], new Map([[da.id, { ...da, team: undefined }]]), [{ folder: da.id, worker: da.id }]).length === 0
  && only(workerTeamErrors([], new Map([[da.id, { ...da, team: undefined }]]), [{ folder: da.id, worker: "other-worker-x" }]), /names worker other-worker-x/)
  && only(workerTeamErrors([], new Map(), [{ folder: "ghost-worker-x", worker: "ghost-worker-x" }]), /there is no worker ghost-worker-x/));

console.log(failed ? `\n${failed} failed` : "\nteams: all passed");
process.exit(failed ? 1 : 0);
