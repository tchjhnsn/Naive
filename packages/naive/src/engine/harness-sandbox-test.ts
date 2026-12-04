// Harness sandbox settings (docs/design/AGENT_STACK_2026-12-01.md section 12, tier 1): the places to protect come from
// the business's record and log files, top-level folders and files, two levels under src/, never code folders; Claude
// Code gets an Edit deny rule and an absolute denyWrite per place, the sandbox on with no unsandboxed retry, and the
// naive MCP server allowed; Codex gets a read-only sandbox and the naive MCP server; --worker runs the server as an
// active worker and refuses any other; an unknown harness and a folder with no venture.json are refused.
// --element (EE-302) keeps every place the whole business protects and names the routes that element's steps write,
// with the places they cover, as where its MCP writes reach. The settings for 3.5.1.6 match
// fixtures/sandbox-3.5.1.6.json for both harnesses. An unknown element is refused. --element and --worker together
// is refused.
//
//   node packages/naive/src/engine/harness-sandbox-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { ventureFile } from "../core/venture-paths.ts";
import { protectedPlaces, sandboxFor } from "./harness-sandbox.ts";

const here = new URL(".", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "harness-sandbox-"));
const dir = join(tmp, "v");

try {
  const places = protectedPlaces(["venture.json", "markets/primary.json", "markets/other.json", "src/finance/budget/a.json", "repo/app/package.json", "codebase/x.json"]);
  expect("places are top-level folders and files, two levels under src/, with code folders left out", JSON.stringify(places) === JSON.stringify(["markets/", "src/finance/", "venture.json"]), places);

  const r = spawnSync(process.execPath, [join(here, "init-venture.ts"), dir, "v"], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`init-venture: ${r.stderr || r.stdout}`);

  const cc = sandboxFor(dir, "claude-code");
  if (!cc.ok) throw new Error(cc.error);
  const s = cc.files[".claude/settings.json"] as { permissions: { allow: string[]; deny: string[] }; sandbox: { enabled: boolean; allowUnsandboxedCommands: boolean; filesystem: { denyWrite: string[] } } };
  expect("a fresh business protects venture.json, the provenance log and its record folders", ["venture.json", "provenance.jsonl", "markets/"].every((p) => cc.places.includes(p)), cc.places);
  expect("Claude Code denies Edit on each place, relative to the project root", s.permissions.deny.includes("Edit(/venture.json)") && s.permissions.deny.includes("Edit(/markets/**)") && s.permissions.deny.length === cc.places.length, s.permissions.deny);
  expect("Claude Code's sandbox is on, with no unsandboxed retry and an absolute denyWrite per place", s.sandbox.enabled && s.sandbox.allowUnsandboxedCommands === false && s.sandbox.filesystem.denyWrite.includes(join(dir, "markets/")) && s.sandbox.filesystem.denyWrite.length === cc.places.length, s.sandbox);
  expect("Claude Code allows the naive MCP server, run as npx naive mcp with no actor", JSON.stringify(s.permissions.allow) === JSON.stringify(["mcp__naive__*"]) && JSON.stringify(cc.files[".mcp.json"]) === JSON.stringify({ mcpServers: { naive: { command: "npx", args: ["naive", "mcp"] } } }), cc.files[".mcp.json"]);

  const cx = sandboxFor(dir, "codex");
  const toml = cx.ok ? String(cx.files["config.toml"]) : "";
  expect("Codex is read-only in the business folder, asks on request, and names the naive MCP server", toml.includes(`sandbox_mode = "read-only"`) && toml.includes(`approval_policy = "on-request"`) && toml.includes("[mcp_servers.naive]") && toml.includes(`args = ["naive", "mcp"]`), toml);

  mkdirSync(ventureFile(dir, "operations/workers"), { recursive: true });
  writeFileSync(ventureFile(dir, "operations/workers/finance-worker-dunning.json"), JSON.stringify({ id: "finance-worker-dunning", status: "active" }));
  writeFileSync(ventureFile(dir, "operations/workers/finance-worker-old.json"), JSON.stringify({ id: "finance-worker-old", status: "ended" }));
  const w = sandboxFor(dir, "codex", { worker: "finance-worker-dunning" });
  expect("--worker runs the MCP server as that worker", w.ok && w.actor === "finance-worker-dunning" && String(w.files["config.toml"]).includes(`env = { MENTURA_ACTOR_ID = "finance-worker-dunning" }`), w);
  const ended = sandboxFor(dir, "claude-code", { worker: "finance-worker-old" });
  expect("a worker that is not active is refused", !ended.ok && ended.error.includes("naive workers activate"), ended);
  const missing = sandboxFor(dir, "claude-code", { worker: "nobody" });
  expect("a worker the business lacks is refused", !missing.ok, missing);
  const unknown = sandboxFor(dir, "vim");
  expect("an unknown harness is refused, naming the ones there are", !unknown.ok && unknown.error.includes("claude-code, codex"), unknown);
  const none = sandboxFor(tmp, "codex");
  expect("a folder with no venture.json is refused", !none.ok, none);

  const want = JSON.parse(readFileSync(join(here, "fixtures/sandbox-3.5.1.6.json"), "utf8")) as {
    element: string; routes: string[]; element_places: string[]; places: string[]; "claude-code": unknown; codex: unknown;
  };
  const shown = (files: unknown): unknown => JSON.parse(JSON.stringify(files).split(resolve(dir)).join("<abs>"));
  const el = sandboxFor(dir, "claude-code", { element: "3.5.1.6" });
  expect("claude-code settings for element 3.5.1.6 match the fixture", el.ok && el.element === want.element && JSON.stringify(el.routes) === JSON.stringify(want.routes) && JSON.stringify(el.element_places) === JSON.stringify(want.element_places) && JSON.stringify(el.places) === JSON.stringify(want.places) && el.actor === null && JSON.stringify(shown(el.files)) === JSON.stringify(want["claude-code"]), el);
  const whole = sandboxFor(dir, "claude-code");
  expect("--element protects every place the whole business protects, never fewer", el.ok && whole.ok && whole.places.every((p) => el.places.includes(p)) && el.places.length > (el.element_places?.length ?? 0), { el: el.ok && el.places, whole: whole.ok && whole.places });
  expect("each place the element writes sits inside a protected place", el.ok && (el.element_places ?? []).length > 0 && (el.element_places ?? []).every((p) => el.places.some((q) => p === q || (q.endsWith("/") && p.startsWith(q)))), el.ok && el.element_places);
  const elx = sandboxFor(dir, "codex", { element: "3.5.1.6" });
  expect("codex settings for element 3.5.1.6 match the fixture", elx.ok && elx.element === want.element && JSON.stringify(elx.routes) === JSON.stringify(want.routes) && JSON.stringify(elx.places) === JSON.stringify(want.places) && JSON.stringify(shown(elx.files)) === JSON.stringify(want.codex), elx);
  const missingEl = sandboxFor(dir, "claude-code", { element: "99.9" });
  expect("an unknown element is refused, naming the id", !missingEl.ok && missingEl.error.includes("no element 99.9"), missingEl);
  const both = sandboxFor(dir, "codex", { element: "3.5.1.6", worker: "finance-worker-dunning" });
  expect("--element and --worker together is refused, naming both flags", !both.ok && both.error.includes("--element") && both.error.includes("--worker"), both);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
