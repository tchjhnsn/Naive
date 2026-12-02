// Tests worker tokens (docs/design/AGENT_STACK_2026-12-01.md, build step 1): the pure lookup and revocation, the store
// keeping only hashes with mode 0600, only a person issuing a token and only to an active worker, the HTTP API acting
// as the worker a token names and writing it, with the token's id, on the provenance line, a header naming anyone else
// refused, a token that no longer answers (revoked, suspended, ended) refused, --require-token refusing a request with
// none, and ending a worker revoking its tokens, over one venture in a temporary workspace.
//
//   node packages/naive/src/interfaces/tests/worker-tokens-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runSync } from "../../core/effect/run.ts";
import { deploy, issueWorkerToken, move } from "../../engine/agents/workers.ts";
import { hashToken, listTokens, lookup, newToken, parseBearer, revokePlan, TOKENS, tokenWorker } from "../../platform/worker-tokens.ts";
import type { TokenStore } from "../../platform/worker-tokens.ts";
import { route } from "../api/server.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };
const ws = mkdtempSync(join(tmpdir(), "worker-tokens-test-"));
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
for (const k of ["MENTURA_READS_AS_OF", "MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_MODEL"]) { delete process.env[k]; delete env[k]; }
process.env.MENTURA_WORKSPACE = ws;
const PERSON = "Ana";

try {
  // The pure rules.
  const t = newToken();
  expect("a token is the prefix and 43 base64url characters", /^nwt_[A-Za-z0-9_-]{43}$/.test(t) && newToken() !== t);
  expect("parseBearer reads Bearer in any case and nothing else",
    parseBearer(`Bearer ${t}`) === t && parseBearer(`bearer  ${t} `) === t && parseBearer(["Bearer x"]) === "x" && parseBearer("Basic abc") === null && parseBearer(undefined) === null);
  const entry = { id: hashToken(t).slice(0, 12), hash: hashToken(t), worker: "w", issued_at: "2026-12-01T00:00:00.000Z", issued_by: PERSON, expires: "2026-12-02T00:00:00.000Z" };
  const store: TokenStore = { tokens: [entry] };
  expect("a token in the store answers for its worker", JSON.stringify(lookup(store, t, "2026-12-01T12:00:00.000Z")) === JSON.stringify({ ok: true, worker: "w", id: entry.id }));
  expect("a string that is not a worker token, and a token not issued here, answer for nobody",
    !lookup(store, "nwt_short", "2026-12-01T12:00:00.000Z").ok && /not issued in this venture/.test((lookup(store, newToken(), "2026-12-01T12:00:00.000Z") as { error: string }).error));
  expect("a token past its expiry answers for nobody", /expired/.test((lookup(store, t, "2026-12-02T00:00:00.000Z") as { error: string }).error ?? ""));
  const { store: revokedStore, revoked } = revokePlan(store, { worker: "w" }, PERSON, "2026-12-01T13:00:00.000Z");
  expect("revoking marks the entry and a revoked token answers for nobody",
    revoked.length === 1 && /revoked/.test((lookup(revokedStore, t, "2026-12-01T14:00:00.000Z") as { error: string }).error ?? ""));
  expect("revoking again revokes nothing", revokePlan(revokedStore, { id: entry.id }, PERSON, "2026-12-01T15:00:00.000Z").revoked.length === 0);

  // In a venture.
  const made = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/init-venture.ts"), join(ws, "ventures/lab"), "lab", "--type", "software-startup"], { encoding: "utf8", env });
  if (made.status !== 0) throw new Error(made.stderr || made.stdout);
  const dir = join(ws, "ventures/lab");
  mkdirSync(join(dir, "people"), { recursive: true });
  writeFileSync(join(dir, "people/people.json"), JSON.stringify({ venture: "lab", mode: "solo", people: [{ id: "ana", name: PERSON, role: "founder" }] }, null, 2));

  const proposed = runSync(deploy(dir, { role: "strategy-agent", by: "strategy-agent", sponsor: PERSON, task: "Record what each competitor charges.", writes: ["purpose/competitor/*"] }));
  let early: unknown = null;
  try { issueWorkerToken(dir, proposed.id, PERSON); } catch (e) { early = e; }
  expect("no token for a worker a person has not activated", early instanceof Error && /no token for .* is proposed/.test(early.message), String(early));
  const live = runSync(move(dir, proposed.id, { event: "activate", by: PERSON }));
  let byAgent: unknown = null;
  try { issueWorkerToken(dir, live.id, "strategy-agent"); } catch (e) { byAgent = e; }
  expect("an agent may not issue a token", byAgent instanceof Error && /only a person/.test(byAgent.message), String(byAgent));

  const issued = issueWorkerToken(dir, live.id, PERSON);
  const file = join(dir, TOKENS);
  const kept = readFileSync(file, "utf8");
  expect("the store keeps the hash and never the token, with mode 0600",
    !kept.includes(issued.token) && kept.includes(hashToken(issued.token)) && (statSync(file).mode & 0o777) === 0o600, { mode: (statSync(file).mode & 0o777).toString(8) });
  expect("the token expires with its worker", issued.expires === (live.expires ?? null));
  expect("listTokens shows no hash", listTokens(dir).every((x) => !("hash" in x)) && listTokens(dir).length === 1);
  expect("tokenWorker answers for the active worker", tokenWorker(dir, issued.token).ok);

  const bearer = { authorization: `Bearer ${issued.token}` };
  const write = (headers: Record<string, string>, id = "acme", opts = {}) =>
    route("PUT", `/ventures/lab/purpose/competitor/${id}`, { id, name: "Acme", sources: [] }, headers, opts);
  const [code, out] = await write(bearer);
  const lines = readFileSync(join(dir, "provenance.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as { route?: string; agent?: { id?: string; token?: string; via?: string } });
  const line = lines.reverse().find((l) => l.route === "purpose/competitor/acme");
  expect("a write with the token acts as its worker, and the provenance line names the worker and the token",
    code === 200 && line?.agent?.id === live.id && line.agent.token === issued.id && line.agent.via === "api", { code, out, line });
  const [mis, misOut] = await write({ ...bearer, "x-mentura-actor": "finance-agent" }, "beta");
  expect("a header naming anyone but the token's worker is a 401", mis === 401 && /acts as .*, not finance-agent/.test((misOut as { error: string }).error), misOut);
  const [same] = await write({ ...bearer, "x-mentura-actor": live.id }, "gamma");
  expect("a header naming the token's own worker is fine", same === 200);
  const [bad, badOut] = await write({ authorization: "Bearer nwt_nope" }, "delta");
  expect("a bearer that is no worker token is a 401", bad === 401 && /not a worker token/.test((badOut as { error: string }).error), badOut);
  const [none] = await write({}, "epsilon", { requireToken: true });
  expect("with --require-token a request with no token is a 401", none === 401);
  const [open] = await route("GET", "/routes", undefined, {}, { requireToken: true });
  expect("the route table needs no token", open === 200);

  runSync(move(dir, live.id, { event: "suspend", by: PERSON }));
  const [held, heldOut] = await write(bearer, "zeta");
  expect("a suspended worker's token is a 401", held === 401 && /is suspended/.test((heldOut as { error: string }).error), heldOut);
  runSync(move(dir, live.id, { event: "resume", by: PERSON }));
  expect("it answers again once a person resumes the worker", tokenWorker(dir, issued.token).ok);

  const second = issueWorkerToken(dir, live.id, PERSON);
  const cli = (args: string[]) => spawnSync(process.execPath, [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "workers", ...args, "--venture", dir], { encoding: "utf8", env });
  const rev = cli(["revoke", second.id, "--by", PERSON]);
  expect("naive workers revoke revokes one token by its id", rev.status === 0 && !tokenWorker(dir, second.token).ok && tokenWorker(dir, issued.token).ok, rev.stdout + rev.stderr);
  const viaCli = cli(["token", live.id, "--by", PERSON, "--json"]);
  const third = JSON.parse(viaCli.stdout || "{}") as { token?: string };
  expect("naive workers token prints the token once", viaCli.status === 0 && typeof third.token === "string" && tokenWorker(dir, third.token).ok, viaCli.stdout + viaCli.stderr);
  const lst = cli(["tokens", live.id]);
  expect("naive workers tokens lists them without the token", lst.status === 0 && lst.stdout.trim().split("\n").length === 3 && !lst.stdout.includes(issued.token), lst.stdout);

  runSync(move(dir, live.id, { event: "end", by: PERSON }));
  expect("ending the worker revokes every token it held", listTokens(dir).every((x) => x.revoked_at) && !tokenWorker(dir, issued.token).ok && !tokenWorker(dir, third.token ?? "").ok);
  const [ended] = await write(bearer, "eta");
  expect("an ended worker's token is a 401", ended === 401);
}
catch (e) { expect("the test ran", false, e instanceof Error ? e.stack ?? e.message : String(e)); }
finally { rmSync(ws, { recursive: true, force: true }); }
if (failed) { console.error(`${failed} failed`); process.exit(1); }
