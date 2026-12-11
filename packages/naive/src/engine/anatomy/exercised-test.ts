#!/usr/bin/env node
// Tests exercised.ts: a record type is exercised by one example that passes its schema, a workflow by its own
// test, and nothing else counts; the shipped repository exercises competitor-review and at least one record type.
import { runSync } from "../../core/effect/run.ts";
import { EXAMPLES, exercisedBy, loadExercised } from "./exercised.ts";

let fails = 0;
const t = (name: string, ok: unknown) => { console.log(`${ok ? "pass" : "FAIL"}  ${name}`); if (!ok) fails++; };

const model = [
  { id: "goal", schema: "packages/naive/src/records/goal.schema.json", paths: ["instance/**/goals/*.json", `${EXAMPLES}*/goals/*.json`] },
  { id: "bet", schema: "packages/naive/src/records/bet.schema.json", paths: ["instance/**/bets/*.json"] },
  { id: "loose", paths: [`${EXAMPLES}*/loose.json`] },
];
const passes = (_schema: string, value: unknown) => typeof value === "object" && value !== null && "ok" in value;
const run = (examples: { path: string, value: unknown }[], workflowTests: string[] = []) => exercisedBy({ examples, model, validates: passes, workflowTests });

t("an example that passes its schema exercises its record type", run([{ path: `${EXAMPLES}software/goals/g.json`, value: { ok: 1 } }]).has("record:goal"));
t("an example that fails its schema exercises nothing", !run([{ path: `${EXAMPLES}software/goals/g.json`, value: {} }]).has("record:goal"));
t("a file outside the type's example globs exercises nothing", !run([{ path: `${EXAMPLES}software/other/g.json`, value: { ok: 1 } }]).has("record:goal"));
t("a type with no example glob is never exercised", !run([{ path: `${EXAMPLES}software/bets/b.json`, value: { ok: 1 } }]).has("record:bet"));
t("a type with no schema is never exercised", !run([{ path: `${EXAMPLES}software/loose.json`, value: { ok: 1 } }]).has("record:loose"));
t("a workflow test exercises its workflow", run([], ["strategy/competitor-review"]).has("workflow:strategy/competitor-review"));
t("nothing else is exercised", run([], []).size === 0);

const shipped = runSync(loadExercised());
t("the shipped repository exercises strategy/competitor-review", shipped.has("workflow:strategy/competitor-review"));
t("the shipped repository exercises the customer record type", shipped.has("record:customer"));
t("every key is a record or a workflow", [...shipped].every((k) => k.startsWith("record:") || k.startsWith("workflow:")));

if (fails) { console.error(`${fails} failed`); process.exit(1); }
console.log("exercised: all pass");
