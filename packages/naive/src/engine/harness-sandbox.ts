#!/usr/bin/env node
// Harness sandbox settings (docs/design/AGENT_STACK_2026-12-01.md section 12, tier 1). On a laptop an agent harness can
// write the business folder directly, past the router. This writes nothing: it prints the settings a person installs so
// the harness itself refuses those writes and the agent reaches records only through Naive's MCP server, where the gate,
// reach and provenance hold. Naive ships an interface to the harness's own sandbox and never a sandbox of its own.
//
//   naive sandbox <claude-code|codex> [--worker <id>] [--json]
//   node packages/naive/src/engine/harness-sandbox.ts <venture dir> <claude-code|codex> [--worker <id>] [--json]
//
// The protected places are the business folder's top-level folders and files that hold a record or a log the data
// model names (two levels down under src/ and k-base/, whose first level holds functions), with code folders (repo/,
// codebase/) left writable. The sandbox wraps Bash, so the naive CLI run from it cannot write records either: the agent
// writes through the MCP server, which the harness runs outside its sandbox.
//   claude-code: .claude/settings.json with an Edit deny rule per place (deny beats allow), the sandbox on for Bash with
//     denyWrite on the same places as absolute paths and no unsandboxed retry, and mcp__naive__* allowed; and .mcp.json
//     naming the naive server, `npx naive mcp`.
//   codex: config.toml with sandbox_mode read-only, because Codex documents no rule that denies a folder inside a
//     writable workspace, approval on request, and [mcp_servers.naive].
// With --worker the MCP server runs as that digital worker (MENTURA_ACTOR_ID, EE-235), so the router narrows each write
// to the worker's record; a worker that is not active is refused. Without it the server runs as whoever starts it.
// Installing the files, OpenShell (tier 2) and a harness other than these two are not built.

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { logicalFiles, physical, ventureFile } from "../core/venture-paths.ts";
import { pathKind } from "../records/index.ts";
import { WORKERS } from "./agents/reach.ts";

export const HARNESSES = ["claude-code", "codex"] as const;
export type Harness = (typeof HARNESSES)[number];
const CODE = new Set(["repo", "codebase", "node_modules", ".git"]);
const NESTED = new Set(["src", "k-base"]);

/** The places to protect, from the physical paths of a business's record and log files. Pure. */
export function protectedPlaces(paths: readonly string[]): string[] {
  const out = new Set<string>();
  for (const p of paths) {
    const parts = p.split("/");
    if (CODE.has(parts[0] ?? "")) continue;
    const depth = NESTED.has(parts[0] ?? "") && parts.length > 2 ? 2 : 1;
    out.add(parts.length > depth ? `${parts.slice(0, depth).join("/")}/` : p);
  }
  return [...out].sort();
}

const kindOf = (f: string): string | null => { try { return pathKind(f); } catch { return null; } };

/** The places to protect in a business folder. */
export function placesOf(dir: string): string[] {
  return protectedPlaces(logicalFiles(dir).filter((f) => { const k = kindOf(f); return k === "record" || k === "log"; }).map((f) => physical(dir, f)));
}

const mcpServer = (actor: string | null) => ({ command: "npx", args: ["naive", "mcp"], ...(actor ? { env: { MENTURA_ACTOR_ID: actor } } : {}) });

/** Claude Code's project settings and MCP file for a business folder at `abs`. Pure. */
export function claudeCode(abs: string, places: readonly string[], actor: string | null): { ".claude/settings.json": unknown; ".mcp.json": unknown } {
  return {
    ".claude/settings.json": {
      permissions: {
        allow: ["mcp__naive__*"],
        deny: places.map((p) => `Edit(/${p.endsWith("/") ? `${p}**` : p})`),
      },
      sandbox: {
        enabled: true,
        allowUnsandboxedCommands: false,
        filesystem: { denyWrite: places.map((p) => join(abs, p)) },
      },
    },
    ".mcp.json": { mcpServers: { naive: mcpServer(actor) } },
  };
}

const toml = (s: string): string => JSON.stringify(s);

/** Codex's config.toml for a business folder. Pure. */
export function codex(actor: string | null): { "config.toml": string } {
  const s = mcpServer(actor);
  return {
    "config.toml": [
      "# The business folder is read-only to the agent: Codex documents no rule that denies one folder inside a",
      "# writable workspace, so records are written only through the naive MCP server. Work on code in its own checkout.",
      `sandbox_mode = "read-only"`,
      `approval_policy = "on-request"`,
      "",
      "[mcp_servers.naive]",
      `command = ${toml(s.command)}`,
      `args = [${s.args.map(toml).join(", ")}]`,
      ...(actor ? [`env = { MENTURA_ACTOR_ID = ${toml(actor)} }`] : []),
      "",
    ].join("\n"),
  };
}

/** The settings for one harness over a business folder, as files by name. */
export function sandboxFor(dir: string, harness: string, { worker }: { worker?: string } = {}): { ok: true; error?: undefined; harness: Harness; actor: string | null; places: string[]; files: Record<string, unknown> } | { ok: false; error: string } {
  if (!(HARNESSES as readonly string[]).includes(harness)) return { ok: false, error: `no harness ${harness}: ${HARNESSES.join(", ")}` };
  if (!existsSync(ventureFile(dir, "venture.json"))) return { ok: false, error: `${dir} has no venture.json` };
  let actor: string | null = null;
  if (worker) {
    const file = ventureFile(dir, `${WORKERS}/${worker}.json`);
    if (!existsSync(file)) return { ok: false, error: `no worker ${worker} (${WORKERS}/${worker}.json)` };
    const w = JSON.parse(readFileSync(file, "utf8")) as { status?: string };
    if (w.status !== "active") return { ok: false, error: `worker ${worker} is ${w.status ?? "without a status"}, and only an active worker writes: a person activates it with naive workers activate ${worker}` };
    actor = worker;
  }
  const places = placesOf(dir);
  const files = harness === "codex" ? codex(actor) : claudeCode(resolve(dir), places, actor);
  return { ok: true, harness: harness as Harness, actor, places, files };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const flag = (n: string): string | undefined => { const i = argv.indexOf(n); return i < 0 ? undefined : argv[i + 1]; };
  const [dir, harness] = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--worker");
  if (!dir || !harness) { console.error("usage: node packages/naive/src/engine/harness-sandbox.ts <venture dir> <claude-code|codex> [--worker <id>] [--json]"); process.exit(2); }
  const r = sandboxFor(dir, harness, { worker: flag("--worker") });
  if (!r.ok) { console.error(r.error); process.exit(1); }
  if (argv.includes("--json")) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }
  for (const [name, body] of Object.entries(r.files)) console.log(`# ${name}\n${typeof body === "string" ? body : `${JSON.stringify(body, null, 2)}\n`}`);
  console.log(`# ${r.places.length} places protected${r.actor ? `, the MCP server acting as ${r.actor}` : ""}. Nothing was written: install these files in ${dir} yourself.`);
}
