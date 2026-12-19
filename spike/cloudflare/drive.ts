// Drives the spike against `wrangler dev`: seeds a box from the coaching example, runs 1.1.1 twice, prints stats.
//   node drive.ts <base url> <box id> [--runs n]
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";

const [base = "http://127.0.0.1:8787", box = "steadfast"] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const query = process.argv.includes("--query") ? `?${process.argv[process.argv.indexOf("--query") + 1]}` : "";
const noSeed = process.argv.includes("--no-seed");
const runs = Number(process.argv[process.argv.indexOf("--runs") + 1] ?? 2) || 2;
const SRC = new URL("../../packages/naive/src/records/examples/coaching/ventures/steadfast", import.meta.url).pathname;
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
const files = Object.fromEntries(walk(SRC).map((p) => [relative(SRC, p), readFileSync(p).toString("base64")]));
const call = async (action: string, body?: unknown) => {
  const t = performance.now();
  const r = await fetch(`${base}/box/${box}/${action}`, body ? { method: "POST", body: JSON.stringify(body) } : {});
  const text = await r.text();
  return { status: r.status, ms: Math.round(performance.now() - t), text };
};
if (!noSeed) { const seed = await call("seed", { files });
console.log(`seed: ${seed.status} in ${seed.ms} ms ${seed.text}`); }
for (let i = 1; i <= runs; i++) {
  const run = await call(`run${query}`);
  console.log(`\nrun ${i}: HTTP ${run.status} in ${run.ms} ms`);
  if (run.status !== 200) { console.log(run.text.slice(0, 4000)); break; }
  const j = JSON.parse(run.text);
  console.log(j.trace);
  console.log(JSON.stringify({ timings: j.timings, persisted: j.persisted, recorded: j.recorded, databaseSize: j.databaseSize, repoFiles: j.repoFiles, boxFiles: j.boxFiles }, null, 1));
}
const stats = await call("stats");
console.log(`\nstats: ${stats.text}`);
