// The suite is packed onto eight shards by the seconds each step took on a runner, two workers a shard.
// Four shards of two workers cannot finish 201 minutes of steps in 20 minutes.
import { exclusive, planShards, SHARD_SECONDS, stepSeconds, steps } from "../test.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`);
  if (!ok) failed++;
};

const open = steps.filter(([name]) => !exclusive.has(name));
const shards = 8;
const preload = Array.from({ length: shards }, (_, s) => s === 0 ? SHARD_SECONDS.cheapSeconds : 0);
const { assigned, makespan } = planShards(open, shards, preload);
const slowest = Math.max(...makespan);

expect("every step is on one shard", assigned.length === open.length && assigned.every((s) => Number.isInteger(s) && s >= 0 && s < shards));
expect("the function-module check is three parts", open.filter((step) => step[2][0]?.endsWith("check-functions-test.ts")).length === 3);
expect("no step is planned over 12 minutes", open.every((step) => stepSeconds(step) <= 12 * 60), open.filter((step) => stepSeconds(step) > 12 * 60).map((step) => `${step[0]} ${(stepSeconds(step) / 60).toFixed(1)}m`).join("; "));
expect("the planned slowest shard is under 18 minutes, leaving room for npm ci", slowest <= 18 * 60, `${(slowest / 60).toFixed(1)} min`);

for (const [shard, seconds] of makespan.entries()) console.log(`shard ${shard + 1}  ${(seconds / 60).toFixed(1)} min`);

if (failed) { console.log(`\n${failed} failing`); process.exit(1); }
console.log("\nall passing");
