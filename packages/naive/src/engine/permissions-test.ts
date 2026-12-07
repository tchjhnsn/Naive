// Tests the ceiling a permission configuration sits under (packages/naive/src/engine/permissions.ts, EE-306) and the
// reach a business configures with one (permissionWrites and roleReach in packages/naive/src/engine/agents/reach.ts):
// a record wider than the role's derived reach is never activated and check-delegation.ts reports it, a class the
// delegation does not grant the role is reported too, only a person activates a record, an active record's reach never
// widens in place, an active record is the reach the router enforces, and a business that keeps no permission record
// is ruled on exactly as it was. The venture lives in a temporary workspace.
//
//   node packages/naive/src/engine/permissions-test.ts

import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { call } from "../router/router.ts";
import { derivedReach, functionWrites, permissionWrites, reachRefusal, roleReach } from "./agents/reach.ts";
import { ceilingErrors, grantError, reachCheck, readPermissions, readVentureDelegation, roleOf } from "./permissions.ts";
import type { Permission } from "../records/types/records.d.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); if (!ok) failed++; };
const ws = mkdtempSync(join(tmpdir(), "permissions-test-"));
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
for (const k of ["MENTURA_READS_AS_OF", "MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_MODEL"]) { delete process.env[k]; delete env[k]; }

interface Reply { ok: boolean, error?: string, gate_rule?: string, refused_by?: string, result?: { written?: string, draft?: boolean } }
const ask = async (a: { route: string, action?: string, input?: unknown, actor?: string, actor_id?: string }): Promise<Reply> =>
  await call({ venture: "lab", workspace: ws, action: "read", ...a }) as Reply;
const route = "it/permissions/finance-agent";
const today = "2026-12-07";

try {
  // The ceiling without a venture: the role's own derived reach.
  const derived = derivedReach("finance-agent") ?? [];
  expect("finance-agent derives finance/budget/* and not customers/*", derived.includes("finance/budget/*") && !derived.includes("customers/*"), derived.join(", "));
  expect("roleOf reads the role a record governs, and falls back to its id",
    roleOf({ role: "finance-agent" }) === "finance-agent" && roleOf({ id: "finance-agent" }) === "finance-agent" && roleOf(null) === "");
  const inside = reachCheck(null, null, { role: "finance-agent", writes: ["finance/budget/*"] });
  expect("a record inside the derived reach asks for nothing wider", !inside.unknown && inside.wider.length === 0, JSON.stringify(inside));
  const outside = reachCheck(null, null, { role: "finance-agent", writes: ["finance/budget/*", "customers/*"] });
  expect("a record that adds customers/* is wider than the ceiling", outside.wider.includes("customers/*") && !outside.wider.includes("finance/budget/*"), JSON.stringify(outside));
  const nobody = reachCheck(null, null, { role: "nobody-at-all", writes: [] });
  expect("a role nothing is deployed as is unknown, which fails closed", nobody.unknown && !!nobody.why, JSON.stringify(nobody));
  const added = reachCheck(null, { role: "finance-agent", writes: ["finance/budget/*"] }, { role: "finance-agent", writes: ["finance/budget/*", "finance/spend/*"] });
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

  // A record wider than the ceiling is drafted, because a drafted record grants nothing, and never activated.
  const wide: Permission = { id: "finance-agent", role: "finance-agent", status: "drafted", writes: ["finance/budget/*", "customers/*"] };
  const drafted = await ask({ route, action: "write", input: wide, actor: "person" });
  expect("a record wider than the delegation is drafted, and grants nothing while it is",
    drafted.ok && permissionWrites("finance-agent", dir) === null, JSON.stringify(drafted));
  expect("check-delegation.ts reports the drafted record as outside the reach finance-agent derives",
    ceilingErrors(dir, wide).some((e) => e.includes("customers/*")), ceilingErrors(dir, wide).join(" | "));
  const refusedWide = await ask({ route, action: "write", input: { ...wide, status: "active", activated_by: "founder", activated_at: today }, actor: "person" });
  expect("activating it is refused for a person too, naming the route it asks for",
    !refusedWide.ok && refusedWide.gate_rule === "permission-lifecycle" && !!refusedWide.error?.includes("customers/*"), JSON.stringify(refusedWide));
  expect("the record stays drafted", JSON.parse(readFileSync(file, "utf8")).status === "drafted");

  // Only a person activates one.
  const narrow: Permission = { id: "finance-agent", role: "finance-agent", status: "drafted", writes: ["finance/budget/*", "decisions/*"] };
  const narrowed = await ask({ route, action: "write", input: narrow, actor: "person" });
  expect("a record inside the ceiling is written", narrowed.ok, JSON.stringify(narrowed));
  const active: Permission = { ...narrow, status: "active", activated_by: "founder", activated_at: today };
  const agentActivates = await ask({ route, action: "write", input: active, actor: "agent", actor_id: "it-agent" });
  expect("an agent activating a permission configuration is refused, not held",
    !agentActivates.ok && agentActivates.gate_rule === "permission-lifecycle" && !!agentActivates.error?.includes("person"), JSON.stringify(agentActivates));
  const activated = await ask({ route, action: "write", input: active, actor: "person" });
  expect("a person activates it", activated.ok && JSON.parse(readFileSync(file, "utf8")).status === "active", JSON.stringify(activated));

  // An active record is the reach the router enforces.
  expect("an active record is the role's reach",
    JSON.stringify(permissionWrites("finance-agent", dir)) === JSON.stringify(["finance/budget/*", "decisions/*"]), JSON.stringify(permissionWrites("finance-agent", dir)));
  expect("the configured reach is narrower than the derivation it replaces",
    JSON.stringify(roleReach("finance-agent", dir)) === JSON.stringify(["finance/budget/*", "decisions/*"]) && (derivedReach("finance-agent") ?? []).includes("money/*"));
  const refusedNow = reachRefusal({ role: "finance-agent", route: "money/wire", table: "money/[id]", dir });
  expect("the router refuses finance-agent on money/wire now that the record leaves it out",
    refusedNow?.rule === "agent-reach" && refusedNow.why.includes("money/wire"), JSON.stringify(refusedNow));
  expect("the router still passes finance-agent on finance/budget/2027", reachRefusal({ role: "finance-agent", route: "finance/budget/2027", table: "finance/budget/[id]", dir }) === null);

  // An active record's reach never widens in place: the way on is to ask, and only a person answers.
  const widenedInPlace = await ask({ route, action: "write", input: { ...active, writes: [...active.writes, "finance/spend/*"] }, actor: "person" });
  expect("a wider write on an active record is refused for a person too, naming the way on",
    !widenedInPlace.ok && widenedInPlace.gate_rule === "permission-lifecycle" && !!widenedInPlace.error?.includes("widening"), JSON.stringify(widenedInPlace));
  const asking: Permission = { ...active, status: "widening", widening: { decision: "widen-finance-agent", writes: ["finance/spend/*"], why: "the dunning runs write the spend register" } };
  const asked = await ask({ route, action: "write", input: asking, actor: "agent", actor_id: "it-agent" });
  expect("an agent asks to widen, and the record grants nothing while it asks",
    asked.ok && JSON.parse(readFileSync(file, "utf8")).status === "widening" && permissionWrites("finance-agent", dir) === null, JSON.stringify(asked));
  const wider: Permission = { ...asking, status: "active", writes: [...active.writes, "finance/spend/*"] };
  const agentAllows = await ask({ route, action: "write", input: wider, actor: "agent", actor_id: "it-agent" });
  expect("an agent allowing its own widening is refused", !agentAllows.ok && agentAllows.gate_rule === "permission-lifecycle", JSON.stringify(agentAllows));
  const allowed = await ask({ route, action: "write", input: wider, actor: "person" });
  expect("a person allows it and the wider reach takes effect",
    allowed.ok && JSON.stringify(permissionWrites("finance-agent", dir)) === JSON.stringify([...active.writes, "finance/spend/*"]), JSON.stringify(allowed));
  const tightened = await ask({ route, action: "write", input: { ...wider, writes: ["finance/budget/*"] }, actor: "agent", actor_id: "it-agent" });
  expect("tightening an active record is a plain write its owning function makes",
    tightened.ok && JSON.stringify(permissionWrites("finance-agent", dir)) === JSON.stringify(["finance/budget/*"]), JSON.stringify(tightened));

  // What check-delegation.ts prints for a record at rest.
  expect("a record inside the ceiling has nothing to report", ceilingErrors(dir, JSON.parse(readFileSync(file, "utf8")) as Permission).length === 0);
  const wrongId = ceilingErrors(dir, { ...narrow, id: "it-agent" });
  expect("a record whose id is not the role it governs is reported", wrongId.some((e) => e.includes("its id and file name are finance-agent")), wrongId.join(" | "));
  const beyond = ceilingErrors(dir, { ...wide, grants: [{ class: "domain-fact" }] });
  expect("a record wider than the ceiling and claiming an ungranted class is reported twice",
    beyond.some((e) => e.includes("customers/*")) && beyond.some((e) => e.includes("domain-fact")), beyond.join(" | "));
  const noDecision = ceilingErrors(dir, { ...active, status: "widening" });
  expect("a widening record that names no decision is reported", noDecision.some((e) => e.includes("security-loosening")), noDecision.join(" | "));
  expect("readPermissions reads the one record the business keeps", readPermissions(dir).map((p) => p.id).join(",") === "finance-agent");

  // check-delegation.ts itself, which is where a business sees all of this.
  const checked = spawnSync(process.execPath, [join(repo, "packages/naive/src/checks/check-delegation.ts"), dir], { encoding: "utf8", env });
  expect("check-delegation.ts passes the venture and counts its permission configurations",
    checked.status === 0 && /1 permission configurations inside the ceiling/.test(checked.stdout), checked.stdout + checked.stderr);
  writeFileSync(file, JSON.stringify({ ...active, writes: ["customers/*"] }, null, 2) + "\n");
  const broken = spawnSync(process.execPath, [join(repo, "packages/naive/src/checks/check-delegation.ts"), dir], { encoding: "utf8", env });
  expect("check-delegation.ts fails a record a hand edit made wider than the delegation",
    broken.status !== 0 && /customers\/\*/.test(broken.stdout + broken.stderr), broken.stdout + broken.stderr);

  // The it function owns the record, so no other agent writes one.
  const lead = await ask({ route, action: "write", input: { ...narrow, writes: ["finance/budget/*"] }, actor: "agent", actor_id: "finance-lead" });
  expect("a lead writing a permission configuration is refused, naming it-agent",
    !lead.ok && lead.gate_rule === "function-only" && !!lead.error?.includes("it-agent"), JSON.stringify(lead));
  const other = await ask({ route, action: "write", input: { ...narrow, writes: ["finance/budget/*"] }, actor: "agent", actor_id: "finance-agent" });
  expect("the role a record governs does not write its own permission configuration either",
    !other.ok && other.gate_rule === "function-only" && !!other.error?.includes("finance-agent"), JSON.stringify(other));

  // A role nothing is deployed as derives no reach, so nothing can be activated for it: the fail-closed half.
  const stranger = "it/permissions/nobody-at-all";
  const strangerDraft = await ask({ route: stranger, action: "write", input: { id: "nobody-at-all", role: "nobody-at-all", status: "drafted", writes: [] }, actor: "person" });
  expect("a record for a role nothing is deployed as is drafted", strangerDraft.ok, JSON.stringify(strangerDraft));
  const strangerActive = await ask({ route: stranger, action: "write", input: { id: "nobody-at-all", role: "nobody-at-all", status: "active", activated_by: "founder", activated_at: today, writes: [] }, actor: "person" });
  expect("activating it is refused, because a ceiling that cannot be read fails closed",
    !strangerActive.ok && strangerActive.gate_rule === "permission-lifecycle" && !!strangerActive.error?.includes("nobody-at-all"), JSON.stringify(strangerActive));
}
catch (e) { expect("the test ran", false, e instanceof Error ? e.stack ?? e.message : String(e)); }
finally { rmSync(ws, { recursive: true, force: true }); }

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
