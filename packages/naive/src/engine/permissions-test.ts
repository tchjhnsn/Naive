// Tests the ceiling a permission configuration sits under, without the router (packages/naive/src/engine/
// permissions.ts, EE-308): the role's own derived reach as the ceiling the write globs are measured against, the
// business's delegation as the ceiling the decision classes are measured against, what check-delegation.ts prints
// for a record at rest, and a business that keeps no permission record ruled on exactly as it was. The door and the
// widening path are packages/naive/src/interfaces/tests/permission-config-test.ts, which drives the router.
//
// It also tests the decision rights in force (EE-309): the framework's default for each function agent read from its
// matrix, a business's active record over it, and the one rule both are held to.
//
// And the tooling in force (EE-311): the connections an active record names, read by toolingOf, and the role's own
// tools as the ceiling they are measured against, which toolingCap and ceilingErrors report on.
//
//   node packages/naive/src/engine/permissions-test.ts

import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FUNCTIONS } from "../core/venture-paths.ts";
import { derivedReach, functionWrites, permissionWrites, reachRefusal, roleReach } from "./agents/reach.ts";
import { ceilingErrors, functionOfRole, grantError, matrixRights, permissionRights, reachCheck, readPermissions, readVentureDelegation, rightErrors, rightOf, rightsOf, roleOf, toolingCap, toolingOf } from "./permissions.ts";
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
  // The decision rights in force with no business: the framework's default, from each function's matrix (EE-309).
  expect("functionOfRole reads a function agent's function and nothing else",
    functionOfRole("finance-agent") === "finance" && functionOfRole("finance-lead") === null && functionOfRole("nobody-at-all-agent") === null);
  const MAPPED: Record<string, string> = { decide: "decide", recommend: "recommend-approve", escalate: "escalate" };
  const mismatched = FUNCTIONS.filter((fn) => {
    const rows = (JSON.parse(readFileSync(join(repo, "packages/naive/src/functions", fn, "decisions.json"), "utf8")) as { rows: { class: string, level: string, approver?: string }[] }).rows;
    const want = rows.map((r) => ({ class: r.class, level: MAPPED[r.level], approver: r.approver ?? null }));
    const got = rightsOf(null, `${fn}-agent`);
    return got.source !== "function" || JSON.stringify(got.rights) !== JSON.stringify(want);
  });
  expect("every function agent's default rights are its matrix's rows, with recommend read as recommend-approve",
    mismatched.length === 0, mismatched.join(", "));
  expect("the default rights name the matrix that gives them",
    rightsOf(null, "finance-agent").from === "packages/naive/src/functions/finance/decisions.json");
  expect("one class's right is the one in force",
    rightOf(null, "finance-agent", "spend-money")?.level === "escalate"
    && rightOf(null, "finance-agent", "set-priorities")?.approver === "finance-lead"
    && rightOf(null, "finance-agent", "made-up") === null);
  const none = rightsOf(null, "finance-lead");
  expect("a role that is no function agent has no default rights", none.source === "none" && none.rights.length === 0 && none.from === null);
  expect("a matrix a copy of the repository does not have gives no default rights", matrixRights("finance", join(ws, "nowhere")) === null);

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

  // The decision rights a business configures (EE-309): an active record's are the ones in force, and nothing else's.
  const RIGHTS: NonNullable<Permission["decision_rights"]> = [{ class: "spend-register-upkeep", level: "recommend-approve", approver: "finance-lead" }];
  const configured: Permission = { id: "finance-agent", role: "finance-agent", status: "active", activated_by: "Maya", activated_at: today, writes: ["finance/budget/*"], decision_rights: RIGHTS };
  mkdirSync(join(dir, "it/permissions"), { recursive: true });
  writeFileSync(file, JSON.stringify(configured, null, 2) + "\n");
  const inForce = rightsOf(dir, "finance-agent");
  expect("an active record's decision rights are the ones in force, not the matrix's",
    inForce.source === "permission" && inForce.from === "it/permissions/finance-agent" && inForce.rights.length === 1
    && rightOf(dir, "finance-agent", "spend-money") === null, JSON.stringify(inForce));
  writeFileSync(file, JSON.stringify({ ...configured, status: "drafted" }, null, 2) + "\n");
  expect("a drafted record's rights are not in force, so the function's default still is",
    rightsOf(dir, "finance-agent").source === "function" && permissionRights(dir, "finance-agent") === null);
  writeFileSync(file, JSON.stringify({ ...configured, decision_rights: undefined }, null, 2) + "\n");
  expect("an active record that names no rights leaves the function's default in force",
    rightsOf(dir, "finance-agent").source === "function");
  writeFileSync(file, JSON.stringify({ ...configured, decision_rights: [] }, null, 2) + "\n");
  const nothing = rightsOf(dir, "finance-agent");
  expect("an active record that names an empty list configures a role that decides nothing",
    nothing.source === "permission" && nothing.rights.length === 0, JSON.stringify(nothing));

  // The tooling in force (EE-311), read the same way: an active record's connections, under the role's own tools.
  mkdirSync(join(dir, "it/connections"), { recursive: true });
  const connection = (id: string, cluster: string, status: string): void =>
    writeFileSync(join(dir, `it/connections/${id}.json`), JSON.stringify({ id, cluster, status }, null, 2) + "\n");
  connection("ledger", "money-and-books", "connected");
  connection("signing", "signatures-and-privileged-records", "declared");
  connection("inbox", "messaging-delivery", "connected");
  writeFileSync(file, JSON.stringify({ ...configured, tooling: { connections: ["ledger", "signing"] } }, null, 2) + "\n");
  const tooling = toolingOf(dir, "finance-agent");
  expect("an active record's tooling is the connections in force",
    tooling.source === "permission" && tooling.from === "it/permissions/finance-agent"
    && (tooling.connections ?? []).join(",") === "ledger,signing", JSON.stringify(tooling));
  writeFileSync(file, JSON.stringify({ ...configured, status: "drafted", tooling: { connections: ["ledger"] } }, null, 2) + "\n");
  expect("a drafted record's tooling is not in force", toolingOf(dir, "finance-agent").source === "none");
  writeFileSync(file, JSON.stringify(configured, null, 2) + "\n");
  const unset = toolingOf(dir, "finance-agent");
  expect("an active record that names no tooling narrows nothing, so the connection kind's own filter stands",
    unset.source === "none" && unset.connections === null, JSON.stringify(unset));
  writeFileSync(file, JSON.stringify({ ...configured, tooling: { connections: [] } }, null, 2) + "\n");
  const noTool = toolingOf(dir, "finance-agent");
  expect("an active record that names an empty list configures a role that reaches no tool",
    noTool.source === "permission" && (noTool.connections ?? null)?.length === 0, JSON.stringify(noTool));

  // The ceiling the tooling is measured against is the role's own tools, which finance-agent derives from its function.
  const asked = (ids: string[]): Permission => ({ ...configured, tooling: { connections: ids } });
  expect("a connection inside the role's tools is asked for about nothing",
    toolingCap(dir, "finance-agent", asked(["ledger", "signing"])).length === 0,
    toolingCap(dir, "finance-agent", asked(["ledger", "signing"])).join(" | "));
  const outsideTools = toolingCap(dir, "finance-agent", asked(["inbox"]));
  expect("a connection whose cluster the role's tools do not name is beyond the ceiling",
    outsideTools.some((e) => e.includes("of cluster messaging-delivery, which finance-agent's tools do not name")), outsideTools.join(" | "));
  const noSuch = toolingCap(dir, "finance-agent", asked(["nowhere"]));
  expect("a connection this business does not have is reported, so the ceiling fails closed",
    noSuch.some((e) => e.includes("no it/connections/nowhere.json")), noSuch.join(" | "));
  expect("a record that names no tooling is measured about nothing",
    toolingCap(dir, "finance-agent", configured).length === 0);
  const measured = reachCheck(dir, null, asked(["inbox"]), reachOf(dir));
  expect("reachCheck carries the tooling cap in its own field, so the door refuses it in every status",
    (measured.tooling ?? []).some((e) => e.includes("messaging-delivery")) && (measured.beyond ?? []).length === 0,
    JSON.stringify(measured));
  expect("a record whose tooling is inside the ceiling carries no sentence",
    (reachCheck(dir, null, asked(["ledger"]), reachOf(dir)).tooling ?? []).length === 0);
  const beyondTools = ceilingErrors(dir, { ...configured, decision_rights: undefined, tooling: { connections: ["inbox"] } });
  expect("check-delegation.ts reports a record whose tooling is beyond the role's tools",
    beyondTools.some((e) => e.includes("it/permissions/finance-agent: tooling names connection inbox")), beyondTools.join(" | "));

  // The one rule both the framework's defaults and a business's records are held to.
  const delegated = readVentureDelegation(dir);
  const ceiling = { role: "finance-agent", delegation: delegated, today, where: "governance/delegation.json" };
  const personOnly = new Set(["legal-or-terms"]);
  expect("a one-way door that is not escalate is reported",
    rightErrors({ class: "legal-or-terms", level: "decide", approver: null }, { ...ceiling, personOnly })
      .some((e) => e.includes("one-way door or never redelegated, so it must be escalate, not decide")));
  expect("a class the register does not have is reported",
    rightErrors({ class: "made-up", level: "decide", approver: null }, { ...ceiling, classes: new Set(["spend-money"]) })
      .some((e) => e.includes("made-up is not in decision-rights.json")));
  expect("a recommend-approve right with no approver is reported",
    rightErrors({ class: "set-priorities", level: "recommend-approve", approver: null }, ceiling)
      .some((e) => e.includes("is recommend-approve but names no approver")));
  expect("an approver who holds no live grant of the class is reported",
    rightErrors({ class: "spend-register-upkeep", level: "recommend-approve", approver: "growth-lead" }, ceiling)
      .some((e) => e.includes("holds no live grant of spend-register-upkeep reaching founder in governance/delegation.json")));
  expect("an approver whose grants do not cover a folder is reported",
    rightErrors({ class: "set-priorities", level: "recommend-approve", approver: "finance-lead" }, { ...ceiling, scopes: ["nowhere"] })
      .some((e) => e.includes("do not cover nowhere, where the function's records sit")));
  // The line rule names who a function's agent may recommend to. It is a function module's own, so it fires only
  // where a line is given, and never for a role the delegation grants the class to, whatever the line says.
  const stranger = { class: "set-priorities", level: "recommend-approve", approver: "no-such-role" } as const;
  expect("an approver outside a function's line is reported where a line is given",
    rightErrors(stranger, { ...ceiling, line: { ids: ["founder", "finance-lead"], says: "founder or finance-lead" } })
      .some((e) => e.includes("is not in this function's line and holds no grant of set-priorities: the approver is founder or finance-lead")));
  expect("with no line a business's record is held to the delegation alone",
    !rightErrors(stranger, ceiling).some((e) => e.includes("line")));
  expect("a role the delegation grants the class to is never outside the line",
    rightErrors({ class: "set-priorities", level: "recommend-approve", approver: "finance-lead" }, { ...ceiling, line: { ids: ["founder"], says: "founder" } }).length === 0);
  const clean = rightErrors({ class: "set-priorities", level: "recommend-approve", approver: "finance-lead" }, ceiling);
  expect("a right inside the ceiling is reported about nothing", clean.length === 0, clean.join(" | "));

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
  const rightDoor = ceilingErrors(dir, { ...narrow, decision_rights: [{ class: "legal-or-terms", level: "decide" }] });
  expect("a record whose decision right decides a one-way door is reported",
    rightDoor.some((e) => e.includes("it/permissions/finance-agent: class legal-or-terms is a one-way door")), rightDoor.join(" | "));
  const twice = ceilingErrors(dir, { ...narrow, decision_rights: [...RIGHTS, ...RIGHTS] });
  expect("a record with two decision rights over one class is reported",
    twice.some((e) => e.includes("class spend-register-upkeep has two decision rights")), twice.join(" | "));
  const unknownClass = ceilingErrors(dir, { ...narrow, decision_rights: [{ class: "made-up", level: "escalate" }] }, { classes: new Set(["spend-money"]) });
  expect("a record whose decision right names a class this business does not have is reported",
    unknownClass.some((e) => e.includes("made-up is not in decision-rights.json")), unknownClass.join(" | "));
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
