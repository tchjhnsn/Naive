// Tests parallel step groups (packages/naive/src/engine/workflow-group.ts): how a workflow's steps read as blocks,
// which steps each step waits for, what check-functions.ts refuses, and the shipped pilot's own group. Then the
// runner over a group: the steps run at once, their results come back in step order, and a group step that fails
// stops the run after the group.
//
//   node packages/naive/src/engine/workflow-group-test.ts

import { Deferred, Effect } from "effect";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { MemoryFs } from "../core/effect/fs.ts";
import { blocksOf, groupProblems, joinsOf, type Step } from "./workflow-group.ts";
import { code, consider, generate, group, person, workflow } from "./workflow-module.ts";
import type { FunctionWorkflow } from "../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
const step = (id: string, over: Partial<Step> = {}): Step => ({ id, do: `Do ${id}.`, engine: "generate", ...over } as Step);
const shape = (steps: readonly Step[]) => blocksOf(steps).map((b) => `${b.group ?? "-"}:${b.steps.map((s) => s.id).join("+")}`).join(" ");

// ---- Reading the steps.
const plain = [step("a"), step("b")];
expect("a workflow with no group is one block per step", shape(plain) === "-:a -:b", shape(plain));
const grouped = [step("a"), step("p", { group: "g" }), step("q", { group: "g" }), step("c")];
expect("the steps of one group, together in the list, are one block", shape(grouped) === "-:a g:p+q -:c", shape(grouped));
expect("the step after a group waits for every step of the group, and nothing else waits for anything",
  JSON.stringify([...joinsOf(grouped)]) === JSON.stringify([["a", []], ["p", []], ["q", []], ["c", ["p", "q"]]]), [...joinsOf(grouped)]);
expect("a group's own steps wait for the group before them, not for each other",
  JSON.stringify(joinsOf([step("p", { group: "g" }), step("q", { group: "g" }), step("x", { group: "h" }), step("y", { group: "h" })]).get("x")) === JSON.stringify(["p", "q"]));
expect("a group of one is a block of one, and its step waits for nothing", shape([step("a", { group: "g" }), step("b")]) === "g:a -:b");

// ---- What check-functions.ts refuses.
expect("a group of two or more steps, together, with no person's step among them, holds", groupProblems(grouped).length === 0, groupProblems(grouped));
expect("a group of one step is refused, because it says nothing a plain step does not",
  /group g holds one step, a/.test(groupProblems([step("a", { group: "g" }), step("b")])[0] ?? ""), groupProblems([step("a", { group: "g" }), step("b")]));
const split = [step("p", { group: "g" }), step("c"), step("q", { group: "g" })];
expect("a group whose steps are not together is refused, naming them", /steps of group g are not together \(p, q\)/.test(groupProblems(split).join(" ")), groupProblems(split));
const withPerson = [step("p", { group: "g" }), step("q", { group: "g", engine: "person" })];
expect("a person's step in a group is refused, because a person's step waits for that person",
  /step q is a person's and sits in group g/.test(groupProblems(withPerson).join(" ")), groupProblems(withPerson));
expect("a workflow with no group at all has nothing to refuse", groupProblems(plain).length === 0);

// ---- The builder and the shipped pilot.
const m = workflow({
  id: "w", function: "strategy", title: "T", goal: "G", measures: ["learning"], trigger: { kind: "request" }, done_criteria: [],
  steps: [
    code("a", { do: "Check." }, () => Effect.succeed({ ok: true, why: "it holds" })),
    group("g", [generate("p", { do: "One." }), consider(generate("q", { do: "Two." }), { why: "Because." })]),
    person("c", { do: "Sign." }),
  ],
});
expect("the group builder stamps its id on every step of the group and leaves the others alone",
  m.definition.steps.map((s) => `${s.id}:${s.group ?? "-"}`).join() === "a:-,p:g,q:g,c:-", m.definition.steps);
expect("a step in a group keeps its own fields, and a step to consider keeps its consider after the group id",
  JSON.stringify(Object.keys(m.definition.steps[2] as object)) === JSON.stringify(["id", "do", "engine", "group", "consider"]), Object.keys(m.definition.steps[2] as object));
const pilot = JSON.parse(readFileSync(fileURLToPath(new URL("../functions/strategy/workflows/competitor-review.json", import.meta.url)), "utf8")) as FunctionWorkflow;
expect("the shipped competitor review reads the two research steps as one group, joined before check-sources",
  shape(pilot.steps).startsWith("-:name-the-decision who-else-serves-them:identify-competitors+identify-alternatives -:check-sources")
  && JSON.stringify(joinsOf(pilot.steps).get("check-sources")) === JSON.stringify(["identify-competitors", "identify-alternatives"]), shape(pilot.steps));

// ---- The runner over a group: at once, in step order, and a failure stops the run after the group.
/** Runs blocks the way the runner does: a group's steps at once, every other step on its own. */
const drive = (steps: readonly Step[], one: (_id: string) => Effect.Effect<{ id: string; failed?: string }>) => Effect.gen(function* () {
  const out: { id: string; failed?: string }[] = [];
  let stop: string | null = null;
  for (const block of blocksOf(steps)) {
    const got = block.steps.length > 1
      ? [...yield* Effect.forEach(block.steps, (s) => one(s.id), { concurrency: "unbounded" })]
      : [yield* one(block.steps[0]!.id)];
    for (const r of got) { out.push(r); if (r.failed && stop === null) stop = r.failed; }
    if (stop !== null) break;
  }
  return { out, stop };
});
const order: string[] = [];
// p finishes only once q has started. Run one step at a time, nothing after p would ever run, so a run that ends at
// all is a run whose group ran side by side.
const qStarted = Deferred.makeUnsafe<void>();
const rendezvous = (id: string) => Effect.gen(function* () {
  order.push(`${id} started`);
  if (id === "q") yield* Deferred.succeed(qStarted, undefined);
  if (id === "p") yield* Deferred.await(qStarted);
  return { id };
});
const ran = await Effect.runPromise(drive(grouped, rendezvous).pipe(Effect.provide(MemoryFs({})), Effect.timeout(5000)));
expect("a group's steps run at once: one waits for the other to start, and the run still ends",
  ran.out.map((r) => r.id).join() === "a,p,q,c" && order.join() === "a started,p started,q started,c started", { results: ran.out.map((r) => r.id), order });
const stopped = Effect.runSync(drive(grouped, (id) => Effect.succeed(id === "p" ? { id, failed: "p did not settle" } : { id })).pipe(Effect.provide(MemoryFs({}))));
expect("a group step that fails stops the run after the group, with every step of the group reported",
  stopped.out.map((r) => r.id).join() === "a,p,q" && stopped.stop === "p did not settle", stopped);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("workflow groups: all passed");
