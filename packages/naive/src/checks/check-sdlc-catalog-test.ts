// Tests the SDLC catalog check's phase projection: --venture takes the phase from the business's own record, so the
// projection it prints is the one --phase prints for that phase, and naming both, or a business whose record names no
// phase, is refused with no projection.
//
//   node packages/naive/src/checks/check-sdlc-catalog-test.ts

import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runSync } from "../core/effect/run.ts";
import { checkSdlcCatalog } from "./check-sdlc-catalog.ts";

const root = fileURLToPath(new URL("../../../..", import.meta.url));
const steadfast = join(root, "packages/naive/src/records/examples/coaching/ventures/steadfast");
const check = (...argv: string[]) => runSync(checkSdlcCatalog(root, ["node", "check-sdlc-catalog.ts", ...argv]));
let failed = 0;
const t = (name: string, fn: () => void): void => {
  try { fn(); console.log(`pass  ${name}`); } catch (e) { failed++; console.log(`FAIL  ${name}\n  ${e instanceof Error ? e.message : String(e)}`); }
};

t("the catalog passes", () => assert.deepEqual(check().errors, []));

t("--venture projects the phase the business's record names, the same as --phase", () => {
  const byVenture = check("--venture", steadfast);
  assert.deepEqual(byVenture.errors, []);
  assert.deepEqual(byVenture.enumeration, check("--phase", "beachhead").enumeration);
  assert.equal((byVenture.enumeration as { enumeration: { phase: string } }).enumeration.phase, "beachhead");
});

t("--venture with --processes narrows the projection the same way", () => {
  assert.deepEqual(check("--venture", steadfast, "--processes", "implementation").enumeration, check("--phase", "beachhead", "--processes", "implementation").enumeration);
});

t("--phase and --venture together are refused with no projection", () => {
  const r = check("--phase", "scale", "--venture", steadfast);
  assert.match(r.errors.join("\n"), /--phase and --venture both name a phase/);
  assert.equal(r.enumeration, null);
});

t("a business whose record names no phase is refused with no projection", () => {
  const dir = mkdtempSync(join(tmpdir(), "sdlc-venture-"));
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "nophase" }));
  const r = check("--venture", dir);
  assert.match(r.errors.join("\n"), /names no phase/);
  assert.equal(r.enumeration, null);
});

console.log(failed ? `\n${failed} failing` : "\nall passing");
if (failed) process.exitCode = 1;
