// The suite is packed onto shards by the minutes each step took on a runner, not by its place in the list.
// Round-robin put the long steps on one shard, and that shard was the workflow's wall clock.
import { assignShards, exclusive, STEP_MINUTES, steps } from "../test.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`);
  if (!ok) failed++;
};

const open = steps.filter(([name]) => !exclusive.has(name));
const shards = 4;
const preload = [1.5, 0, 0, 0];
const assigned = assignShards(open, shards, preload);
const weight = (path: string) => STEP_MINUTES[path] ?? 0.05;
const load = (assign: readonly number[], shard: number) => open.reduce((n, step, i) => n + (assign[i] === shard ? weight(step[2][0]) : 0), preload[shard]);

expect("every step is on one shard", assigned.length === open.length && assigned.every((s) => s >= 0 && s < shards));
for (const path of Object.keys(STEP_MINUTES)) {
  expect(`a weighed step is still in the suite: ${path}`, open.some((step) => step[2][0] === path));
}

const heavy = Object.entries(STEP_MINUTES).sort((a, b) => b[1] - a[1]);
const shardOf = (path: string) => assigned[open.findIndex((step) => step[2][0] === path)];
expect("the two longest steps do not share a shard", shardOf(heavy[0][0]) !== shardOf(heavy[1][0]), `${heavy[0][0]} and ${heavy[1][0]} both on ${shardOf(heavy[0][0])}`);

const roundRobin = open.map((_, i) => i % shards);
const oldMax = Math.max(...Array.from({ length: shards }, (_, s) => load(roundRobin, s)));
const newMax = Math.max(...Array.from({ length: shards }, (_, s) => load(assigned, s)));
expect("the slowest shard's planned minutes are under round-robin", newMax < oldMax, `packed ${newMax.toFixed(1)} vs round-robin ${oldMax.toFixed(1)}`);

if (failed) { console.log(`\n${failed} failing`); process.exit(1); }
console.log("\nall passing");
