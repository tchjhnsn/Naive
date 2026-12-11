#!/usr/bin/env node
// A client signs one router act and the HTTP API treats a person signature as a person act
// (docs/design/SIGNED_IDENTITY_2026-12-08.md). The fixture is the signed-identity test's: init-venture,
// two people, keys outside the venture, the root bootstraps. route() is called directly. Nothing listens.
//
//   node packages/naive/src/interfaces/tests/api-signer-test.ts

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyAct, type Act, type SignedAct } from "../../core/signing.ts";
import { draft } from "../../engine/generators/connection.ts";
import { nowIso } from "../../platform/clock.ts";
import { tokenWorker } from "../../platform/worker-tokens.ts";
import type { Connection, Worker } from "../../records/types/records.d.ts";
import { signApiCall, signatureHeader } from "../api/client.ts";
import { decodeSignature, route } from "../api/server.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const src = new URL("../../", import.meta.url).pathname;
const ws = mkdtempSync(join(tmpdir(), "api-signer-"));
const dir = join(ws, "v");
const home = mkdtempSync(join(tmpdir(), "api-signer-keys-"));
process.env.MENTURA_WORKSPACE = ws;
process.env.NAIVE_CONFIG_HOME = home;
for (const k of ["MENTURA_ACTOR", "MENTURA_ACTOR_ID", "MENTURA_MODEL", "MENTURA_PERSON", "NAIVE_RUNTIME"]) Reflect.deleteProperty(process.env, k);

const run = (script: string, args: string[]) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8", env: process.env });
const keys = (...args: string[]) => run(join(src, "router/orchestration/keys.ts"), [dir, ...args]);
const naive = (...args: string[]) => run(join(src, "interfaces/cli/naive.ts"), [...args, "--venture", dir]);
const keyIdIn = (out: string): string => /proposed (key-[0-9a-f]{16})/.exec(out)?.[1] ?? "";
const held = (id: string): { private_key: string; public_key: string } => JSON.parse(readFileSync(join(home, "keys", `${id}.json`), "utf8")) as { private_key: string; public_key: string };
const lines = (): { route?: string; agent?: { id?: string; kind?: string }; signature?: SignedAct }[] =>
  readFileSync(join(dir, "provenance.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as { route?: string; agent?: { id?: string; kind?: string }; signature?: SignedAct });
const sameAct = (a: Act, b: Act): boolean => a.v === b.v && a.business === b.business && a.route === b.route && a.action === b.action && a.input === b.input && a.at === b.at && a.nonce === b.nonce && a.holder.kind === b.holder.kind && a.holder.id === b.holder.id;

const made = draft({
  id: "mailer", cluster: "messaging-delivery", system: "the venture's email provider",
  access: { reads: [{ what: "delivery status", scope: "messages:read" }], writes: [] },
  external_id: { field: "message_id" },
  idempotency: { key: "request id", retries: { max: 3 }, reconciliation: { compares: "messages sent against the outbox" } },
  exit: { deletion: "delete contacts on request", export: "export contacts as CSV", disconnect: "revoke the key" },
  failure: { stale: [], blocks: ["sending product email"], degrades: [] },
});
if (!made.ok || !made.draft) throw new Error(`the connection fixture does not validate: ${JSON.stringify(made.errors)}`);
const conn = made.draft as Connection;
const ROUTE = "it/connections/mailer";
const url = `/ventures/v/${ROUTE}`;
const recordPath = join(dir, "it/connections/mailer.json");
const record = (): Connection => JSON.parse(readFileSync(recordPath, "utf8")) as Connection;
type Answer = { ok?: boolean; error?: string; gate_rule?: string };

try {
  const init = run(join(src, "engine/init-venture.ts"), [dir, "v"]);
  expect("init-venture makes the venture", init.status === 0, init.stderr);
  writeFileSync(join(dir, "people/people.json"), JSON.stringify({ venture: "v", mode: "team", people: [
    { id: "torian", name: "Torian", role: "founder" }, { id: "dana", name: "Dana", role: "co-founder" }] }, null, 2));

  const deployed = naive("workers", "deploy", "strategy-agent", "--sponsor", "torian", "--by", "torian", "--task", "Hold a token the API must refuse.", "--json");
  const worker = JSON.parse(deployed.stdout || "{}") as Partial<Worker>;
  expect("a person deploys an active worker", deployed.status === 0 && worker.status === "active" && typeof worker.id === "string", deployed.stderr || deployed.stdout);
  const issued = worker.id ? naive("workers", "token", worker.id, "--by", "torian", "--json") : { status: 1, stdout: "", stderr: "no worker" };
  const token = JSON.parse(issued.stdout || "{}") as { token?: string };
  expect("the worker token is one the store accepts", issued.status === 0 && typeof token.token === "string" && tokenWorker(dir, token.token ?? "").ok, issued.stderr);

  const nt = keys("new", "--by", "torian", "--label", "laptop");
  const tk = keyIdIn(nt.stdout);
  expect("naive keys new proposes torian's key", nt.status === 0 && tk !== "", nt.stderr);
  const boot = keys("bootstrap", tk, "--by", "torian");
  expect("the root bootstraps their own key", boot.status === 0, boot.stderr);
  const pair = held(tk);

  const input = { ...conn, system: "signed over the api" };
  const { signed, headers } = signApiCall({ business: "v", route: ROUTE, action: "write", input, holder: { kind: "person", id: "torian" }, at: nowIso() }, pair.private_key, pair.public_key);
  const back = decodeSignature(signatureHeader(signed)) as SignedAct;
  expect("decodeSignature(signatureHeader(signed)) is the same act, key, alg and sig",
    back.key === signed.key && back.alg === signed.alg && back.sig === signed.sig && sameAct(back.act, signed.act));
  expect("signApiCall sends that header, the holder and JSON",
    headers["x-naive-signature"] === signatureHeader(signed) && headers["x-mentura-actor"] === "torian" && headers["content-type"] === "application/json");

  const [code, body] = await route("PUT", url, input, headers);
  const line = lines().filter((l) => l.route === ROUTE).at(-1);
  expect("a signed PUT for the root succeeds, and the new provenance line names torian under a signature their key verifies",
    code === 200 && (body as Answer).ok === true && line?.agent?.id === "torian" && line.agent.kind === "person" && line.signature !== undefined && verifyAct(line.signature, pair.public_key),
    { code, error: (body as Answer).error, gate_rule: (body as Answer).gate_rule, agent: line?.agent });
  expect("the record is the signed input", record().system === input.system, record().system);
  const after = lines().length;
  const bytes = readFileSync(recordPath);

  const [replayCode, replayBody] = await route("PUT", url, input, headers);
  expect("sending those headers again is refused as a replay and writes nothing further",
    replayCode !== 200 && (replayBody as Answer).gate_rule === "identity-replay" && lines().length === after && readFileSync(recordPath).equals(bytes),
    { replayCode, gate_rule: (replayBody as Answer).gate_rule, error: (replayBody as Answer).error });

  const lied = { ...input, system: "not the signed input" };
  const mismatch = signApiCall({ business: "v", route: ROUTE, action: "write", input, holder: { kind: "person", id: "torian" }, at: nowIso() }, pair.private_key, pair.public_key);
  const [mismatchCode, mismatchBody] = await route("PUT", url, lied, mismatch.headers);
  expect("a body that is not the signed input is refused and the record stays",
    mismatchCode !== 200 && (mismatchBody as Answer).gate_rule === "identity-mismatch" && record().system === input.system && readFileSync(recordPath).equals(bytes),
    { mismatchCode, gate_rule: (mismatchBody as Answer).gate_rule, error: (mismatchBody as Answer).error });

  if (typeof token.token === "string" && worker.id) {
    const stolen = { ...input, system: "a worker token must not write a person act" };
    const personAct = signApiCall({ business: "v", route: ROUTE, action: "write", input: stolen, holder: { kind: "person", id: "torian" }, at: nowIso() }, pair.private_key, pair.public_key);
    const [tokenCode, tokenBody] = await route("PUT", url, stolen, { ...personAct.headers, authorization: `Bearer ${token.token}`, "x-mentura-actor": worker.id });
    const tokenError = (tokenBody as Answer).error ?? "";
    expect("a person signature sent with a worker token is 401 and writes nothing",
      tokenCode === 401 && tokenError.includes(`the token acts as ${worker.id}`) && tokenError.includes("worker token does not sign a person act") && record().system === input.system && lines().length === after,
      { tokenCode, error: tokenError });
  } else expect("a person signature sent with a worker token is 401 and writes nothing", false, "no token the store accepts, so this case was not run");

  const other = { ...input, system: "dana is not the signed holder" };
  const torianAct = signApiCall({ business: "v", route: ROUTE, action: "write", input: other, holder: { kind: "person", id: "torian" }, at: nowIso() }, pair.private_key, pair.public_key);
  const [actorCode, actorBody] = await route("PUT", url, other, { ...torianAct.headers, "x-mentura-actor": "dana" });
  const actorError = (actorBody as Answer).error ?? "";
  expect("x-mentura-actor naming a different person than the signed holder is 401",
    actorCode === 401 && actorError.includes("dana") && actorError.includes("torian") && record().system === input.system && lines().length === after,
    { actorCode, error: actorError });

  const junk = Buffer.from(JSON.stringify({ nope: true }), "utf8").toString("base64");
  const [junkCode, junkBody] = await route("PUT", url, { ...input, system: "bad header" }, { "x-naive-signature": junk, "x-mentura-actor": "torian", "content-type": "application/json" });
  const junkAnswer = junkBody as Answer;
  expect("a header that is not a signed act does not become a person write",
    junkCode !== 200 && junkAnswer.ok !== true && junkAnswer.gate_rule === "identity-mismatch" && record().system === input.system && lines().length === after,
    { junkCode, gate_rule: junkAnswer.gate_rule, error: junkAnswer.error });

  const inBusiness = spawnSync("grep", ["-rl", "PRIVATE KEY", dir], { encoding: "utf8" });
  expect("no private key is anywhere in the business folder", inBusiness.stdout.trim() === "", inBusiness.stdout);
} catch (e) {
  expect("the test ran", false, e instanceof Error ? e.stack ?? e.message : String(e));
} finally {
  rmSync(ws, { recursive: true, force: true });
  rmSync(home, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
