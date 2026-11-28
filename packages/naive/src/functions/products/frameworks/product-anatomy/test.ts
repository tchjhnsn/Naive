// Role-rule tests for the Product Anatomy runner. Builds a small venture in a temp folder,
// runs `anatomy.ts matrix` on it and checks the portfolio roles. Then scores it through the judge seam
// (EE-252) with a stand-in judge, and with no judge.
//
//   node packages/naive/src/functions/products/frameworks/product-anatomy/test.ts

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const dir = mkdtempSync(join(tmpdir(), "anatomy-test-"));
const write = (p: string, v: unknown) => { mkdirSync(dirname(join(dir, p)), { recursive: true }); writeFileSync(join(dir, p), JSON.stringify(v)); };
const card = (id: string, extra = {}) => ({ id, name: id, description: id, allowed_from: "validation", ...extra });
const a = (o: Record<string, number>) => ({ promise_delivery: 1, competence_draw: 1, promise_breach: 0.1, job_intensity: 1, ready: 3, revenue: 0, reversibility: 2, ...o });

write("v/venture.json", { id: "t", name: "t", phase: "discovery", core: { promise: "p" } });
write("v/products/kit.json", card("kit"));
write("v/products/part.json", card("part", { part_of: ["kit"] }));
write("v/products/feeder.json", card("feeder", { flows_to: ["kit"] }));
write("v/products/other.json", card("other"));
write("low.json", { scorer: "test", answers: {
  kit: a({ promise_delivery: 3, competence_draw: 3, job_intensity: 3, revenue: 1 }),
  part: a({ promise_delivery: 2, competence_draw: 2, revenue: 1 }),
  feeder: a({ revenue: 1 }),
  other: a({ promise_delivery: 2, competence_draw: 2, revenue: 1 }),
} });

const run = (answers: string, json: boolean) => execFileSync("node", [join(here, "anatomy.ts"), "matrix", join(dir, "v"), join(dir, answers), ...(json ? ["--json"] : [])], { encoding: "utf8" });
/** The matrix as `anatomy.ts matrix --json` prints it. */
type Matrix = { substrate: string | null; phases: { id: string; flagship: string | null; roles: Record<string, { roles: string[] }>; role_text: Record<string, string> }[] };
const matrix = (answers: string) => JSON.parse(run(answers, true)) as Matrix;
// Roles in the Validation phase, read from the JSON output (A-001), not by parsing the Markdown.
const roles = (answers: string) => Object.fromEntries(Object.entries(matrix(answers).phases.find((p) => p.id === "validation")?.roles ?? {}).map(([p, r]) => [p, r.roles.join(" + ")]));

let failed = 0;
const expect = (name: string, ok: boolean) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}`); if (!ok) failed++; };

const low = roles("low.json");
expect("no revenue engine when the top revenue score is below the threshold", !Object.values(low).some((r) => r.includes("revenue-engine")));
expect("a standalone part of the flagship kit is a wedge", low.part === "wedge");
expect("a product that flows into the flagship is a wedge", low.feeder === "wedge");
expect("a product with neither tie is not a wedge", low.other === "end-product");

write("high.json", { scorer: "test", answers: {
  kit: a({ promise_delivery: 3, competence_draw: 3, job_intensity: 3, revenue: 1 }),
  part: a({ promise_delivery: 2, competence_draw: 2, revenue: 1 }),
  feeder: a({ revenue: 1 }),
  other: a({ promise_delivery: 2, competence_draw: 2, revenue: 2 }),
} });
const high = roles("high.json");
expect("a product at the threshold is the revenue engine", high.other === "revenue-engine");

const md = run("high.json", false).split("\n## ")[0];
const data = matrix("high.json");
expect("the JSON and the Markdown report the same roles", data.phases.every((ph, i) =>
  Object.entries(ph.role_text).every(([p, r]) => md.split("\n").some((l) => l.startsWith(`| ${p} |`) && l.split("|")[i + 2].trim() === r))));
expect("the JSON names the substrate and a flagship per phase", data.substrate === "kit" && data.phases.every((ph) => ph.flagship === "kit"));

// score asks through the judge seam: --send is the consent, the stand-in judge answers by question type.
const judgeScript = join(dir, "judge.mjs");
writeFileSync(judgeScript, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
if (req.model !== undefined) { console.error("Naive pinned a model"); process.exit(1); }
const answer = (q) => q.type === "score" ? { type: "score", score: q.criteria.length - 1, probabilities: {}, confidence: 0.9 } : { type: "noul", noul: 0.1 };
console.log(JSON.stringify({ model: "jev-1.14.0", answers: Object.fromEntries(Object.entries(req.questions).map(([k, q]) => [k, answer(q)])), usage: { input_tokens: 900 } }));
`);
const env = { ...process.env, NAIVE_JUDGE_CMD: `node ${judgeScript}`, NAIVE_RUNTIME: "" };
const out = join(dir, "scored.json");
const scored = spawnSync("node", [join(here, "anatomy.ts"), "score", join(dir, "v"), out, "--send"], { env, encoding: "utf8" });
const file = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) as { scorer: string; answers: Record<string, Record<string, number | null>> } : null;
expect("score asks the judge seam with no pinned model and names the model that answered as the scorer", scored.status === 0 && file?.scorer === "jev-1.14.0"
  && file.answers.kit.promise_delivery === 3 && file.answers.kit.promise_delivery_confidence === 0.9 && file.answers.kit.promise_breach === 0.1);
const log = join(dir, "v/.naive/judge-answers.jsonl");
const line = existsSync(log) ? JSON.parse(readFileSync(log, "utf8").trim().split("\n").at(-1) ?? "{}") : {};
expect("scoring a venture folder logs the answers with the site, model and input tokens", line.site === "product-anatomy" && line.model === "jev-1.14.0" && line.input_tokens === 900);
const noJudge = spawnSync("node", [join(here, "anatomy.ts"), "score", join(dir, "v"), join(dir, "none.json"), "--send"], { env: { ...env, NAIVE_JUDGE_CMD: "", NAIVE_CACHE: "off" }, encoding: "utf8" });
expect("with no judge, score exits 3 and says to fill the answers file with a reasoning model", noJudge.status === 3 && /reasoning model/.test(noJudge.stderr));

rmSync(dir, { recursive: true, force: true });
if (failed) process.exit(1);
console.log("all role rules hold");
