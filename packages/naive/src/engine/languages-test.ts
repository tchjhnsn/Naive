// Tests naive languages (packages/naive/src/engine/languages.ts, EE-189): the criteria list, a score file ranked with
// a person deciding, a must-have that rules a candidate out, and the refusals for a bad file or bad arguments.
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseSystem } from "./languages.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 800)}`}`); if (!ok) failed++; };
const naive = (...args: string[]) => spawnSync("node", ["packages/naive/src/interfaces/cli/naive.ts", "languages", ...args], { encoding: "utf8" });
const dir = mkdtempSync(join(tmpdir(), "languages-"));
const file = (name: string, v: unknown) => { const f = join(dir, name); writeFileSync(f, JSON.stringify(v)); return f; };

const all = { "runtime-fit": 4, "correctness": 3, "effects-and-concurrency": 3, "ecosystem": 4, "naive-interop": 4, "team-skill": 4, "operability": 3, "licence": 4 };
const system = { system: "A small worker", candidates: [{ id: "ts", language: "TypeScript", scores: all }, { id: "py", language: "Python", scores: { ...all, "naive-interop": 1, "correctness": 2 } }] };

const crit = naive("--json");
const cj = crit.status === 0 ? JSON.parse(crit.stdout) : null;
expect("naive languages lists every criterion with its weight, gate and question", cj?.criteria.length === 8 && cj.criteria.every((c: { weight: number, question: string }) => c.weight > 0 && c.question), crit.stderr);
const ranked = naive("score", file("system.json", system), "--json");
const rj = ranked.status === 0 ? JSON.parse(ranked.stdout) : null;
expect("score ranks the candidates and says a person decides", rj?.decides === "person" && rj.system === "A small worker" && rj.results[0].id === "ts" && rj.results[0].rank === 1, ranked.stderr);
const must = naive("score", file("must.json", { ...system, must: { "naive-interop": 3 } }), "--json");
expect("a must-have rules a candidate out whatever the rest", must.status === 0 && JSON.parse(must.stdout).results.find((r: { id: string }) => r.id === "py").status === "ruled-out", must.stderr);
const text = naive("score", file("system.json", system));
expect("the text output names the rank and the note", text.status === 0 && text.stdout.includes("1. TypeScript (ts)") && text.stdout.includes("a person decides"), text.stdout);
expect("a file with no candidates, an unknown criterion, a score out of range or bad arguments cannot run",
  naive("score", file("empty.json", {})).status === 2 && naive("score", file("unknown.json", { candidates: [{ id: "x", language: "X", scores: { nope: 1 } }] })).status === 2
  && naive("score", file("range.json", { candidates: [{ id: "x", language: "X", scores: { licence: 9 } }] })).status === 2 && naive("score").status === 2 && naive("criteria", "extra").status === 2 && naive("--stray").status === 2);
expect("parseSystem refuses weights that are not numbers", typeof parseSystem({ candidates: system.candidates, weights: { licence: "high" } }) === "string");

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("naive languages: all passed");
