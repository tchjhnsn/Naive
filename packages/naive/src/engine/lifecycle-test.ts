// The venture development lifecycle (packages/naive/src/engine/lifecycle.ts): the gate between phases is the venture's own
// exit criteria, met by a person; an agent can never move the phase. Going back is the gate's recycle
// outcome (EE-264): a person's decision, recorded as a decided decision before the phase moves.

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { advance, lifecycle as lifecycleEffect, meet, recycle } from "./lifecycle.ts";
import { changePhase } from "./freshness.ts";
import type { DecisionRecord } from "../records/types/records.d.ts";
import { Deferred, Effect, Exit } from "effect";
import type { NaiveError } from "../core/effect/errors.ts";
import { nodeFs, VentureFs, type VentureFsShape } from "../core/effect/fs.ts";
import type { VentureServices } from "../core/effect/runtime.ts";
import { runPromise, runSync } from "../core/effect/run.ts";
// lifecycle is an Effect; the test is its entry point and runs it.
const lifecycle = (d: string) => runSync(lifecycleEffect(d));

// advance and recycle are Effects (EE-125); this test is their entry point and reads each as ok or refused.
const attempt = <R,>(effect: Effect.Effect<R, NaiveError, VentureServices>): { ok: true; result: R; error?: undefined } | { ok: false; result?: undefined; error: string } => {
  try { return { ok: true, result: runSync(effect) }; } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
};

const repo = new URL("../../../..", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "lifecycle-"));
const dir = join(tmp, "tandem");
cpSync(join(repo, "packages/naive/src/records/examples/workspace/ventures/tandem"), dir, { recursive: true });
let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); if (!ok) failed++; };
const person = { kind: "person", via: "cli", id: "maya" };
// Proof of work (EE-227): each intake the phase lists, of a function Tandem lists (finance, marketing and sales), was
// walked in a meeting a person closed.
const INTAKES = ["finance", "marketing-and-sales"];
const closeIntake = (d: string): void => {
  mkdirSync(join(d, "operations/meetings"), { recursive: true });
  for (const fn of INTAKES) writeFileSync(join(d, `operations/meetings/${fn}-intake.json`), JSON.stringify({ id: `${fn}-intake`, title: `${fn} intake`, goal: "Settle how the function works.", outcome_expected: ["a record"], workflow: `${fn}/intake`, called_by: "maya", attendees: [{ id: "maya", kind: "person" }], status: "closed", agenda: [{ id: "work", title: "Work", status: "done" }], outcome: { reached: "yes", summary: "Settled." } }));
};
const phaseOf = () => JSON.parse(readFileSync(join(dir, "venture.json"), "utf8")).phase;

const l = lifecycle(dir);
expect("the venture's phase, its question and its gate come from the phase definitions", l.phase === "validation" && l.current?.gate === "Product-market fit: retention holds" && l.next.id === "beachhead", JSON.stringify(l.current));
expect("the current phase's exit criteria come from the telos, none met yet", l.exit_criteria.map((c) => c.id).join() === "retention,time-saved" && !l.ready && l.blocking.filter((b) => !b.startsWith("proof:")).length === 2);
expect("an agent cannot move the phase", !attempt(advance(dir, "beachhead", { by: { kind: "agent", via: "mcp" } })).ok && phaseOf() === "validation");
let r = attempt(advance(dir, "beachhead", { by: person }));
expect("the gate refuses while exit criteria are unmet, and says which", !r.ok && /retention/.test(r.error ?? "") && phaseOf() === "validation", r.error);
expect("skipping a phase needs an override", /skips beachhead/.test(attempt(advance(dir, "scale", { by: person })).error ?? ""));
expect("an agent cannot mark a criterion met", !meet(dir, "retention", { by: { kind: "agent", via: "mcp" } }).ok);
expect("a person marks a criterion met, with evidence", meet(dir, "retention", { evidence: "evidence/cohort-oct.json", by: person }).ok && lifecycle(dir).exit_criteria[0].met?.by === "maya");
meet(dir, "time-saved", { by: person });
expect("with every criterion met, the gate still waits on proof of the phase's work", !lifecycle(dir).ready && INTAKES.every((fn) => lifecycle(dir).blocking.includes(`proof: ${fn}/intake: the intake has no verified run and no meeting closed with its goal reached: hold the meeting or run naive workflow run ${fn}/intake`)) && lifecycle(dir).blocking.every((b) => b.startsWith("proof: ")), lifecycle(dir).blocking);
closeIntake(dir);
expect("with every criterion met and the phase's work proven, the venture is ready", lifecycle(dir).ready, lifecycle(dir).blocking);
r = attempt(advance(dir, "beachhead", { by: person }));
expect("the person moves the venture on, and the gate is recorded", r.ok && phaseOf() === "beachhead" && r.result !== undefined && "gate" in r.result && r.result.gate.passed === true, r.error);
expect("the move is in provenance", readFileSync(join(dir, "provenance.jsonl"), "utf8").includes("validation -> beachhead"));
// Going back is the gate's recycle outcome, not an advance (EE-264).
const back = attempt(advance(dir, "validation", { reason: "retention fell", by: person }));
expect("an advance refuses an earlier phase and names the recycle", !back.ok && /naive phase recycle validation/.test(back.error ?? "") && phaseOf() === "beachhead", back.error);
expect("an agent cannot recycle", !attempt(recycle(dir, "validation", { why: "retention fell", by: { kind: "agent", via: "mcp", id: "strategy-agent" } })).ok && phaseOf() === "beachhead");
expect("a recycle needs a reason", !attempt(recycle(dir, "validation", { by: person })).ok && phaseOf() === "beachhead");
expect("a recycle needs the deciding person's name", !attempt(recycle(dir, "validation", { why: "retention fell", by: { kind: "person", via: "cli" } })).ok && phaseOf() === "beachhead");
expect("a recycle goes back, never on or sideways", !attempt(recycle(dir, "scale", { why: "retention fell", by: person })).ok
  && /not earlier than beachhead/.test(attempt(recycle(dir, "scale", { why: "retention fell", by: person })).error ?? "")
  && !attempt(recycle(dir, "beachhead", { why: "retention fell", by: person })).ok
  && !attempt(recycle(dir, "nowhere", { why: "retention fell", by: person })).ok && phaseOf() === "beachhead");
expect("a recycle names only gate items the phase it leaves has", !attempt(recycle(dir, "validation", { why: "retention fell", items: ["made-up"], by: person })).ok
  && /one-segment/.test(attempt(recycle(dir, "validation", { why: "retention fell", items: ["made-up"], by: person })).error ?? "") && phaseOf() === "beachhead");
expect("nothing was recorded by a refused recycle", !existsSync(join(dir, "decisions")));
const rc = attempt(recycle(dir, "validation", { why: "retention fell to 31 per cent", items: ["one-segment"], by: person }));
expect("a person moves the venture back, and the phase changes", rc.ok && phaseOf() === "validation", rc.error);
const d: DecisionRecord = JSON.parse(readFileSync(join(dir, "decisions/recycle-1.decision.json"), "utf8"));
expect("the recycle is a decided decision carrying the phases, the reason and the gate items",
  d.status === "decided" && d.answer === "recycle to validation" && d.provenance?.approved_by === "maya" && d.provenance?.phase === "beachhead"
  && d.class === "continue-or-stop" && d.provenance?.drafted_by?.kind === "framework" && JSON.stringify(d.phase_change) === JSON.stringify({ kind: "recycle", from: "beachhead", to: "validation", gate_items: ["one-segment"] })
  && (d.provenance?.reasons ?? []).some((x) => x.claim === "retention fell to 31 per cent"), JSON.stringify(d));
expect("the recycle is in provenance", readFileSync(join(dir, "provenance.jsonl"), "utf8").includes("recycled to validation: retention fell to 31 per cent (decision recycle-1)"));
const second = attempt(recycle(dir, "discovery", { why: "the problem was wrong", by: person }));
expect("each recycle keeps its own decision, and the gate items are optional", second.ok && phaseOf() === "discovery"
  && (JSON.parse(readFileSync(join(dir, "decisions/recycle-2.decision.json"), "utf8")) as DecisionRecord).phase_change?.gate_items === undefined, second.error);
// A venture that has gone back once stood in a later phase, so its own decisions are no forgery.
const matrix = spawnSync("node", [join(repo, "packages/naive/src/engine/decisions.ts"), dir], { encoding: "utf8" });
expect("the decision matrix takes the phases a recycled venture has been in", matrix.status === 0 && /recycle-1/.test(matrix.stdout) && !/has not reached/.test(matrix.stdout + matrix.stderr), matrix.stderr + matrix.stdout);
// A recycle is a phase change, so the process has to be the person (EE-193): --by alone is a claim.
const cliBack = spawnSync("node", [join(repo, "packages/naive/src/engine/lifecycle.ts"), dir, "recycle", "discovery", "--by", "maya", "--why", "again"], { encoding: "utf8", env: { ...process.env, MENTURA_ACTOR: "person" } });
expect("the CLI refuses a recycle to the phase the venture is in", cliBack.status === 1 && /already in discovery/.test(cliBack.stderr), cliBack.stderr + cliBack.stdout);
const cli = spawnSync("node", [join(repo, "packages/naive/src/engine/lifecycle.ts"), dir], { encoding: "utf8" });
expect("the CLI shows where the venture is", cli.status === 0 && /phase 1 of 5/.test(cli.stdout), cli.stderr + cli.stdout);
// The rule the recycle widened still catches a phase the venture has never been in.
writeFileSync(join(dir, "decisions/forged.decision.json"), JSON.stringify({ id: "forged", question: "Was this approved in a phase the venture reached?", status: "decided", answer: "no",
  provenance: { drafted_by: { kind: "person", id: "maya" }, approved_by: "maya", approved_at: "2026-11-29T00:00:00Z", phase: "platform" } }));
const forged = spawnSync("node", [join(repo, "packages/naive/src/engine/decisions.ts"), dir], { encoding: "utf8" });
expect("a decision approved in a phase the venture was never in still fails", forged.status === 1 && /approved in platform, a phase the venture has not reached/.test(forged.stdout + forged.stderr), forged.stderr + forged.stdout);
// The phase model's bug (docs/design/models/phase/Phase.tla): a change decided while the business stood in one phase
// lands after another change has moved it. Here the business stands in beachhead, and an advance read back in
// discovery (so to validation) arrives late. Before the fix it moved the business back to validation, logged as an
// advance, with no recycle decision. changePhase now takes the phase its caller read and refuses when it moved.
const vPath = join(dir, "venture.json");
const vBefore = readFileSync(vPath, "utf8");
writeFileSync(vPath, JSON.stringify({ ...JSON.parse(vBefore), phase: "beachhead" }, null, 2) + "\n");
const stale = attempt(changePhase(dir, "advance", { to: "validation", read: "discovery", gate: true }, { by: person }));
expect("a phase change read in a phase the business has since left is refused, so it cannot move the business back", !stale.ok && /moved/.test(String(stale.error)) && phaseOf() === "beachhead", JSON.stringify(stale));
// The model's other rule, BackMovesDecided: the write itself refuses a recycle with no decided decision for that move.
const unrecorded = attempt(changePhase(dir, "recycle", { to: "validation", read: "beachhead", why: "no decision", decision: "made-up", by: String(person.id) }, { by: person }));
expect("the write refuses a recycle whose decision is not a decided recycle for that move", !unrecorded.ok && /decided recycle decision/.test(String(unrecorded.error)) && phaseOf() === "beachhead", JSON.stringify(unrecorded));
// A recycle decision file that cannot be parsed is not read as "no decided decision": it fails with ParseError.
mkdirSync(join(dir, "decisions"), { recursive: true });
writeFileSync(join(dir, "decisions/recycle-corrupt.decision.json"), "{ not json");
const corrupt = runSync(Effect.flip(changePhase(dir, "recycle", { to: "validation", read: "beachhead", why: "corrupt", decision: "recycle-corrupt", by: String(person.id) }, { by: person })));
expect("a corrupt recycle decision fails with ParseError and leaves the phase", corrupt._tag === "ParseError" && phaseOf() === "beachhead", corrupt._tag);
rmSync(join(dir, "decisions/recycle-corrupt.decision.json"));
writeFileSync(vPath, vBefore);

// The race .naive/phase.lock closes (Phase.cfg's bug path in docs/design/models/phase/): two changes read the same
// phase, both pass `fresh`, and both land. Here both read validation: a advances to beachhead, b recycles to discovery.
// The interleaving is forced: a's first write after its read of venture.json waits until b has touched the file system,
// and b starts only once a has read. Before the lock both landed; with it, b waits for a and is refused by `fresh`.
const race = join(tmp, "race");
cpSync(join(repo, "packages/naive/src/records/examples/workspace/ventures/tandem"), race, { recursive: true });
const raceVenture = join(race, "venture.json");
writeFileSync(raceVenture, JSON.stringify({ ...JSON.parse(readFileSync(raceVenture, "utf8")), phase: "validation" }, null, 2) + "\n");
mkdirSync(join(race, "decisions"), { recursive: true });
writeFileSync(join(race, "decisions/recycle-race.decision.json"), JSON.stringify({ id: "recycle-race", status: "decided", phase_change: { kind: "recycle", from: "validation", to: "discovery" } }));
type Op = (...args: unknown[]) => Effect.Effect<unknown, unknown>;
const around = (wrap: (op: string, args: unknown[], run: Effect.Effect<unknown, unknown>) => Effect.Effect<unknown, unknown>): VentureFsShape =>
  Object.fromEntries(Object.entries(nodeFs).map(([op, f]) => [op, (...args: unknown[]) => wrap(op, args, (f as Op)(...args))])) as unknown as VentureFsShape;
const MUTATES = new Set(["writeText", "append", "createExclusive", "rename", "remove", "link"]);
const raced = await runPromise(Effect.gen(function* () {
  const aRead = yield* Deferred.make<void>();
  const bUnderWay = yield* Deferred.make<void>();
  let aHasRead = false;
  const aFs = around((op, args, run) => op === "readText" && args[0] === raceVenture
    ? Effect.tap(run, () => { aHasRead = true; return Deferred.succeed(aRead, undefined); })
    : aHasRead && MUTATES.has(op) ? Effect.andThen(Deferred.await(bUnderWay), run) : run);
  const bFs = around((_op, _args, run) => Effect.tap(run, () => Deferred.succeed(bUnderWay, undefined)));
  const a = Effect.exit(changePhase(race, "advance", { to: "beachhead", read: "validation", gate: true }, { by: person }).pipe(Effect.provideService(VentureFs, aFs)));
  const b = Deferred.await(aRead).pipe(Effect.andThen(Effect.exit(changePhase(race, "recycle", { to: "discovery", read: "validation", why: "retention fell", decision: "recycle-race", by: String(person.id) }, { by: person })
    .pipe(Effect.provideService(VentureFs, bFs)))));
  return yield* Effect.all([a, b], { concurrency: "unbounded" });
}));
const landed = raced.filter(Exit.isSuccess);
const refusedBy = raced.filter(Exit.isFailure).map((e) => { const f = Exit.findErrorOption(e); return f._tag === "Some" && f.value._tag === "Refused" ? f.value.rule : "other"; });
const phaseLines = readFileSync(join(race, "knowledge/freshness.jsonl"), "utf8").split("\n").filter((l) => l.includes('"event":"phase"'));
const racePhase = JSON.parse(readFileSync(raceVenture, "utf8")).phase;
expect("of two phase changes read in the same phase at once, one lands and the other is refused by fresh",
  landed.length === 1 && refusedBy.join() === "phase-fresh" && phaseLines.length === 1 && Exit.isSuccess(landed[0]) && racePhase === landed[0].value.to,
  JSON.stringify({ landed: landed.length, refusedBy, phaseLines: phaseLines.length, racePhase }));
rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
