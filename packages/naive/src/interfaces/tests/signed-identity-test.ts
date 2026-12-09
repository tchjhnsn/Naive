#!/usr/bin/env node
// Signed identity end to end (docs/design/SIGNED_IDENTITY_2026-12-08.md) on a venture made with init-venture: before
// any person key, person acts are unsigned; the root bootstraps the first person key signing with it, and nobody else
// may; from then on a person act with no signature is refused and one signed on this laptop passes and keeps its
// signature on the provenance line; a second person's key is activated by a person signing with an active key; an
// agent cannot activate or revoke a key; a forged holder, a replay and a stale act are refused; the last person key is
// never revoked; and check-signatures passes on what the door wrote and fails on a forged line.
//
//   node packages/naive/src/interfaces/tests/signed-identity-test.ts

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { call } from "../../router/router.ts";
import { draft } from "../../engine/generators/connection.ts";
import { actOf, signAct, type SignedAct } from "../../core/signing.ts";
import type { Connection, SigningKey } from "../../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const src = new URL("../../", import.meta.url).pathname;
const ws = mkdtempSync(join(tmpdir(), "signed-identity-"));
const dir = join(ws, "v");
const home = mkdtempSync(join(tmpdir(), "signed-identity-keys-"));
process.env.NAIVE_CONFIG_HOME = home;
for (const k of ["MENTURA_ACTOR", "MENTURA_ACTOR_ID", "MENTURA_MODEL", "MENTURA_PERSON", "NAIVE_RUNTIME"]) Reflect.deleteProperty(process.env, k);

const keys = (...args: string[]) => spawnSync(process.execPath, [join(src, "router/orchestration/keys.ts"), dir, ...args], { encoding: "utf8", env: process.env });
const keyIdIn = (out: string): string => /proposed (key-[0-9a-f]{16})/.exec(out)?.[1] ?? "";
const keyRecord = (id: string): SigningKey => JSON.parse(readFileSync(join(dir, "governance/keys", `${id}.json`), "utf8")) as SigningKey;
const held = (id: string): { private_key: string; public_key: string } => JSON.parse(readFileSync(join(home, "keys", `${id}.json`), "utf8")) as { private_key: string; public_key: string };
const lines = (): Record<string, unknown>[] => readFileSync(join(dir, "provenance.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);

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
type Result = { ok: boolean; error?: string; gate_rule?: string };
const ROUTE = "it/connections/mailer";
const asPerson = (person: string, input: unknown, signature?: unknown): Promise<Result> =>
  call({ venture: "v", workspace: ws, route: ROUTE, action: "write", actor: "person", input, provenance: { agent: { id: person } }, ...(signature ? { signature } : {}) }) as Promise<Result>;
const signedBy = (keyId: string, person: string, input: unknown, at = new Date().toISOString()): SignedAct => {
  const k = held(keyId);
  return signAct(actOf({ business: "v", route: ROUTE, action: "write", input, holder: { kind: "person", id: person }, at }), k.private_key, k.public_key);
};

try {
  const init = spawnSync(process.execPath, [join(src, "engine/init-venture.ts"), dir, "v"], { encoding: "utf8", env: process.env });
  expect("init-venture makes the venture", init.status === 0, init.stderr);
  writeFileSync(join(dir, "people/people.json"), JSON.stringify({ venture: "v", mode: "team", people: [
    { id: "torian", name: "Torian", role: "founder" }, { id: "dana", name: "Dana", role: "co-founder" }] }, null, 2));

  const before = await asPerson("torian", conn);
  expect("before any person key is active, a person's act is unsigned and passes", before.ok === true, before);

  const nt = keys("new", "--by", "torian", "--label", "laptop");
  const tk = keyIdIn(nt.stdout);
  expect("naive keys new proposes torian's key", nt.status === 0 && tk !== "" && keyRecord(tk).status === "proposed", nt.stdout + nt.stderr);
  const mode = statSync(join(home, "keys", `${tk}.json`)).mode & 0o777;
  expect("the private key is filed outside the business folder with mode 0600", mode === 0o600, mode.toString(8));
  const inBusiness = spawnSync("grep", ["-rl", "PRIVATE KEY", dir], { encoding: "utf8" });
  expect("no private key is anywhere in the business folder", inBusiness.stdout.trim() === "", inBusiness.stdout);

  const nd = keys("new", "--by", "dana");
  const dk = keyIdIn(nd.stdout);
  expect("naive keys new proposes dana's key", nd.status === 0 && dk !== "", nd.stdout + nd.stderr);
  const danaBoot = keys("bootstrap", dk, "--by", "dana");
  expect("dana, who does not hold the root role, cannot bootstrap the first person key", danaBoot.status !== 0 && /only the delegation root activates the first one/.test(danaBoot.stderr) && keyRecord(dk).status === "proposed", danaBoot.stdout + danaBoot.stderr);

  const boot = keys("bootstrap", tk, "--by", "torian");
  expect("the root bootstraps their own key, signing with it", boot.status === 0 && keyRecord(tk).status === "active" && keyRecord(tk).activated?.by === "bootstrap", boot.stdout + boot.stderr);

  const danaUnsigned = await asPerson("dana", { ...conn, system: "dana's edit" });
  expect("from then on a person act with no signature is refused, naming naive keys", danaUnsigned.ok === false && danaUnsigned.gate_rule === "identity-unsigned" && /naive keys/.test(danaUnsigned.error ?? ""), danaUnsigned);

  const torianWrite = await asPerson("torian", { ...conn, system: "torian's edit" });
  const last = lines().at(-1) as { signature?: SignedAct; agent?: { id?: string } };
  expect("torian's act is signed on this laptop and passes", torianWrite.ok === true, torianWrite);
  expect("the provenance line keeps the signed act, for torian, with torian's key", last.signature?.key === tk && last.signature.act.holder.id === "torian" && last.agent?.id === "torian", last);

  const forged = await asPerson("dana", { ...conn, system: "forged" }, signedBy(tk, "torian", { ...conn, system: "forged" }));
  expect("a call for dana carrying torian's signed act is refused", forged.ok === false && forged.gate_rule === "identity-mismatch", forged);

  const input = { ...conn, system: "signed once" };
  const once = signedBy(tk, "torian", input);
  const first = await asPerson("torian", input, once);
  const replay = await asPerson("torian", input, once);
  expect("a signed act passes once", first.ok === true, first);
  expect("the same signed act sent again is a replay and is refused", replay.ok === false && replay.gate_rule === "identity-replay", replay);

  const stale = await asPerson("torian", { ...conn, system: "stale" }, signedBy(tk, "torian", { ...conn, system: "stale" }, new Date(Date.now() - 10 * 60 * 1000).toISOString()));
  expect("an act signed ten minutes ago is refused as stale", stale.ok === false && stale.gate_rule === "identity-stale", stale);

  const agentActivates = await call({ venture: "v", workspace: ws, route: `governance/keys/${dk}`, action: "write", actor_id: "it-agent",
    input: { ...keyRecord(dk), status: "active", activated: { by: tk, person: "it-agent", at: new Date().toISOString() } } }) as Result;
  expect("an agent activating a key is refused, not held (its reach stops it before the kind, which refuses it too: signing-key-test)", agentActivates.ok === false && keyRecord(dk).status === "proposed" && !/draft/.test(JSON.stringify(agentActivates)), agentActivates);

  const act = keys("activate", dk, "--by", "torian");
  expect("torian activates dana's key, signing with an active key torian holds", act.status === 0 && keyRecord(dk).status === "active" && keyRecord(dk).activated?.by === tk, act.stdout + act.stderr);
  const danaSigned = await asPerson("dana", { ...conn, system: "dana signed" });
  expect("dana's act now signs with dana's key and passes", danaSigned.ok === true && (lines().at(-1) as { signature?: SignedAct }).signature?.key === dk, danaSigned);

  const noWhy = keys("revoke", dk, "--by", "dana");
  expect("a revocation without a reason is refused", noWhy.status !== 0 && /--why/.test(noWhy.stderr), noWhy.stderr);
  const rd = keys("revoke", dk, "--by", "dana", "--why", "laptop lost");
  expect("dana revokes dana's own key", rd.status === 0 && keyRecord(dk).status === "revoked" && keyRecord(dk).revoked?.why === "laptop lost", rd.stdout + rd.stderr);
  const reopen = await call({ venture: "v", workspace: ws, route: `governance/keys/${dk}`, action: "write", actor: "person", provenance: { agent: { id: "torian" } },
    input: { ...keyRecord(dk), status: "active" } }) as Result;
  expect("a revoked key stays revoked, for a person too", reopen.ok === false && keyRecord(dk).status === "revoked", reopen);
  const lastKey = keys("revoke", tk, "--by", "torian", "--why", "testing");
  expect("the last active person key is never revoked", lastKey.status !== 0 && /last active person key/.test(lastKey.stderr) && keyRecord(tk).status === "active", lastKey.stdout + lastKey.stderr);

  const soon = new Date(Date.now() + 2 * 60_000).toISOString();
  const badExpiry = keys("new", "--by", "torian", "--expires", "2020-01-01T00:00:00Z");
  expect("a key's expiry must be after now", badExpiry.status !== 0 && /after now/.test(badExpiry.stderr), badExpiry.stderr);
  const made = keys("new", "--by", "torian", "--label", "short lived", "--expires", soon);
  const ek = /proposed (key-[0-9a-f]{16})/.exec(made.stdout)?.[1] ?? "";
  expect("naive keys new --expires writes the key's expiry", made.status === 0 && keyRecord(ek).expires === new Date(soon).toISOString(), made.stdout + made.stderr);
  const actE = keys("activate", ek, "--by", "torian");
  expect("torian activates the short-lived key", actE.status === 0 && keyRecord(ek).status === "active", actE.stdout + actE.stderr);
  const early = keys("expire");
  expect("the sweep expires nothing before its time", early.status === 0 && /no key has passed/.test(early.stdout) && keyRecord(ek).status === "active", early.stdout + early.stderr);
  const later = new Date(Date.now() + 10 * 60_000).toISOString();
  const swept = spawnSync(process.execPath, [join(src, "router/orchestration/keys.ts"), dir, "expire"], { encoding: "utf8", env: { ...process.env, NAIVE_NOW: later } });
  expect("past its expiry the sweep expires it, as the clock's event, and torian's key without one stays active", swept.status === 0 && keyRecord(ek).status === "expired" && keyRecord(ek).expired?.at === later && keyRecord(tk).status === "active", swept.stdout + swept.stderr);
  const revive = await call({ venture: "v", workspace: ws, route: `governance/keys/${ek}`, action: "write", actor: "person", provenance: { agent: { id: "torian" } },
    input: { ...keyRecord(ek), status: "active" } }) as Result;
  expect("an expired key stays expired, for a person too", revive.ok === false && keyRecord(ek).status === "expired", revive);

  const list = keys("list");
  expect("naive keys list names each key, its status and whether this laptop holds it", list.status === 0 && list.stdout.includes(`${tk}  active`) && list.stdout.includes("held here"), list.stdout);

  const check = spawnSync(process.execPath, [join(src, "platform", "check-signatures.ts"), dir], { encoding: "utf8" });
  expect("check-signatures passes on what the door wrote", check.status === 0 && /^pass/m.test(check.stdout), check.stdout + check.stderr);

  const log = join(dir, "provenance.jsonl");
  const text = readFileSync(log, "utf8").split("\n").filter(Boolean);
  const i = text.findIndex((l) => l.includes(`"key":"${tk}"`) && l.includes(ROUTE));
  const line = JSON.parse(text[i]!) as { signature: SignedAct };
  line.signature = { ...line.signature, act: { ...line.signature.act, holder: { kind: "person", id: "dana" } } };
  text[i] = JSON.stringify(line);
  writeFileSync(log, `${text.join("\n")}\n`);
  const forgedCheck = spawnSync(process.execPath, [join(src, "platform", "check-signatures.ts"), dir], { encoding: "utf8" });
  expect("check-signatures fails on a line whose signed act was edited", forgedCheck.status === 1 && /not torian's|held by person torian|signature is not/.test(forgedCheck.stderr), forgedCheck.stdout + forgedCheck.stderr);
  expect("the key store holds the three private keys and nothing else", readdirSync(join(home, "keys")).sort().join(",") === [dk, tk, ek].sort().map((k) => `${k}.json`).join(","), readdirSync(join(home, "keys")));
} finally {
  rmSync(ws, { recursive: true, force: true });
  rmSync(home, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
