#!/usr/bin/env node
// Tests the derived read routes over ledgers and catalogs that had only a command: operations/skipped, it/languages,
// it/languages/score, documents/audiences, foundation/goal-tree and foundation/goal-history/[id]. Each answers through
// the router on a copy of the coaching example and writes nothing; a command route ending in [id] hands the id to its
// script.
//
//   node packages/naive/src/interfaces/tests/derived-routes-test.ts
//
// The workspace is a temporary copy; nothing is written into the repository.

import { cpSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../../records/index.ts";
import { call } from "../../router/router.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };

const ws = mkdtempSync(join(tmpdir(), "derived-routes-"));
cpSync(join(ROOT, "packages/naive/src/records/examples/coaching"), ws, { recursive: true });
process.env.MENTURA_WORKSPACE = ws;
const dir = join(ws, "ventures", "steadfast");
const venture = "steadfast";
const files = (): string => JSON.stringify(readdirSync(dir, { recursive: true }).sort());
const before = files();
const read = (route: string, action = "read", input?: Record<string, unknown>) => call({ venture, route, action, actor: "person", actor_id: "p-maya", ...(input ? { input } : {}) });
type Out = { ok: boolean; error?: string; result?: Record<string, unknown> };

const skipped = await read("operations/skipped") as Out;
expect("operations/skipped answers the ledger", skipped.ok && Array.isArray(skipped.result?.skipped), skipped);

const criteria = await read("it/languages") as Out;
expect("it/languages answers the rubric's criteria", criteria.ok && Array.isArray(criteria.result?.criteria) && (criteria.result!.criteria as unknown[]).length > 0, criteria);

writeFileSync(join(dir, "score.json"), JSON.stringify({ system: "billing", candidates: [{ id: "ts", language: "TypeScript", scores: { "runtime-fit": 4 } }] }));
const scored = await read("it/languages/score", "run", { value: "score.json" }) as Out;
expect("it/languages/score ranks a score file in the business folder and names no winner", scored.ok && scored.result?.system === "billing" && scored.result?.decides === "person", scored);
const noValue = await read("it/languages/score", "run") as Out;
expect("it/languages/score needs a value", !noValue.ok, noValue);

const audiences = await read("documents/audiences") as Out;
const founder = (audiences.result?.audiences as { id: string; document_kinds: string[] }[] | undefined)?.find((a) => a.id === "founder");
expect("documents/audiences answers the catalog with the document kinds written for each", audiences.ok && founder && founder.document_kinds.length > 0, audiences);

const tree = await read("foundation/goal-tree") as Out;
const goals = (tree.result?.goals as { id: string }[] | undefined) ?? [];
expect("foundation/goal-tree answers the goal tree", tree.ok && goals.length > 0, tree);

const history = await read(`foundation/goal-history/${goals[0]?.id}`) as Out;
expect("foundation/goal-history/[id] hands the id to the script and answers that goal's versions", history.ok && history.result?.goal === goals[0]?.id && Array.isArray(history.result?.versions), history);
const missing = await read("foundation/goal-history/no-such-goal") as Out;
expect("a goal with no provenance has no versions", missing.ok && (missing.result?.versions as unknown[]).length === 0, missing);

expect("the routes write nothing in the business folder but the score file the test put there", files() === JSON.stringify([...JSON.parse(before), "score.json"].sort()), files());

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("ok  derived read routes");
