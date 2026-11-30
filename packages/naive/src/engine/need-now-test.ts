// Tests need-now's ranking by the next unmet checkpoint (packages/naive/src/engine/need-now.ts, P8 of
// docs/design/PHASES_SUBPHASES_BUILD_PLAN_2026-11-30.md): the pure derivation from a position, and one venture walked
// from D1 to its gate, where what each checkpoint still needs comes first and every other row keeps the order the
// priors file gave it. The priors themselves are tested in packages/naive/src/checks/test.ts.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { needNow, needsOf, needsText, neededRecords } from "./need-now.ts";
import type { CheckpointNeed } from "./need-now.ts";
import type { NextCheckpoint } from "./position.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };

const repo = new URL("../../../..", import.meta.url).pathname;
const PRIORS: string[] = Object.keys(JSON.parse(readFileSync(join(repo, "packages/naive/src/engine/need-now.json"), "utf8")).records);

// ---------------------------------------------------------------------------------------------------------------
// The derivation, pure over a position's `next`. No venture is read: the positions are written here, and the record
// type of a route is given, except in the one case that asks the real route table for a route it does not serve.

const checkpoint = (over: Partial<NextCheckpoint> & { subphase: string }): NextCheckpoint => ({
  kind: "exit", met: false, needs: [], note: null, unlocks: [], title: over.subphase, ...over,
});
const needed = (ref: string, kind: "record" | "meeting" | "decision" = "record") =>
  ({ kind, ref, why: `nothing is live at ${ref}`, state: "missing" as const, produced_by: ["f/w"] });

const twoCheckpoints = needsOf({
  next: [
    checkpoint({ subphase: "a", title: "First", unlocks: ["site-build"], needs: [needed("foundation/problem"), needed("products/intake", "meeting")] }),
    checkpoint({ subphase: "b", kind: "entry", needs: [needed("foundation/icp"), needed("foundation/problem")] }),
  ],
}, (ref) => ({ "foundation/problem": "validation-problem", "foundation/icp": "icp" }[ref] ?? null));

expect("each entry a checkpoint needs keeps its subphase, its kind, what would produce it and what the exit unlocks",
  twoCheckpoints.length === 4 && twoCheckpoints[0].subphase === "a" && twoCheckpoints[0].title === "First"
  && twoCheckpoints[0].checkpoint === "exit" && twoCheckpoints[0].record === "validation-problem"
  && twoCheckpoints[0].produced_by.join() === "f/w" && twoCheckpoints[0].unlocks.join() === "site-build", twoCheckpoints[0]);
expect("a meeting or a decision names no record type, so it ranks no row but is still carried",
  twoCheckpoints[1].kind === "meeting" && twoCheckpoints[1].record === null, twoCheckpoints[1]);
expect("an entry checkpoint is named as the entry it is", twoCheckpoints[2].checkpoint === "entry" && twoCheckpoints[2].subphase === "b", twoCheckpoints[2]);
expect("a record type two checkpoints need is ranked once, by the first checkpoint that names it",
  [...neededRecords(twoCheckpoints).keys()].join() === "validation-problem,icp"
  && neededRecords(twoCheckpoints).get("validation-problem")?.subphase === "a", [...neededRecords(twoCheckpoints)].map(([t, n]) => `${t} ${n.subphase}`));
expect("a route this install does not serve as a record ranks no row", needsOf({ next: [checkpoint({ subphase: "a", needs: [needed("nope/nope")] })] })[0].record === null);

expect("the text names the checkpoint, what it unlocks, and the workflow to run for each entry",
  /a exit \(First\), which unlocks site-build/.test(needsText(twoCheckpoints)) && /validation-problem\s+foundation\/problem\s+run f\/w/.test(needsText(twoCheckpoints)), needsText(twoCheckpoints));
expect("an entry nothing shipped produces says so instead of naming a workflow",
  /no function workflow writes it/.test(needsText(needsOf({ next: [checkpoint({ subphase: "a", needs: [{ ...needed("ideas/graph"), produced_by: [] }] })] }))));
expect("with no checkpoint in the way the text says so, and says when the venture is at its gate",
  needsText([]) === "\nNo checkpoint stands in the way." && /stands at its phase gate/.test(needsText([], true)), needsText([], true));

// ---------------------------------------------------------------------------------------------------------------
// One venture, walked from D1 to its gate.

const ws = mkdtempSync(join(tmpdir(), "naive-need-now-"));
const dir = join(ws, "ventures", "acme");
const write = (rel: string, body: unknown) => {
  mkdirSync(join(dir, rel.split("/").slice(0, -1).join("/")), { recursive: true });
  writeFileSync(join(dir, rel), typeof body === "string" ? body : JSON.stringify(body, null, 2) + "\n");
};
mkdirSync(dir, { recursive: true });
const ventureJson = (phase: string) => ({ id: "acme", name: "Acme", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase, departments: ["strategy", "products"] });
write("venture.json", ventureJson("discovery"));

const types = (ns: readonly CheckpointNeed[]) => ns.map((n) => n.record ?? n.ref).join();
const top = (r: ReturnType<typeof needNow>, n: number) => r.rows.slice(0, n).map((x) => x.type).join();
/** The rows after the ranked ones, which must still be in the order the priors file gave them. */
const rest = (r: ReturnType<typeof needNow>) => r.rows.filter((x) => !x.needed_by).map((x) => x.type);
const priorsOrder = (rows: readonly string[]) => rows.join() === PRIORS.filter((t) => rows.includes(t)).join();

const d1 = needNow(dir);
expect("D1's exit is the checkpoint in the way, and its records come first, in the order it named them",
  types(d1.needs) === "idea-graph,founder,goal,pre-registration" && top(d1, 4) === "idea-graph,founder,goal,pre-registration", { needs: types(d1.needs), rows: top(d1, 4) });
expect("each ranked row says which checkpoint needs it, what would produce it and what meeting it unlocks",
  d1.rows[0].needed_by?.subphase === "d1-frame" && d1.rows[0].needed_by?.checkpoint === "exit"
  && d1.rows[0].needed_by?.unlocks.join() === "strategy-intake,interviews"
  && (d1.rows.find((x) => x.type === "pre-registration")?.needed_by?.produced_by ?? []).includes("strategy/intake"), d1.rows[0].needed_by);
expect("every other row keeps the order the priors file gave it", priorsOrder(rest(d1)), rest(d1).slice(0, 8));
expect("a record a checkpoint needs keeps the status and the probability its prior gives it, so the checkpoint ranks and the prior still speaks",
  d1.rows[0].status === "suggest now" && d1.rows[0].now >= 0.5 && d1.rows[0].why !== undefined, d1.rows[0]);
expect("the venture is not at its gate while a checkpoint is unmet", !d1.at_gate);

// A held draft is not live, so the checkpoint still needs it (the EE-217 lock's own rule, through positionOf).
write("_drafts/ideas/graph.json", { venture: "acme", ideas: [] });
expect("a draft the gate holds does not clear a checkpoint, so the record stays ranked first", top(needNow(dir), 1) === "idea-graph");

// D1's four records, live: D2's three regions open at once, so there are three next checkpoints.
write("ideas/graph.json", { venture: "acme", ideas: [{ id: "relay", statement: "Agents cannot tell what is blocked." }] });
write("people/founders/torian.json", { venture: "acme", id: "torian", name: "Torian" });
write("foundation/goals/first.json", { venture: "acme", id: "first", goal: "Learn whether the problem is real." });
write("foundation/pre-registration/first-test.json", { venture: "acme", id: "first-test", thesis: "Teams want one-step installs." });
const d2 = needNow(dir);
expect("a parallel group's open regions each put their own checkpoint in the way, in the module's order",
  [...new Set(d2.needs.map((n) => n.subphase))].join() === "d2-customer,d2-problem,d2-alternatives", d2.needs.map((n) => `${n.subphase} ${n.ref}`));
expect("and their records come first, every region's before the priors",
  types(d2.needs) === "icp,validation-problem,competitor,market-anatomy" && top(d2, 4) === "icp,validation-problem,competitor,market-anatomy", { needs: types(d2.needs), rows: top(d2, 4) });
expect("D1's records are no longer ranked, since its checkpoint is met", !d2.rows.slice(0, 4).some((x) => x.type === "idea-graph") && d2.rows.find((x) => x.type === "idea-graph")?.needed_by === null);
expect("every other row still keeps the priors' order", priorsOrder(rest(d2)), rest(d2).slice(0, 8));
expect("the last region's records are ranked with the first's, not after the priors",
  d2.rows.find((x) => x.type === "market-anatomy")?.needed_by?.subphase === "d2-alternatives", d2.rows.find((x) => x.type === "market-anatomy"));

// The rest of Discovery: the join, the experiments, and then the gate.
write("foundation/icp/maintainers.json", { venture: "acme", id: "maintainers", name: "Maintainers" });
write("foundation/problem.json", { venture: "acme", problem: "Nobody can tell what is blocked." });
write("competitors/github-actions.json", { venture: "acme", id: "github-actions", name: "GitHub Actions" });
write("markets/primary.json", { venture: "acme", id: "primary", name: "CI for small teams" });
const d3 = needNow(dir);
expect("the join's exit is next, and the records it needs come first, with what it unlocks",
  types(d3.needs) === "validation-interview" && top(d3, 1) === "validation-interview"
  && d3.rows[0].needed_by?.unlocks.join() === "site-build,site-publish,booking", d3.needs);
write("validation/interviews/one.json", { venture: "acme", id: "one", with: "a maintainer" });
const d4 = needNow(dir);
expect("the experiments' exit is next once the join has exited, and the result record it needs comes first",
  types(d4.needs) === "evidence" && top(d4, 1) === "evidence" && d4.rows[0].needed_by?.subphase === "d4-test-interest", d4.needs);
expect("a record the priors do not suggest yet is ranked first all the same, and keeps the status its prior gives it",
  d4.rows[0].status === "coming soon" && d4.rows[0].now < 0.5, d4.rows[0]);

// ---------------------------------------------------------------------------------------------------------------
// The command, and `naive need-now`.

const node = (args: string[]) => { const p = spawnSync("node", args, { encoding: "utf8" }); return { ...p, out: p.stdout + p.stderr }; };
const cli = node([join(repo, "packages/naive/src/engine/need-now.ts"), dir]);
expect("the command prints what the next checkpoint needs before the status sections",
  cli.status === 0 && cli.stdout.indexOf("The next checkpoint needs these first") < cli.stdout.indexOf("suggest now (")
  && /d4-test-interest exit \(Test interest\), which unlocks outreach, ads, waitlist-form/.test(cli.stdout), cli.out.slice(0, 600));
expect("and marks the ranked row in its status section with the checkpoint that needs it",
  /evidence\s+now .*d4-test-interest exit needs it\./.test(cli.stdout), cli.stdout.split("\n").filter((l) => l.includes("evidence")).join("\n"));
const asJson = node([join(repo, "packages/naive/src/engine/need-now.ts"), dir, "--json"]);
expect("the command answers the same as the function", asJson.status === 0 && JSON.stringify(JSON.parse(asJson.stdout)) === JSON.stringify(needNow(dir)), asJson.out.slice(0, 300));
const viaNaive = node([join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "need-now", "--venture", dir, "--json"]);
expect("naive need-now answers from outside the venture with --venture",
  viaNaive.status === 0 && JSON.parse(viaNaive.stdout).needs[0]?.record === "evidence", viaNaive.out.slice(0, 300));
expect("naive need-now refuses a directory that is no venture", node([join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "need-now", "--venture", ws]).status !== 0);

// ---------------------------------------------------------------------------------------------------------------
// At the gate, and a phase the lifecycle does not have.

write("evidence/results/first-test.json", { venture: "acme", id: "first-test", result: "6 of 10 raised it unprompted" });
const atGate = needNow(dir);
expect("a venture at its gate has no checkpoint in the way, so nothing is ranked and every row keeps the priors' order",
  atGate.at_gate && atGate.needs.length === 0 && atGate.rows.every((x) => x.needed_by === null) && priorsOrder(atGate.rows.map((x) => x.type)), { at_gate: atGate.at_gate, needs: atGate.needs.length });
expect("and the command says so, where a person decides go, recycle or stop",
  /No checkpoint stands in the way: the venture stands at its phase gate/.test(node([join(repo, "packages/naive/src/engine/need-now.ts"), dir]).stdout));

// A phase that is no phase of the lifecycle has no position, so the priors alone rank, as they already fall back to Discovery.
write("venture.json", ventureJson("nowhere"));
const nowhere = needNow(dir);
expect("a venture.json phase the lifecycle does not have is still answered, by the priors alone",
  nowhere.phase === "discovery" && nowhere.needs.length === 0 && !nowhere.at_gate && priorsOrder(nowhere.rows.map((x) => x.type)), nowhere.needs);

rmSync(ws, { recursive: true, force: true });

console.log(failed ? `\n${failed} failing` : "\nneed-now: all pass");
process.exitCode = failed ? 1 : 0;
