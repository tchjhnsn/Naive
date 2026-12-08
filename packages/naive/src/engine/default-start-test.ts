// The default start (EE-270, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md section 6): a business created with
// no type lists strategy and products only in venture.json departments, in the flat and the src layout, with each
// department's folder and starter research program; need-now suggests the other functions later rather than listing
// them; a typed start keeps its type's departments exactly; and the structured layout, whose org chart is venture.json
// functions, lists no departments, as a typed structured start does not.
//
// It also replays the start model's bug paths (docs/design/models/start/Start.tla): a run that fails after it began
// writing leaves no half-made business, so a rerun succeeds, and a run that finds another run's claim on the folder is
// refused and writes nothing. And StartStuck.cfg's: a run killed by a signal leaves its lock; a later run takes over
// the folder when it holds nothing but that lock, and is refused, removing nothing, when it holds what the dead run
// wrote, while a live run's lock is never taken.
//
//   node packages/naive/src/engine/default-start-test.ts

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import { needNow } from "./need-now.ts";
import { LOCK, claimFolder } from "./start-claim.ts";
import { runSync } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import type { Venture, VentureTypes } from "../records/types/records.d.ts";

const here = new URL(".", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "default-start-"));
const init = (name: string, ...args: string[]): Venture => {
  const dir = join(tmp, name);
  const r = spawnSync(process.execPath, [join(here, "init-venture.ts"), dir, name, ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`init-venture ${name} ${args.join(" ")}: ${r.stderr || r.stdout}`);
  return JSON.parse(readFileSync(join(dir, "venture.json"), "utf8")) as Venture;
};
const types = (JSON.parse(readFileSync(join(here, "venture-types.json"), "utf8")) as VentureTypes).types;

try {
  for (const layout of ["flat", "src"]) {
    const v = init(`plain-${layout}`, "--layout", layout);
    expect(`a ${layout} business with no type lists strategy and products only`, JSON.stringify(v.departments) === JSON.stringify(["strategy", "products"]), v.departments);
    const dir = join(tmp, `plain-${layout}`);
    expect(`each of its departments has its folder and its starter research program (${layout})`, ["strategy", "products"].every((d) => existsSync(join(ventureFile(dir, "operations/departments"), d, "department.json")) && existsSync(join(dir, "programs", `${d}.md`))));
  }

  // Need-now still suggests the other functions; they join when the maker adds them, not at the start.
  const rows = needNow(join(tmp, "plain-flat")).departments as { type: string; status: string }[];
  const held = rows.filter((r) => r.status === "held").map((r) => r.type.replace(/^department:/, "")).sort();
  expect("need-now holds strategy and products and leaves every other function to suggest", JSON.stringify(held) === JSON.stringify(["products", "strategy"]) && rows.length > 2 && rows.filter((r) => r.status !== "held").length === rows.length - 2, rows);

  for (const id of ["software-startup", "vc-fund", "side-project"]) {
    const t = types.find((x) => x.id === id);
    const v = init(`typed-${id}`, "--type", id);
    expect(`a ${id} start keeps its type's departments`, JSON.stringify(v.departments) === JSON.stringify(t?.departments), { got: v.departments, want: t?.departments });
  }

  // Start.cfg's bug path: a run claims the folder, writes, fails (venture.schema.json refuses the legal form only once
  // venture.json is written, after the pillars and the profile), and the rerun must not meet a half-made folder.
  const run = (dir: string, ...args: string[]) => spawnSync(process.execPath, [join(here, "init-venture.ts"), dir, "half", ...args], { encoding: "utf8" });
  const half = join(tmp, "half");
  const failedRun = run(half, "--legal-form", "bogus");
  expect("a run that fails after it began writing exits nonzero", failedRun.status !== 0, failedRun.stderr);
  expect("and leaves no folder behind when it made the folder", !existsSync(half), existsSync(half) ? readdirSync(half) : null);
  const rerun = run(half);
  expect("so a rerun on the same folder succeeds", rerun.status === 0 && existsSync(join(half, "venture.json")), rerun.stderr);
  expect("and a finished run leaves no claim behind", !existsSync(join(half, ".naive-init.lock")));
  const emptyDir = join(tmp, "empty-before");
  mkdirSync(emptyDir);
  const failedInEmpty = run(emptyDir, "--legal-form", "bogus");
  expect("a failed run in a folder that was already empty leaves it empty", failedInEmpty.status !== 0 && existsSync(emptyDir) && readdirSync(emptyDir).length === 0, existsSync(emptyDir) ? readdirSync(emptyDir) : null);

  // StartRace.cfg's bug path: two runs pass the empty check together. Now the second finds the first one's claim.
  const claimed = join(tmp, "held");
  mkdirSync(claimed);
  mkdirSync(join(claimed, LOCK));
  writeFileSync(join(claimed, LOCK, "owner"), "other run\n");
  const second = run(claimed);
  expect("a run that finds another run's claim is refused", second.status === 1 && /another run is starting a business/.test(second.stderr), second.stderr);
  expect("and writes nothing, leaving the claim to its owner", JSON.stringify(readdirSync(claimed)) === JSON.stringify([LOCK]) && readFileSync(join(claimed, LOCK, "owner"), "utf8") === "other run\n", readdirSync(claimed));

  // StartStuck.cfg's bug path: a run claims the folder and is killed by SIGKILL, so no exit handler removes its lock.
  // Before the stale claim every later run was refused until a person removed the lock.
  const killedRun = (dir: string, write: boolean) => spawnSync(process.execPath, ["--input-type=module", "-e", `
    import { writeFileSync } from "node:fs";
    import { claimFolder } from ${JSON.stringify(join(here, "start-claim.ts"))};
    import { runSync } from ${JSON.stringify(join(here, "../core/effect/run.ts"))};
    const dir = ${JSON.stringify(dir)};
    if (!runSync(claimFolder(dir)).claim) process.exit(3);
    if (${write}) writeFileSync(dir + "/profile.md", "half\\n");
    process.kill(process.pid, "SIGKILL");`], { encoding: "utf8" });
  const stale = join(tmp, "stale");
  const k1 = killedRun(stale, false);
  expect("a run killed by a signal after its claim leaves its lock, naming its pid", k1.signal === "SIGKILL" && JSON.stringify(readdirSync(stale)) === JSON.stringify([LOCK])
    && readFileSync(join(stale, LOCK), "utf8") === `${k1.pid}\n${hostname()}\n`, { signal: k1.signal, stderr: k1.stderr });
  const takeover = run(stale);
  expect("a later run takes over a folder that holds nothing but the dead run's lock, and finishes", takeover.status === 0 && existsSync(join(stale, "venture.json")) && !existsSync(join(stale, LOCK)), takeover.stderr);
  const stalePartial = join(tmp, "stale-partial");
  const k2 = killedRun(stalePartial, true);
  const lockBytes = readFileSync(join(stalePartial, LOCK), "utf8");
  const refusedStale = run(stalePartial);
  expect("a run on a folder that holds what a dead run wrote is refused, naming the dead pid", refusedStale.status === 1 && refusedStale.stderr.includes(`run that is gone (pid ${k2.pid}`), refusedStale.stderr);
  expect("and removes nothing, the dead run's lock included", JSON.stringify(readdirSync(stalePartial)) === JSON.stringify([LOCK, "profile.md"]) && readFileSync(join(stalePartial, LOCK), "utf8") === lockBytes, readdirSync(stalePartial));
  const live = join(tmp, "live");
  mkdirSync(live);
  writeFileSync(join(live, LOCK), `${process.pid}\n${hostname()}\n`);
  const liveRun = run(live);
  expect("a lock whose pid is alive is never taken: the run is refused as claimed and writes nothing", liveRun.status === 1 && /another run is starting a business/.test(liveRun.stderr)
    && JSON.stringify(readdirSync(live)) === JSON.stringify([LOCK]) && readFileSync(join(live, LOCK), "utf8") === `${process.pid}\n${hostname()}\n`, liveRun.stderr);

  // --hold hands the claim to the parent that runs init (create-venture), so the lock names the parent's pid, which
  // outlives init: the business it goes on writing is never judged stale while that parent runs.
  const handed = join(tmp, "handed");
  const holdRun = run(handed, "--hold");
  expect("init --hold leaves the lock naming its parent, which still holds the claim", holdRun.status === 0 && readFileSync(join(handed, LOCK), "utf8") === `${process.pid}\n${hostname()}\n`
    && /another run is starting a business/.test(run(handed).stderr), holdRun.stderr);

  // The split race: a run passes the empty check, another run finishes a business there and drops its lock, then the
  // first takes the lock. The claim reads the folder again and refuses, removing only its own lock.
  const filled = join(tmp, "filled");
  mkdirSync(filled);
  writeFileSync(join(filled, "venture.json"), "{}\n");
  const late = runSync(claimFolder(filled));
  expect("a claim taken after the folder filled is refused", late.claim === null && late.refused === "filled", late);
  expect("and leaves the folder as the other run left it", JSON.stringify(readdirSync(filled)) === JSON.stringify(["venture.json"]), readdirSync(filled));

  // A failed run removes only what it made: a file someone puts in a parent folder the run created survives.
  const parent = join(tmp, "parent");
  const child = spawn(process.execPath, [join(here, "init-venture.ts"), join(parent, "a"), "a", "--legal-form", "bogus"], { stdio: "ignore" });
  const exited = new Promise<number | null>((done) => child.on("exit", done));
  const until = Date.now() + 30000;
  let placed = false;
  while (!placed && Date.now() < until) { if (existsSync(parent)) try { writeFileSync(join(parent, "notes.txt"), "mine\n"); placed = true; } catch { /* the run removed it already */ } }
  const code = await exited;
  expect("a sibling file in a parent the failed run created survives, and the run's own folder is gone", placed && code !== 0 && existsSync(join(parent, "notes.txt")) && !existsSync(join(parent, "a")), { placed, code, left: existsSync(parent) ? readdirSync(parent) : null });

  const s = init("plain-structured", "--layout", "structured");
  expect("a structured business with no type lists no departments, as a typed structured one does not", s.departments === undefined && typeof s.functions === "object", s);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
