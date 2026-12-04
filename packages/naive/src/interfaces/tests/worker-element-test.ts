// A worker with an element (EE-302) writes only the routes that element's steps write, inside its role's reach and its
// record's globs. A write outside the element is refused before the schema. A write inside it lands. The brief loads
// the element's skills and the decision classes its steps raise. The element is fixed once the worker is proposed.
//
//   node packages/naive/src/interfaces/tests/worker-element-test.ts

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runSync } from "../../core/effect/run.ts";
import { agentBrief } from "../../engine/agents/brief.ts";
import { elementWork, shippedElementWork } from "../../engine/element-graph.ts";
import type { GraphInput } from "../../engine/element-graph.ts";
import { intersectPatterns, reachRefusal } from "../../engine/agents/reach.ts";
import { deploy, move, workerWriteRefusal } from "../../engine/agents/workers.ts";
import { call } from "../../router/router.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`);
  if (!ok) failed++;
};

const fixture: GraphInput = {
  elements: [
    { id: "1.0", name: "category", level: 1, parent: null },
    { id: "1.1", name: "group", level: 2, parent: "1.0" },
    { id: "1.1.1", name: "process", level: 3, parent: "1.1" },
    { id: "1.1.1.1", name: "activity", level: 4, parent: "1.1.1" },
  ],
  functions: [{ id: "strategy", category: "1.0" }],
  workflows: [{
    id: "review", function: "strategy", title: "Review", trigger: { kind: "request" }, reads: [],
    steps: [
      { id: "write-one", do: "Write the competitor.", engine: "code", activity: "1.1.1.1", skill: "competitor-research", writes: ["purpose/competitor/[id]"] },
      { id: "other", do: "Write the telos.", engine: "code", writes: ["foundation/telos"], raises: ["set-priorities"] },
    ],
  }],
  records: {},
};

const activity = elementWork(fixture, "1.1.1.1", [{ name: "vision", processGroup: "1.1" }]);
expect("a step's writes, skill and an ancestor skill belong to the activity",
  activity.writes.join() === "purpose/competitor/[id]" && activity.skills.join() === "competitor-research,vision" && activity.decisionClasses.length === 0, activity);
const category = elementWork(fixture, "1.0");
expect("a step with no activity is attached only to its function's category",
  category.writes.join() === "foundation/telos,purpose/competitor/[id]" && category.decisionClasses.join() === "set-priorities", category);
expect("an element no step is attached to writes nothing", elementWork(fixture, "9.9.9.9").writes.length === 0);

const shippedActivity = shippedElementWork("1.1.1.1");
expect("the shipped activity 1.1.1.1 writes competitor records and not the telos",
  shippedActivity.writes.includes("purpose/competitor/[id]") && !shippedActivity.writes.includes("foundation/telos") && shippedActivity.skills.includes("competitor-research"), shippedActivity);
const pipeline = shippedElementWork("3.5.1.6");
expect("the shipped activity 3.5.1.6 writes opportunities, names its skills and raises domain-fact",
  pipeline.writes.includes("sales/opportunities/[id]") && !pipeline.writes.includes("customers/[id]")
  && pipeline.skills.includes("pipeline-review") && pipeline.skills.includes("develop-and-manage-sales-plans")
  && pipeline.decisionClasses.includes("domain-fact"), pipeline);

const narrowed = intersectPatterns(["purpose/competitor/*", "foundation/telos"], ["purpose/competitor/[id]"]);
expect("the intersection drops a glob the element's steps do not write",
  narrowed.every((g) => g.startsWith("purpose/competitor")) && !narrowed.includes("foundation/telos"), narrowed);

const ws = mkdtempSync(join(tmpdir(), "worker-element-"));
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
for (const k of ["MENTURA_READS_AS_OF", "MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_MODEL"]) { delete process.env[k]; delete env[k]; }
interface Reply { ok: boolean, error?: string, gate_rule?: string, may_write?: string[] }
const ask = async (a: { route: string, input?: unknown, actor_id?: string }): Promise<Reply> =>
  await call({ venture: "lab", workspace: ws, action: "write", actor: "agent", ...a }) as Reply;

try {
  const made = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/init-venture.ts"), join(ws, "ventures/lab"), "lab", "--type", "software-startup"], { encoding: "utf8", env });
  if (made.status !== 0) throw new Error(made.stderr || made.stdout);
  const dir = join(ws, "ventures/lab");
  const bound = runSync(deploy(dir, {
    role: "strategy-agent", by: "strategy-agent", sponsor: "Ana", task: "Record one competitor.",
    writes: ["purpose/competitor/*", "foundation/telos"], element: "1.1.1.1",
  }));
  expect("a deployment can name an element", bound.element === "1.1.1.1" && bound.status === "proposed", bound.element);
  expect("the element is fixed once the worker is proposed", /keeps the element/.test(workerWriteRefusal({ stored: bound, input: { ...bound, element: "3.5.1.6" }, person: true }) ?? ""));
  const live = runSync(move(dir, bound.id, { event: "activate", by: "Ana" }));
  const outside = await ask({ route: "foundation/telos", input: { venture: "lab" }, actor_id: live.id });
  expect("a write outside the element is refused before the schema",
    !outside.ok && outside.gate_rule === "worker-reach" && (outside.may_write ?? []).every((g) => g.startsWith("purpose/competitor")), outside);
  const inside = await ask({ route: "purpose/competitor/acme", input: { id: "acme", name: "Acme" }, actor_id: live.id });
  const landed = existsSync(join(dir, "competitors/acme.json"));
  expect("a write inside the element lands", inside.ok === true && inside.gate_rule !== "worker-reach" && landed, inside);
  expect("with no venture folder the same worker is still refused", reachRefusal({ role: live.id, route: "purpose/competitor/acme" })?.rule === "worker-reach");

  const open = runSync(deploy(dir, {
    role: "strategy-agent", by: "strategy-agent", sponsor: "Ana", task: "Record the telos too.",
    writes: ["purpose/competitor/*", "foundation/telos"],
  }));
  const openLive = runSync(move(dir, open.id, { event: "activate", by: "Ana" }));
  const telos = await ask({ route: "foundation/telos", input: { venture: "lab" }, actor_id: openLive.id });
  expect("the same route is not refused for reach when the worker has no element", telos.gate_rule !== "worker-reach", telos);

  const sales = runSync(deploy(dir, {
    role: "marketing-and-sales-agent", by: "marketing-and-sales-agent", sponsor: "Ana", task: "Work the pipeline.",
    element: "3.5.1.6",
  }));
  const brief = agentBrief(sales.id, dir);
  const classes = !(brief instanceof Error) ? brief.element?.decision_classes.map((c) => c.class) ?? [] : [];
  const skillPaths = !(brief instanceof Error) ? brief.element?.skills.map((s) => s.path) ?? [] : [];
  expect("the brief loads the element's skills and the decision class its steps raise",
    !(brief instanceof Error) && brief.element?.id === "3.5.1.6" && classes.includes("domain-fact")
    && skillPaths.some((p) => p.includes("pipeline-review")) && skillPaths.some((p) => p.includes("develop-and-manage-sales-plans"))
    && /element 3\.5\.1\.6/.test(brief.how), brief instanceof Error ? brief.message : { classes, skillPaths, how: brief.how });
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.log(`FAIL  ${failed}`); process.exit(1); }
console.log("pass  worker element");
