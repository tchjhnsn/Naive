#!/usr/bin/env node
// Publishing (EE-025): artifacts are what get published, records never are. A channel's public MDX
// variants compile into an artifact; the gate writes a publish decision (class public-commitment) and
// refuses unless a person approved; the manifest (governance/publications.json) keeps what is live,
// its sha256 and the versions before it.
//
//   naive publish build <channel> [--artifact <id>]
//       Compiles the channel's public MDX variants (marketing/content/**/*.mdx with publish: true,
//       approved_by, and channel: <channel>) into .release/publish/<channel>/<artifact>.md, runs the
//       leak check on that output, and writes artifacts/<artifact>.json built from the MDX files and
//       the records they are variants of.
//   naive publish <channel> --by <person> [--as <role>] [--door one-way|two-way]
//       [--exposure low|medium|high] [--who competitor,investor,...] [--reversibility "<how>"] [--url <url>]
//       Writes decisions/publications.<channel>-<stamp>.decision.json and, when the approver may approve
//       this door, updates the manifest and logs a publish in provenance. One-way doors: the founder only.
//       Two-way doors: the founder, or a role governance/delegation.json delegates (low or medium exposure).
//       An agent never approves (MENTURA_ACTOR=agent is refused). Refused before an entry's not_before.
//   naive publish rollback <channel> --by <person> [--as <role>]
//       Restores the previous version in the manifest, under the same gate (a two-way door).
//   naive publish status [<channel>]    each entry: live sha, approver, and fresh or stale
//
// governance/delegation.json (required to publish: with no founder list, no one may approve as founder): { "founder": ["Torian"], "delegations": [{ "class": "public-commitment",
//   "door": "two-way", "role": "marketing", "people": ["Ana"], "max_exposure": "medium" }] }

import { createHash } from "node:crypto";
import { Cause, Context, Effect, Exit, Layer } from "effect";
import { Refused } from "../core/effect/errors.ts";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ventureFile } from "../core/venture-paths.ts";
import { artifacts } from "./check-artifacts.ts";
import { leaks } from "./check-leaks.ts";
import { check, frontmatter } from "./publish-lint.ts";
import { actingAgent, record } from "../core/provenance.ts";
import { writeRecord, programWriter, writerFromEnv } from "../store/record-write.ts";
import type { PublicationPolicy, Publications } from "../records/types/records.d.ts";
import { now as clockNow } from "../platform/clock.ts";
import { writeBlobEffect } from "../core/blobs.ts";
import { NodeFs, VentureFs } from "../core/effect/fs.ts";
import { capabilityState } from "./capabilities.ts";
import { Deployer, servesTarget, sha256, targetOf, type DeployTarget } from "./deploy.ts";
import { statusOf, transition, type Firer, type PublicationEvent, type PublicationStatus, type Around as PublicationAround } from "./kinds/publication.ts";

/** A publishing channel as the gate reads it; kind is read loosely, since older policies name kinds the schema no longer lists. */
export type Channel = Pick<PublicationPolicy["channels"][number], "id" | "name" | "deploy"> & { kind?: string };
export type Entry = Publications["entries"][number];
/** What governance/delegation.json says about publishing: the founders, and the roles two-way publications are delegated to. */
type PublishDelegation = { founder?: string[], delegations?: { class?: string, door?: string, role: string, people?: string[], max_exposure?: string }[] };
type Reversibility = { how: string, takes?: string };

const load = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const shaFile = (f: string) => createHash("sha256").update(readFileSync(f)).digest("hex");
const CONTENT = ["marketing/content", "operations/marketing/content"];
const ONE_WAY_KINDS = new Set(["social", "newsletter", "email", "app-store", "press", "launch"]);
const EXPOSURE = ["low", "medium", "high"];

/** Publishing refused, and why. A tagged error: a plain check throws it, a program fails with it. */
export { Refused };
function refuse(m: string): never { throw new Refused({ rule: "publish", message: m }); }

export const policy = (dir: string): { channels?: Channel[] } | null => { const f = ventureFile(dir, "governance/publication-policy.json"); return existsSync(f) ? load(f) : null; };
export const manifestPath = (dir: string) => ventureFile(dir, "governance/publications.json");
export const manifest = (dir: string): Publications => existsSync(manifestPath(dir)) ? load(manifestPath(dir)) : { entries: [] };
const channelOf = (dir: string, id: string) => policy(dir)?.channels?.find((c) => c.id === id) ?? refuse(`no channel ${id} in governance/publication-policy.json`);

/** The approved public MDX variants for a channel, in path order: { file, meta, body }. */
export function sources(dir: string, channel: string) {
  const out: ({ file: string } & ReturnType<typeof frontmatter>)[] = [];
  for (const d of CONTENT) {
    const root = ventureFile(dir, d);
    if (!existsSync(root)) continue;
    for (const name of readdirSync(root, { recursive: true }).map(String).filter((n) => n.endsWith(".mdx")).sort()) {
      const fm = frontmatter(readFileSync(join(root, name), "utf8"));
      const approved = fm.meta.approved_by;
      if (fm.meta.publish !== true || typeof approved === "boolean" || !approved?.length) continue;
      const channels = fm.meta.channel ?? [];
      if (!(Array.isArray(channels) ? channels : typeof channels === "string" ? channels.split(",").map((s) => s.trim()) : []).includes(channel)) continue;
      out.push({ file: `${d}/${name}`, ...fm });
    }
  }
  return out;
}

/** naive publish build: compile the channel's MDX into one artifact output and leak-check it. */
export function build(dir: string, channel: string, { artifact }: { artifact?: string } = {}) {
  const ch = channelOf(dir, channel);
  const id = artifact ?? manifest(dir).entries.find((e) => e.channel === channel)?.artifact ?? channel;
  const srcs = sources(dir, channel);
  if (!srcs.length) refuse(`no approved public MDX for channel ${channel}: a variant needs publish: true, approved_by and channel: ${channel}`);
  const text = srcs.map((s) => s.body.replace(/\{\/\*[\s\S]*?\*\/\}/g, "").trim()).join("\n\n") + "\n";
  const rel = `.release/publish/${channel}/${id}.md`;
  const out = ventureFile(dir, rel);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, text);
  const found = leaks([out], { venture: dir });
  const sha = shaFile(out);
  // Built from the MDX variants and the records they vary, so a changed record marks this artifact stale.
  const from = new Map();
  for (const s of srcs) {
    from.set(s.file, shaFile(ventureFile(dir, s.file)));
    const variant = s.meta.variant_of;
    const rec = typeof variant === "string" ? variant.split("#")[0] : undefined;
    if (rec && existsSync(ventureFile(dir, rec))) from.set(rec, shaFile(ventureFile(dir, rec)));
  }
  const aFile = ventureFile(dir, `artifacts/${id}.json`);
  const had = existsSync(aFile);
  const prior = had ? load(aFile) : {};
  const a = { ...prior, id, kind: prior.kind ?? (ch.kind === "docs-site" || ch.kind === "site" ? "site" : "page"), title: prior.title ?? ch.name ?? id,
    built_at: clockNow().toISOString(), built_from: [...from].map(([r, s]) => ({ record: r, sha256: s })), output: { path: rel, sha256: sha, channel } };
  writeRecord(dir, `artifacts/${id}.json`, a, { agent: programWriter("naive-publish"), activity: had ? "write" : "create", note: `naive publish build ${channel}: the artifact record of ${rel}` });
  return { artifact: id, output: rel, sha256: sha, sources: srcs.map((s) => s.file), leaks: found };
}

function delegation(dir: string): PublishDelegation | null { const f = ventureFile(dir, "governance/delegation.json"); return existsSync(f) ? load(f) : null; }

/** Whether this person, acting as this role, may approve this door at this exposure. */
export function mayApprove(dir: string, { by, as = "founder", door, exposure }: { by?: string, as?: string, door: string, exposure: string }): { ok: boolean, why?: string, role?: string } {
  if (!by) return { ok: false, why: "a person must approve: pass --by <name>" };
  const agent = actingAgent(by);
  if (agent) return { ok: false, why: `an agent (${agent}) is acting, and an agent never approves a publication` };
  const d = delegation(dir);
  const founders = d?.founder ?? [];
  if (as === "founder") {
    if (!founders.length) return { ok: false, why: "no founder named in governance/delegation.json, so no one may approve as founder" };
    if (!founders.includes(by)) return { ok: false, why: `${by} is not a founder in governance/delegation.json` };
    return { ok: true, role: "founder" };
  }
  if (door === "one-way") return { ok: false, why: "a one-way door is decided by the founder only" };
  const g = (d?.delegations ?? []).find((x) => x.role === as && (x.class ?? "public-commitment") === "public-commitment" && (x.door ?? "two-way") === "two-way");
  if (!g) return { ok: false, why: `no delegation of two-way publications to ${as} in governance/delegation.json; the founder decides` };
  if (g.people && !g.people.includes(by)) return { ok: false, why: `${by} does not hold the ${as} role in governance/delegation.json` };
  if (EXPOSURE.indexOf(exposure) > EXPOSURE.indexOf(g.max_exposure ?? "low")) return { ok: false, why: `exposure ${exposure} is above what ${as} may approve (${g.max_exposure ?? "low"}); the founder decides` };
  return { ok: true, role: as };
}

const stamp = (t: string) => t.replace(/[-:.]/g, "").toLowerCase();

function decide(dir: string, { channel, artifact, sha256, url, action, door, exposure, who, reversibility, as, by, ok, why, not_before }: { channel: string, artifact: string, sha256: string, url?: string, action: string, door: string, exposure: string, who?: string[],
  reversibility: Reversibility, as: string, by?: string, ok: boolean, why?: string, not_before?: string }) {
  const at = clockNow().toISOString();
  const v = load(ventureFile(dir, "venture.json"));
  const file = `decisions/publications.${channel}-${stamp(at)}.decision.json`;
  const rec = {
    id: `publish-${channel}-${stamp(at)}`,
    question: `${action === "rollback" ? "Roll back" : "Publish"} ${artifact} (${sha256.slice(0, 12)}) on ${channel}?`,
    decides: { record: "publications", path: "governance/publications.json" },
    boundary: "fail-closed",
    status: ok ? "decided" : "open",
    options: ["publish", "hold"],
    answer: ok ? "publish" : null,
    decided_by: ok ? by : null,
    decided_at: ok ? at : null,
    note: ok ? undefined : `refused: ${why}`,
    provenance: { drafted_by: { kind: "framework" }, ...(ok ? { approved_by: by, approved_at: at, phase: v.phase, wording: "approved", authority: "public-commitment", via: "naive publish" } : {}) },
    publish: { channel, artifact, sha256, url, action, door, exposure: { level: exposure, ...(who?.length ? { who } : {}) }, reversibility, approver_role: as, not_before },
  };
  writeRecord(dir, file, JSON.parse(JSON.stringify(rec)), { agent: writerFromEnv("cli", by), activity: "create",
    note: ok ? `${action} decision on ${channel} for ${artifact}, approved by ${by}` : `${action} decision on ${channel} for ${artifact}, refused: ${why}` });
  return file;
}

function defaults(ch: Channel, door: string | undefined, reversibility: string | undefined): { door: string, reversibility: Reversibility } {
  const d = door ?? (ONE_WAY_KINDS.has(ch.kind ?? "") ? "one-way" : "two-way");
  return { door: d, reversibility: reversibility ? { how: reversibility } : d === "one-way"
    ? { how: "a correction or retraction; copies, caches and indexes may keep the old version", takes: "cannot be fully undone" }
    : { how: "naive publish rollback restores the previous version", takes: "minutes" } };
}

/** A refusal as one of publishing's own failures: a tagged error, thrown by the plain checks and failed by the program. */
const attempt = <A,>(fn: () => A): Effect.Effect<A, Refused> =>
  Effect.try({ try: fn, catch: (e) => { if (e instanceof Refused) return e; throw e; } });

/** The capability a channel's kind needs before anything goes out on it, or null for a kind no capability covers. */
export const capabilityFor = (kind: string | undefined): string | null =>
  (["website", "docs-site", "blog", "site"].includes(kind ?? "") ? "site-publish" : ["social", "newsletter", "email", "press"].includes(kind ?? "") ? "outreach" : null);

/** Why the capability is shut in this business, or null when it is open. Fails closed. */
export type PublishLockShape = (dir: string, capability: string) => string | null;
const capabilityLock: PublishLockShape = (dir, capability) => {
  try {
    const st = capabilityState(dir, capability);
    if (!st) return `the registry has no capability ${capability}`;
    return st.open ? null : `${capability} (${st.what}) is not open yet: ${st.why}${st.needs.length ? `. It needs ${st.needs.map((n) => `${n.kind} ${n.ref}`).join(", ")}` : ""}. See naive capabilities`;
  } catch (e) {
    return `where the business stands cannot be worked out, so ${capability} is shut: ${e instanceof Error ? e.message : String(e)}`;
  }
};
/**
 * The capability lock publishing asks (P6 of the phases build plan): the website goes out only once site-publish is
 * open, a post or a newsletter only once outreach is. A reference whose default is the registry's own lock, so the
 * CLI needs no layer; a test provides an open one. A rollback is not held by it, because putting the earlier
 * version back is how a person takes a bad page down.
 */
export const PublishLock: Context.Reference<PublishLockShape> = Context.Reference<PublishLockShape>("naive/PublishLock", { defaultValue: () => capabilityLock });

/** What publishing reads before the gate: the channel, its deploy target, the entry, and the built bytes. Plain, and refuses. */
function preflight(dir: string, channel: string, now: Date) {
  const ch = channelOf(dir, channel);
  const target = targetOf(ch) ?? refuse(`channel ${channel} names no deploy target in governance/publication-policy.json (deploy: { adapter: folder, path } or { adapter: http, url }), so publishing it would put nothing anywhere`);
  const m = manifest(dir);
  const entry = m.entries.find((e) => e.channel === channel);
  const id = entry?.artifact ?? channel;
  const aFile = ventureFile(dir, `artifacts/${id}.json`);
  if (!existsSync(aFile)) refuse(`nothing built for ${channel}: run naive publish build ${channel} first`);
  const a = load(aFile);
  const out = a.output && ventureFile(dir, a.output.path);
  if (!out || !existsSync(out)) refuse(`artifact ${id} has no built output: run naive publish build ${channel}`);
  const bytes = readFileSync(out);
  const sha = sha256(bytes);
  if (sha !== a.output.sha256) refuse(`the output of ${id} changed after it was built: rebuild it`);
  const state = artifacts(dir).find((x: { id: string }) => x.id === id)?.state;
  if (state !== "fresh") refuse(`artifact ${id} is ${state}: a record it was built from changed; rebuild and re-lint it`);
  const found = leaks([out], { venture: dir });
  if (found.length) refuse(`the output carries internal text (${found.map((l: { pattern: string }) => l.pattern).join(", ")})`);
  if (entry?.not_before && now < new Date(entry.not_before)) refuse(`embargoed until ${entry.not_before}`);
  const mdx: string[] = a.built_from.map((b: { record: string }) => b.record).filter((r: string) => r.endsWith(".mdx"));
  return { ch, target, m, entry, id, a, out, bytes, sha, mdx };
}

/** The state a manifest entry's publication is in on the publication kind. An entry from before it, with a live sha, is live. */
const stateOf = (e: Entry | undefined): PublicationStatus => statusOf(e?.deployment?.state) ?? (e?.sha256 ? "live" : "unpublished");

/** Who fires a person's act on the kind: an agent when one is acting (actingAgent reads MENTURA_ACTOR, MENTURA_MODEL
 *  and MENTURA_ACTOR_ID), so the table refuses it, else the person named. */
const firerOf = (by: string): Firer => (actingAgent(by) ? "agent" : "person");

/** Whether the decision record publishing wrote is decided, answered publish and names exactly these bytes. The
 *  deploy guard's input (LiveWasDecided), read from the record rather than assumed. */
const decidedFor = Effect.fnUntraced(function* (dir: string, decision: string, sha: string) {
  const text = yield* (yield* VentureFs).readText(ventureFile(dir, decision)).pipe(Effect.orElseSucceed(() => "null"));
  let d: { status?: unknown, answer?: unknown, publish?: { sha256?: unknown } } | null = null;
  try { d = JSON.parse(text); } catch { d = null; }
  return d?.status === "decided" && d.answer === "publish" && d.publish?.sha256 === sha;
});

/** Asks the publication kind's table, and refuses with its reason when it has no move. */
const ask = (from: PublicationStatus, event: PublicationEvent, by: Firer, around: PublicationAround, who?: string): Effect.Effect<PublicationStatus, Refused> => {
  const t = transition(from, event, by, around, who);
  return t.refused === null ? Effect.succeed(t.to) : Effect.fail(new Refused({ rule: "publish", message: t.refused }));
};

/**
 * Deploys the decided bytes and reads back what the host serves (LiveIsServed). The entry moves to deploying, then
 * to live only on an exact sha256 match; on anything else it is failed, kept on the manifest with why, and refused.
 */
const deployAndVerify = Effect.fnUntraced(function* (dir: string, channel: string, m: Publications, entry: Entry, target: DeployTarget, bytes: Uint8Array, name: string, sha: string, from: PublicationStatus, by: string, decision: string) {
  const deployer = yield* Deployer;
  let s = yield* ask(from, "deploy", "publisher", { decided: yield* decidedFor(dir, decision, sha) });
  entry.deployment = { state: s, target: sha, at: clockNow().toISOString() };
  yield* attempt(() => writeRecord(dir, "governance/publications.json", m, { agent: programWriter("naive-publish"), note: `deploying ${entry.artifact} on ${channel} (${sha.slice(0, 12)})` }));
  const failWith = Effect.fnUntraced(function* (why: string, served: string | null) {
    s = yield* ask(s, "verify-failed", "verifier", {});
    entry.deployment = { state: s, target: sha, served, at: clockNow().toISOString(), why };
    yield* attempt(() => writeRecord(dir, "governance/publications.json", m, { agent: programWriter("naive-publish"), note: `deploy of ${entry.artifact} on ${channel} failed: ${why}` }));
    return yield* new Refused({ rule: "publish", message: `the deploy of ${channel} failed: ${why}. Nothing is live that was not before; fix the host and publish again (--by ${by})` });
  });
  const deployed = yield* deployer.deploy({ dir, channel, target, bytes, name }).pipe(Effect.catchTag("DeployFailed", (e) => failWith(e.message, null)));
  const served = yield* deployer.served({ dir, channel, target, name }).pipe(Effect.catchTag("DeployFailed", (e) => failWith(e.message, null)));
  if (!servesTarget(served, sha)) return yield* failWith(`the host serves ${served === null ? "nothing" : served.slice(0, 12)} at ${deployed.location}, not the decided ${sha.slice(0, 12)}`, served);
  s = yield* ask(s, "verified", "verifier", { serves_target: true });
  return { state: s, served, location: deployed.location, url: deployed.url };
});

/**
 *  naive publish <channel>: the gate, the deploy and the read-back. Returns { decision, entry } or fails with Refused
 *  (a refused gate still writes its decision, open).
 */
export const publish = Effect.fn("publish")(function* (dir: string, channel: string, { by, as = "founder", door, exposure = "low", who = [], reversibility, url, now = clockNow() }: { by?: string, as?: string, door?: string, exposure?: string, who?: string[], reversibility?: string, url?: string, now?: Date } = {}) {
  if (!EXPOSURE.includes(exposure)) return yield* new Refused({ rule: "publish", message: `exposure is low, medium or high, not ${exposure}` });
  const p = yield* attempt(() => preflight(dir, channel, now));
  const { ch, target, m, id, a, bytes, sha } = p;
  // The publish lint on the MDX the output was built from, where each file's sources still sit in its frontmatter.
  const lint = yield* Effect.tryPromise({ try: () => check(p.mdx.map((r) => ventureFile(dir, r)), { venture: dir }), catch: (e) => new Refused({ rule: "publish", message: `the publish lint could not run: ${String(e)}` }) });
  const errors = lint.findings.filter((f) => f.severity === "error" && !f.waived);
  if (errors.length) return yield* new Refused({ rule: "publish", message: `the publish lint found ${errors.map((f) => `${f.rule} in ${f.file}`).join(", ")}: run naive publish check` });
  const capability = capabilityFor(ch.kind);
  const shut = capability ? (yield* PublishLock)(dir, capability) : null;
  if (shut) return yield* new Refused({ rule: "publish", message: shut });
  const d = defaults(ch, door, reversibility);
  const gate = mayApprove(dir, { by, as, door: d.door, exposure });
  const decision = yield* attempt(() => decide(dir, { channel, artifact: id, sha256: sha, url: url ?? p.entry?.url, action: "publish", ...d, exposure, who, as, by, ok: gate.ok, why: gate.why, not_before: p.entry?.not_before }));
  if (!gate.ok || !by) return yield* new Refused({ rule: "publish", message: `${gate.why} (the decision waits open in ${decision})` });
  const from = stateOf(p.entry);
  const requested = yield* ask(from, "request", firerOf(by), { same_bytes: from === "live" && p.entry?.sha256 === sha }, by);
  // Keep the version going out, as a file for rollback and as a blob the provenance line names.
  const kept = `.release/publish/${channel}/versions/${sha}.md`;
  const vfs = yield* VentureFs;
  yield* vfs.writeText(ventureFile(dir, kept), Buffer.from(bytes)).pipe(Effect.mapError((e) => new Refused({ rule: "publish", message: e.message })));
  yield* writeBlobEffect(dir, bytes).pipe(Effect.mapError((e) => new Refused({ rule: "publish", message: e.message })));
  let entry = p.entry;
  if (!entry) { entry = { channel, artifact: id }; m.entries.push(entry); }
  const before: Entry = structuredClone(entry);
  const live = yield* deployAndVerify(dir, channel, m, entry, target, bytes, `${id}.md`, sha, requested, by, decision);
  const at = clockNow().toISOString();
  if (entry.sha256 && entry.sha256 !== sha) entry.previous = [{ sha256: entry.sha256, output: `.release/publish/${channel}/versions/${entry.sha256}.md`, approved_by: entry.approved_by, at: entry.at, decision: entry.decision }, ...(entry.previous ?? [])];
  const where = url ?? live.url ?? entry.url;
  Object.assign(entry, { ...(where ? { url: where } : {}), kind: entry.kind ?? kindOf(ch), sources: p.mdx, output: kept, sha256: sha, approved_by: by, at, decision, door: d.door,
    deployment: { state: live.state, target: sha, served: live.served, location: live.location, verified_at: at, at } });
  delete entry.stale;
  const approver = { kind: "person", via: "cli", id: by };
  yield* recordLive(dir, channel, m, entry, before, sha, live.served, by, () => writeRecord(dir, "governance/publications.json", m, { agent: approver, decision, note: `published ${id} on ${channel}: deployed to ${live.location} and read back` }));
  yield* attempt(() => {
    writeRecord(dir, `artifacts/${id}.json`, { ...a, published: true, ...(entry.url ? { url: entry.url } : {}) }, { agent: approver, decision, note: `published ${id} on ${channel}: the artifact marked published` });
    record(dir, ({ entity: kept, activity: "publish", agent: approver, derived_from: [a.output.path], decision, sha256: sha, note: `published ${id} on ${channel} to ${live.location} (${d.door} door), read back from the host` }) as Parameters<typeof record>[1]);
  });
  return { decision, entry };
});

/**
 * Writes the manifest with the entry live, after a good read-back. If that write fails, the manifest still says
 * deploying, which no row leaves on a person's act; so the entry is put back as it was before this publish and moved
 * to failed (deploying on verify-failed), with why, and the publish is refused. The host serves the decided bytes,
 * which failed does not deny, and a rollback from failed puts back the version last verified live.
 */
export const recordLive = Effect.fnUntraced(function* (dir: string, channel: string, m: Publications, entry: Entry, before: Entry, sha: string, served: string | null, by: string, write: () => void) {
  const wrote = yield* Effect.try({ try: write, catch: (e) => (e instanceof Error ? e.message : String(e)) }).pipe(Effect.as(null), Effect.catch((why: string) => Effect.succeed(why)));
  if (wrote === null) return;
  const why = `the host serves the decided ${sha.slice(0, 12)}, but the manifest could not record it live: ${wrote}`;
  const s = yield* ask("deploying", "verify-failed", "verifier", {});
  for (const k of Object.keys(entry)) delete (entry as Record<string, unknown>)[k];
  Object.assign(entry, before, { deployment: { state: s, target: sha, served, at: clockNow().toISOString(), why } });
  const again = yield* Effect.try({ try: () => writeRecord(dir, "governance/publications.json", m, { agent: programWriter("naive-publish"), note: `publishing on ${channel} failed: ${why}` }), catch: (e) => (e instanceof Error ? e.message : String(e)) }).pipe(Effect.as(null), Effect.catch((e: string) => Effect.succeed(e)));
  return yield* new Refused({ rule: "publish", message: again === null
    ? `${why}. The entry is failed; publish again or roll back (--by ${by})`
    : `${why}, and marking it failed did not write either (${again}): the manifest may still say deploying for ${channel}` });
});

function kindOf(ch: Channel): NonNullable<Entry["kind"]> {
  return ({ "docs-site": "docs", site: "site", blog: "site", social: "social", newsletter: "newsletter", email: "email", "app-store": "app-store", "claude-artifact": "claude-artifact" } as Record<string, NonNullable<Entry["kind"]>>)[ch.kind ?? ""] ?? "other";
}


/** naive publish rollback: put the previous version back on the host, under the same gate and read-back (a two-way door). */
export const rollback = Effect.fn("publish.rollback")(function* (dir: string, channel: string, { by, as = "founder" }: { by?: string, as?: string } = {}) {
  const pre = yield* attempt(() => {
    const ch = channelOf(dir, channel);
    const target = targetOf(ch) ?? refuse(`channel ${channel} names no deploy target in governance/publication-policy.json`);
    const m = manifest(dir);
    const entry = m.entries.find((e) => e.channel === channel);
    // After a failed deploy the host may serve part of the new bytes, so the version to put back is the one last
    // verified live, which the entry still names; from live or stale it is the previous one.
    const afterFailure = stateOf(entry) === "failed";
    const prev = afterFailure && entry?.sha256 ? { sha256: entry.sha256, output: entry.output } : entry?.previous?.[0];
    if (!entry || !prev || !entry.sha256) refuse(`nothing to roll back to on ${channel}`);
    return { target, m, entry, prev, afterFailure };
  });
  const { target, m, entry, prev, afterFailure } = pre;
  const bytes = yield* (yield* VentureFs).readBytes(ventureFile(dir, prev.output ?? "")).pipe(Effect.mapError(() => new Refused({ rule: "publish", message: `the previous version's output ${prev.output} is gone` })));
  if (sha256(bytes) !== prev.sha256) return yield* new Refused({ rule: "publish", message: `the kept copy ${prev.output} no longer has the sha256 it was published with` });
  const gate = mayApprove(dir, { by, as, door: "two-way", exposure: "low" });
  const decision = yield* attempt(() => decide(dir, { channel, artifact: entry.artifact, sha256: prev.sha256, url: entry.url, action: "rollback", door: "two-way", exposure: "low",
    reversibility: { how: "naive publish of the newer version again", takes: "minutes" }, as, by, ok: gate.ok, why: gate.why }));
  if (!gate.ok || !by) return yield* new Refused({ rule: "publish", message: `${gate.why} (the decision waits open in ${decision})` });
  const requested = yield* ask(stateOf(entry), "rollback", firerOf(by), { had_live: true }, by);
  const before: Entry = structuredClone(entry);
  const live = yield* deployAndVerify(dir, channel, m, entry, target, bytes, `${entry.artifact}.md`, prev.sha256, requested, by, decision);
  const at = clockNow().toISOString();
  const undone = { sha256: entry.sha256 as string, output: entry.output, approved_by: entry.approved_by, at: entry.at, decision: entry.decision };
  Object.assign(entry, { sha256: prev.sha256, output: prev.output, approved_by: by, at, decision, deployment: { state: live.state, target: prev.sha256, served: live.served, location: live.location, verified_at: at, at } });
  if (!afterFailure) entry.previous = [undone, ...(entry.previous ?? []).slice(1)];
  yield* recordLive(dir, channel, m, entry, before, prev.sha256, live.served, by, () => writeRecord(dir, "governance/publications.json", m, { agent: { kind: "person", via: "cli", id: by }, decision, note: `rolled ${channel} back: deployed to ${live.location} and read back` }));
  yield* attempt(() => {
    record(dir, ({ entity: prev.output, activity: "rollback", agent: { kind: "person", via: "cli", id: by }, decision, sha256: prev.sha256, note: `rolled ${channel} back from ${undone.sha256.slice(0, 12)} to ${prev.sha256.slice(0, 12)}, read back from the host` }) as Parameters<typeof record>[1]);
  });
  return { decision, entry };
});

/** Republish on change: every manifest entry whose artifact went stale is marked stale and listed. */
export function stale(dir: string, { mark = true } = {}) {
  const states = new Map(artifacts(dir).map((a: { id: string, state?: string, changed?: string[], missing?: string[] }) => [a.id, a] as const));
  const m = manifest(dir);
  const out: { channel: string, artifact: string, changed: string[] }[] = [];
  // Written only when a mark changed, so reading the status does not add a provenance line.
  let changed = false;
  for (const e of m.entries) {
    const a = states.get(e.artifact);
    const isStale = a?.state === "stale" || a?.state === "broken";
    if (isStale) out.push({ channel: e.channel, artifact: e.artifact, changed: [...(a.changed ?? []), ...(a.missing ?? [])] });
    if (mark && isStale !== !!e.stale) { changed = true; if (isStale) e.stale = true; else delete e.stale; }
  }
  if (mark && changed && existsSync(manifestPath(dir))) writeRecord(dir, "governance/publications.json", m, { agent: programWriter("naive-publish"), note: `updated the stale marks: ${out.length} publication${out.length === 1 ? " is" : "s are"} stale` });
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, sub, ...rest] = process.argv.slice(2);
  const opt = (n: string) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : undefined; };
  const pos = rest.filter((a, i) => !a.startsWith("--") && !(rest[i - 1] ?? "").startsWith("--"));
  const who = opt("who")?.split(",").map((s) => s.trim()).filter(Boolean);
  try {
    if (!dir || !sub) { console.error("usage: node packages/naive/src/engine/publish.ts <venture dir> build|publish|rollback|status <channel> [options]"); process.exit(2); }
    if (sub === "build") {
      const r = build(dir, pos[0], { artifact: opt("artifact") });
      for (const l of r.leaks) console.error(`FAIL  ${l.file}: ${l.pattern} "${l.text}" (${l.why})`);
      console.log(`built ${r.artifact} for ${pos[0]}: ${r.output} (${r.sha256.slice(0, 12)}) from ${r.sources.length} MDX file${r.sources.length === 1 ? "" : "s"}${r.leaks.length ? `; ${r.leaks.length} leak${r.leaks.length === 1 ? "" : "s"}, so it cannot be published` : ""}`);
      process.exit(r.leaks.length ? 1 : 0);
    } else if (sub === "publish" || sub === "rollback") {
      const program = sub === "publish"
        ? publish(dir, pos[0], { by: opt("by"), as: opt("as"), door: opt("door"), exposure: opt("exposure"), who, reversibility: opt("reversibility"), url: opt("url") })
        : rollback(dir, pos[0], { by: opt("by"), as: opt("as") });
      const exit = await Effect.runPromiseExit(program.pipe(Effect.provide(Layer.provideMerge(Deployer.layer, NodeFs))));
      if (Exit.isFailure(exit)) {
        const e = Cause.squash(exit.cause);
        if (e instanceof Refused) { console.error(`refused: ${e.message}`); process.exit(1); }
        throw e;
      }
      const r = exit.value;
      console.log(`${sub === "publish" ? "published" : "rolled back"} ${r.entry.artifact} on ${r.entry.channel} (${(r.entry.sha256 ?? "").slice(0, 12)}), approved by ${r.entry.approved_by}, live at ${r.entry.deployment?.location ?? r.entry.url ?? "?"} and read back; decision ${r.decision}`);
    } else if (sub === "status") {
      const s = new Set(stale(dir).map((x) => x.channel));
      for (const e of manifest(dir).entries.filter((e) => !pos[0] || e.channel === pos[0]))
        console.log(`${e.channel.padEnd(16)} ${e.artifact.padEnd(16)} ${stateOf(e).padEnd(12)} ${(e.sha256 ?? "unpublished").slice(0, 12).padEnd(12)} ${e.approved_by ?? "-"}  ${s.has(e.channel) ? "stale: rebuild and republish" : "fresh"}${e.deployment?.location ? `  at ${e.deployment.location}` : ""}${e.deployment?.why ? `  (${e.deployment.why})` : ""}${e.not_before ? `  not before ${e.not_before}` : ""}`);
    } else { console.error(`unknown: ${sub}`); process.exit(2); }
  } catch (e) {
    if (e instanceof Refused) { console.error(`refused: ${e.message}`); process.exit(1); }
    throw e;
  }
}
