// Breaks check-capabilities.ts on copies of the repository: each rule fails when the registry or the phase data is
// wrong, and the real repository passes.
//
//   node packages/naive/src/checks/check-capabilities-test.ts

import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const repo = new URL("../../../..", import.meta.url).pathname;
const check = join(repo, "packages/naive/src/checks/check-capabilities.ts");
let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail.slice(0, 800)}`}`); if (!ok) failed++; };
const run = (root: string) => spawnSync("node", [check, "--root", root], { encoding: "utf8" });

const real = run(repo);
expect("the repository's capability registry passes", real.status === 0 && /capability registry: \d+ checked/.test(real.stdout), real.stdout + real.stderr);

const copy = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "check-capabilities-"));
  for (const p of ["packages/naive/src/phases", "packages/naive/src/functions", "packages/naive/src/records", "packages/naive/src/engine/capabilities.json"]) cpSync(join(repo, p), join(dir, p), { recursive: true });
  return dir;
};
type Capability = { id: string, title: string, what: string, routes: string[], workflows: string[], requires?: { records?: string[], meetings?: string[], decisions?: string[] }, note?: string };
type Registry = { version: string, note?: string, capabilities: Capability[] };
type Phase = { subphases: { id: string, unlocks: string[] }[] };
const REG = "packages/naive/src/engine/capabilities.json";
const DISC = "packages/naive/src/phases/discovery/phase.json";
const edit = <T,>(root: string, rel: string, f: (j: T) => void) => { const p = join(root, rel); const j = JSON.parse(readFileSync(p, "utf8")) as T; f(j); writeFileSync(p, JSON.stringify(j, null, 2) + "\n"); };
const registry = (root: string, f: (j: Registry) => void) => edit<Registry>(root, REG, f);
const of = (j: Registry, id: string): Capability => j.capabilities.find((c) => c.id === id) as Capability;

const cases: [string, (dir: string) => void, RegExp][] = [
  ["a capability no subphase unlocks fails", (dir) => registry(dir, (j) => { j.capabilities.push({ id: "teleport", title: "Teleport", what: "Be elsewhere.", routes: [], workflows: [], note: "nothing" }); }), /teleport: no subphase unlocks it/],
  ["a capability a subphase unlocks that the registry lacks fails", (dir) => edit<Phase>(dir, DISC, (j) => { j.subphases[0].unlocks.push("time-travel"); }), /time-travel: is unlocked by discovery d1-frame and is not in the registry/],
  ["a capability listed twice fails", (dir) => registry(dir, (j) => { j.capabilities.push({ ...of(j, "booking") }); }), /booking: is listed twice/],
  ["a route the router does not serve fails", (dir) => registry(dir, (j) => { of(j, "site-build").routes.push("nowhere/at-all"); }), /site-build: claims route nowhere\/at-all, which matches no route the router serves/],
  ["one route claimed by two capabilities fails", (dir) => registry(dir, (j) => { of(j, "booking").routes.push("marketing/message/**"); }), /booking: claims route marketing\/message\/\*\*, which site-build already claims/],
  ["a workflow no function module has fails", (dir) => registry(dir, (j) => { of(j, "booking").workflows.push("finance/no-such-review"); }), /booking: claims workflow finance\/no-such-review, which no function module has/],
  ["one workflow claimed by two capabilities fails", (dir) => registry(dir, (j) => { of(j, "booking").workflows.push("marketing-and-sales/site-copy"); }), /booking: claims workflow marketing-and-sales\/site-copy, which site-build already claims/],
  ["a requires naming a route the router does not serve fails", (dir) => registry(dir, (j) => { of(j, "outreach").requires = { records: ["nowhere/at-all"] }; }), /outreach: requires record nowhere\/at-all, which the router serves no record route for/],
  ["a requires naming the brand fails", (dir) => registry(dir, (j) => { of(j, "outreach").requires = { records: ["marketing/brand"] }; }), /outreach: requires marketing\/brand, the brand: a brand is never required/],
  ["a requires naming a meeting of no function workflow fails", (dir) => registry(dir, (j) => { of(j, "outreach").requires = { meetings: ["finance/no-such-review"] }; }), /outreach: requires meeting finance\/no-such-review, which is no function workflow/],
  ["a requires naming a decision fails", (dir) => registry(dir, (j) => { of(j, "outreach").requires = { decisions: ["pricing-1"] }; }), /outreach: requires decision pricing-1: a venture's decision ids are its own/],
  ["a capability that covers nothing and says nothing fails", (dir) => registry(dir, (j) => { delete of(j, "ads").note; }), /ads: covers no route and no workflow, and says nothing/],
  ["a registry that breaks its schema fails", (dir) => registry(dir, (j) => { of(j, "booking").routes = "marketing/sitemap" as unknown as string[]; }), /registry: capabilities\/5\/routes/],
  ["a capability with no sentence of its own fails its schema", (dir) => registry(dir, (j) => { delete (of(j, "booking") as { what?: string }).what; }), /registry: capabilities\/5: 'what' is a required property/],
];
for (const [name, breakIt, want] of cases) {
  const dir = copy();
  try { breakIt(dir); const r = run(dir); expect(name, r.status === 1 && want.test(r.stdout), r.stdout + r.stderr); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
{
  const dir = copy();
  try { rmSync(join(dir, REG)); const r = run(dir); expect("a registry it cannot read exits 2", r.status === 2 && /no capability registry/.test(r.stderr), r.stdout + r.stderr); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

if (failed) { console.log(`\n${failed} failing`); process.exit(1); }
console.log("capability registry check: all passed");
