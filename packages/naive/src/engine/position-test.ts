// Tests where a business is (packages/naive/src/engine/position.ts, P2 of the subphases build plan): the pure walk
// over a phase module made here, the shipped modules read by the EE-217 lock's own code, and the whole thing over
// venture folders made here, through `naive position`, the command and the route.
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { runSync } from "../core/effect/run.ts";
import { resolve as resolveRoute } from "../records/routes/routes.ts";
import { loadPhases } from "../phases/phases.ts";
import { recycle } from "./lifecycle.ts";
import { gatherFacts, judge, requirementsIn } from "./prerequisites.ts";
import type { Prerequisites } from "./prerequisites.ts";
import {
  checkpointKey, checkpointsOf, entered, exited, groupOf, judgeCheckpoints, positionOf, positionText, stepsOf,
  unlockedBy, walk,
} from "./position.ts";
import type { Position, Subphase } from "./position.ts";
import type { PhaseModule } from "../records/types/records.d.ts";
import { Effect } from "effect";
import type { NaiveError } from "../core/effect/errors.ts";
import type { VentureServices } from "../core/effect/runtime.ts";

// advance and recycle are Effects (EE-125); this test is their entry point and reads each as ok or refused.
const attempt = <R,>(effect: Effect.Effect<R, NaiveError, VentureServices>): { ok: true; result: R; error?: undefined } | { ok: false; result?: undefined; error: string } => {
  try { return { ok: true, result: runSync(effect) }; } catch (e) { return { ok: false, error: e instanceof Error ? e.message : String(e) }; }
};

let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };

// ---------------------------------------------------------------------------------------------------------------
// The walk, over a phase module and verdicts given as plain data. This is the statechart, and nothing here reads a
// file: the same shape the Lean model (P3) checks.

const MET: Prerequisites = { met: true, missing: [] };
const unmet = (ref: string): Prerequisites => ({ met: false, missing: [{ kind: "record", ref, why: `no record is live at ${ref}`, state: "missing" }] });

/** A subphase: `g` makes it a region of that parallel group, and the rest is what the module would carry. */
const sub = (id: string, over: Partial<Subphase> & { g?: string } = {}): Subphase => {
  const { g, ...rest } = over;
  return {
    id, title: id, runs: g ? { parallel: g } : "in-order", unlocks: [],
    ...(rest.gate === true ? {} : { exit: { requires: { records: [`r/${id}`] } } }), ...rest,
  } as Subphase;
};
const phaseOf = (subphases: Subphase[], over: Partial<PhaseModule> = {}): PhaseModule => ({
  id: "made-up", step: 1, name: "Made up", question: "Where is it?", references: [], subphases,
  gate: { name: "The gate", asks: [], evidence: [] }, workflows: [], weights: { version: "0.1", note: "", functions: {} }, ...over,
} as PhaseModule);

// s1 in order, then three regions of one group, then the join, then the gate: the shape Discovery has.
const made = phaseOf([
  sub("s1", { unlocks: ["first"] }),
  sub("r1", { g: "g", unlocks: ["ra"] }), sub("r2", { g: "g", entry: { requires: { records: ["e/r2"] } } }), sub("r3", { g: "g" }),
  sub("join", { unlocks: ["after"] }),
  sub("decide", { gate: true }),
]);
const verdicts = (met: readonly string[], entries: Readonly<Record<string, boolean>> = {}): Map<string, Prerequisites> => {
  const out = new Map<string, Prerequisites>();
  for (const s of made.subphases) {
    if (s.exit) out.set(checkpointKey(s.id, "exit"), met.includes(s.id) ? MET : unmet(`r/${s.id}`));
    if (s.entry) out.set(checkpointKey(s.id, "entry"), entries[s.id] === false ? unmet(`e/${s.id}`) : MET);
  }
  return out;
};
const states = (met: readonly string[], entries?: Readonly<Record<string, boolean>>) =>
  Object.fromEntries(walk(made, verdicts(met, entries)).subphases.map((p) => [p.id, p.state]));

expect("a parallel region names its group and an in-order subphase names none", groupOf(made.subphases[1]) === "g" && groupOf(made.subphases[0]) === null);
expect("the regions of one group are one step, and each in-order subphase a step of its own",
  JSON.stringify(stepsOf(made.subphases).map((s) => s.map((x) => x.id))) === JSON.stringify([["s1"], ["r1", "r2", "r3"], ["join"], ["decide"]]), stepsOf(made.subphases).map((s) => s.map((x) => x.id)));
expect("every checkpoint of the phase is listed under its own key, entry before exit",
  checkpointsOf(made).map((c) => c.key).join() === "s1 exit,r1 exit,r2 entry,r2 exit,r3 exit,join exit", checkpointsOf(made).map((c) => c.key));

// In-order progress.
expect("with nothing met, the first subphase is active and nothing else has started",
  JSON.stringify(states([])) === JSON.stringify({ s1: "active", r1: "not-started", r2: "not-started", r3: "not-started", join: "not-started", decide: "not-started" }), states([]));
const first = walk(made, verdicts([]));
expect("the first subphase's exit is the one checkpoint in the way, with what it still needs and what it unlocks",
  first.active.join() === "s1" && first.next.length === 1 && first.next[0].subphase === "s1" && first.next[0].kind === "exit"
  && first.next[0].needs[0].ref === "r/s1" && first.next[0].unlocks.join() === "first", first.next);

// An open parallel region: the group's regions start together.
expect("the first subphase exiting opens every region of the group at once",
  JSON.stringify(states(["s1"])) === JSON.stringify({ s1: "exited", r1: "active", r2: "active", r3: "active", join: "not-started", decide: "not-started" }), states(["s1"]));
const open = walk(made, verdicts(["s1"]));
expect("every open region is active at once, and each one's exit is in the way", open.active.join() === "r1,r2,r3" && open.next.map((n) => n.subphase).join() === "r1,r2,r3", open);

// A join waiting on one region.
expect("a region that exited leaves the others running and the join waiting",
  JSON.stringify(states(["s1", "r1", "r2"])) === JSON.stringify({ s1: "exited", r1: "exited", r2: "exited", r3: "active", join: "not-started", decide: "not-started" }), states(["s1", "r1", "r2"]));
expect("one region still running holds the join, whatever the others did", walk(made, verdicts(["s1", "r1", "r2"])).next.map((n) => n.subphase).join() === "r3");
expect("the join opens only when every region has exited", states(["s1", "r1", "r2", "r3"]).join === "active");
expect("the gate waits until the join has exited", states(["s1", "r1", "r2", "r3"]).decide === "not-started");

// The gate subphase: its exit is the phase gate above, so it never exits here.
const atGate = walk(made, verdicts(["s1", "r1", "r2", "r3", "join"]));
expect("with every subphase exited the venture stands at its gate, with no checkpoint left in the way",
  atGate.active.join() === "decide" && atGate.at_gate && atGate.next.length === 0 && atGate.subphases[5].exit === null, atGate);

// A subphase enters before it exits, so an exit met before its entry does not exit it.
expect("a subphase whose own entry is unmet is blocked, not active", states(["s1"], { r2: false }).r2 === "blocked");
expect("a blocked region holds the join, even with its own exit met",
  JSON.stringify(states(["s1", "r1", "r2", "r3"], { r2: false })) === JSON.stringify({ s1: "exited", r1: "exited", r2: "blocked", r3: "exited", join: "not-started", decide: "not-started" }), states(["s1", "r1", "r2", "r3"], { r2: false }));
const early = phaseOf([sub("s1"), sub("later", { entry: { requires: { records: ["e/later"] } } })]);
const earlyVerdicts = new Map([[checkpointKey("s1", "exit"), MET], [checkpointKey("later", "exit"), MET], [checkpointKey("later", "entry"), unmet("e/later")]]);
expect("an exit met before the entry that was to grade it does not exit the subphase",
  walk(early, earlyVerdicts).subphases[1].state === "blocked" && !exited(early.subphases[1], earlyVerdicts) && !entered(early.subphases[1], earlyVerdicts), walk(early, earlyVerdicts).subphases);
expect("a blocked subphase puts its entry in the way, not its exit",
  walk(early, earlyVerdicts).next.map((n) => `${n.subphase} ${n.kind}`).join() === "later entry", walk(early, earlyVerdicts).next);

// A checkpoint nothing judged blocks: a position never counts progress no verdict answered for.
const unjudged = new Map<string, Prerequisites>([[checkpointKey("s1", "exit"), MET]]);
expect("a subphase whose entry no verdict answers for is blocked, not active",
  walk(made, unjudged).subphases.find((p) => p.id === "r2")?.state === "blocked" && !entered(made.subphases[2], unjudged), walk(made, unjudged).subphases.map((p) => `${p.id} ${p.state}`));
expect("a subphase whose exit no verdict answers for stays active, and does not exit",
  walk(made, unjudged).subphases.find((p) => p.id === "r1")?.state === "active" && !exited(made.subphases[1], unjudged), walk(made, unjudged).subphases.map((p) => `${p.id} ${p.state}`));
expect("an unjudged checkpoint is in the way with nothing to show, because nothing was read",
  walk(made, unjudged).next.map((n) => `${n.subphase} ${n.kind} ${n.needs.length}`).join() === "r1 exit 0,r2 entry 0,r3 exit 0", walk(made, unjudged).next.map((n) => `${n.subphase} ${n.kind} ${n.needs.length}`));
expect("and it unlocks nothing, because no subphase exited on it", unlockedBy([], made, unjudged).join() === "first", unlockedBy([], made, unjudged));

// What a checkpoint cannot say, it does not say: the note is carried through.
const noted = phaseOf([sub("s1", { exit: { requires: { records: ["r/s1"] }, note: "a result for each experiment" } })]);
expect("a checkpoint's own note is carried through, because the requires shape cannot count",
  walk(noted, verdicts([])).subphases[0].exit?.note === "a result for each experiment");

// Capabilities open with the walk, not with a record that happens to be live early.
expect("a capability opens when its subphase exits", unlockedBy([], made, verdicts(["s1"])).join() === "first");
expect("a record live before its subphase's turn unlocks nothing", unlockedBy([], made, verdicts(["r1"])).length === 0, unlockedBy([], made, verdicts(["r1"])));
expect("every exited subphase's capabilities are open together", unlockedBy([], made, verdicts(["s1", "r1", "r2", "r3"])).join() === "first,ra");

// A phase already passed counts as passed: its gate was the proof, so all of its unlocks are open whatever its records say.
const before = phaseOf([sub("p1", { unlocks: ["earlier"] }), sub("p2", { unlocks: ["earlier-too"] })], { step: 0 });
expect("every subphase of a passed phase counts as exited, so all its capabilities are open",
  unlockedBy([before], made, verdicts([])).join() === "earlier,earlier-too", unlockedBy([before], made, verdicts([])));
expect("a passed phase's capabilities are open beside the current phase's own", unlockedBy([before], made, verdicts(["s1"])).join() === "earlier,earlier-too,first");

// ---------------------------------------------------------------------------------------------------------------
// The shipped modules, read by the lock's own code.

const repo = new URL("../../../..", import.meta.url).pathname;
const node = (args: string[]) => { const p = spawnSync("node", args, { encoding: "utf8" }); return { ...p, out: p.stdout + p.stderr }; };
const phases = runSync(loadPhases());
const ws = mkdtempSync(join(tmpdir(), "naive-position-"));
const dir = join(ws, "ventures", "acme");
const write = (rel: string, body: unknown) => {
  mkdirSync(join(dir, rel.split("/").slice(0, -1).join("/")), { recursive: true });
  writeFileSync(join(dir, rel), typeof body === "string" ? body : JSON.stringify(body, null, 2) + "\n");
};
mkdirSync(dir, { recursive: true });
write("venture.json", { id: "acme", name: "Acme", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["strategy", "products"] });

const everyCheckpoint = phases.flatMap((p) => checkpointsOf(p).map((c) => ({ ...c, reqs: requirementsIn((c.kind === "entry" ? c.subphase.entry : c.subphase.exit)?.requires) })));
const allFacts = runSync(gatherFacts(dir, everyCheckpoint.flatMap((c) => c.reqs)));
const judged = everyCheckpoint.map((c) => ({ key: c.key, v: judge(c.reqs, allFacts) }));
expect("every checkpoint of every shipped module is read by the EE-217 lock's own code, with nothing it cannot resolve",
  judged.length === 19 && judged.every(({ v }) => v.missing.every((m) => m.state === "missing")), judged.filter(({ v }) => v.missing.some((m) => m.state === "unresolved")));
expect("judgeCheckpoints answers under the same keys", (() => {
  const mine = runSync(judgeCheckpoints(dir, phases));
  return judged.every(({ key, v }) => mine.get(key)?.met === v.met);
})());

// ---------------------------------------------------------------------------------------------------------------
// One venture, walked from nothing to D2's three regions open.

const at = () => positionOf(dir);
const stateOf = (p: Position, id: string) => p.subphases.find((s) => s.id === id)?.state;
const d1 = at();
expect("a venture in Discovery is at D1, and the phase, its question and its gate come from the phase module",
  d1.phase === "discovery" && d1.name === "Discovery" && d1.step === 1 && d1.of === 5 && d1.gate === "Problem-solution fit" && d1.active.join() === "d1-frame", d1);
expect("D1's exit is the checkpoint in the way, with every record it still needs",
  d1.next.length === 1 && d1.next[0].subphase === "d1-frame" && d1.next[0].needs.map((n) => n.ref).join() === "ideas/graph,people/founders,foundation/goals,foundation/pre-registration", d1.next[0]);
expect("each unmet record names the workflows that would produce it, and says so when none does",
  d1.next[0].needs.find((n) => n.ref === "ideas/graph")?.produced_by.length === 0
  && (d1.next[0].needs.find((n) => n.ref === "foundation/pre-registration")?.produced_by ?? []).includes("strategy/intake"), d1.next[0].needs);
expect("nothing is unlocked and the venture is not at its gate", d1.unlocked.length === 0 && !d1.at_gate);
expect("D2's regions have not started, and neither has the join or the gate",
  ["d2-customer", "d2-problem", "d2-alternatives", "d3-talk", "d4-test-interest", "d5-decide"].every((id) => stateOf(d1, id) === "not-started"), d1.subphases);

// A draft the gate holds is not live, so it does not count (the lock's own rule).
write("_drafts/ideas/graph.json", { venture: "acme", ideas: [] });
expect("a held draft does not meet a checkpoint", at().next[0].needs.some((n) => n.ref === "ideas/graph"), at().next[0].needs.map((n) => n.ref));
expect("and the subphase is still the active one", at().active.join() === "d1-frame");

// D1's four records, written live.
write("ideas/graph.json", { venture: "acme", ideas: [{ id: "relay", statement: "Agents cannot tell what is blocked." }] });
write("people/founders/torian.json", { venture: "acme", id: "torian", name: "Torian" });
write("foundation/goals/first.json", { venture: "acme", id: "first", goal: "Learn whether the problem is real." });
write("foundation/pre-registration/first-test.json", { venture: "acme", id: "first-test", measure: "interviews", threshold: "8 of 10 raise it unprompted" });
const d2 = at();
expect("D1 exiting opens all three of D2's regions at once",
  stateOf(d2, "d1-frame") === "exited" && d2.active.join() === "d2-customer,d2-problem,d2-alternatives", d2.subphases.map((s) => `${s.id} ${s.state}`));
expect("each open region's exit is in the way, and D3 is still waiting",
  d2.next.map((n) => n.subphase).join() === "d2-customer,d2-problem,d2-alternatives" && stateOf(d2, "d3-talk") === "not-started", d2.next.map((n) => n.subphase));
expect("D1's exit unlocked what its module says", d2.unlocked.join() === "strategy-intake,interviews", d2.unlocked);

// A join waiting on one region: two of D2's three regions exit.
write("foundation/icp/maintainers.json", { venture: "acme", id: "maintainers", name: "Maintainers" });
write("foundation/problem.json", { venture: "acme", problem: "Nobody can tell what is blocked." });
const twoOfThree = at();
expect("two regions exited leaves the third running and D3 waiting on it",
  twoOfThree.active.join() === "d2-alternatives" && stateOf(twoOfThree, "d3-talk") === "not-started"
  && twoOfThree.next.map((n) => n.subphase).join() === "d2-alternatives", twoOfThree.subphases.map((s) => `${s.id} ${s.state}`));
expect("the capability the exited region unlocks is open, and the join's is not",
  twoOfThree.unlocked.includes("interview-recruiting") && !twoOfThree.unlocked.includes("site-build"), twoOfThree.unlocked);
expect("the last region names both records it still needs", twoOfThree.next[0].needs.map((n) => n.ref).join() === "purpose/competitor,markets", twoOfThree.next[0].needs);

// The join: every region exited, so D3 opens, and the public capabilities wait on its exit.
write("competitors/github-actions.json", { venture: "acme", id: "github-actions", name: "GitHub Actions" });
write("markets/primary.json", { venture: "acme", id: "primary", name: "CI for small teams" });
const joined = at();
expect("every region exited opens the join", joined.active.join() === "d3-talk" && stateOf(joined, "d2-alternatives") === "exited", joined.subphases.map((s) => `${s.id} ${s.state}`));
expect("the join's exit says what it unlocks, the public test page", joined.next[0].unlocks.join() === "site-build,site-publish,booking", joined.next[0]);
expect("and it carries the note the requires shape cannot say, the count the pre-registration set", /as many as the pre-registration set/.test(joined.next[0].note ?? ""), joined.next[0].note);

// ---------------------------------------------------------------------------------------------------------------
// The command, the text and the route.

const cli = node([join(repo, "packages/naive/src/engine/position.ts"), dir, "--json"]);
expect("the command answers the same as the function", cli.status === 0 && JSON.stringify(JSON.parse(cli.stdout)) === JSON.stringify(at()), cli.out.slice(0, 300));
const text = node([join(repo, "packages/naive/src/engine/position.ts"), dir]);
expect("the text names the phase, the active subphase and what is next", text.status === 0 && /acme: Discovery \(phase 1 of 5\)/.test(text.stdout) && /Running now: d3-talk/.test(text.stdout) && /Next: d3-talk exit \(1 to go, unlocks site-build, site-publish, booking\)\./.test(text.stdout), text.out.slice(0, 400));
expect("the text marks each subphase's state", /✓ d1-frame/.test(text.stdout) && /● d3-talk/.test(text.stdout) && /○ d5-decide/.test(text.stdout), text.stdout);
expect("positionText says so when nothing is unlocked", /Unlocked so far: nothing\./.test(positionText({ ...at(), unlocked: [] })));
expect("the command refuses with usage and exit 2 when no venture is named", node([join(repo, "packages/naive/src/engine/position.ts")]).status === 2);
const route = resolveRoute("system/position").r;
expect("system/position is a command route on position.ts that the router may run",
  route?.kind === "command" && route.script === "packages/naive/src/engine/position.ts" && route.actions.includes("run"), route);
const viaRouter = node([join(repo, "packages/naive/src/interfaces/cli/mentura.ts"), "system/position", "run", "--workspace", ws, "--venture", "acme", "--json"]);
expect("the route answers through the router", viaRouter.status === 0 && /"phase": "discovery"/.test(viaRouter.stdout), viaRouter.out.slice(0, 400));
const viaNaive = node([join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "position", "--venture", dir, "--json"]);
expect("naive position answers from outside the venture with --venture", viaNaive.status === 0 && JSON.parse(viaNaive.stdout).active.join() === "d3-talk", viaNaive.out.slice(0, 300));
expect("naive position refuses a directory that is no venture", node([join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "position", "--venture", ws]).status !== 0);

// A phase the lifecycle does not have cannot be answered, and it says which phases there are.
write("venture.json", { id: "acme", name: "Acme", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "nowhere", departments: ["strategy"] });
const nowhere = node([join(repo, "packages/naive/src/engine/position.ts"), dir]);
expect("a venture.json phase that is no phase of the lifecycle cannot be answered", nowhere.status === 2 && /no phase of the lifecycle/.test(nowhere.out), nowhere.out.slice(0, 300));

// ---------------------------------------------------------------------------------------------------------------
// A recycle to an earlier phase: position follows venture.json, which is what the recycle moves.

const back = join(ws, "ventures", "tandem");
cpSync(join(repo, "packages/naive/src/records/examples/workspace/ventures/tandem"), back, { recursive: true });
const inValidation = positionOf(back);
expect("the venture is read in the phase venture.json names, with that phase's subphases",
  inValidation.phase === "validation" && inValidation.subphases.map((s) => s.id).join() === "v1-offer,v2-experiments,v2-usage,v3-decide", inValidation.subphases.map((s) => s.id));
// Discovery is passed, so its gate was the proof: every one of its unlocks is open, whatever Validation's records say.
const DISCOVERY_UNLOCKS = ["strategy-intake", "interviews", "interview-recruiting", "site-build", "site-publish", "booking", "outreach", "ads", "waitlist-form"];
expect("a venture in Validation holds every capability Discovery unlocks, because Discovery's gate was the proof",
  DISCOVERY_UNLOCKS.every((c) => inValidation.unlocked.includes(c)), inValidation.unlocked);
expect("and none of Validation's own, whose subphases have not exited",
  !["product-page", "trial-signup", "payments", "customer-service-intake"].some((c) => inValidation.unlocked.includes(c)), inValidation.unlocked);
const rc = attempt(recycle(back, "discovery", { why: "the problem was never confirmed", by: { kind: "person", via: "cli", id: "maya" } }));
expect("a person's recycle is recorded", rc.ok, rc.error);
const recycled = positionOf(back);
expect("after a recycle position reports the earlier phase and walks its subphases",
  recycled.phase === "discovery" && recycled.step === 1 && recycled.subphases.map((s) => s.id).join() === "d1-frame,d2-customer,d2-problem,d2-alternatives,d3-talk,d4-test-interest,d5-decide", recycled.subphases.map((s) => s.id));
expect("a recycle closes the capabilities the phase it left had opened, because that phase is no longer passed",
  recycled.unlocked.length < inValidation.unlocked.length && !DISCOVERY_UNLOCKS.slice(3).some((c) => recycled.unlocked.includes(c)), recycled.unlocked);
expect("and Discovery's own are open again only as its records show, since it is the current phase now",
  recycled.unlocked.every((c) => DISCOVERY_UNLOCKS.includes(c)), recycled.unlocked);
expect("a recycle never skips: the earlier phase is walked from its first unmet checkpoint, whatever later records exist",
  recycled.active.length > 0 && recycled.subphases.indexOf(recycled.subphases.find((s) => s.state === "active")!) <= recycled.subphases.findIndex((s) => s.state === "not-started" || s.gate), recycled.subphases.map((s) => `${s.id} ${s.state}`));
expect("nothing about the position was written: the venture holds no position record",
  !readFileSync(join(back, "provenance.jsonl"), "utf8").includes("position"), "");

rmSync(ws, { recursive: true, force: true });

console.log(failed ? `\n${failed} failing` : "\nposition: all pass");
process.exitCode = failed ? 1 : 0;
