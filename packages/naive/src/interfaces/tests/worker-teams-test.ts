// Tests digital workers on teams, each with its own memory (EE-277), over one venture in a temporary workspace: two
// data architects (database-architect) deployed onto two teams are both active at once, each takes a vacant seat of its
// role and names its team; each writes its own memory through the router while no other agent may (another worker, a
// lead, a function agent), and a person may; each brief carries its own team and its own memory and nothing of the
// other's; a team with no vacant seat, or no team at all, refuses a deployment; a worker's team never changes; an ended
// worker's seat is taken again; and check-team holds the worker, its seat and its memory to one another.
//
//   node packages/naive/src/interfaces/tests/worker-teams-test.ts

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { call } from "../../router/router.ts";
import { runSync } from "../../core/effect/run.ts";
import { agentBrief } from "../../engine/agents/brief.ts";
import { agentPrompt } from "../../engine/agents/run.ts";
import { loadRoles } from "../../roles/roles.ts";
import { readTeam } from "../../engine/agents/teams.ts";
import { countWorkers, deploy, move, readWorkers, workerWriteRefusal } from "../../engine/agents/workers.ts";
import type { Team } from "../../records/types/records.d.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };
const ws = mkdtempSync(join(tmpdir(), "worker-teams-test-"));
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
for (const k of ["MENTURA_READS_AS_OF", "MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_MODEL"]) { delete process.env[k]; delete env[k]; }

interface Reply { ok: boolean, error?: string, gate_rule?: string }
const ask = async (a: { route: string, action?: string, input?: unknown, actor?: string, actor_id?: string }): Promise<Reply> =>
  await call({ venture: "lab", workspace: ws, action: "read", ...a }) as Reply;
const PERSON = "Ana";
const ROLE = "database-architect";
const refusal = (f: () => unknown): string => { try { f(); return ""; } catch (e) { return e instanceof Error ? e.message : String(e); } };

try {
  const made = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/init-venture.ts"), join(ws, "ventures/lab"), "lab", "--type", "software-startup"], { encoding: "utf8", env });
  if (made.status !== 0) throw new Error(made.stderr || made.stdout);
  const dir = join(ws, "ventures/lab");
  mkdirSync(join(dir, "people"), { recursive: true });
  writeFileSync(join(dir, "people/people.json"), JSON.stringify({ venture: "lab", mode: "solo", people: [{ id: "ana", name: PERSON, role: "founder" }] }, null, 2));
  mkdirSync(join(dir, "operations/teams"), { recursive: true });
  const team = (id: string, topology: Team["topology"], mission: string, owns: Team["owns"]): Team => ({ id, name: id === "billing" ? "Billing" : "Record store", topology, mission, owns, lead: { person: "ana" }, members: [{ seat: ROLE, why: "data architect" }], references: ["skelton-pais-team-topologies"] });
  const billing = team("billing", "stream-aligned", "Bill each customer correctly and on time.", { functions: ["finance"] });
  const store = team("record-store", "platform", "Run the record store the other teams use as a service.", { record_types: ["connection"] });
  billing.interactions = [{ team: "record-store", mode: "x-as-a-service" }];
  store.interactions = [{ team: "billing", mode: "x-as-a-service" }];
  for (const t of [billing, store]) writeFileSync(join(dir, `operations/teams/${t.id}.json`), JSON.stringify(t, null, 2));

  // Two workers of one role, on two teams.
  const a = runSync(deploy(dir, { role: ROLE, by: PERSON, sponsor: PERSON, mode: "durable", team: "billing", task: "Billing data" }));
  const b = runSync(deploy(dir, { role: ROLE, by: PERSON, sponsor: PERSON, mode: "durable", team: "record-store", task: "Record store data" }));
  expect("two data architects deploy onto two teams, both active at once with distinct ids", a.status === "active" && b.status === "active" && a.id !== b.id && a.role === ROLE && b.role === ROLE, { a, b });
  expect("each names its team, and each team's seat of the role now names its worker",
    a.team === "billing" && b.team === "record-store" && readTeam(dir, "billing")?.members[0].worker === a.id && readTeam(dir, "record-store")?.members[0].worker === b.id && readTeam(dir, "billing")?.members[0].why === "data architect");
  expect("naive workers count counts two active workers of the one role", countWorkers(runSync(readWorkers(dir)), loadRoles(dir), new Date().toISOString()).by_role[ROLE] === 2);

  // Memory: its own, written by it and a person only.
  const entry = (by: string, text: string, source: string) => ({ at: "2026-11-30T00:00:00.000Z", by, text, source });
  const mem = (id: string, ...entries: ReturnType<typeof entry>[]) => ({ worker: id, entries });
  const ownA = await ask({ route: `operations/worker-memory/${a.id}`, action: "write", input: mem(a.id, entry(a.id, "Invoices carry the customer id, never the name.", "finance/budget")), actor: "agent", actor_id: a.id });
  const ownB = await ask({ route: `operations/worker-memory/${b.id}`, action: "write", input: mem(b.id, entry(b.id, "Connections are keyed by provider and account.", "it/connections")), actor: "agent", actor_id: b.id });
  expect("each worker writes its own memory, beside its deployment record", ownA.ok && ownB.ok && existsSync(join(dir, `operations/workers/${a.id}/memory.json`)) && existsSync(join(dir, `operations/workers/${b.id}/memory.json`)), { ownA, ownB });
  const cross = await ask({ route: `operations/worker-memory/${b.id}`, action: "write", input: mem(b.id, entry(a.id, "x", "y")), actor: "agent", actor_id: a.id });
  expect("a worker writing another worker's memory is refused (worker-memory)", !cross.ok && cross.gate_rule === "worker-memory" && new RegExp(`written only by ${b.id}`).test(cross.error ?? ""), cross);
  const lead = await ask({ route: `operations/worker-memory/${a.id}`, action: "write", input: mem(a.id, entry("growth-lead", "x", "y")), actor: "agent", actor_id: "growth-lead" });
  const fnAgent = await ask({ route: `operations/worker-memory/${a.id}`, action: "write", input: mem(a.id, entry("it-agent", "x", "y")), actor: "agent", actor_id: "it-agent" });
  expect("a lead and a function agent are refused too", !lead.ok && lead.gate_rule === "worker-memory" && !fnAgent.ok && fnAgent.gate_rule === "worker-memory", { lead, fnAgent });
  const byPerson = await ask({ route: `operations/worker-memory/${a.id}`, action: "write", input: mem(a.id, entry(a.id, "Invoices carry the customer id, never the name.", "finance/budget"), entry(PERSON, "Month end closes on the third working day.", "decisions/month-end")), actor: "person", actor_id: PERSON });
  expect("a person writes a worker's memory", byPerson.ok, byPerson);

  // The briefs: each its own team and its own memory.
  const ba = agentBrief(a.id, dir), bb = agentBrief(b.id, dir);
  if (ba instanceof Error || bb instanceof Error) throw ba instanceof Error ? ba : bb;
  expect("each brief carries its own team: id, topology, mission and what it owns",
    ba.team?.id === "billing" && ba.team.topology === "stream-aligned" && ba.team.mission === billing.mission && ba.team.owns.functions?.join() === "finance"
    && bb.team?.id === "record-store" && bb.team.owns.record_types?.join() === "connection", { a: ba.team, b: bb.team });
  expect("each brief carries its own memory and none of the other's",
    ba.memory?.entries.length === 2 && ba.memory.entries.every((e) => e.source !== "it/connections") && bb.memory?.entries.length === 1 && bb.memory.entries[0].source === "it/connections", { a: ba.memory, b: bb.memory });
  expect("each how names its own team and mission and not the other's", /on the Billing team \(billing\), a stream-aligned team: Bill each customer/.test(ba.how) && !/record-store/.test(ba.how)
    && /on the Record store team \(record-store\), a platform team/.test(bb.how) && !/billing/.test(bb.how), { a: ba.how, b: bb.how });
  const prompt = agentPrompt(ba, "Check the invoice fields.", dir);
  expect("the prompt shows its team and its memory", /## Your team: Billing \(billing, stream-aligned\)/.test(prompt) && /- 2026-11-30: Month end closes on the third working day\. \(source: decisions\/month-end\)/.test(prompt) && !/Connections are keyed/.test(prompt));

  // Seats and the fixed team.
  expect("a third data architect for a team with no vacant seat is refused", /billing has no vacant seat of database-architect/.test(refusal(() => runSync(deploy(dir, { role: ROLE, by: PERSON, sponsor: PERSON, mode: "durable", team: "billing" })))));
  expect("a deployment onto a team the venture lacks is refused", /this venture has no team growth/.test(refusal(() => runSync(deploy(dir, { role: ROLE, by: PERSON, sponsor: PERSON, mode: "durable", team: "growth" })))));
  expect("a worker's team never changes after it is proposed", /keeps the team/.test(workerWriteRefusal({ stored: a, input: { ...a, team: "record-store" }, person: true }) ?? ""));
  runSync(move(dir, a.id, { event: "end", by: PERSON }));
  const c = runSync(deploy(dir, { role: ROLE, by: PERSON, sponsor: PERSON, mode: "durable", team: "billing", task: "Billing data again" }));
  expect("once a worker ends, its seat is vacant again and a new worker of the role takes it", c.team === "billing" && readTeam(dir, "billing")?.members[0].worker === c.id, readTeam(dir, "billing"));

  // check-team holds the three to one another.
  const check = () => spawnSync(process.execPath, [join(repo, "packages/naive/src/checks/check-team.ts"), dir], { encoding: "utf8", env });
  const fine = check();
  expect("check-team passes the venture's teams, workers and memories", fine.status === 0, fine.stderr + fine.stdout);
  const keep = readFileSync(join(dir, "operations/teams/record-store.json"), "utf8");
  writeFileSync(join(dir, "operations/teams/record-store.json"), JSON.stringify({ ...store, members: [{ seat: ROLE }] }, null, 2));
  const unseated = check();
  expect("a worker whose team no longer seats it fails check-team", unseated.status !== 0 && new RegExp(`${b.id}\\.json: names team record-store, but holds no seat on it`).test(unseated.stderr), unseated.stderr);
  writeFileSync(join(dir, "operations/teams/record-store.json"), keep);
  writeFileSync(join(dir, `operations/workers/${b.id}/memory.json`), JSON.stringify(mem(a.id), null, 2));
  const stray = check();
  expect("a memory that names another worker fails check-team", stray.status !== 0 && /names worker .* a memory sits in its own worker's folder/.test(stray.stderr), stray.stderr);
}
catch (e) { expect("the test ran", false, e instanceof Error ? e.stack ?? e.message : String(e)); }
finally { rmSync(ws, { recursive: true, force: true }); }

console.log(failed ? `\n${failed} failed` : "\nworker teams: all passed");
process.exit(failed ? 1 : 0);
