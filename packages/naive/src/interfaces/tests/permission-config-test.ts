// Tests a permission configuration through the router (EE-308): the door refuses to activate a record wider than
// the reach its role derives, for a person too; only a person activates one; an active record is the reach the
// router then enforces, narrower than the derivation it replaces; an active record's reach never widens in place,
// so the way on is to ask and only a person answers; tightening is a plain write its owning function makes; and no
// agent but it-agent writes one at all. The decision rights it carries are in force the same way (EE-309), and
// raising one in place meets the same door, and so does the tooling it names (EE-311), whose ceiling is the role's
// own tools and whose list narrows the tools a worker's sandbox policy may name. The ceiling arithmetic on its own is
// packages/naive/src/engine/permissions-test.ts, which does not touch the router.
//
//   node packages/naive/src/interfaces/tests/permission-config-test.ts

import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { call } from "../../router/router.ts";
import { derivedReach, permissionWrites, reachRefusal, roleReach } from "../../engine/agents/reach.ts";
import { runSync } from "../../core/effect/run.ts";
import { rightOf, rightsOf, toolingOf } from "../../engine/permissions.ts";
import { agentBrief } from "../../engine/agents/brief.ts";
import type { Permission } from "../../records/types/records.d.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); if (!ok) failed++; };
const ws = mkdtempSync(join(tmpdir(), "permission-config-test-"));
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
for (const k of ["MENTURA_READS_AS_OF", "MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_MODEL"]) { delete process.env[k]; delete env[k]; }

interface Reply { ok: boolean, error?: string, gate_rule?: string, refused_by?: string, result?: { written?: string, draft?: boolean } }
const ask = async (a: { route: string, action?: string, input?: unknown, actor?: string, actor_id?: string }): Promise<Reply> =>
  await call({ venture: "lab", workspace: ws, action: "read", ...a }) as Reply;
const route = "it/permissions/finance-agent";
const today = "2026-12-07";

try {
  const made = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/init-venture.ts"), join(ws, "ventures/lab"), "lab", "--type", "software-startup"], { encoding: "utf8", env });
  if (made.status !== 0) throw new Error(made.stderr || made.stdout);
  const dir = join(ws, "ventures/lab");
  const file = join(dir, "it/permissions/finance-agent.json");
  mkdirSync(join(dir, "governance"), { recursive: true });
  copyFileSync(join(repo, "packages/naive/template/governance/delegation.json"), join(dir, "governance/delegation.json"));

  // A record wider than the ceiling is drafted, because a drafted record grants nothing, and never activated.
  const wide: Permission = { id: "finance-agent", role: "finance-agent", status: "drafted", writes: ["finance/budget/*", "customers/*"] };
  const drafted = await ask({ route, action: "write", input: wide, actor: "person" });
  expect("a record wider than the role's reach is drafted, and grants nothing while it is",
    drafted.ok && permissionWrites("finance-agent", dir) === null, JSON.stringify(drafted));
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

  // The decision rights in force (EE-309), and the same widening door over them.
  const tight: Permission = { ...wider, writes: ["finance/budget/*"] };
  const withRights: Permission = { ...tight, decision_rights: [{ class: "spend-register-upkeep", level: "escalate" }] };
  const gaveRights = await ask({ route, action: "write", input: withRights, actor: "person" });
  expect("a person writes the decision rights, and they are the ones in force", gaveRights.ok
    && runSync(rightsOf(dir, "finance-agent")).source === "permission" && runSync(rightOf(dir, "finance-agent", "spend-money")) === null, JSON.stringify(gaveRights));
  const louder = await ask({ route, action: "write", input: { ...withRights, decision_rights: [{ class: "spend-register-upkeep", level: "decide" }] }, actor: "agent", actor_id: "it-agent" });
  expect("an agent raising a role's level in place is refused, naming the way on", !louder.ok
    && louder.gate_rule === "permission-lifecycle" && !!louder.error?.includes("spend-register-upkeep at decide"), JSON.stringify(louder));
  const quieter = await ask({ route, action: "write", input: { ...withRights, decision_rights: [] }, actor: "agent", actor_id: "it-agent" });
  expect("taking a right away is a plain write, and the role then decides nothing",
    quieter.ok && runSync(rightsOf(dir, "finance-agent")).rights.length === 0, JSON.stringify(quieter));

  // The tooling in force (EE-311), under the role's own tools, and the same widening door over it. The connections
  // are written as files because only their id, cluster and status are read here; the whole record is
  // packages/naive/src/checks/check-connections-test.ts.
  mkdirSync(join(dir, "it/connections"), { recursive: true });
  for (const c of [{ id: "ledger", cluster: "money-and-books" }, { id: "signing", cluster: "signatures-and-privileged-records" }, { id: "inbox", cluster: "messaging-delivery" }]) {
    writeFileSync(join(dir, `it/connections/${c.id}.json`), JSON.stringify({ ...c, status: "connected" }, null, 2) + "\n");
  }
  const noTooling: Permission = { ...tight, decision_rights: [] };
  expect("with no tooling named the record narrows nothing, so the connection kind's own filter stands",
    runSync(toolingOf(dir, "finance-agent")).connections === null, JSON.stringify(runSync(toolingOf(dir, "finance-agent"))));
  const beyondTools = await ask({ route, action: "write", input: { ...noTooling, tooling: { connections: ["inbox"] } }, actor: "person" });
  expect("a connection whose cluster finance-agent's tools do not name is refused for a person too",
    !beyondTools.ok && beyondTools.gate_rule === "permission-lifecycle" && !!beyondTools.error?.includes("messaging-delivery"), JSON.stringify(beyondTools));
  const noSuchTool = await ask({ route, action: "write", input: { ...noTooling, tooling: { connections: ["nowhere"] } }, actor: "person" });
  expect("a connection this business does not have is refused, so the ceiling fails closed",
    !noSuchTool.ok && !!noSuchTool.error?.includes("nowhere"), JSON.stringify(noSuchTool));
  const withTooling: Permission = { ...noTooling, tooling: { connections: ["ledger"] } };
  const gaveTooling = await ask({ route, action: "write", input: withTooling, actor: "person" });
  expect("a connection inside the role's tools is written, and it is the tooling in force",
    gaveTooling.ok && (runSync(toolingOf(dir, "finance-agent")).connections ?? []).join() === "ledger", JSON.stringify(gaveTooling));
  const brief = agentBrief("finance-agent", dir);
  expect("the brief says the role may reach that connection and nothing else",
    !(brief instanceof Error) && (brief.tools?.entries ?? []).flatMap((e) => e.usable).join() === "ledger"
    && /you may reach ledger \(tools\), and no other outside tool/.test(brief instanceof Error ? "" : brief.how),
    brief instanceof Error ? brief.message : JSON.stringify(brief.tools?.entries));
  const moreTools = await ask({ route, action: "write", input: { ...withTooling, tooling: { connections: ["ledger", "signing"] } }, actor: "person" });
  expect("naming another connection in place is refused for a person too, naming the way on",
    !moreTools.ok && moreTools.gate_rule === "permission-lifecycle" && !!moreTools.error?.includes("never widens in place"), JSON.stringify(moreTools));
  const askingTools: Permission = { ...withTooling, status: "widening", widening: { decision: "widen-finance-agent-tooling", tooling: ["signing"], why: "the dunning runs need the signature tool" } };
  const askedTools = await ask({ route, action: "write", input: askingTools, actor: "agent", actor_id: "it-agent" });
  expect("an agent asks to widen the tooling, and the record grants nothing while it asks",
    askedTools.ok && JSON.parse(readFileSync(file, "utf8")).status === "widening" && runSync(toolingOf(dir, "finance-agent")).connections === null, JSON.stringify(askedTools));
  const widerTools: Permission = { ...askingTools, status: "active", tooling: { connections: ["ledger", "signing"] } };
  const agentAllowsTools = await ask({ route, action: "write", input: widerTools, actor: "agent", actor_id: "it-agent" });
  expect("an agent allowing its own tooling widening is refused", !agentAllowsTools.ok && agentAllowsTools.gate_rule === "permission-lifecycle", JSON.stringify(agentAllowsTools));
  const allowedTools = await ask({ route, action: "write", input: widerTools, actor: "person" });
  expect("a person allows it and the wider tooling takes effect",
    allowedTools.ok && (runSync(toolingOf(dir, "finance-agent")).connections ?? []).join() === "ledger,signing", JSON.stringify(allowedTools));
  const fewerTools = await ask({ route, action: "write", input: { ...widerTools, tooling: { connections: [] } }, actor: "agent", actor_id: "it-agent" });
  expect("taking a tool away is a plain write, and the role then reaches none",
    fewerTools.ok && (runSync(toolingOf(dir, "finance-agent")).connections ?? null)?.length === 0, JSON.stringify(fewerTools));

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
