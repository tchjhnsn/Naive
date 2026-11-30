// Tests `naive api` (packages/naive/src/interfaces/cli/api.ts): the HTTP API started as a harness registers the
// beta gate's route lock, so a beta-locked route is refused over HTTP and an open route answers, as through the CLI.
//
//   node packages/naive/src/interfaces/tests/naive-api-test.ts

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../../records/index.ts";

const ws = mkdtempSync(join(tmpdir(), "naive-api-"));
cpSync(join(ROOT, "packages/naive/src/records/examples/software"), ws, { recursive: true });
writeFileSync(join(ws, "ventures/relay/naive.config.json"), JSON.stringify({ beta: { enabled: true } }, null, 2) + "\n");
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws, NAIVE_BETA_TESTER: "t1" };
delete env.MENTURA_ACTOR_ID;

const port = 43000 + Math.floor(Math.random() * 2000);
const child = spawn("node", [join(ROOT, "packages/naive/src/interfaces/cli/naive.ts"), "api", "--port", String(port)], { cwd: ws, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
let failed = false;
try {
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("naive api did not start in 30s")), 30000);
    child.stdout!.on("data", (b: Buffer) => { if (String(b).includes(`127.0.0.1:${port}`)) { clearTimeout(t); resolve(); } });
    child.on("exit", (c) => reject(new Error(`naive api exited ${c}`)));
  });
  const get = async (p: string) => { const r = await fetch(`http://127.0.0.1:${port}${p}`); return { status: r.status, body: (await r.json()) as { ok: boolean; beta_locked?: unknown } }; };
  const locked = await get("/ventures/relay/ideas/map");
  assert.equal(locked.body.ok, false, "a beta-locked route is refused");
  assert.ok(locked.body.beta_locked, "the refusal says it is beta-locked");
  const open = await get("/ventures/relay/foundation/problem");
  assert.equal(open.body.ok, true, "an open route answers");
  console.log("ok   naive api refuses a beta-locked route and answers an open one");
} catch (e) {
  failed = true;
  console.log(`FAIL naive api\n     ${(e as Error).message}`);
} finally {
  // naive runs the API as its own child, so stop the whole process group.
  try { process.kill(-child.pid!, "SIGTERM"); } catch { child.kill(); }
}
if (failed) process.exit(1);
console.log("\nall passed");
