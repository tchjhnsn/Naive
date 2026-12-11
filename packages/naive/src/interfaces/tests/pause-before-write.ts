// Preloaded into a door run in its own process (node --import), so a test can force the interleaving a race needs.
// The door reads what it reads, then stops at its first write inside the business, a file it writes or the lock file
// it creates before writing, until the test lets it go. RACE_DIR names the business and RACE_GATE the path of the
// two signal files: this process writes <gate>.ready (holding the path it stopped at) and waits for <gate>.go.
// With RACE_AT it stops instead at the first write of a path ending in RACE_AT, so a test can kill it there.
// decision-race-test.ts uses it to stop one door between its read and its write while another door writes.
import { createRequire } from "node:module";
import { syncBuiltinESMExports } from "node:module";

const dir = process.env.RACE_DIR;
const gate = process.env.RACE_GATE;
const at = process.env.RACE_AT;
if (dir && gate) {
  const fs: typeof import("node:fs") = createRequire(import.meta.url)("node:fs");
  const { writeFileSync, openSync, existsSync, renameSync } = fs;
  let paused = false;
  const pause = (p: unknown): void => {
    if (paused || typeof p !== "string" || !p.startsWith(`${dir}/`) || (at && !p.endsWith(at))) return;
    paused = true;
    // Rename into place so a reader never sees the signal file before its path is in it.
    writeFileSync(`${gate}.ready.tmp`, p);
    renameSync(`${gate}.ready.tmp`, `${gate}.ready`);
    const nap = new Int32Array(new SharedArrayBuffer(4));
    while (!existsSync(`${gate}.go`)) Atomics.wait(nap, 0, 0, 5);
  };
  Object.assign(fs, {
    writeFileSync: (...args: Parameters<typeof writeFileSync>) => { pause(args[0]); return writeFileSync(...args); },
    openSync: (...args: Parameters<typeof openSync>) => { if (args[1] === "wx") pause(args[0]); return openSync(...args); },
  });
  // Modules that imported these by name (import { writeFileSync } from "node:fs") see the wrapped ones from here on.
  syncBuiltinESMExports();
}
