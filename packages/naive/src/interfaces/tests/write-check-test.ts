#!/usr/bin/env node
// Tests the independent write check (packages/naive/src/router/write-check.ts, EE-257) through the router, with a
// stand-in judge: with a person's judge consent, an agent's write that a confidence rule covers is judged before the
// gate, the judge's number replaces the agent's own (kept as agent_confidence) on the write the gate, the detection
// ledger and the provenance line read, and secrets are redacted before anything is sent. A person's write is never
// checked, nothing is asked without consent, with no judge the agent's number stands and the answer says so, and the
// gate itself imports no judge. Nothing is written into the repository.

import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { call as routerCall } from "../../router/router.ts";
import { typed } from "./answer.ts";
import { entries } from "../../core/provenance.ts";
import { confidenceOf, writeCheckRequest } from "../../router/write-check.ts";

const repo = new URL("../../../../..", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); if (!ok) failed++; };

type Check = { by: string; confidence?: number; agent_confidence?: number; why?: string };
type Got = { draft: boolean; written: string; gate_rule?: string; write_check?: Check; detector?: { call?: string } };
const call = typed<Got>(routerCall);

const ws = mkdtempSync(join(tmpdir(), "write-check-test-"));
delete process.env.MENTURA_ACTOR_ID;
process.env.MENTURA_WORKSPACE = ws;
const init = spawnSync("node", [join(repo, "packages/naive/src/interfaces/cli/mentura.ts"), "init", join(ws, "ventures/wc"), "--id", "wc", "--layers", "purpose"], { encoding: "utf8", env: process.env });
expect("a venture to test in", init.status === 0, init.stderr);
const dir = join(ws, "ventures/wc");
const CONSENT = { judge: { send: true, set_by: { person: "Ana", at: "2026-11-28T00:00:00Z" } } };
const setConfig = (c: unknown) => writeFileSync(join(dir, "naive.config.json"), JSON.stringify(c, null, 2));

// The stand-in judge answers from answers.json and keeps every request it is sent.
const answers = join(ws, "answers.json"), seen = join(ws, "seen.jsonl");
const judgeScript = join(ws, "judge.ts");
writeFileSync(judgeScript, `import { appendFileSync, readFileSync } from "node:fs";
let s = ""; for await (const c of process.stdin) s += c;
appendFileSync(${JSON.stringify(seen)}, s.replace(/\\n/g, " ") + "\\n");
const req = JSON.parse(s), a = JSON.parse(readFileSync(${JSON.stringify(answers)}, "utf8"));
console.log(JSON.stringify({ model: "jev-test", answers: Object.fromEntries(Object.keys(req.questions).filter((k) => k in a).map((k) => [k, { noul: a[k] }])) }));
`);
const judgeAs = (a: Record<string, number>) => writeFileSync(answers, JSON.stringify(a));
const asked = (): string[] => existsSync(seen) ? readFileSync(seen, "utf8").trim().split("\n").filter(Boolean) : [];
process.env.NAIVE_JUDGE_CMD = `node ${judgeScript}`;

const solution = (statement: string) => ({ venture: "wc", statement, alternatives: ["a receptionist"], evidence: [] });
const write = (statement: string, extra: Record<string, unknown> = {}) => call({ venture: "wc", route: "validation/solution", action: "write", input: solution(statement), workspace: ws, ...extra });
/** The last provenance line a write of validation/solution made (a detector trial adds its own line after it). */
const lastLine = () => (entries(dir) as Record<string, unknown>[]).filter((e) => e.route === "validation/solution").at(-1) as Record<string, unknown>;

// Pure parts.
expect("the confidence is the lower of p(satisfies) and 1 - p(unsupported)", confidenceOf(0.9, 0.4) === 0.6 && confidenceOf(0.3, 0.1) === 0.3);
const req = writeCheckRequest({ route: "validation/solution", table: "validation/solution", recordType: "validation-solution", schema: "validation-solution.schema.json", record: { note: "key sk-ant-abcdefghijklmnopqrstuv" } });
expect("every string in the record is redacted before it is sent", !JSON.stringify(req).includes("sk-ant-abcdefghijklmnopqrstuv") && JSON.stringify(req).includes("REDACTED"));

// The gate imports no judge (the design's hard rule): it only reads the number the write check left.
const gateSrc = readFileSync(join(repo, "packages/naive/src/engine/gate.ts"), "utf8");
expect("gate.ts imports no judge, no write check and no judge protocol", !/from\s+"[^"]*(caching|write-check|judge-protocol|judge-questions|host)\.ts"/.test(gateSrc) && !/\bjudge\(/.test(gateSrc));

// Without consent nothing is asked, and the agent's own number decides as before.
setConfig({});
judgeAs({ satisfies: 0.95, unsupported: 0.01 });
const n0 = asked().length;
const off = await write("no consent", { provenance: { confidence: 0.4 } });
expect("no consent: the judge is not asked and the agent's low number still holds the write", off.ok && off.result.draft && asked().length === n0 && !off.result.write_check, JSON.stringify(off));

// With consent, the judge's number replaces the agent's own.
setConfig(CONSENT);
judgeAs({ satisfies: 0.2, unsupported: 0.1 });
const low = await write("the judge says it is off its purpose", { provenance: { confidence: 0.95 } });
expect("consent: an agent's confident write the judge scores low is held", low.ok && low.result.draft && low.result.gate_rule === "validation-low-confidence", JSON.stringify(low));
expect("the answer says the judge gave the number and keeps the agent's", low.result.write_check?.by === "judge" && low.result.write_check?.confidence === 0.2 && low.result.write_check?.agent_confidence === 0.95, JSON.stringify(low.result.write_check));
const l1 = lastLine();
expect("the provenance line records confidence, confidence_by judge and the agent's own number", l1.confidence === 0.2 && l1.confidence_by === "judge" && l1.agent_confidence === 0.95, JSON.stringify(l1));
judgeAs({ satisfies: 0.92, unsupported: 0.05 });
const high = await write("the judge says it does its job", { provenance: { confidence: 0.1 } });
expect("the agent's own low number never wins over the judge's", high.ok && !high.result.draft && high.result.write_check?.confidence === 0.92, JSON.stringify(high));
judgeAs({ satisfies: 0.9, unsupported: 0.05 });
const none = await write("an agent that gave no number");
expect("an agent write with no number of its own is judged too", none.ok && !none.result.draft && none.result.write_check?.by === "judge" && lastLine().agent_confidence === undefined, JSON.stringify(none));
const secret = await write("token sk-ant-abcdefghijklmnopqrstuvwxyz0123");
expect("a secret in the record never reaches the judge", secret.ok && !asked().at(-1)?.includes("sk-ant-abcdefghijklmnopqrstuvwxyz0123") && asked().at(-1)?.includes("REDACTED"), asked().at(-1));

// A person's write is never checked.
const n1 = asked().length;
const person = await write("a person writes it", { actor: "person", provenance: { confidence: 0.1 } });
expect("a person's write is never checked and carries no confidence", person.ok && !person.result.draft && asked().length === n1 && !person.result.write_check && lastLine().confidence === undefined, JSON.stringify(person));

// A write no confidence rule covers is not checked: nothing would read the number.
const n2 = asked().length;
const noRule = await call({ venture: "wc", route: "people/founders", action: "write", input: { venture: "wc", founders: [] }, workspace: ws });
expect("a write no confidence rule covers is not checked", asked().length === n2 && !noRule.result?.write_check, JSON.stringify(noRule));

// The detection ledger reads the judge's number.
mkdirSync(join(dir, "governance/detectors"), { recursive: true });
copyFileSync(join(repo, "packages/naive/template/governance/detectors/gate-confidence.json"), join(dir, "governance/detectors/gate-confidence.json"));
judgeAs({ satisfies: 0.3, unsupported: 0.2 });
const led = await write("a trial for the ledger", { provenance: { confidence: 0.99 } });
const trials = readFileSync(join(dir, "governance/detectors/gate-confidence.trials.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
expect("the gate's detection ledger records the judge's number as the trial's score", led.result.detector?.call === "yes" && trials.at(-1).score === 0.3, JSON.stringify(trials.at(-1)));

// With consent but no judge, the agent's number stands and the answer says why.
delete process.env.NAIVE_JUDGE_CMD;
const nj = await write("no judge here", { provenance: { confidence: 0.4 } });
expect("no judge: the agent's number stands, marked confidence_by agent, and the answer says why", nj.ok && nj.result.draft && nj.result.write_check?.by === "agent" && /NAIVE_JUDGE_CMD/.test(nj.result.write_check?.why ?? "") && lastLine().confidence_by === "agent" && lastLine().confidence === 0.4, JSON.stringify(nj));

const check = spawnSync("node", [join(repo, "packages/naive/src/platform/check-provenance.ts"), dir], { encoding: "utf8" });
expect("the provenance log with confidence fields still checks", check.status === 0, check.stdout + check.stderr);

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
