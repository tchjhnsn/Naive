#!/usr/bin/env node
// A connection's lifecycle through the router (EE-307, EE-300) on a venture made with init-venture: the it function's
// agent declares a connection, cannot connect it, and a person does; calls failing are the system's, so neither
// writes `failing` by hand; a revoked connection stays revoked for a person too; and check-connections passes on
// what the door wrote.
//
//   node packages/naive/src/interfaces/tests/connection-door-test.ts

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { call } from "../../router/router.ts";
import { draft } from "../../engine/generators/connection.ts";
import type { Connection } from "../../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const src = new URL("../../", import.meta.url).pathname;
const ws = mkdtempSync(join(tmpdir(), "connection-door-"));
const dir = join(ws, "v");

const env = (): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env };
  for (const k of ["MENTURA_ACTOR", "MENTURA_ACTOR_ID", "MENTURA_MODEL", "MENTURA_PERSON"]) Reflect.deleteProperty(e, k);
  return e;
};

const made = draft({
  id: "mailer", cluster: "messaging-delivery", system: "the venture's email provider",
  access: { reads: [{ what: "delivery status", scope: "messages:read" }], writes: [] },
  external_id: { field: "message_id" },
  idempotency: { key: "request id", retries: { max: 3 }, reconciliation: { compares: "messages sent against the outbox" } },
  exit: { deletion: "delete contacts on request", export: "export contacts as CSV", disconnect: "revoke the key" },
  failure: { stale: [], blocks: ["sending product email"], degrades: [] },
  endpoints: [{ host: "api.example.com", port: 443, protocol: "https" }],
});
if (!made.ok || !made.draft) throw new Error(`the connection fixture does not validate: ${JSON.stringify(made.errors)}`);
const base = made.draft as Connection;

type Result = { ok: boolean; error?: string; gate_rule?: string };
const write = (input: unknown, agent?: string): Promise<Result> =>
  call({ venture: "v", workspace: ws, route: "it/connections/mailer", action: "write", ...(agent ? { actor_id: agent } : { actor: "person" as const }), input }) as Promise<Result>;
const stored = (): Connection => JSON.parse(readFileSync(join(dir, "it/connections/mailer.json"), "utf8")) as Connection;

try {
  const init = spawnSync(process.execPath, [join(src, "engine/init-venture.ts"), dir, "v"], { encoding: "utf8", env: env() });
  expect("init-venture makes the venture", init.status === 0, init.stderr);
  writeFileSync(join(dir, "people/people.json"), JSON.stringify({ venture: "v", mode: "solo", people: [{ id: "founder", name: "Torian", role: "founder" }] }, null, 2));

  expect("the generator's draft is declared, so a new connection names the state nothing fills yet", base.status === "declared", base.status);
  const born = await write(base, "it-agent");
  expect("the it function's agent declares a connection", born.ok === true, born);
  expect("the record says declared", stored().status === "declared", stored().status);

  const agentConnects = await write({ ...base, status: "connected" }, "it-agent");
  expect("an agent connecting it is refused, naming the person's write and the secret store",
    agentConnects.ok === false && /only a person connects a tool for connection mailer/.test(agentConnects.error ?? "")
    && /the credential stays in the host's secret store/.test(agentConnects.error ?? "") && agentConnects.gate_rule === "connection-lifecycle", agentConnects);
  expect("the refusal wrote nothing", stored().status === "declared", stored().status);

  const agentFails = await write({ ...base, status: "failing" }, "it-agent");
  expect("nobody writes failing from declared: it is reached only from connected, when calls fail",
    agentFails.ok === false && /a connection does not go from declared to failing/.test(agentFails.error ?? ""), agentFails);

  const connected = await write({ ...base, status: "connected" });
  expect("a person connects it", connected.ok === true && stored().status === "connected", connected);

  const noted = await write({ ...base, status: "connected", note: "the key is in the host's secret store" }, "it-agent");
  expect("an agent edits the contract of a connected connection, because the status did not move", noted.ok === true && stored().note === "the key is in the host's secret store", noted);

  const agentRevokes = await write({ ...base, status: "revoked" }, "it-agent");
  expect("an agent revoking it is refused", agentRevokes.ok === false && /only a person revokes connection mailer/.test(agentRevokes.error ?? ""), agentRevokes);
  const revoked = await write({ ...base, status: "revoked" });
  expect("a person revokes it", revoked.ok === true && stored().status === "revoked", revoked);

  const again = await write({ ...base, status: "connected" });
  expect("a revoked connection stays revoked, for a person too", again.ok === false && /was revoked and stays revoked: declare a new connection/.test(again.error ?? ""), again);

  const check = spawnSync(process.execPath, [join(src, "checks/check-connections.ts"), dir], { encoding: "utf8", env: env() });
  expect("check-connections passes on what the door wrote, and counts the connected ones", check.status === 0 && /1 connections in 1 ventures/.test(check.stdout + check.stderr), check.stdout + check.stderr);
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log("\nconnection door: all passed");
