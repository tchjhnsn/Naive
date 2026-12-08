// Tests workflows written as TypeScript modules (packages/naive/src/engine/workflow-module.ts): the builders make the
// definition the JSON is generated from, a module is found beside its JSON, and the rules the runner asks first
// (`ruledStep`) settle a step by a code body or a test, on a module built here and run on an in-memory business
// (MemoryFs). The shipped competitor review's own rules are tested beside it, in
// packages/naive/src/functions/strategy/workflows/competitor-review-test.ts, since engine imports no function module.
//
//   node packages/naive/src/engine/workflow-module-test.ts

import { Effect } from "effect";
import { MemoryFs, NodeFs } from "../core/effect/fs.ts";
import { code, consider, generate, modulePath, moduleOf, person, ruledStep, workflow, type StepContext } from "./workflow-module.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
const on = <A>(e: Effect.Effect<A, unknown, "naive/VentureFs">): A => Effect.runSync(e.pipe(Effect.provide(MemoryFs({}))));
const ctx = (step: string): StepContext => ({ dir: "/v", workflow: "strategy/w", run: "r1", step });

// ---- The builders.
const holds = () => Effect.succeed({ ok: true, why: "the rule holds for this business" });
const m = workflow({
  id: "w", function: "strategy", title: "T", goal: "G", measures: ["learning"], trigger: { kind: "request" }, done_criteria: [],
  steps: [
    code("c", { writes: ["decisions/*"], do: "Check a rule." }, holds),
    code("f", { writes: ["decisions/*"], do: "Check another rule." }, () => Effect.succeed({ ok: false, why: "the rule fails here" })),
    consider(generate("g", { do: "Write words.", skill: "s" }), { why: "Because.", when: "Something holds." }, () => Effect.succeed({ holds: false, why: "nothing holds" })),
    person("p", { do: "Sign up." }),
  ],
});
expect("each builder names its engine and keeps the fields in the order the shipped JSON keeps them",
  JSON.stringify(m.definition.steps.map((s) => [s.id, s.engine, Object.keys(s)])) === JSON.stringify([["c", "code", ["id", "do", "writes", "engine"]], ["f", "code", ["id", "do", "writes", "engine"]], ["g", "generate", ["id", "do", "skill", "engine", "consider"]], ["p", "person", ["id", "do", "engine"]]]), m.definition.steps);
expect("a body and a test are kept by step id, apart from the definition", m.bodies.has("c") && m.tests.has("g") && !m.bodies.has("p") && m.definition.steps.every((s) => !("body" in s) && !("test" in s)), [...m.bodies.keys(), ...m.tests.keys()]);
expect("a step to consider keeps its why and its when, and leaves out a when it was not given",
  JSON.stringify(m.definition.steps[2].consider) === JSON.stringify({ why: "Because.", when: "Something holds." }) && !("when" in (consider(person("x", { do: "d" }), { why: "w" }).definition.consider ?? {})));

// ---- Finding a module beside its JSON.
expect("the module is found beside its JSON and loads", modulePath("strategy", "competitor-review").endsWith("strategy/workflows/competitor-review.ts")
  && (await Effect.runPromise(moduleOf("strategy", "competitor-review").pipe(Effect.provide(NodeFs))))?.definition.id === "competitor-review");
expect("a workflow with no module is JSON alone", (await Effect.runPromise(moduleOf("strategy", "intake").pipe(Effect.provide(NodeFs)))) === null);

// ---- ruledStep.
const ruled = (step: string) => on(ruledStep(m, ctx(step), `run:r1/${step}`));
expect("a step the module holds no rule for is left to its engine", ruled("p") === null);
const ok = ruled("c");
expect("a code body that holds settles the step as nothing to record, by rule, with what it found",
  ok?.status === "nothing-to-record" && ok.engine?.by === "rule" && ok.engine.declared === "code" && !ok.failed && ok.why === "the rule holds for this business", ok);
const bad = ruled("f");
expect("a code body that does not hold fails the step, which stops the run", bad?.status === "skipped" && bad.failed === bad.why && /the rule fails here/.test(bad?.why ?? ""), bad);
const nn = ruled("g");
expect("a test that does not hold makes a step to consider not needed, by rule, with why", nn?.status === "not-needed" && nn.engine?.by === "rule" && nn.why === "nothing holds", nn);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passing");
