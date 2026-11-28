#!/usr/bin/env node
// Tests the handoff review (packages/naive/src/engine/handoff-review.ts, EE-262): code settles conformance and
// missing or failed evidence and never asks a model about them; each self-proof and review criterion is read against
// its evidence output through the citation check; the suggestion is accept, rework or unsure; with no judge every
// asked criterion is not asked and the suggestion is unsure; a stand-in judge answers; nothing is written.
//   node packages/naive/src/engine/handoff-review-test.ts

import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { reviewHandoff, reviewItems, suggestion, type Item } from "./handoff-review.ts";

let fails = 0;
const ok = (name: string, cond: boolean, detail?: unknown) => { console.log(`${cond ? "pass" : "FAIL"}  ${name}`); if (!cond) { fails++; if (detail !== undefined) console.log(JSON.stringify(detail, null, 2)); } };

const criteria = [
  { id: "tests", kind: "conformance" as const, check: "node test.ts" },
  { id: "runs", kind: "self-proof" as const, check: "The CLI prints JSON for a real venture" },
  { id: "fit", kind: "review" as const, reviewer: "architect", check: "Is the JSON shape the one agents should rely on?" },
];
const items = reviewItems({ done_criteria: criteria }, [
  { criterion: "tests", kind: "conformance", passed: true, command: "node test.ts" },
  { criterion: "runs", kind: "self-proof", passed: true, command: "naive x --json", output: "{\"ok\":true}" },
]);
ok("a passing conformance criterion is settled by code and carries nothing for the judge", items[0].verdict === "passed" && items[0].cited === undefined, items[0]);
ok("a self-proof criterion with output waits on the judge with that output", items[1].verdict === undefined && /naive x --json/.test(items[1].cited ?? ""), items[1]);
ok("a criterion no result names is missing", items[2].verdict === "missing", items[2]);
ok("a failed result is failed", reviewItems({ done_criteria: [criteria[0]] }, [{ criterion: "tests", kind: "conformance", passed: false }])[0].verdict === "failed");
const v = (verdict: Item["verdict"]): Item => ({ id: "x", kind: "review", check: "c", verdict, why: "w" });
ok("every criterion passed or supported suggests accept", suggestion([v("passed"), v("supported")]).suggest === "accept");
ok("a missing, failed, contradicted or unsupported criterion suggests rework", ["missing", "failed", "contradicted", "unsupported"].every((x) => suggestion([v("passed"), v(x as Item["verdict"])]).suggest === "rework"));
ok("a criterion not asked suggests unsure", suggestion([v("passed"), v("not-asked")]).suggest === "unsure");

// Through the seam, in a venture.
const d = mkdtempSync(join(tmpdir(), "handoff-review-"));
const put = (rel: string, body: unknown) => { mkdirSync(join(d, rel, ".."), { recursive: true }); writeFileSync(join(d, rel), JSON.stringify(body, null, 2)); };
put("venture.json", { id: "relay", name: "Relay", phase: "discovery" });
put("operations/handoffs/json-output.json", { id: "json-output", title: "JSON output", venture: "relay", role: "builder", brief: "b.md", decision_classes: [], done_criteria: criteria, status: "done", attempts: 1, max_attempts: 3, evidence: ["../../evidence/results/json-output-1.json", "../../evidence/results/other.json"] });
put("evidence/results/json-output-1.json", { id: "json-output-1", subject: { kind: "handoff", id: "json-output" }, ran_at: "2026-11-28T10:00:00Z", runner: "builder", passed: true, results: [
  { criterion: "tests", kind: "conformance", passed: true, command: "node test.ts" },
  { criterion: "runs", kind: "self-proof", passed: true, command: "naive x --json", output: "{\"ok\":true,\"items\":[]}" },
  { criterion: "fit", kind: "review", passed: true, by: "architect", output: "The shape names ids, not display text, which agents and tests rely on." },
] });
put("evidence/results/other.json", { id: "other", subject: { kind: "handoff", id: "another" }, ran_at: "2026-11-28T10:00:00Z", runner: "builder", passed: false, results: [{ criterion: "tests", kind: "conformance", passed: false }] });
const files = () => readdirSync(d, { recursive: true, encoding: "utf8" }).filter((f) => !f.startsWith(".naive") && f !== "judge.mjs").sort().join();
const before = files();

const off = await reviewHandoff(d, "json-output", { cmd: "", send: true });
ok("with no judge the asked criteria are not asked, the suggestion is unsure and it says why", off.suggest === "unsure" && off.items.filter((i) => i.verdict === "not-asked").length === 2 && /no-judge/.test(off.withheld ?? ""), off);
ok("evidence about another handoff is not read", off.items[0].verdict === "passed");
const script = join(d, "judge.mjs");
writeFileSync(script, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
const answer = (k) => { const c = req.state.claims[k.slice(8)]; return { type: "choice", choice: /JSON shape/.test(c.sentence) ? "supports" : "silent", confidence: 0.9 }; };
console.log(JSON.stringify({ model: "stand-in", answers: Object.fromEntries(Object.keys(req.questions).map((k) => [k, answer(k)])) }));
`);
const on = await reviewHandoff(d, "json-output", { cmd: ["node", script], send: true });
const by = (id: string) => on.items.find((i) => i.id === id);
ok("the stand-in judge's answers decide the asked criteria and an unsupported one suggests rework", on.model === "stand-in" && by("fit")?.verdict === "supported" && by("runs")?.verdict === "unsupported" && on.suggest === "rework" && on.reasons.some((r) => r.startsWith("runs")), on);
ok("it writes nothing", files() === before);

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("handoff review: all pass");
