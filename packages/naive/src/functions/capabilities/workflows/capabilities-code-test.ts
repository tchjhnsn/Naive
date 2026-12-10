// Tests the rules the capabilities workflow modules hold: the tests the runner settles a step to consider with
// (`ruledStep` in packages/naive/src/engine/workflow-module.ts). Each rule is run over a business in memory
// (MemoryFs), once where it holds and once where it does not, and once more over the coaching example venture on
// disk, which is the business these rules will meet. No step of this function carries a code body: see the README.
//
//   node packages/naive/src/functions/capabilities/workflows/capabilities-code-test.ts

import { Effect } from "effect";
import { fileURLToPath } from "node:url";
import { MemoryFs, NodeFs } from "../../../core/effect/fs.ts";
import { ruledStep, type StepContext, type WorkflowModule } from "../../../engine/workflow-module.ts";
import quality, { processesWithChecks } from "./13-3-4-implement-and-maintain-the-enterprise-quality.ts";
import km, { threeOrMoreFunctions } from "./13-5-1-develop-km-strategy.ts";
import change, { moreThanOnePerson, staleProcess, threeOrMorePeople } from "./13-4-1-plan-for-change.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
const on = <A>(files: Record<string, unknown>, e: Effect.Effect<A, unknown, "naive/VentureFs">): A =>
  Effect.runSync(e.pipe(Effect.provide(MemoryFs(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]))))));
const onDisk = <A>(e: Effect.Effect<A, unknown, "naive/VentureFs">): A => Effect.runSync(e.pipe(Effect.provide(NodeFs)));
const ctx = (step: string, dir = "/v"): StepContext => ({ dir, workflow: "capabilities/x", run: "r2", step });
const coaching = fileURLToPath(new URL("../../../records/examples/coaching/ventures/steadfast", import.meta.url));
const day = (offset: number): string => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

const venture = (over: Record<string, unknown> = {}) => ({ "/v/venture.json": { id: "v", name: "V", phase: "beachhead", departments: ["strategy", "capabilities"], ...over } });
const proc = (id: string, over: Record<string, unknown> = {}) => ({ id, name: id, purpose: "p", owner: "p-1", trigger: "t", status: "active", last_reviewed: day(-10), steps: [{ id: "s-1", do: "d", control_point: true }], ...over });
const checked = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`/v/capabilities/processes/p-${i}.json`, JSON.stringify(proc(`p-${i}`))]));
const people = (...ids: string[]) => ({ "/v/people/people.json": { venture: "v", mode: "team", people: ids.map((id) => ({ id, name: id, role: "founder" })) } });

// ---- 13-3-4: plan-and-deploy-eqms-scope.
const three = on({ ...venture(), ...checked(3) }, processesWithChecks(ctx("plan-and-deploy-eqms-scope")));
expect("three checked processes are not more than three", three.holds === false && /3 active processes carry a check/.test(three.why), three);
const four = on({ ...venture(), ...checked(4) }, processesWithChecks(ctx("plan-and-deploy-eqms-scope")));
expect("four checked processes are more than three", four.holds && /4 active processes/.test(four.why), four);
const uncheckedOrDraft = on({
  ...venture(),
  ...checked(3),
  "/v/capabilities/processes/draft.json": proc("draft", { status: "draft" }),
  "/v/capabilities/processes/plain.json": proc("plain", { steps: [{ id: "s-1", do: "d" }] }),
}, processesWithChecks(ctx("plan-and-deploy-eqms-scope")));
expect("a draft process and one with no control point do not count", uncheckedOrDraft.holds === false, uncheckedOrDraft);

// ---- 13-5-1: define-core-and-unit-roles.
const twoFunctions = on(venture(), threeOrMoreFunctions(ctx("define-core-and-unit-roles")));
expect("two functions are fewer than three", twoFunctions.holds === false && /runs 2 functions/.test(twoFunctions.why), twoFunctions);
const threeFunctions = on(venture({ departments: ["strategy", "capabilities", "finance"] }), threeOrMoreFunctions(ctx("define-core-and-unit-roles")));
expect("three functions are three or more", threeFunctions.holds && /3 functions/.test(threeFunctions.why), threeFunctions);
const coachingFunctions = onDisk(threeOrMoreFunctions(ctx("define-core-and-unit-roles", coaching)));
expect("the coaching example runs three or more functions", coachingFunctions.holds, coachingFunctions);

// ---- 13-4-1: the people tests.
const alone = on({ ...venture(), ...people("p-1") }, moreThanOnePerson(ctx("identify-change-champions")));
expect("one person is not more than one", alone.holds === false && /records 1 person/.test(alone.why), alone);
const two = on({ ...venture(), ...people("p-1", "p-2") }, moreThanOnePerson(ctx("identify-change-champions")));
expect("two people are more than one", two.holds && /records 2 people/.test(two.why), two);
const twoForATeam = on({ ...venture(), ...people("p-1", "p-2") }, threeOrMorePeople(ctx("form-design-team")));
expect("two people cannot be the work of three", twoForATeam.holds === false && /the work of 3/.test(twoForATeam.why), twoForATeam);
const threePeople = on({ ...venture(), ...people("p-1", "p-2", "p-3") }, threeOrMorePeople(ctx("form-design-team")));
expect("three people can be the work of three", threePeople.holds, threePeople);
const noPeopleRecord = on(venture(), moreThanOnePerson(ctx("identify-change-champions")));
expect("a venture with no people record records no people", noPeopleRecord.holds === false && /records 0 people/.test(noPeopleRecord.why), noPeopleRecord);

// ---- 13-4-1: assess-cultural-context.
const fresh = on({ ...venture(), ...checked(2) }, staleProcess(ctx("assess-cultural-context")));
expect("a catalog reviewed inside two quarters is not stale", fresh.holds === false && /reviewed inside two quarters/.test(fresh.why), fresh);
const old = on({ ...venture(), ...checked(2), "/v/capabilities/processes/old.json": proc("old", { last_reviewed: day(-200) }) }, staleProcess(ctx("assess-cultural-context")));
expect("a process unreviewed for more than two quarters is stale", old.holds && /old \(active, reviewed/.test(old.why), old);
const retired = on({ ...venture(), ...checked(2), "/v/capabilities/processes/gone.json": proc("gone", { status: "retired" }) }, staleProcess(ctx("assess-cultural-context")));
expect("a retired process is stale whatever its review date", retired.holds && /gone \(retired/.test(retired.why), retired);
const neverReviewed = on({ ...venture(), "/v/capabilities/processes/new.json": proc("new", { last_reviewed: null }) }, staleProcess(ctx("assess-cultural-context")));
expect("a process nobody has reviewed is stale", neverReviewed.holds && /reviewed never/.test(neverReviewed.why), neverReviewed);

// ---- the runner settles each step by rule.
const run = (m: WorkflowModule, files: Record<string, unknown>, step: string) => on(files, ruledStep(m, ctx(step), "run:r2/x"));
const settled = run(km, venture(), "define-core-and-unit-roles");
expect("the runner settles define-core-and-unit-roles as not needed, by rule", settled?.status === "not-needed" && settled.engine?.by === "rule", settled);
const left = run(quality, { ...venture(), ...checked(4) }, "plan-and-deploy-eqms-scope");
expect("a step whose test holds and that has no body is left to its engine", left === null, left);
expect("every module of this function loads", [quality, km, change].every((m) => m.definition.steps.length > 0));

console.log(failed ? `${failed} failing` : "all passing");
if (failed) process.exit(1);
