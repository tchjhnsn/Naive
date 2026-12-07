// Tests the ceiling a permission configuration sits under, without the router (packages/naive/src/engine/
// permissions.ts, EE-308): the role's own derived reach as the ceiling the write globs are measured against, the
// business's delegation as the ceiling the decision classes are measured against, what check-delegation.ts prints
// for a record at rest, and a business that keeps no permission record ruled on exactly as it was. The door and the
// widening path are packages/naive/src/interfaces/tests/permission-config-test.ts, which drives the router.
//
//   node packages/naive/src/engine/permissions-test.ts

import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { derivedReach, functionWrites, permissionWrites, reachRefusal, roleReach } from "./agents/reach.ts";
import { ceilingErrors, grantError, reachCheck, readPermissions, readVentureDelegation, roleOf } from "./permissions.ts";
import type { Permission } from "../records/types/records.d.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); if (!ok) failed++; };
const ws = mkdtempSync(join(tmpdir(), "permissions-test-"));
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
for (const k of ["MENTURA_READS_AS_OF", "MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_MODEL"]) { delete process.env[k]; delete env[k]; }
const today = "2026-12-07";
// The reach the role derives, which is what the door hands reachCheck (workers.ts registers that decoder).
const reachOf = (dir: string | null) => (role: string): string[] | null => derivedReach(role, dir);

try {
  // The ceiling without a venture: the role's own derived reach.
  const derived = derivedReach("finance-agent") ?? [];
  expect("finance-agent derives finance/budget/* and not customers/*", derived.includes("finance/budget/*") && !derived.includes("customers/*"), derived.join(", "));
  expect("roleOf reads the role a record governs, and falls back to its id",
    roleOf({ role: "finance-agent" }) === "finance-agent" && roleOf({ id: "finance-agent" }) === "finance-agent" && roleOf(null) === "");
  const inside = reachCheck(null, null, { role: "finance-agent", writes: ["finance/budget/*"] }, reachOf(null));
  expect("a record inside the derived reach asks for nothing wider", !inside.unknown && inside.wider.length === 0, JSON.stringify(inside));
  const outside = reachCheck(null, null, { role: "finance-agent", writes: ["finance/budget/*", "customers/*"] }, reachOf(null));
  expect("a record that adds customers/* is wider than the ceiling", outside.wider.includes("customers/*") && !outside.wider.includes("finance/budget/*"), JSON.stringify(outside));
  const nobody = reachCheck(null, null, { role: "nobody-at-all", writes: [] }, reachOf(null));
  expect("a role nothing is deployed as is unknown, which fails closed", nobody.unknown && !!nobody.why, JSON.stringify(nobody));
  const added = reachCheck(null, { role: "finance-agent", writes: ["finance/budget/*"] }, { role: "finance-agent", writes: ["finance/budget/*", "finance/spend/*"] }, reachOf(null));
  expect("added is what this write adds over the stored record", added.added.includes("finance/spend/*") && added.added.length === 1, JSON.stringify(added));
  expect("a business with no delegation backs no class",
    (grantError(null, "finance-agent", { class: "spend-register-upkeep" }, today) ?? "").includes("no governance/delegation.json"));

  // The venture, with the default delegation, which is the other ceiling.
  const made = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/init-venture.ts"), join(ws, "ventures/lab"), "lab", "--type", "software-startup"], { encoding: "utf8", env });
  if (made.status !== 0) throw new Error(made.stderr || made.stdout);
  const dir = join(ws, "ventures/lab");
  const file = join(dir, "it/permissions/finance-agent.json");
  mkdirSync(join(dir, "governance"), { recursive: true });
  copyFileSync(join(repo, "packages/naive/template/governance/delegation.json"), join(dir, "governance/delegation.json"));

  // The business keeps no permission record, so every ruling is the one it was.
  expect("with no permission record a role keeps its derived reach",
    JSON.stringify(roleReach("finance-agent", dir)) === JSON.stringify(derivedReach("finance-agent")) && permissionWrites("finance-agent", dir) === null);
  expect("with no permission record a function agent's reach is the derivation",
    JSON.stringify(functionWrites("finance", dir)) === JSON.stringify(functionWrites("finance")), JSON.stringify(functionWrites("finance", dir)));
  const was = reachRefusal({ role: "finance-agent", route: "customers/acme", table: "customers/[id]" });
  expect("with no permission record the router's reach refusal is unchanged", was?.rule === "agent-reach" && was.why.includes("finance/budget/*"), JSON.stringify(was));
  expect("a business with no it/permissions folder keeps no permission configurations", readPermissions(dir).length === 0);

  // The grants a record claims are the delegation's, not its own.
  const delegation = readVentureDelegation(dir);
  expect("the venture's delegation reads", !!delegation && delegation.root === "founder");
  expect("spend-register-upkeep over finance/ is a live grant to finance-agent",
    grantError(delegation, "finance-agent", { class: "spend-register-upkeep", scope: "finance/" }, today) === null);
  expect("a class the founder never granted finance-agent is beyond the ceiling",
    (grantError(delegation, "finance-agent", { class: "domain-fact", scope: "finance/" }, today) ?? "").includes("no live grant"));
  expect("a scope wider than the grant's is beyond the ceiling",
    (grantError(delegation, "finance-agent", { class: "spend-register-upkeep", scope: "venture" }, today) ?? "").includes("at least this wide"));
  expect("a one-way door stays with the founder",
    (grantError(delegation, "finance-agent", { class: "legal-or-terms", scope: "finance/" }, today) ?? "").includes("one-way door"));
  expect("a grant id that is not a live grant of that class is beyond the ceiling",
    (grantError(delegation, "finance-agent", { class: "spend-register-upkeep", scope: "finance/", grant: "founder-to-chief-of-staff" }, today) ?? "").includes("founder-to-chief-of-staff"));

  // The write globs are the door's half of the ceiling, measured with the role's derivation.
  const wide: Permission = { id: "finance-agent", role: "finance-agent", status: "drafted", writes: ["finance/budget/*", "customers/*"] };
  const wideCheck = reachCheck(dir, null, wide, reachOf(dir));
  expect("a record wider than the role's derived reach is measured as wider, so the door refuses to activate it",
    wideCheck.wider.includes("customers/*") && !wideCheck.unknown, JSON.stringify(wideCheck));
  const strangerCheck = reachCheck(dir, null, { id: "nobody-at-all", role: "nobody-at-all", status: "drafted", writes: [] }, reachOf(dir));
  expect("a role nothing is deployed as is unknown in a business too, which fails closed",
    strangerCheck.unknown && !!strangerCheck.why?.includes("nobody-at-all"), JSON.stringify(strangerCheck));

  // What check-delegation.ts prints for a record at rest: the delegation, and the structure.
  const narrow: Permission = { id: "finance-agent", role: "finance-agent", status: "active", activated_by: "founder", activated_at: today, writes: ["finance/budget/*", "decisions/*"] };
  expect("a record inside the ceiling has nothing to report", ceilingErrors(dir, narrow).length === 0, ceilingErrors(dir, narrow).join(" | "));
  const wrongId = ceilingErrors(dir, { ...narrow, id: "it-agent" });
  expect("a record whose id is not the role it governs is reported", wrongId.some((e) => e.includes("its id and file name are finance-agent")), wrongId.join(" | "));
  const beyond = ceilingErrors(dir, { ...narrow, grants: [{ class: "domain-fact" }] });
  expect("a record claiming a class the delegation never granted the role is reported",
    beyond.some((e) => e.includes("domain-fact")), beyond.join(" | "));
  const door = ceilingErrors(dir, { ...narrow, grants: [{ class: "legal-or-terms" }] });
  expect("a record claiming a one-way door is reported", door.some((e) => e.includes("one-way door")), door.join(" | "));
  const noDecision = ceilingErrors(dir, { ...narrow, status: "widening" });
  expect("a widening record that names no decision is reported", noDecision.some((e) => e.includes("security-loosening")), noDecision.join(" | "));
  const unknownStatus = ceilingErrors(dir, { ...narrow, status: "retired" } as unknown as Permission);
  expect("a record whose status the permission kind does not know is reported",
    unknownStatus.some((e) => e.includes("the permission kind does not know")), unknownStatus.join(" | "));

  // check-delegation.ts itself, which is where a business sees all of this.
  mkdirSync(join(dir, "it/permissions"), { recursive: true });
  writeFileSync(file, JSON.stringify(narrow, null, 2) + "\n");
  expect("readPermissions reads the one record the business keeps", readPermissions(dir).map((p) => p.id).join(",") === "finance-agent");
  const checked = spawnSync(process.execPath, [join(repo, "packages/naive/src/checks/check-delegation.ts"), dir], { encoding: "utf8", env });
  expect("check-delegation.ts passes the venture and counts its permission configurations",
    checked.status === 0 && /1 permission configurations inside the ceiling/.test(checked.stdout), checked.stdout + checked.stderr);
  writeFileSync(file, JSON.stringify({ ...narrow, grants: [{ class: "domain-fact" }] }, null, 2) + "\n");
  const broken = spawnSync(process.execPath, [join(repo, "packages/naive/src/checks/check-delegation.ts"), dir], { encoding: "utf8", env });
  expect("check-delegation.ts fails a record a hand edit gave a class the delegation never granted",
    broken.status !== 0 && /domain-fact/.test(broken.stdout + broken.stderr), broken.stdout + broken.stderr);
}
catch (e) { expect("the test ran", false, e instanceof Error ? e.stack ?? e.message : String(e)); }
finally { rmSync(ws, { recursive: true, force: true }); }

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
