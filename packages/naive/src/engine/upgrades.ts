// Upgrades (EE-076; the Next.js translation's chapter 18, rows U-1 to U-6): what `next upgrade`, its
// codemods, `--agent`, the canary channel and the version guides become in Naive.
//
//   U-1  naive upgrade moves a venture onto the installed framework and pins it and its packages in
//        naive.config.json; --framework first updates the installed framework (git pull --ff-only).
//   U-2  migrations (packages/naive/src/engine/migrations/*.mjs) rewrite records when the framework or a package's schema
//        changes, with route aliases for renamed folders. The kit-to-package rename is the first record
//        migration; the package layout move before it is the first layout one.
//   U-3  a staged upgrade runs on a copy under .naive/upgrade/, then the checks run on the copy; it lands
//        only when they pass and a person types the confirmation. The agent that works the copy is a
//        Mentura kit (agent-upgrade, in the app); this module is the part that decides.
//   U-5  channels: stable, or canary for experimental packages; a later phase's package can be adopted
//        early, by name.
//   U-6  each framework version has a guide bundled in docs/upgrades/, printed from the installed copy.
//
// Code decides here: no model is called. The registry is packages/naive/src/engine/upgrades.json (NAIVE_UPGRADES points
// at another one, for tests).

import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { pathToFileURL } from "node:url";
import { agentFromEnv, record } from "../core/provenance.ts";
import { routes, glob, type RecordRoute } from "../records/routes/routes.ts";
import { CONFIG, pins, readConfig, writeConfig } from "./naive-config.ts";
import { packages as packageFit } from "./packages.ts";
import { seedPrograms } from "./research-programs.ts";
import { isVentureDir, logicalFiles, ventureFile } from "../core/venture-paths.ts";
import { git as runGit, isHosted, refusedBy } from "../core/runtime.ts";
import { schemaNameOf } from "../records/index.ts";
import { validateFile } from "../records/validate.ts";
import type { NaiveConfig, UpgradeRegistry } from "../records/types/records.d.ts";
import { alignPin } from "../platform/effect-pin.ts";
import { writeRecord } from "../store/record-write.ts";
import { now as clockNow } from "../platform/clock.ts";

export type Registry = UpgradeRegistry;
export type Migration = Registry["migrations"][number];
/** One file move or write a migration made, as context() records it. */
export type Write = { path: string, activity: string, note?: string, derived_from?: string[], log: boolean };
export type MigrationContext = ReturnType<typeof context>;
type LoadedMigration = Migration & { describe: string, apply: (_dir: string, _ctx: MigrationContext) => void };
/** One package in an upgrade plan: its pin before and after, or missing when Naive no longer has it. */
type PackageStep = { name: string, from: string | null, to: string | null, missing: true, migrations: Migration[] }
  | { name: string, from: string | null, to: string, channel: Registry["packages"][string]["channel"], early: boolean, migrations: Migration[], missing?: false };
type Changes = { added: string[], changed: string[], removed: string[] };
/** The staged upgrade's draft record (.naive/upgrade/draft.json). */
export type Draft = {
  status: string, from: string, to: string, staged_at: string, by: string, base: Record<string, string>,
  migrations: { id: string, moves: number, rewrote: number }[], escalated: string[], guides: string[],
  checked_at?: string, checks?: CheckResult[], changes?: Changes, [key: string]: unknown,
};
type CheckResult = { check: string, passed: boolean, output: string };

export const repo = new URL("../../../..", import.meta.url).pathname;
export const STAGE = ".naive/upgrade";
export const STAGED = `${STAGE}/venture`;
export const DRAFT = `${STAGE}/draft.json`;
export const CONFIRM = "upgrade";
const readText = (p: string) => readFileSync(p, "utf8");
const load = (p: string) => JSON.parse(readText(p));
const now = () => clockNow().toISOString().replace(/\.\d+Z$/, "Z");
const sha = (buf: Buffer) => createHash("sha256").update(buf).digest("hex");

/** Compares two x.y.z versions. */
export const cmp = (a: string, b: string) => {
  const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) - (y[i] ?? 0);
  return 0;
};

/** The upgrade registry of an installed framework (default: this copy). */
export function registry(root = repo): Registry {
  const f = root === repo && process.env.NAIVE_UPGRADES ? process.env.NAIVE_UPGRADES : join(root, "packages/naive/src/engine/upgrades.json");
  return load(f);
}

const abs = (p: string, root = repo) => (isAbsolute(p) ? p : join(root, p));

/** The framework version a venture is on: its pin, or 0.1.0 for a venture made before pins. */
export function versionOf(dir: string): string {
  return readConfig(dir).naive?.version ?? "0.1.0";
}

const kindOf = (name: string): string | null => { const f = join(repo, "packages/naive/library", "packages", name, "package.json"); return existsSync(f) ? load(f).kind : null; };

/** The packages a venture should be pinned to: what it pins now, what fits its phase now, and its data folders. */
function wanted(dir: string, reg: Registry, cfg: NaiveConfig) {
  const names = new Set<string>(Object.keys(pins(cfg)));
  try { const p = packageFit(dir); for (const x of [...p.core, ...p.handoff]) if (x.in === "now") names.add(x.id); } catch {}
  for (const n of Object.keys(reg.packages)) if (["data", "raw", "folder"].includes(kindOf(n) ?? "")) names.add(n);
  return [...names].sort();
}

async function loadMigration(m: Migration): Promise<LoadedMigration> {
  // A migration named by its .ts source runs from the compiled .mjs beside it where the source is not shipped (the built package).
  const file = abs(m.module);
  const path = file.endsWith(".ts") && !existsSync(file) ? file.replace(/\.ts$/, ".mjs") : file;
  const mod: { apply?: LoadedMigration["apply"], describe?: string } = await import(pathToFileURL(path).href);
  if (typeof mod.apply !== "function") throw new Error(`${m.module} exports no apply(dir, ctx)`);
  return { ...m, describe: mod.describe ?? m.id, apply: mod.apply };
}

/**
 * What an upgrade would do, without doing it: the framework versions it crosses, with their guides and
 * migrations, and each package's pin before and after with the package migrations it runs.
 */
export function plan(dir: string, { reg = registry() }: { reg?: Registry } = {}) {
  if (!isVentureDir(dir)) throw new Error(`${dir} is not a venture (no venture.json)`);
  const cfg: NaiveConfig = readConfig(dir);
  const from = versionOf(dir), to = reg.framework;
  const byId = new Map(reg.migrations.map((m) => [m.id, m]));
  const steps = reg.versions.filter((v) => cmp(v.version, from) > 0 && cmp(v.version, to) <= 0).sort((a, b) => cmp(a.version, b.version))
    .map((v) => ({ version: v.version, summary: v.summary, guide: v.guide, migrations: v.migrations.map((id) => { const m = byId.get(id); if (!m) throw new Error(`version ${v.version} names migration ${id}, which is not in the registry`); return m; }) }));
  const current = pins(cfg);
  const pkgs = wanted(dir, reg, cfg).map((name): PackageStep => {
    const info = reg.packages[name];
    const was: string | null = current[name]?.version ?? null;
    if (!info) return { name, from: was, to: was, missing: true, migrations: [] };
    const migrations = reg.migrations.filter((m) => m.package === name && cmp(m.to ?? "", info.version) <= 0 && (was === null || (cmp(was, m.from ?? "0.0.0") >= 0 && cmp(was, m.to ?? "") < 0)));
    return { name, from: was, to: info.version, channel: info.channel, early: !!current[name]?.early, migrations };
  });
  const pending = steps.length > 0 || pkgs.some((p) => !p.missing && (p.from === null || cmp(p.from, p.to) !== 0)) || cfg.naive?.version !== to;
  return { venture: load(ventureFile(dir, "venture.json")).id, from, to, channel: cfg.naive?.channel ?? "stable", steps, packages: pkgs, pending };
}

// The changes one migration makes, all through here, so a dry run reports them and a real run logs them.
export function context(dir: string, { dry, git, cfg, at, onConfig }: { dry: boolean, git: boolean, cfg: NaiveConfig, at: string, onConfig: () => void }) {
  const moved: [string, string][] = [], writes: Write[] = [], escalated: string[] = [], notes: string[] = [], kept: string[] = [];
  const tracked = (p: string) => git && runGit("moving a tracked file with git mv", ["ls-files", "--error-unmatch", p], { cwd: dir, stdio: "pipe" }).status === 0;
  // Hosted, the move goes through the host's git working copy (tracked() is false without one).
  const gitMv = (a: string, b: string) => {
    if (!isHosted()) return execFileSync("git", ["mv", a, b], { cwd: dir, stdio: "pipe" });
    const r = runGit("moving a tracked file with git mv", ["mv", a, b], { cwd: dir, stdio: "pipe" });
    if (r.status !== 0) throw new Error(`git mv ${a} ${b} failed: ${String(r.stderr).trim()}`);
  };
  const removeEmpty = (p: string) => {
    if (!existsSync(p) || !statSync(p).isDirectory()) return;
    for (const e of readdirSync(p, { withFileTypes: true })) if (e.isDirectory()) removeEmpty(join(p, e.name));
    if (readdirSync(p).length === 0) rmSync(p, { recursive: true });
  };
  /** The JSON records directly in one logical folder ("" is the top of the venture), sorted by name, each parsed or
   *  with why it does not parse. A migration reads through here, as it writes through write(), so the migration
   *  itself holds no file I/O. */
  const records = (folder: string): { path: string, value?: unknown, error?: string }[] => {
    const prefix = folder ? `${folder}/` : "";
    return logicalFiles(dir).filter((f) => f.startsWith(prefix) && !f.slice(prefix.length).includes("/") && f.endsWith(".json")).sort()
      .map((path) => { try { return { path, value: load(ventureFile(dir, path)) as unknown }; } catch (e) { return { path, error: (e as Error).message }; } });
  };
  return {
    at, config: cfg, moved, writes, escalated, notes, kept,
    mv(a: string, b: string) {
      if (!existsSync(ventureFile(dir, a))) return;
      if (existsSync(ventureFile(dir, b)) && !moved.some(([, t]) => t === b)) throw new Error(`${b} already exists, so ${a} cannot move there; move one of them yourself and upgrade again`);
      if (!dry) {
        mkdirSync(dirname(ventureFile(dir, b)), { recursive: true });
        if (tracked(a)) gitMv(a, b);
        else renameSync(ventureFile(dir, a), ventureFile(dir, b));
      }
      moved.push([a, b]);
    },
    read(rel: string): string | null {
      try { return readText(ventureFile(dir, rel)); }
      catch (e) { if ((e as NodeJS.ErrnoException).code === "ENOENT") return null; throw e; }
    },
    write(rel: string, text: string, { activity = "write", note, derived_from, log = true }: { activity?: string, note?: string, derived_from?: string[], log?: boolean } = {}) {
      if (!dry) { mkdirSync(dirname(ventureFile(dir, rel)), { recursive: true }); writeFileSync(ventureFile(dir, rel), text); }
      writes.push({ path: rel, activity, note, derived_from, log });
    },
    records,
    /** One JSON record at a logical path (venture.json included), parsed or with why it does not parse, or null when the
     *  venture does not hold it. */
    record(rel: string): { path: string, value?: unknown, error?: string } | null {
      const at = rel.lastIndexOf("/");
      return records(at < 0 ? "" : rel.slice(0, at)).find((r) => r.path === rel) ?? null;
    },
    escalate: (msg: string) => escalated.push(msg),
    note: (msg: string) => notes.push(msg),
    configChanged: () => onConfig(),
    removeEmpty: (rel: string) => { if (!dry) removeEmpty(ventureFile(dir, rel)); },
    keep(sub: string) {
      if (existsSync(ventureFile(dir, sub))) return;
      if (!dry) { mkdirSync(ventureFile(dir, sub), { recursive: true }); writeFileSync(join(ventureFile(dir, sub), ".gitkeep"), ""); }
      kept.push(sub);
    },
  };
}

/**
 * Upgrades a venture in place (U-1, U-2): runs each migration the plan names, pins the framework and
 * the packages in naive.config.json, writes .release/upgrade-<version>.json and logs every change in
 * provenance. dry: report only. Triggers do not fire on an upgrade's own writes.
 */
export async function upgrade(dir: string, { reg = registry(), dry = false, git = true }: { reg?: Registry, dry?: boolean, git?: boolean } = {}) {
  const p = plan(dir, { reg });
  const cfg: NaiveConfig = readConfig(dir);
  const at = now();
  let configChanged = false;
  const ran: { id: string, version: string, describe: string, decision: string | null, moves: { from: string, to: string }[], rewrote: string[], escalated: string[], notes: string[] }[] = [];
  const held = process.env.NAIVE_TRIGGERS_ACTIVE;
  process.env.NAIVE_TRIGGERS_ACTIVE = "upgrade";
  const agent = agentFromEnv("agent", "cli", { id: process.env.MENTURA_ACTOR_ID ?? "naive-upgrade" });
  try {
    const order = [...p.steps.flatMap((s) => s.migrations.map((m) => ({ ...m, version: s.version }))), ...p.packages.flatMap((x) => x.migrations.map((m) => ({ ...m, version: `${x.name}@${m.to}` })))];
    // A dry run first, so a conflict stops the upgrade before anything moves.
    if (!dry) for (const m of order) { const mod = await loadMigration(m); mod.apply(dir, context(dir, { dry: true, git, cfg: structuredClone(cfg), at, onConfig() {} })); }
    for (const m of order) {
      const mod = await loadMigration(m);
      const ctx = context(dir, { dry, git, cfg, at, onConfig: () => { configChanged = true; } });
      mod.apply(dir, ctx);
      ran.push({ id: m.id, version: m.version, describe: mod.describe, decision: m.decision ?? null, moves: ctx.moved.map(([from, to]) => ({ from, to })),
        rewrote: ctx.writes.filter((w) => w.activity === "write").map((w) => w.path), escalated: ctx.escalated, notes: ctx.notes });
      if (dry) continue;
      for (const [from, to] of ctx.moved) record(dir, ({ entity: to, activity: "move", agent, derived_from: [from], note: `moved from ${from} (${m.decision ?? m.id})` }) as Parameters<typeof record>[1]);
      for (const w of ctx.writes.filter((x) => x.log)) record(dir, ({ entity: w.path, activity: w.activity, agent, derived_from: w.derived_from, note: `${m.id}: ${w.note ?? "rewritten"}`, decision: m.decision ?? undefined }) as Parameters<typeof record>[1]);
    }
    // Research programs (autoresearch design): each listed function's starter, copied only where programs/<function>.md
    // is missing, so a founder's program is never touched (packages/naive/src/engine/research-programs.ts).
    const programs = seedPrograms(dir, { dry });
    if (!dry) for (const x of programs) record(dir, ({ entity: x.path, activity: "write", agent, derived_from: [x.template], note: `starter research program for ${x.function}, copied because it was missing; the venture's copy is the founder's from now on` }) as Parameters<typeof record>[1]);
    // One Effect, shared (EE-161): the venture's effect pin moves with the framework on every upgrade, not only the
    // one that crosses 0.4.0 (packages/naive/src/platform/effect-pin.ts).
    // alignPin writes package.json through the shared record writer, which logs it as this agent.
    const effect = alignPin(dir, { dry, agent });
    // Pins (U-1, U-4): the framework, the channel, and every package the venture uses.
    const before = JSON.stringify(cfg);
    cfg.naive = { ...(cfg.naive ?? {}), version: p.to, channel: cfg.naive?.channel ?? "stable" };
    const now_ = pins(cfg);
    const escalated: string[] = [];
    for (const x of p.packages) {
      if (x.missing === true) { escalated.push(`package ${x.name} is pinned but no longer in Naive ${p.to}; its pin is kept`); continue; }
      now_[x.name] = { ...(now_[x.name] ?? {}), version: x.to, ...(x.channel === "experimental" ? { channel: "experimental" } : {}) };
    }
    // A package a migration named (a kit that was a package) is pinned to the installed version too.
    for (const [n, v] of Object.entries(now_)) if (!v.version && reg.packages[n]) now_[n] = { ...v, version: reg.packages[n].version };
    cfg.packages = Object.fromEntries(Object.entries(now_).sort(([a], [b]) => a.localeCompare(b)));
    if (JSON.stringify(cfg) !== before) configChanged = true;
    const built = { version: p.to, from: p.from, at, venture: p.venture, channel: cfg.naive.channel, migrations: ran,
      packages: p.packages.filter((x) => !x.missing).map((x) => ({ name: x.name, from: x.from, to: x.to })), guides: p.steps.map((s) => s.guide).filter((g): g is string => Boolean(g)), escalated: [...ran.flatMap((r) => r.escalated), ...escalated], programs, ...(effect ? { effect } : {}) };
    const release: typeof built & { adapters?: unknown } = built;
    if (!dry && (p.pending || configChanged)) {
      if (configChanged) writeConfig(dir, cfg, { agent, note: `pinned Naive ${p.to} and ${Object.keys(cfg.packages).length} packages (U-1)` });
      const rel = `.release/upgrade-${p.to}.json`;
      writeRecord(dir, rel, release, { agent, activity: "release", derived_from: [...new Set([...ran.flatMap((r) => [...r.moves.map((m) => m.to), ...r.rewrote]), ...(configChanged ? [CONFIG] : [])])], note: `upgraded from Naive ${p.from} to ${p.to}` });
      // Adapters installed in the venture (Z-4) are refreshed, so their copies of package skills follow the upgrade.
      release.adapters = await refreshAdapters(dir);
    }
    return { ...p, dry, release, changed: !dry && (p.pending || configChanged || programs.length > 0 || !!effect) };
  } finally {
    if (held === undefined) delete process.env.NAIVE_TRIGGERS_ACTIVE; else process.env.NAIVE_TRIGGERS_ACTIVE = held;
  }
}

/** The guide bundled for one framework version (U-6), or null. */
export function guide(version: string, { reg = registry() }: { reg?: Registry } = {}) {
  const v = reg.versions.find((x) => x.version === version);
  if (!v) throw new Error(`Naive has no version ${version}: ${reg.versions.map((x) => x.version).join(", ")}`);
  return v.guide && existsSync(abs(v.guide)) ? { version, path: v.guide, text: readFileSync(abs(v.guide), "utf8") } : null;
}

/** Switches the venture's channel (U-5): stable, or canary for experimental packages. */
export function setChannel(dir: string, channel: string, { reg = registry() }: { reg?: Registry } = {}) {
  if (channel !== "stable" && channel !== "canary") throw new Error(`channel ${channel}: stable or canary`);
  const cfg: NaiveConfig = readConfig(dir);
  if (cfg.naive?.channel === channel) return { changed: false, channel };
  const experimental = Object.entries(pins(cfg)).filter(([n]) => reg.packages[n]?.channel === "experimental").map(([n]) => n);
  if (channel === "stable" && experimental.length) throw new Error(`the venture uses experimental packages (${experimental.join(", ")}): drop them first (--drop <package>)`);
  cfg.naive = { version: versionOf(dir), ...(cfg.naive ?? {}), channel };
  writeConfig(dir, cfg, { agent: agentFromEnv(process.env.MENTURA_ACTOR === "agent" ? "agent" : "person", "cli"), note: `channel set to ${channel} (U-5)` });
  return { changed: true, channel };
}

/**
 * Adopts a package before its phase (U-5): it is pinned with early: true, and the venture package
 * opens it now. An experimental package needs the canary channel. The venture must be on the
 * installed framework first.
 */
export function adopt(dir: string, name: string, { reg = registry() }: { reg?: Registry } = {}) {
  const info = reg.packages[name];
  if (!info) throw new Error(`no package ${name} in Naive ${reg.framework}: ${Object.keys(reg.packages).join(", ")}`);
  if (cmp(versionOf(dir), reg.framework) !== 0) throw new Error(`the venture is on Naive ${versionOf(dir)}: upgrade it to ${reg.framework} before adopting packages`);
  const cfg: NaiveConfig = readConfig(dir);
  if (info.channel === "experimental" && cfg.naive?.channel !== "canary") throw new Error(`${name} is experimental (${info.note ?? "not modeled yet"}): switch to the canary channel first (--canary)`);
  const current = pins(cfg);
  if (current[name]?.early) return { changed: false as const, name, note: `${name} is already adopted early` };
  let fit: { id: string, in: string, fit: number } | null = null;
  try { fit = [...packageFit(dir).core, ...packageFit(dir).handoff].find((x) => x.id === name) ?? null; } catch {}
  if (fit?.in === "now" && info.channel !== "experimental") return { changed: false as const, name, note: `${name} already fits this phase (fit ${fit.fit}); nothing to adopt` };
  current[name] = { version: info.version, early: true, ...(info.channel === "experimental" ? { channel: "experimental" } : {}) };
  cfg.packages = Object.fromEntries(Object.entries(current).sort(([a], [b]) => a.localeCompare(b)));
  writeConfig(dir, cfg, { agent: agentFromEnv(process.env.MENTURA_ACTOR === "agent" ? "agent" : "person", "cli"), note: `adopted the ${name} package early (U-5)` });
  return { changed: true as const, name, version: info.version, channel: info.channel, fit: fit?.fit ?? null };
}

/** Undoes an early adoption: the pin goes, and the package fits by its phase prior again. */
export function drop(dir: string, name: string) {
  const cfg: NaiveConfig = readConfig(dir);
  const current = pins(cfg);
  if (!current[name]?.early) throw new Error(`${name} was not adopted early, so there is nothing to drop`);
  delete current[name];
  cfg.packages = current;
  writeConfig(dir, cfg, { agent: agentFromEnv(process.env.MENTURA_ACTOR === "agent" ? "agent" : "person", "cli"), note: `dropped the early adoption of ${name} (U-5)` });
  return { changed: true, name };
}

/**
 * Updates the installed framework (U-1): a fast-forward pull of the git checkout Naive runs from. A
 * checkout with local changes, or one that cannot fast-forward, is left as it is.
 */
export function updateFramework(root = repo) {
  const git = (...a: string[]) => runGit("updating the installed framework", ["-C", root, ...a], { encoding: "utf8" });
  const inside = git("rev-parse", "--is-inside-work-tree");
  const refused = refusedBy(inside);
  if (refused) return { ok: false, error: refused.message };
  if (inside.stdout.trim() !== "true") return { ok: false, error: `${root} is not a git checkout: install Naive again from its repository` };
  if (git("status", "--porcelain", "--untracked-files=no").stdout.trim()) return { ok: false, error: `${root} has local changes: commit or stash them, then update` };
  const from = registry(root).framework, head = git("rev-parse", "HEAD").stdout.trim();
  const pull = git("pull", "--ff-only");
  if (pull.status !== 0) return { ok: false, error: `could not fast-forward ${root}: ${(pull.stderr || pull.stdout).trim()}` };
  const after = git("rev-parse", "HEAD").stdout.trim();
  return { ok: true, from, to: registry(root).framework, commits: after === head ? 0 : Number(git("rev-list", "--count", `${head}..${after}`).stdout.trim()), head: after };
}

// Staged upgrades (U-3). The copy holds everything but .naive/, _private/ (never sent to an agent) and
// nested ventures, which upgrade on their own.
export function snapshot(dir: string, { skipPrivate = true } = {}) {
  const out: Record<string, string> = {};
  const walk = (rel: string) => {
    for (const e of readdirSync(ventureFile(dir, rel), { withFileTypes: true })) {
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (!rel && (r === ".naive" || r === ".git" || (skipPrivate && r === "_private"))) continue;
      if (e.isDirectory()) { if (!existsSync(join(dir, r, "venture.json"))) walk(r); }
      else if (e.isFile()) out[r] = sha(readFileSync(ventureFile(dir, r)));
    }
  };
  walk("");
  return out;
}

const writeDraft = <D extends Draft>(dir: string, d: D): D => { mkdirSync(ventureFile(dir, STAGE), { recursive: true }); writeFileSync(ventureFile(dir, DRAFT), JSON.stringify(d, null, 2) + "\n"); return d; };
/** Adds to the staged upgrade's draft record (what an agent did, say). */
export function annotate(dir: string, extra: Record<string, unknown>) {
  const d = draft(dir);
  if (!d) throw new Error("no upgrade is staged");
  return writeDraft(dir, { ...d, ...extra });
}
/** The staged upgrade's draft record, or null. */
export const draft = (dir: string): Draft | null => (existsSync(ventureFile(dir, DRAFT)) ? load(ventureFile(dir, DRAFT)) : null);

/** Copies the venture to .naive/upgrade/venture and upgrades the copy. Nothing in the venture changes. */
export async function stage(dir: string, { reg = registry(), by = "naive" }: { reg?: Registry, by?: string } = {}) {
  if (existsSync(ventureFile(dir, STAGE))) throw new Error(`an upgrade is already staged in ${STAGE}: accept it (--accept --confirm ${CONFIRM}) or reject it (--reject)`);
  const p = plan(dir, { reg });
  if (!p.pending) throw new Error(`${p.venture} is already on Naive ${p.to} with every package pinned: nothing to stage`);
  const base = snapshot(dir);
  const out = ventureFile(dir, STAGED);
  for (const f of Object.keys(base)) { mkdirSync(dirname(join(out, f)), { recursive: true }); copyFileSync(ventureFile(dir, f), join(out, f)); }
  const result = await upgrade(out, { reg, git: false });
  return writeDraft(dir, { status: "staged", from: p.from, to: p.to, staged_at: now(), by, base, migrations: result.release.migrations.map((m) => ({ id: m.id, moves: m.moves.length, rewrote: m.rewrote.length })), escalated: result.release.escalated, guides: result.release.guides });
}

// The checks a staged upgrade must pass before it lands: the venture-wide checkers, every routed JSON
// record against its schema, and nothing left to upgrade.
export const CHECKS = ["packages/naive/src/checks/check-ventures.ts", "packages/naive/src/platform/check-provenance.ts", "packages/naive/src/engine/decisions.ts", "packages/naive/src/checks/check-data-packages.ts", "packages/naive/src/platform/check-private.ts", "packages/naive/src/platform/check-sources.ts", "packages/naive/src/platform/check-where-used.ts", "packages/naive/src/checks/check-governance.ts"];

/** Runs the checks on any venture folder: [{ check, passed, output }]. */
export function runChecks(vdir: string, { reg = registry() }: { reg?: Registry } = {}): CheckResult[] {
  const out = CHECKS.map((c): CheckResult => { const r = spawnSync("node", [join(repo, c), vdir], { encoding: "utf8" }); return { check: c, passed: r.status === 0, output: (r.stdout + r.stderr).trim().slice(-1500) }; });
  const files = Object.keys(snapshot(vdir, { skipPrivate: true })).filter((f) => f.endsWith(".json"));
  const bad: string[] = [];
  let n = 0;
  for (const r of routes().filter((x): x is RecordRoute & { schema: string } => x.kind === "record" && !!x.schema && (x.form ?? "json") === "json")) {
    for (const f of files.filter((f) => r.files.some((g: string) => glob(g).test(f)))) {
      n++;
      const v = validateFile(schemaNameOf(r.schema), ventureFile(vdir, f));
      if (v.status !== 0) bad.push(`${f} does not match ${r.schema}: ${(v.stdout + v.stderr).trim().split("\n")[0]}`);
    }
  }
  out.push({ check: "records match their schemas", passed: !bad.length, output: bad.length ? bad.join("\n") : `${n} records valid` });
  let left: { pending?: boolean, error?: string, from?: string, to?: string };
  try { left = plan(vdir, { reg }); } catch (e) { left = { pending: true, error: (e as Error).message }; }
  out.push({ check: "nothing left to upgrade", passed: !left.pending, output: left.pending ? (left.error ?? `still on ${left.from}, or a package is not pinned to ${left.to}`) : `on Naive ${left.to}` });
  return out;
}

/** What the staged copy changes: files added, changed and removed (the venture's _private/ is never removed). */
export function changes(dir: string): Changes {
  const live = snapshot(dir), staged = snapshot(ventureFile(dir, STAGED), { skipPrivate: false });
  return {
    added: Object.keys(staged).filter((f) => !(f in live) && !existsSync(ventureFile(dir, f))).sort(),
    changed: Object.keys(staged).filter((f) => (f in live && live[f] !== staged[f]) || (!(f in live) && existsSync(ventureFile(dir, f)) && sha(readFileSync(ventureFile(dir, f))) !== staged[f])).sort(),
    removed: Object.keys(live).filter((f) => !(f in staged)).sort(),
  };
}

/** Runs the checks on the staged copy and records the result: ready, or checks-failed. */
export function check(dir: string, { reg = registry() }: { reg?: Registry } = {}) {
  const d = draft(dir);
  if (!d) throw new Error("no upgrade is staged: stage one with --stage or --agent");
  const checks = runChecks(ventureFile(dir, STAGED), { reg });
  const ok = checks.every((c) => c.passed);
  return writeDraft(dir, { ...d, status: ok ? "ready" : "checks-failed", checked_at: now(), checks, changes: changes(dir) });
}

/**
 * Lands a staged upgrade (U-3): only with the typed confirmation, only when the checks pass again now,
 * and only when the venture has not changed since the copy was made. Its provenance log continues the
 * venture's, so the chain holds; the person's acceptance is the last line.
 */
export async function accept(dir: string, { confirm, by, reg = registry() }: { confirm?: string, by?: string, reg?: ReturnType<typeof registry> } = {}) {
  const d = draft(dir);
  if (!d) throw new Error("no upgrade is staged: stage one with --stage or --agent");
  if (confirm !== CONFIRM) throw new Error(`not accepted: type the confirmation (--confirm ${CONFIRM})`);
  const live = snapshot(dir);
  const drift = [...new Set([...Object.keys(live), ...Object.keys(d.base)])].filter((f) => live[f] !== d.base[f]);
  if (drift.length) throw new Error(`the venture changed since the upgrade was staged (${drift.slice(0, 5).join(", ")}): reject it and stage again`);
  const checked = check(dir, { reg });
  if (checked.status !== "ready") throw new Error(`not accepted: the checks fail on the staged copy:\n${checked.checks.filter((c) => !c.passed).map((c) => `  ${c.check}: ${c.output.split("\n").slice(-3).join(" / ")}`).join("\n")}`);
  const ch = checked.changes;
  const clash = ch.changed.filter((f) => f.startsWith("_private/"));
  if (clash.length) throw new Error(`not accepted: the upgrade would overwrite private files that differ (${clash.join(", ")}); move them aside, reject and stage again`);
  const src = ventureFile(dir, STAGED);
  for (const f of [...ch.added, ...ch.changed]) { mkdirSync(dirname(ventureFile(dir, f)), { recursive: true }); copyFileSync(join(src, f), ventureFile(dir, f)); }
  for (const f of ch.removed) rmSync(ventureFile(dir, f));
  // Folders the upgrade emptied go too, unless the copy still has them.
  const dirs = [...new Set(ch.removed.flatMap((f) => f.split("/").slice(0, -1).map((_, i, a) => a.slice(0, i + 1).join("/"))))].sort((a, b) => b.length - a.length);
  for (const x of dirs) if (existsSync(ventureFile(dir, x)) && !existsSync(join(src, x)) && readdirSync(ventureFile(dir, x)).length === 0) rmSync(ventureFile(dir, x), { recursive: true });
  rmSync(ventureFile(dir, STAGE), { recursive: true, force: true });
  return landed(dir, d, ch, by);
}

async function refreshAdapters(dir: string) {
  try { const { refresh } = await import("./adapters.ts"); return refresh(dir); } catch (e) { return { error: (e as Error).message }; }
}

async function landed(dir: string, d: Draft, ch: Changes, by: string | undefined) {
  const rel = `.release/upgrade-${d.to}.json`;
  const e = existsSync(ventureFile(dir, rel)) ? record(dir, ({ entity: rel, activity: "accept", agent: agentFromEnv("person", "cli", by ? { id: by } : {}), note: `accepted the staged upgrade to Naive ${d.to}${d.by && d.by !== "naive" ? ` (worked by ${d.by})` : ""}` }) as Parameters<typeof record>[1]) : null;
  return { accepted: d.to, from: d.from, added: ch.added.length, changed: ch.changed.length, removed: ch.removed.length, provenance: e?.hash ?? null, adapters: await refreshAdapters(dir) };
}

/** Discards a staged upgrade. The venture never changed, so nothing is logged. */
export function reject(dir: string) {
  if (!existsSync(ventureFile(dir, STAGE))) throw new Error("no upgrade is staged");
  rmSync(ventureFile(dir, STAGE), { recursive: true, force: true });
  return { rejected: true };
}
