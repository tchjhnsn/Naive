// Tests the IT workflows written as TypeScript modules: the shipped JSON of each is still the module's to the byte,
// and every step test the function carries is run on an in-memory business (MemoryFs), for a case that holds and a
// case that does not. The runner's own rule (`ruledStep` in packages/naive/src/engine/workflow-module.ts) is
// exercised once, so a settled status, its reason and its `by: "rule"` are checked here rather than per workflow.
//
// IT carries no code body: of its 15 code steps, 11 record something on a connection or a handoff, which a body
// never writes, and the other 4 are public-source research or judgment. The README beside this folder says which.
//
//   node packages/naive/src/functions/it/workflows/it-code-test.ts

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { MemoryFs } from "../../../core/effect/fs.ts";
import { definitionText, ruledStep, type StepContext, type WorkflowModule } from "../../../engine/workflow-module.ts";
import { phasesDir } from "../../../phases/phases.ts";
import visioning, { pastValidationOrFourPaidSystems } from "./8-1-2-identify-it-customer-transformation-needs.ts";
import governance, { pastValidationOrFourSystems } from "./8-2-1-define-business-technology-and-governance-strategy.ts";
import information, { ranBeforeOrAnyConnection } from "./8-4-2-define-and-maintain-business-information.ts";
import supportPlanning, { anyCaseSinceLastRun, paysOrDependsOnAProvider } from "./8-7-5-define-service-support-planning.ts";
import userSupport, { anyFailingSystemOrCase } from "./8-7-8-operate-it-user-support.ts";
import intake, { validationOrAnyConnection } from "./intake.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };

/** Every shipped phase module, so a rule that asks how far the business stands reads the real lifecycle order. */
const phases: Record<string, string> = {};
for (const id of readdirSync(phasesDir())) {
  const file = join(phasesDir(), id, "phase.json");
  try { phases[file] = readFileSync(file, "utf8"); } catch { /* a folder with no phase.json is not a phase */ }
}

const on = <A>(files: Record<string, unknown>, e: Effect.Effect<A, unknown, "naive/VentureFs">): A =>
  Effect.runSync(e.pipe(Effect.provide(MemoryFs({ ...phases, ...Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)])) }))));
const ctx = (workflow: string, step: string, run = "r2"): StepContext => ({ dir: "/v", workflow: `it/${workflow}`, run, step });

// ---- Every shipped JSON is still generated from its module.
const modules: [string, WorkflowModule][] = [
  ["8-1-2-identify-it-customer-transformation-needs", visioning],
  ["8-2-1-define-business-technology-and-governance-strategy", governance],
  ["8-4-2-define-and-maintain-business-information", information],
  ["8-7-5-define-service-support-planning", supportPlanning],
  ["8-7-8-operate-it-user-support", userSupport],
  ["intake", intake],
];
for (const [id, module] of modules) {
  const shipped = readFileSync(new URL(`./${id}.json`, import.meta.url), "utf8");
  expect(`${id}.json is the module's definition to the byte`, definitionText(module) === shipped);
}

// ---- The business the rules read.
const venture = (phase: string) => ({ "/v/venture.json": { id: "steadfast", name: "Steadfast", phase } });
const connection = (id: string, status = "connected") => ({ [`/v/it/connections/${id}.json`]: { id, title: id, cluster: "communication", status } });
const connections = (status: string, ...ids: string[]) => Object.assign({}, ...ids.map((id) => connection(id, status)));
const spend = (id: string, vendor: string, status = "active") => ({ [`/v/finance/spend/${id}.json`]: { id, vendor, purpose: `Pay ${vendor}`, amount: 10, currency: "USD", cadence: "monthly", account: "main", function: "it", status } });
const supportCase = (id: string, over: Record<string, unknown> = {}) => ({ [`/v/support/cases/${id}.json`]: { id, opened: "2026-11-20T09:00:00Z", channel: "email", kind: "question", summary: `Case ${id}`, status: "open", ...over } });
const ranOn = (workflow: string, at: string) => ({ "/v/.naive/workflow-runs.jsonl": `${JSON.stringify({ workflow: `it/${workflow}`, run: "r1", outcome: "done", at })}\n` });

// ---- ruledStep: a test that holds leaves the step to its engine, one that does not settles it.
const settled = on(venture("discovery"), ruledStep(intake, ctx("intake", "ask-access"), "run:r2/ask-access"));
expect("a test that does not hold makes a step to consider not needed, by rule, with why",
  settled?.status === "not-needed" && settled.engine?.by === "rule" && /before Validation and records no connection/.test(settled.why ?? ""), settled);
expect("a test that holds leaves its step to its engine, and so does a step with no rule",
  on({ ...venture("discovery"), ...connection("inbox") }, ruledStep(intake, ctx("intake", "ask-access"), "run:r2/ask-access")) === null
  && on({}, ruledStep(intake, ctx("intake", "read-what-exists"), "run:r2/read-what-exists")) === null);
const noBody = on({}, ruledStep(governance, ctx("8-2-1-define-business-technology-and-governance-strategy", "build-and-maintain-it-strategic-intelligence"), "run:r2/x"));
expect("a code step with no body is still left to its engine", noBody === null, noBody);

// ---- intake: ask-systems, ask-access and tighten.
const inValidation = on(venture("validation"), validationOrAnyConnection(ctx("intake", "ask-systems")));
expect("the intake's test holds in Validation with no connection", inValidation.holds && /in Validation or later/.test(inValidation.why), inValidation);
const hasOne = on({ ...venture("discovery"), ...connection("inbox") }, validationOrAnyConnection(ctx("intake", "ask-systems")));
expect("the intake's test holds before Validation once a connection exists", hasOne.holds && /records 1 connection: inbox/.test(hasOne.why), hasOne);
const nothing = on(venture("discovery"), validationOrAnyConnection(ctx("intake", "ask-systems")));
expect("the intake's test does not hold before Validation with no connection", !nothing.holds && /uses no outside system Naive knows of/.test(nothing.why), nothing);
const noPhase = on({}, validationOrAnyConnection(ctx("intake", "ask-systems")));
expect("the intake's test holds when the business names no phase a module knows", noPhase.holds && /is unknown/.test(noPhase.why), noPhase);

// ---- 8-1-2 develop-it-visioning.
const paysFour = on({ ...venture("validation"), ...spend("a", "one"), ...spend("b", "two"), ...spend("c", "three"), ...spend("d", "four") },
  pastValidationOrFourPaidSystems(ctx("8-1-2-identify-it-customer-transformation-needs", "develop-it-visioning")));
expect("develop-it-visioning holds in Validation once the business pays four vendors", paysFour.holds && /pays 4 vendors: four, one, three, two/.test(paysFour.why), paysFour);
const paysThree = on({ ...venture("validation"), ...spend("a", "one"), ...spend("b", "two"), ...spend("c", "three"), ...spend("d", "four", "cancelled") },
  pastValidationOrFourPaidSystems(ctx("8-1-2-identify-it-customer-transformation-needs", "develop-it-visioning")));
expect("develop-it-visioning does not hold when a fourth vendor is cancelled and the business is not past Validation",
  !paysThree.holds && /pays 3 vendors, so it pays for no more than three outside systems/.test(paysThree.why), paysThree);
const pastIt = on(venture("beachhead"), pastValidationOrFourPaidSystems(ctx("8-1-2-identify-it-customer-transformation-needs", "develop-it-visioning")));
expect("develop-it-visioning holds in Beachhead, which is past Validation", pastIt.holds && /past Validation/.test(pastIt.why), pastIt);

// ---- 8-2-1 define-and-communicate-digital-transformation-strategy.
const fourSystems = on({ ...venture("validation"), ...connections("connected", "a", "b", "c", "d") },
  pastValidationOrFourSystems(ctx("8-2-1-define-business-technology-and-governance-strategy", "define-and-communicate-digital-transformation-strategy")));
expect("the transformation strategy holds once four connections are not revoked", fourSystems.holds && /4 connections are not revoked: a, b, c, d/.test(fourSystems.why), fourSystems);
const threeLive = on({ ...venture("validation"), ...connections("connected", "a", "b", "c"), ...connections("revoked", "d") },
  pastValidationOrFourSystems(ctx("8-2-1-define-business-technology-and-governance-strategy", "define-and-communicate-digital-transformation-strategy")));
expect("the transformation strategy does not hold when the fourth connection is revoked and the business is not past Validation",
  !threeLive.holds && /holds 3 connections a person has not revoked/.test(threeLive.why), threeLive);

// ---- 8-4-2 maintain-architecture.
const ranBefore = on(ranOn("8-4-2-define-and-maintain-business-information", "2026-11-15T00:00:00Z"),
  ranBeforeOrAnyConnection(ctx("8-4-2-define-and-maintain-business-information", "maintain-architecture")));
expect("maintain-architecture holds once this process has finished a run", ranBefore.holds && /last finished a run on 2026-11-15/.test(ranBefore.why), ranBefore);
const firstRun = on(connection("inbox"), ranBeforeOrAnyConnection(ctx("8-4-2-define-and-maintain-business-information", "maintain-architecture")));
expect("maintain-architecture holds on a first run while the business records a connection", firstRun.holds && /has not finished a run before, and the business records 1 connection/.test(firstRun.why), firstRun);
const nothingYet = on({}, ranBeforeOrAnyConnection(ctx("8-4-2-define-and-maintain-business-information", "maintain-architecture")));
expect("maintain-architecture does not hold on a first run with no connection", !nothingYet.holds && /no architecture to maintain/.test(nothingYet.why), nothingYet);

// ---- 8-7-5 support-learning and external-providers.
const touched = on({ ...ranOn("8-7-5-define-service-support-planning", "2026-11-15T00:00:00Z"), ...supportCase("c1") },
  anyCaseSinceLastRun(ctx("8-7-5-define-service-support-planning", "support-learning")));
expect("support-learning holds for a case opened since the last run, and says what no record holds",
  touched.holds && /1 case was opened or resolved since the last finished run on 2026-11-15/.test(touched.why) && /rating allows is in no record/.test(touched.why), touched);
const quiet = on({ ...ranOn("8-7-5-define-service-support-planning", "2026-11-15T00:00:00Z"), ...supportCase("c0", { opened: "2026-11-10T09:00:00Z" }) },
  anyCaseSinceLastRun(ctx("8-7-5-define-service-support-planning", "support-learning")));
expect("support-learning does not hold when no case was opened or resolved since the last run",
  !quiet.holds && /none can have taken too long/.test(quiet.why), quiet);
const pays = on(spend("a", "one"), paysOrDependsOnAProvider(ctx("8-7-5-define-service-support-planning", "external-providers")));
const paysNothing = on(spend("a", "one", "cancelled"), paysOrDependsOnAProvider(ctx("8-7-5-define-service-support-planning", "external-providers")));
expect("external-providers holds on a spend line and not when every line is cancelled and no connection is recorded",
  pays.holds && /1 spend line and 0 connections/.test(pays.why) && !paysNothing.holds && /pays no outside provider and depends on none/.test(paysNothing.why), [pays, paysNothing]);

// ---- 8-7-8 continuity-action.
const down = on(connection("host", "failing"), anyFailingSystemOrCase(ctx("8-7-8-operate-it-user-support", "continuity-action")));
expect("continuity-action holds while a connection is failing", down.holds && /1 connection is failing: host/.test(down.why), down);
const maybe = on({ ...connection("host"), ...supportCase("c1") }, anyFailingSystemOrCase(ctx("8-7-8-operate-it-user-support", "continuity-action")));
expect("continuity-action holds with a case, whose words no rule reads", maybe.holds && /what each one reports is its own words/.test(maybe.why), maybe);
const allWell = on(connection("host"), anyFailingSystemOrCase(ctx("8-7-8-operate-it-user-support", "continuity-action")));
expect("continuity-action does not hold with no failing connection and no case", !allWell.holds && /nothing reports an outage/.test(allWell.why), allWell);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passing");
