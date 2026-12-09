// Tests digital workers on teams, each with its own memory (EE-277), over one venture in a temporary workspace: two
// data architects (database-architect) deployed onto two teams are both active at once, each takes a vacant seat of its
// role and names its team; each writes its own memory through the router while no other agent may (another worker, a
// lead, a function agent), and a person may; each brief carries its own team and its own memory and nothing of the
// other's; a team with no vacant seat, or no team at all, refuses a deployment; a worker's team never changes; an ended
// worker's seat is taken again; check-team holds the worker, its seat and its memory to one another; and two deploys
// racing for one seat, or for one worker id, replay the bug path of docs/design/models/team-seat/Seat.tla: the
// second plans while the first is between its plan and its record, and the workers lock makes it wait; two moves of
// one worker at once replay the bug path of docs/design/models/team-seat/Move.tla (both read it active, then both
// write), and the second is refused for the move it never saw; and a router write of a team between a seat take's read
// and its write replays Team.tla, and the seat take is refused rather than writing the team back over it.
//
//   node packages/naive/src/interfaces/tests/worker-teams-test.ts

import { Deferred, Effect, References, Result } from "effect";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { call } from "../../router/router.ts";
import { runPromise, runSync } from "../../core/effect/run.ts";
import { VentureFs, nodeFs, type VentureFsShape } from "../../core/effect/fs.ts";
import { agentBrief } from "../../engine/agents/brief.ts";
import { agentPrompt } from "../../engine/agents/run.ts";
import { loadRoles } from "../../roles/roles.ts";
import { readTeam } from "../../engine/agents/teams.ts";
import { countWorkers, deploy, history, move, readWorkers, workerWriteRefusal, type DeployInput, type MoveInput } from "../../engine/agents/workers.ts";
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

// Two deploys on two fibers, forced into the model's bug path: the first stops just before it writes its worker record
// until the second has planned (it reaches its own record) or is waiting for a lock. Each fiber has its own file
// system, the real one with that one gate, and the fibers yield often so a fiber waiting for a lock lets the other run.
const isWorkerRecord = (p: string): boolean => /operations\/workers\/[^/]+\.json$/.test(p);
const race = (dir: string, first: DeployInput, second: DeployInput) => Effect.gen(function* () {
  const planned = yield* Deferred.make<void>();
  const signal = Deferred.succeed(planned, undefined);
  const firstFs: VentureFsShape = { ...nodeFs, writeText: (p, t) => isWorkerRecord(p) ? Effect.andThen(Effect.timeoutOption(Deferred.await(planned), "10 seconds"), nodeFs.writeText(p, t)) : nodeFs.writeText(p, t) };
  const secondFs: VentureFsShape = {
    ...nodeFs,
    writeText: (p, t) => isWorkerRecord(p) ? Effect.andThen(signal, nodeFs.writeText(p, t)) : nodeFs.writeText(p, t),
    createExclusive: (p) => Effect.tap(nodeFs.createExclusive(p), (made) => made ? Effect.void : signal),
  };
  return yield* Effect.all([
    Effect.result(Effect.provideService(deploy(dir, first), VentureFs, firstFs)),
    Effect.result(Effect.provideService(deploy(dir, second), VentureFs, secondFs)),
  ], { concurrency: 2 });
}).pipe(Effect.provideService(References.MaxOpsBeforeYield, 16));


// Two moves of one worker on two fibers, forced into Move.tla's bug path: the first stops just before it writes the
// worker record until the second has written it or is waiting for its lock.
const moveRace = (dir: string, id: string, first: MoveInput, second: MoveInput) => Effect.gen(function* () {
  const read = yield* Deferred.make<void>();
  const signal = Deferred.succeed(read, undefined);
  const isThis = (p: string): boolean => p.endsWith(`operations/workers/${id}.json`);
  const firstFs: VentureFsShape = { ...nodeFs, writeText: (p, t) => isThis(p) ? Effect.andThen(Effect.timeoutOption(Deferred.await(read), "10 seconds"), nodeFs.writeText(p, t)) : nodeFs.writeText(p, t) };
  const secondFs: VentureFsShape = {
    ...nodeFs,
    writeText: (p, t) => isThis(p) ? Effect.andThen(signal, nodeFs.writeText(p, t)) : nodeFs.writeText(p, t),
    createExclusive: (p) => Effect.tap(nodeFs.createExclusive(p), (made) => made ? Effect.void : signal),
  };
  return yield* Effect.all([
    Effect.result(Effect.provideService(move(dir, id, first), VentureFs, firstFs)),
    Effect.result(Effect.provideService(move(dir, id, second), VentureFs, secondFs)),
  ], { concurrency: 2 });
}).pipe(Effect.provideService(References.MaxOpsBeforeYield, 16));

// A deploy onto a team, with a router write of that team landing between the seat take's read of the team and its
// write (Team.tla): it runs once, at the seat take's read of the team, or at its second read of the workers folder,
// whichever the code does first after it planned.
const teamRace = (dir: string, input: DeployInput, routerWrite: () => Promise<unknown>) => {
  let lists = 0, fired = false;
  const once = Effect.suspend(() => { if (fired) return Effect.void; fired = true; return Effect.promise(routerWrite); });
  const isTeam = (p: string): boolean => p.endsWith(`operations/teams/${input.team}.json`);
  const fs: VentureFsShape = {
    ...nodeFs,
    list: (p) => p.endsWith("operations/workers") && ++lists >= 2 ? Effect.andThen(once, nodeFs.list(p)) : nodeFs.list(p),
    readBytes: (p) => isTeam(p) && lists >= 1 ? Effect.tap(nodeFs.readBytes(p), () => once) : nodeFs.readBytes(p),
  };
  return Effect.result(Effect.provideService(deploy(dir, input), VentureFs, fs));
};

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
  writeFileSync(join(dir, `operations/workers/${b.id}/memory.json`), JSON.stringify(mem(b.id), null, 2));

  // Two deploys race for one vacant seat (Seat.tla, BugSeat.cfg): both planned before either was seated.
  writeFileSync(join(dir, "operations/teams/ledger.json"), JSON.stringify({ ...team("ledger", "stream-aligned", "Keep the ledger.", { record_types: ["budget"] }), name: "Ledger" }, null, 2));
  const seatRace = await runPromise(race(dir, { role: ROLE, by: PERSON, sponsor: PERSON, mode: "durable", team: "ledger", task: "Ledger first" }, { role: ROLE, by: PERSON, sponsor: PERSON, mode: "durable", team: "ledger", task: "Ledger second" }));
  const seated = seatRace.filter(Result.isSuccess).map((r) => r.success);
  const refusedSeat = seatRace.filter(Result.isFailure).map((r) => r.failure);
  const onLedger = runSync(readWorkers(dir)).filter((w) => w.team === "ledger");
  const ledgerSeat = readTeam(dir, "ledger")?.members[0].worker;
  expect("two deploys racing for one seat: one is seated and the other is refused for the seat", seated.length === 1 && refusedSeat.length === 1 && refusedSeat[0]._tag === "Refused" && /ledger has no vacant seat/.test(refusedSeat[0].message) && ledgerSeat === seated[0]?.id, { seatRace, ledgerSeat });
  expect("the refused deploy stored no worker: every worker naming the team holds its seat", onLedger.length === 1 && onLedger.every((w) => w.id === ledgerSeat), { onLedger: onLedger.map((w) => w.id), ledgerSeat });

  // Two deploys of one task race for one worker id (Seat.tla, Bug.cfg): both saw the same taken set.
  const idRace = await runPromise(race(dir, { role: ROLE, by: PERSON, sponsor: PERSON, mode: "durable", task: "Schema review" }, { role: ROLE, by: PERSON, sponsor: PERSON, mode: "durable", task: "Schema review" }));
  const ids = idRace.filter(Result.isSuccess).map((r) => r.success.id);
  const reviews = runSync(readWorkers(dir)).filter((w) => w.task === "Schema review");
  expect("two deploys of one task at once get two worker ids and two records", ids.length === 2 && ids[0] !== ids[1] && reviews.length === 2, { idRace, reviews: reviews.map((w) => w.id) });

  // Two moves of one worker at once (Move.tla, MoveBug.cfg): both read it active, one suspends and one ends it.
  const target = runSync(deploy(dir, { role: ROLE, by: PERSON, sponsor: PERSON, mode: "durable", task: "Move race" }));
  const moves = await runPromise(moveRace(dir, target.id, { event: "suspend", by: PERSON }, { event: "end", by: PERSON }));
  const landed = moves.filter(Result.isSuccess).map((r) => r.success);
  const lost = moves.filter(Result.isFailure).map((r) => r.failure);
  const now = runSync(readWorkers(dir)).find((w) => w.id === target.id);
  const moveLines = runSync(history(dir, target.id)).filter((h) => /: \w+ to \w+ \(/.test(h.note) && !/proposed to active/.test(h.note));
  expect("two moves of one worker at once: one lands and the other is refused because the worker moved", landed.length === 1 && lost.length === 1 && lost[0]._tag === "Refused" && "rule" in lost[0] && lost[0].rule === "worker-moved" && now?.status === landed[0]?.status, { moves, now });
  expect("only the move that landed is on the record, made from the status it read", moveLines.length === 1 && moveLines[0].note.includes("active to"), moveLines);

  // A router write of a team between a seat take's read and its write (Team.tla, TeamSeatOnly.cfg's seat side).
  writeFileSync(join(dir, "operations/teams/audit.json"), JSON.stringify({ ...team("audit", "stream-aligned", "Audit the books.", { record_types: ["goal"] }), name: "Audit" }, null, 2));
  const renamed = { ...team("audit", "stream-aligned", "Audit the books.", { record_types: ["goal"] }), name: "Audit and assurance" };
  let routed: Reply | null = null;
  const seatTake = await runPromise(teamRace(dir, { role: ROLE, by: PERSON, sponsor: PERSON, mode: "durable", team: "audit", task: "Audit seat" },
    async () => { routed = await ask({ route: "operations/teams/audit", action: "write", input: renamed, actor: "person" }); }));
  const audit = readTeam(dir, "audit");
  const auditWorkers = runSync(readWorkers(dir)).filter((w) => w.team === "audit");
  expect("the router write of the team landed while the seat was being taken", (routed as Reply | null)?.ok === true, routed);
  expect("a seat take whose team moved under it is refused (team-moved) and writes neither the worker nor the seat", Result.isFailure(seatTake) && seatTake.failure._tag === "Refused" && "rule" in seatTake.failure && seatTake.failure.rule === "team-moved" && auditWorkers.length === 0 && !audit?.members[0].worker, { seatTake, auditWorkers, audit });
  expect("the router's change to the team is kept, not written back over", audit?.name === "Audit and assurance", audit);
  const retaken = runSync(deploy(dir, { role: ROLE, by: PERSON, sponsor: PERSON, mode: "durable", team: "audit", task: "Audit seat" }));
  expect("deployed again, the worker takes the seat on the renamed team", readTeam(dir, "audit")?.members[0].worker === retaken.id && readTeam(dir, "audit")?.name === "Audit and assurance");
  const after = check();
  expect("check-team passes after the races", after.status === 0, after.stderr + after.stdout);
}
catch (e) { expect("the test ran", false, e instanceof Error ? e.stack ?? e.message : String(e)); }
finally { rmSync(ws, { recursive: true, force: true }); }

console.log(failed ? `\n${failed} failed` : "\nworker teams: all passed");
process.exit(failed ? 1 : 0);
