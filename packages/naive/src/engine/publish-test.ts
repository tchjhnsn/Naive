// Publishing (packages/naive/src/engine/publish.ts, packages/naive/src/engine/check-publications.ts): build compiles public MDX into an artifact
// and leak-checks it; the gate writes a publish decision with its door, exposure and reversibility and
// refuses without a person; the decided bytes are deployed to the channel's host and read back, and only an exact
// sha256 match is live (docs/design/models/publish/Publish.tla); a host that fails quietly leaves the channel failed,
// not live; the manifest keeps the live sha256 and earlier versions; rollback deploys the previous version; embargo,
// and a changed record marking the publication stale.

import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { Cause, Effect, Exit, Layer } from "effect";
import { NodeFs } from "../core/effect/fs.ts";
import { hasBlob } from "../core/blobs.ts";
import { Deployer } from "./deploy.ts";
import { build, publish as publishEffect, rollback as rollbackEffect, stale, manifest, mayApprove, Refused, PublishLock, recordLive } from "./publish.ts";
import { checkVenture } from "./check-publications.ts";

const dir = mkdtempSync(join(tmpdir(), "publish-"));
let failed = 0;
const expect = (name: string, ok: unknown, detail = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); if (!ok) failed++; };
// The test is an entry point, so it runs the programs: with the real adapters, or with a host that fails quietly.
let host: Layer.Layer<Deployer, never, "naive/VentureFs"> = Deployer.layer;
// The business here is a bare test folder, so its capabilities are opened by hand; the real lock is tested below.
let lock: Layer.Layer<never> = Layer.succeed(PublishLock, () => null);
const run = async <A,>(eff: Effect.Effect<A, Refused, Deployer | "naive/VentureFs">): Promise<A> => {
  const exit = await Effect.runPromiseExit(eff.pipe(Effect.provide(Layer.provideMerge(Layer.merge(host, lock), NodeFs))));
  if (Exit.isFailure(exit)) throw Cause.squash(exit.cause);
  return exit.value;
};
const publish = (...a: Parameters<typeof publishEffect>) => run(publishEffect(...a));
const rollback = (...a: Parameters<typeof rollbackEffect>) => run(rollbackEffect(...a));
const refused = async (fn: () => unknown, match?: RegExp) => { try { await fn(); return false; } catch (e) { return e instanceof Refused && (!match || match.test(e.message)); } };
const hostDir = mkdtempSync(join(tmpdir(), "publish-host-"));
const w = (rel: string, text: unknown) => { mkdirSync(join(dir, rel, ".."), { recursive: true }); writeFileSync(join(dir, rel), typeof text === "string" ? text : JSON.stringify(text, null, 2)); };
const load = (rel: string) => JSON.parse(readFileSync(join(dir, rel), "utf8"));
const decisions = () => readdirSync(join(dir, "decisions")).map((f) => load(`decisions/${f}`));

w("venture.json", { id: "t", name: "t", parent: null, phase: "discovery", owner: "self", status: "active", layers: {} });
w("foundation/problem.json", { statement: "internal wording of the problem" });
w("governance/publication-policy.json", { venture: "t", channels: [
  { id: "site", name: "Site", kind: "docs-site", rules: [], deploy: { adapter: "folder", path: hostDir, file: "index.md" } },
  { id: "x", name: "X", kind: "social", platform: "x", rules: [], deploy: { adapter: "folder", path: join(hostDir, "x") } },
  { id: "nowhere", name: "Nowhere", kind: "docs-site", rules: [] },
] });
w("governance/delegation.json", { founder: ["Torian"], delegations: [{ class: "public-commitment", door: "two-way", role: "marketing", people: ["Ana"], max_exposure: "medium" }] });
w("marketing/content/home.mdx", "---\nvariant_of: foundation/problem.json#statement\npublish: true\napproved_by: Torian\nchannel: site, x\n---\nFounders lose weeks to decisions they could have made in a day.\n{/* internal: from foundation/problem.json */}\n");

// Build
const b = build(dir, "site");
expect("build compiles the channel's approved MDX into the artifact's output", b.sources.length === 1 && readFileSync(join(dir, b.output), "utf8").includes("Founders lose weeks"));
expect("the output has no MDX comments and passes the leak check", b.leaks.length === 0 && !readFileSync(join(dir, b.output), "utf8").includes("internal:"));
const art = load("artifacts/site.json");
expect("the artifact is built from the MDX and the record it varies, with the output's sha256", art.built_from.some((x: { record: string }) => x.record === "foundation/problem.json") && art.output.sha256 === b.sha256);
w("marketing/content/leak.mdx", "---\npublish: true\napproved_by: Torian\nchannel: x\n---\nSee foundation/icp.json and EE-012.\n");
const bx = build(dir, "x");
expect("build runs check-leaks on the output and reports leaks", bx.leaks.length >= 2);
expect("a leaking build cannot be published", await refused(() => publish(dir, "x", { by: "Torian" }), /internal text/));
rmSync(join(dir, "marketing/content/leak.mdx"));

// The publish lint runs inside the gate, on the MDX the output was built from.
w("marketing/content/secret.mdx", "---\npublish: true\napproved_by: Torian\nchannel: site\n---\nUse key sk-ant-abcdefghijklmnopqrstuvwxyz123456 to start.\n");
build(dir, "site");
expect("a publish the lint finds a secret in is refused", await refused(() => publish(dir, "site", { by: "Torian" }), /publish lint found secrets/));
rmSync(join(dir, "marketing/content/secret.mdx"));
build(dir, "site");

// With no founder list, no one approves as founder.
const bare = mkdtempSync(join(tmpdir(), "publish-bare-"));
expect("with no governance/delegation.json, --by alone does not make a founder", !mayApprove(bare, { by: "Anyone", door: "one-way", exposure: "high" }).ok);
rmSync(bare, { recursive: true, force: true });

// The CLI: naive publish check goes to the publish lint, everything else to the gate.
const naive = (...a: string[]) => spawnSync("node", [new URL("../interfaces/cli/naive.ts", import.meta.url).pathname, ...a], { encoding: "utf8" });
w("pages/secret.mdx", "---\ntitle: Secret\n---\nUse key sk-ant-abcdefghijklmnopqrstuvwxyz123456 to start.\n");
const lc = naive("publish", "check", join(dir, "pages/secret.mdx"), "--venture", dir);
expect("naive publish check runs the publish lint", lc.status === 1 && /ERROR\s+secrets/.test(lc.stderr) && !/no channel/.test(lc.stderr), lc.stderr);
const lr = naive("publish", "check", "--report", "--venture", dir);
expect("naive publish check --report reports the findings log", lr.status === 0 && /finding\(s\) over/.test(lr.stdout), lr.stdout + lr.stderr);
const ls = naive("publish", "status", "--venture", dir);
expect("naive publish status still goes to the gate", ls.status === 0 && !ls.stderr && !/publish lint|usage/.test(ls.stdout), ls.stdout + ls.stderr);
rmSync(join(dir, "pages"), { recursive: true });

// The capability lock: the real one, on a business at the start of Discovery, shuts the site.
lock = Layer.empty;
expect("the website is not published while site-publish is shut, and no decision is filed", await refused(() => publish(dir, "site", { by: "Torian" }), /site-publish/) && !readdirSync(dir).includes("decisions"));
lock = Layer.succeed(PublishLock, () => null);

// The gate
expect("no approver is refused", await refused(() => publish(dir, "site", {}), /person must approve/));
process.env.MENTURA_ACTOR = "agent";
expect("an agent never approves", await refused(() => publish(dir, "site", { by: "Torian" }), /agent never approves/));
delete process.env.MENTURA_ACTOR;
// A harness names the role acting in MENTURA_ACTOR_ID alone, and that is still an agent acting.
process.env.MENTURA_ACTOR_ID = "marketing-and-sales-agent";
expect("an agent named only by MENTURA_ACTOR_ID never approves", await refused(() => publish(dir, "site", { by: "Torian" }), /agent \(marketing-and-sales-agent\) is acting/));
delete process.env.MENTURA_ACTOR_ID;
expect("a refusal still writes the decision, open, with door, exposure and reversibility", decisions().some((d) => d.status === "open" && d.publish.door === "two-way" && d.publish.exposure.level === "low" && d.publish.reversibility.how));
expect("someone not a founder cannot approve as founder", await refused(() => publish(dir, "site", { by: "Ana" }), /not a founder/));
build(dir, "x");
expect("a social channel defaults to a one-way door, which a delegated role cannot approve", await refused(() => publish(dir, "x", { by: "Ana", as: "marketing" }), /founder only/));
expect("a delegated role cannot approve above its exposure", await refused(() => publish(dir, "site", { by: "Ana", as: "marketing", exposure: "high" }), /above what marketing/));
// A host that takes the call and keeps serving what it served before: the model's HostFailsQuietly.
host = Layer.succeed(Deployer, Deployer.of({ deploy: (i) => Effect.succeed({ location: `quiet:${i.channel}`, url: null }), served: () => Effect.succeed(null) }));
expect("a host that fails quietly is never called live: the check reads back nothing", await refused(() => publish(dir, "site", { by: "Torian" }), /host serves nothing/));
expect("the channel is left failed with why, and no live sha", manifest(dir).entries.find((e) => e.channel === "site")?.deployment?.state === "failed" && !manifest(dir).entries.find((e) => e.channel === "site")?.sha256);
host = Deployer.layer;
w("marketing/content/nowhere.mdx", "---\npublish: true\napproved_by: Torian\nchannel: nowhere\n---\nA page with nowhere to go.\n");
build(dir, "nowhere");
expect("a channel with no deploy target cannot be published", await refused(() => publish(dir, "nowhere", { by: "Torian" }), /no deploy target/));
rmSync(join(dir, "marketing/content/nowhere.mdx"));
const p1 = await publish(dir, "site", { by: "Ana", as: "marketing", exposure: "medium", who: ["competitor"], url: "https://example.com" });
expect("publishing deploys the decided bytes to the host folder", readFileSync(join(hostDir, "index.md"), "utf8") === readFileSync(join(dir, b.output), "utf8"));
expect("the channel is live only after the read-back matched", p1.entry.deployment?.state === "live" && p1.entry.deployment.served === b.sha256 && p1.entry.deployment.location === join(hostDir, "index.md"));
expect("the published bytes are in the blob store the provenance line names", hasBlob(dir, b.sha256));
const d1 = load(p1.decision);
expect("a two-way door is approved by the delegated role, and the decision is decided under public-commitment", d1.status === "decided" && d1.provenance.authority === "public-commitment" && d1.publish.approver_role === "marketing");
expect("the manifest records artifact, url, sha256, approver and when", p1.entry.sha256 === b.sha256 && p1.entry.approved_by === "Ana" && p1.entry.url === "https://example.com" && p1.entry.at);
const prov = readFileSync(join(dir, "provenance.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
expect("the publish is logged in provenance with its decision", prov.some((e) => e.activity === "publish" && e.decision === p1.decision && e.sha256 === b.sha256));
expect("check-publications passes", checkVenture(dir).errors.length === 0, JSON.stringify(checkVenture(dir).errors));
const xp = await publish(dir, "x", { by: "Torian" });
expect("the founder approves a one-way door", xp.entry.door === "one-way" && load(xp.decision).publish.door === "one-way");

// Republish on change
w("foundation/problem.json", { statement: "the problem, reworded" });
const s = stale(dir);
expect("a changed source record marks the publications built from it stale", s.length === 2 && manifest(dir).entries.every((e) => e.stale));
expect("check-publications warns on a stale publication", checkVenture(dir).warnings.some((x) => /stale/.test(x)));
expect("a stale artifact is refused until it is rebuilt", await refused(() => publish(dir, "site", { by: "Torian" }), /stale/));
w("marketing/content/home.mdx", "---\nvariant_of: foundation/problem.json#statement\npublish: true\napproved_by: Torian\nchannel: site\n---\nFounders lose weeks to decisions a day would settle.\n");
const b2 = build(dir, "site");
const p2 = await publish(dir, "site", { by: "Torian" });
expect("republishing keeps the previous version", p2.entry.sha256 === b2.sha256 && p2.entry.previous?.[0].sha256 === b.sha256 && !p2.entry.stale);

expect("the host serves the republished bytes", readFileSync(join(hostDir, "index.md"), "utf8").includes("a day would settle"));

// Rollback
process.env.MENTURA_ACTOR_ID = "marketing-and-sales-agent";
expect("an agent named only by MENTURA_ACTOR_ID never rolls back", await refused(() => rollback(dir, "site", { by: "Torian" }), /agent \(marketing-and-sales-agent\) is acting/));
delete process.env.MENTURA_ACTOR_ID;
const r = await rollback(dir, "site", { by: "Torian" });
expect("rollback restores the previous version and keeps the undone one", r.entry.sha256 === b.sha256 && r.entry.previous?.[0].sha256 === b2.sha256 && load(r.decision).publish.action === "rollback");
expect("rollback deploys the previous bytes and reads them back", readFileSync(join(hostDir, "index.md"), "utf8").includes("they could have made") && r.entry.deployment?.state === "live");
expect("check-publications passes after a rollback", checkVenture(dir).errors.length === 0, JSON.stringify(checkVenture(dir).errors));

// Rollback after a failed deploy: the host may serve part of the new bytes, so the version put back is the one last
// verified live, and the earlier versions are left as they were.
w("marketing/content/home.mdx", "---\nvariant_of: foundation/problem.json#statement\npublish: true\napproved_by: Torian\nchannel: site\n---\nA third wording that never reaches the host whole.\n");
build(dir, "site");
host = Layer.succeed(Deployer, Deployer.of({ deploy: (i) => Effect.sync(() => { writeFileSync(join(hostDir, "index.md"), "half a page"); return { location: `partial:${i.channel}`, url: null }; }), served: () => Effect.succeed("f".repeat(64)) }));
expect("a host that took half the bytes leaves the channel failed", await refused(() => publish(dir, "site", { by: "Torian" }), /not the decided/) && manifest(dir).entries.find((e) => e.channel === "site")?.deployment?.state === "failed");
host = Deployer.layer;
const before = manifest(dir).entries.find((e) => e.channel === "site");
const rf = await rollback(dir, "site", { by: "Torian" });
expect("a rollback after a failed deploy puts back the version last verified live", rf.entry.sha256 === b.sha256 && rf.entry.deployment?.state === "live" && readFileSync(join(hostDir, "index.md"), "utf8").includes("they could have made"));
expect("and leaves the earlier versions as they were", JSON.stringify(rf.entry.previous) === JSON.stringify(before?.previous));
expect("the rollback's decision is decided for exactly those bytes, which the deploy guard read", load(rf.decision).status === "decided" && load(rf.decision).publish.sha256 === b.sha256);

// A good read-back whose manifest write fails: the manifest would stay deploying, which no person's act leaves, so
// the entry is put back as it was and moved to failed with why, and the publish is refused.
{
  const m0 = manifest(dir); const e0 = m0.entries.find((x) => x.channel === "site");
  if (e0) {
    const was = structuredClone(e0);
    e0.deployment = { state: "deploying", target: "a".repeat(64), at: "2026-12-09T00:00:00Z" }; w("governance/publications.json", m0);
    const throwing = () => { throw new Error("disk full"); };
    const one = await run(recordLive(dir, "site", m0, e0, was, "a".repeat(64), "a".repeat(64), "Torian", throwing).pipe(Effect.as("wrote"), Effect.catch((x: Refused) => Effect.succeed(x.message))));
    const after = manifest(dir).entries.find((x) => x.channel === "site");
    expect("a failed manifest write after a good read-back is refused and says why", /could not record it live: disk full/.test(one) && /publish again or roll back/.test(one), one);
    expect("and leaves the entry failed, with the version last verified live still named", after?.deployment?.state === "failed" && after?.sha256 === was.sha256 && /disk full/.test(after?.deployment?.why ?? ""));
    const path = join(dir, "governance/publications.json"); const text = readFileSync(path, "utf8");
    rmSync(path); mkdirSync(path);
    const two = await run(recordLive(dir, "site", m0, e0, was, "a".repeat(64), null, "Torian", throwing).pipe(Effect.as("wrote"), Effect.catch((x: Refused) => Effect.succeed(x.message))));
    rmSync(path, { recursive: true }); writeFileSync(path, text);
    expect("when marking it failed cannot write either, the refusal says the manifest may still say deploying", /may still say deploying/.test(two), two);
    w("governance/publications.json", { ...m0, entries: m0.entries.map((x) => x === e0 ? was : x) });
  }
}

// Embargo
const m = manifest(dir); const site = m.entries.find((e) => e.channel === "site"); if (site) site.not_before = "2999-01-01T00:00:00Z"; w("governance/publications.json", m);
build(dir, "site");
expect("an embargoed publish is refused before not_before", await refused(() => publish(dir, "site", { by: "Torian" }), /embargoed/));
expect("after not_before it goes", !(await refused(() => publish(dir, "site", { by: "Torian", now: new Date("3000-01-01") }))));

// The check's failures
const m2 = manifest(dir); const e = m2.entries.find((x) => x.channel === "site");
w("governance/publications.json", { entries: m2.entries.map((x) => x === e ? { ...x, sha256: "0".repeat(64), approved_by: undefined } : x) });
const c = checkVenture(dir).errors.join("\n");
expect("check-publications fails on a sha256 mismatch", /does not match/.test(c));
expect("check-publications fails on no approver", /no approver/.test(c));
w("governance/publications.json", { entries: m2.entries.filter((x) => x !== e) });
expect("check-publications fails when something is live without an entry", /live \(published\) with no entry/.test(checkVenture(dir).errors.join("\n")));

// A venture whose delegation names its founder lets that founder approve a one-way publish.
const named = join(import.meta.dirname, "../records/examples/software/ventures/relay");
expect("a venture's named founder may approve a one-way publish", mayApprove(named, { by: "Ada", door: "one-way", exposure: "high" }).ok, JSON.stringify(mayApprove(named, { by: "Ada", door: "one-way", exposure: "high" })));
expect("someone the delegation does not name may not approve a one-way publish", !mayApprove(named, { by: "Torian", door: "one-way", exposure: "high" }).ok);

// The http adapter against a real server on this machine: PUT the bytes, then GET them back.
let stored: Buffer | null = null;
let auth = "";
const server = createServer((req, res) => {
  if (req.method === "PUT") { const parts: Buffer[] = []; auth = req.headers.authorization ?? ""; req.on("data", (c: Buffer) => parts.push(c)); req.on("end", () => { stored = Buffer.concat(parts); res.end("ok"); }); return; }
  if (stored === null) { res.statusCode = 404; res.end(); return; }
  res.end(stored);
});
await new Promise<void>((ok) => server.listen(0, "127.0.0.1", () => ok()));
const port = (server.address() as { port: number }).port;
const pol = load("governance/publication-policy.json");
pol.channels.push({ id: "web", name: "Web", kind: "docs-site", rules: [], deploy: { adapter: "http", url: `http://127.0.0.1:${port}/home`, token_env: "PUBLISH_TEST_TOKEN" } });
w("governance/publication-policy.json", pol);
w("marketing/content/web.mdx", "---\npublish: true\napproved_by: Torian\nchannel: web\n---\nOne page for the web.\n");
const bw = build(dir, "web");
expect("an http channel whose token variable is empty is refused and left failed", await refused(() => publish(dir, "web", { by: "Torian" }), /PUBLISH_TEST_TOKEN/));
process.env.PUBLISH_TEST_TOKEN = "t0ken";
const pw = await publish(dir, "web", { by: "Torian" });
expect("the http adapter PUTs the bytes with the bearer token and reads them back with a GET", stored !== null && String(stored).includes("One page for the web") && auth === "Bearer t0ken" && pw.entry.deployment?.state === "live" && pw.entry.deployment.served === bw.sha256 && pw.entry.url === `http://127.0.0.1:${port}/home`);
delete process.env.PUBLISH_TEST_TOKEN;
server.close();

rmSync(dir, { recursive: true, force: true });
rmSync(hostDir, { recursive: true, force: true });
console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
