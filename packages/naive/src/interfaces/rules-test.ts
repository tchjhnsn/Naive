// Tests the rules a person's agents read in the business folder (packages/naive/src/interfaces/rules.ts,
// docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 5, section 9 row 3): the pure text and table
// without a business, then a new business on the hidden layout, where one install writes every rules file and the
// settings that back them, a rerun writes nothing, a file a person changed is kept, and a function the business
// stops running loses its rules with its folder.

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { runPromise } from "../core/effect/run.ts";
import { CODE_OVER_DOCS } from "../core/code-over-docs.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { functionFolder } from "./folders.ts";
import {
  CURSOR_RULE, KEPT_ROOT, MARKER, SUBAGENTS, claudeMd, cursorRule, functionRules, installRules, installSandbox, rootRules,
  rulesFor, rulesReport, subagent, type Installed,
} from "./rules.ts";

const repo = new URL("../../../..", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: unknown, detail = ""): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || !detail ? "" : `\n      ${detail}`}`);
  if (!ok) failed++;
};

// ---------------------------------------------------------------------------------------------------------------
// The pure half: what each rules file says, and which files a business gets.
// ---------------------------------------------------------------------------------------------------------------

const root = rootRules({ business: "Steadfast Coaching", phase: "discovery" });
expect("the rules at the top name the business and carry the rule that existing code wins over stale docs (EE-225)",
  root.startsWith("# AGENTS.md: Steadfast Coaching") && root.includes(CODE_OVER_DOCS), root.split("\n")[0]);
expect("they say the store is never edited, that a write goes through the router, and that only a person decides",
  /Never edit anything under `\.naive\/`/.test(root) && /naive MCP server/.test(root) && /Only a person decides/.test(root));
expect("they leave the person a section of their own", root.includes("## Yours"));

// The instructions the router hands an agent with a route's layout: every line shaped `key: value` anywhere in the
// file is one (parseInstructions in packages/naive/src/router/reads.ts), so only the Instructions block may be.
const INSTRUCTION = /^([a-z][a-z0-9_-]*)\s*:\s*(.+)$/;
const block = root.slice(root.indexOf("## Instructions"));
const strays = root.slice(0, root.indexOf("## Instructions")).split("\n").filter((l) => INSTRUCTION.test(l));
expect("the only lines the router reads as instructions are the ones in the Instructions block",
  !strays.length && block.split("\n").filter((l) => INSTRUCTION.test(l)).length === 3, strays.join(" / "));
expect("the instructions say the phase, the voice and where the private folder is",
  /^phase: discovery$/m.test(block) && /^voice: /m.test(block) && /^private: _private\/$/m.test(block));

const strategy = functionRules("strategy", { business: "Steadfast Coaching" });
expect("a function folder's rules name the folder, its agent and the brief that agent reads",
  strategy.startsWith("# AGENTS.md: Strategy") && strategy.includes("`strategy-agent`") && strategy.includes("mentura_agent_brief"),
  strategy.split("\n")[0]);
expect("they list the routes that function writes, and say a page is never edited by hand",
  strategy.includes("## Routes this function writes") && strategy.includes("- `foundation/mission`")
  && /Never edit a page in this folder/.test(strategy));
expect("they say the rules at the top are read first and that this file wins where the two differ",
  /Read the AGENTS.md at the top of the business folder first/.test(strategy) && /this one wins/.test(strategy));
expect("a folder of a function the installed Naive does not know still gets rules, with no agent and no routes",
  functionRules("not-a-function", { business: "B" }).startsWith("# AGENTS.md: Not a function")
  && !functionRules("not-a-function", { business: "B" }).includes("## Routes this function writes"));

const sub = subagent("finance") ?? "";
expect("a function agent is a Claude Code subagent whose frontmatter name is its role",
  sub.startsWith("---\nname: finance-agent\n") && /^description: .+$/m.test(sub), sub.split("\n").slice(0, 4).join(" / "));
expect("the subagent points at the brief in the installed Naive instead of copying it, so nothing here goes stale",
  sub.includes("`mentura_agent_brief`, role `finance-agent`") && sub.includes("## Routes you write") && sub.includes("- `finance/budget/*`"));
expect("a function the installed Naive does not know is no subagent", subagent("not-a-function") === null);

expect("Claude Code's entry file imports AGENTS.md and still says the store is never edited, for a business whose AGENTS.md is its person's own",
  claudeMd().includes("@AGENTS.md") && claudeMd().includes(CODE_OVER_DOCS) && /Never edit anything under `\.naive\/`/.test(claudeMd()));
expect("the Cursor rule always applies and points at the same AGENTS.md chain",
  cursorRule({ business: "B" }).includes("alwaysApply: true") && cursorRule({ business: "B" }).includes("AGENTS.md"));

const planned = rulesFor({ business: "B", phase: "discovery", functions: ["strategy", "finance"], abs: "/b", places: [".naive/", "Strategy/"] });
expect("a business gets one rules file and one subagent per function it runs, and nothing for a function it does not",
  planned.some((f) => f.path === "Strategy/AGENTS.md") && planned.some((f) => f.path === `${SUBAGENTS}/finance-agent.md`)
  && !planned.some((f) => f.path.includes("Products")), planned.map((f) => f.path).join(", "));
expect("it gets the rules at the top, both harness folders and the MCP server, and every file says why it is there",
  ["AGENTS.md", ".claude/CLAUDE.md", ".claude/settings.json", ".mcp.json", CURSOR_RULE].every((p) => planned.some((f) => f.path === p))
  && planned.every((f) => f.why.length > 10), planned.map((f) => f.path).join(", "));
expect("no rules file is written inside the hidden store, because a harness does not look there",
  planned.every((f) => !f.path.startsWith(".naive/")), planned.map((f) => f.path).join(", "));
const settings = JSON.parse(planned.find((f) => f.path === ".claude/settings.json")?.text ?? "{}") as { permissions: { allow: string[]; deny: string[] }; sandbox: { filesystem: { denyWrite: string[] } } };
expect("the settings deny an edit to every place they are given, allow the naive MCP server, and sandbox Bash on the same places",
  settings.permissions.deny.includes("Edit(/.naive/**)") && settings.permissions.allow.includes("mcp__naive__*")
  && settings.sandbox.filesystem.denyWrite.includes("/b/.naive/"), JSON.stringify(settings.permissions));

// ---------------------------------------------------------------------------------------------------------------
// A business on the hidden layout: one install, a rerun, a person's own file, and a function it stops running.
// ---------------------------------------------------------------------------------------------------------------

const base = mkdtempSync(join(tmpdir(), "agent-rules-"));
const dir = join(base, "biz");
const node = (script: string, ...args: string[]) => spawnSync(process.execPath, [join(repo, script), ...args], { encoding: "utf8" });
const init = node("packages/naive/src/engine/init-venture.ts", dir, "biz", "--layout", "hidden");
expect("a new business on the hidden layout gets its rules from init, with no second command",
  init.status === 0 && existsSync(join(dir, "AGENTS.md")) && existsSync(join(dir, ".claude/settings.json")),
  init.stdout + init.stderr);
expect("the rules at the top are the business folder's, not the stub a venture on another layout gets",
  readFileSync(join(dir, "AGENTS.md"), "utf8").includes("## What this folder is"),
  readFileSync(join(dir, "AGENTS.md"), "utf8").split("\n").slice(0, 6).join(" / "));
expect("init says what it installed", /naive rules: \d+ files/.test(init.stdout), init.stdout.trim().split("\n").join(" / "));

const first = await runPromise(installRules(dir)) as Installed;
expect("a second install writes nothing and leaves every rules file as it is",
  first.wrote.length === 0 && first.current.length === first.files.length && !first.kept.length && !first.removed.length,
  `wrote ${first.wrote.length}, unchanged ${first.current.length}, kept ${first.kept.length}`);

const deny = (JSON.parse(readFileSync(join(dir, ".claude/settings.json"), "utf8")) as { permissions: { deny: string[] } }).permissions.deny;
expect("one install settles the deny list: it covers the store, the rules at the top and each function folder it just wrote",
  deny.includes("Edit(/.naive/**)") && deny.includes("Edit(/AGENTS.md)") && deny.includes("Edit(/Strategy/**)"), deny.join(", "));
expect("it covers the rules files themselves, so an agent cannot lift its own rules",
  deny.includes("Edit(/.claude/**)") && deny.includes("Edit(/.cursor/**)") && deny.includes("Edit(/.mcp.json)"), deny.join(", "));
expect("the marker lives in the hidden store and names every rules file with the sha256 it wrote",
  MARKER.startsWith(".naive/") && Object.keys((JSON.parse(readFileSync(join(dir, MARKER), "utf8")) as { files: Record<string, string> }).files).length === first.files.length);
expect("one subagent per function the business runs", readdirSync(join(dir, SUBAGENTS)).sort().join(",") === "products-agent.md,strategy-agent.md");

// A person's own words: in a rules file this install wrote, and in one it never wrote.
writeFileSync(join(dir, "Strategy/AGENTS.md"), "# Strategy\n\nmy own rules\n");
writeFileSync(join(dir, "AGENTS.md"), "# My business\n\nmy own rules\n");
const kept = await runPromise(installRules(dir)) as Installed;
expect("a rules file a person changed is kept and never written over",
  kept.kept.some((k) => k.path === "Strategy/AGENTS.md") && readFileSync(join(dir, "Strategy/AGENTS.md"), "utf8").includes("my own rules"),
  kept.kept.map((k) => k.path).join(", "));
expect("the rules at the top, once a person's own, are kept with what that costs an agent that reads only them",
  kept.kept.some((k) => k.path === "AGENTS.md" && k.why.includes(KEPT_ROOT)),
  kept.kept.map((k) => `${k.path}: ${k.why}`).join(" / "));
expect("a person reads which files are theirs now", rulesReport(kept).some((l) => l.startsWith("  yours, left as it is, AGENTS.md")), rulesReport(kept).join(" / "));

// A function the business stops running: its rules and its subagent go, and the folder goes with them. The second
// one it stops running had a rules file a person changed, which is kept even though nothing wants it.
const vfile = ventureFile(dir, "venture.json");
const venture = JSON.parse(readFileSync(vfile, "utf8")) as { departments: string[] };
const added = node("packages/naive/src/engine/add-department.ts", dir, "finance");
expect("adding a function writes no rules itself: the next install is what gives its folder them",
  added.status === 0 && !existsSync(join(dir, "Finance/AGENTS.md")), added.stdout + added.stderr);
expect("the install gives the added function its rules",
  (await runPromise(installRules(dir)) as Installed).wrote.includes("Finance/AGENTS.md"));
writeFileSync(join(dir, "Finance/AGENTS.md"), "# Finance\n\nnever move money\n");
writeFileSync(vfile, `${JSON.stringify({ ...venture, departments: ["strategy"] }, null, 2)}\n`);
const dropped = await runPromise(installRules(dir)) as Installed;
expect("a function the business stops running loses its subagent and the rules of its folder",
  dropped.removed.includes(`${SUBAGENTS}/products-agent.md`) && dropped.removed.includes("Products/AGENTS.md"), dropped.removed.join(", "));
expect("the folder it emptied is removed with them", !existsSync(join(dir, functionFolder("products"))));
expect("a rules file a person changed is kept even once nothing wants it, and said so",
  dropped.kept.some((k) => k.path === "Finance/AGENTS.md" && k.why.includes("no longer needed"))
  && readFileSync(join(dir, "Finance/AGENTS.md"), "utf8").includes("never move money"),
  dropped.kept.map((k) => k.path).join(", "));

// Any layout but hidden: there is no function folder to put rules in, and the records are what a person opens.
const flat = join(base, "flat");
node("packages/naive/src/engine/init-venture.ts", flat, "flat");
const refused = await runPromise(Effect.result(installRules(flat)));
expect("a business whose records are the folder a person opens is refused, and told how to move",
  refused._tag === "Failure" && refused.failure._tag === "Refused" && refused.failure.rule === "layout-not-hidden"
  && /naive upgrade --layout hidden/.test(String(refused.failure.hint)),
  refused._tag === "Failure" ? refused.failure.message : "it installed");
expect("the rules a venture on another layout already had are left alone", readFileSync(join(flat, "AGENTS.md"), "utf8").includes("The map of this venture for agents"));

// The harness settings alone, installed by naive sandbox claude-code --install (installSandbox): on a flat venture it
// writes the two files through the same marker, denies them with the records, keeps a person's edit, and leaves the
// marker's other entries alone; Codex and a worker on the hidden layout are refused with what to do.
const sandboxed = await runPromise(installSandbox(flat, { harness: "claude-code" })) as Installed;
const flatSettings = JSON.parse(readFileSync(join(flat, ".claude/settings.json"), "utf8")) as { permissions: { deny: string[] }; sandbox: { filesystem: { denyWrite: string[] } } };
expect("the sandbox install writes Claude Code's settings and the MCP file on a venture of another layout",
  sandboxed.wrote.join() === ".claude/settings.json,.mcp.json"
  && flatSettings.permissions.deny.includes("Edit(/venture.json)") && flatSettings.permissions.deny.includes("Edit(/.claude/**)")
  && flatSettings.permissions.deny.includes("Edit(/.mcp.json)")
  && (JSON.parse(readFileSync(join(flat, ".mcp.json"), "utf8")) as { mcpServers: { naive: { command: string } } }).mcpServers.naive.command === "npx",
  `${sandboxed.wrote.join(", ")} / ${flatSettings.permissions.deny.join(", ")}`);
const flatMarker = (): Record<string, string> => (JSON.parse(readFileSync(join(flat, MARKER), "utf8")) as { files: Record<string, string> }).files;
const again = await runPromise(installSandbox(flat, { harness: "claude-code" })) as Installed;
expect("a second sandbox install writes nothing, and the marker names the two files",
  again.wrote.length === 0 && again.current.length === 2 && Object.keys(flatMarker()).sort().join() === ".claude/settings.json,.mcp.json");
writeFileSync(join(flat, ".mcp.json"), "{\"mcpServers\":{}}\n");
const theirs = await runPromise(installSandbox(flat, { harness: "claude-code", element: "3.5.1.6" })) as Installed;
expect("a settings file a person changed is kept, and an element install rewrites only the one still naive's",
  theirs.kept.some((k) => k.path === ".mcp.json") && readFileSync(join(flat, ".mcp.json"), "utf8") === "{\"mcpServers\":{}}\n"
  && (theirs.wrote.includes(".claude/settings.json") || theirs.current.includes(".claude/settings.json")),
  `wrote ${theirs.wrote.join(", ")}, kept ${theirs.kept.map((k) => k.path).join(", ")}`);
const codexRefused = await runPromise(Effect.result(installSandbox(flat, { harness: "codex" })));
expect("Codex is refused, because its settings are a machine-level file outside the business folder",
  codexRefused._tag === "Failure" && codexRefused.failure._tag === "Refused" && codexRefused.failure.rule === "sandbox-install-harness"
  && /~\/\.codex\/config\.toml/.test(codexRefused.failure.message));
const hiddenWorker = await runPromise(Effect.result(installSandbox(dir, { harness: "claude-code", worker: "w-1" })));
const hiddenPlain = await runPromise(installSandbox(dir, { harness: "claude-code" })) as Installed;
expect("on the hidden layout a worker's install is refused and a plain one is the rules install",
  hiddenWorker._tag === "Failure" && hiddenWorker.failure._tag === "Refused" && hiddenWorker.failure.rule === "sandbox-install-hidden"
  && hiddenPlain.files.some((f) => f.path === "AGENTS.md"));
const viaCli = spawnSync(process.execPath, [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "sandbox", "claude-code", "--install", "--venture", flat], { encoding: "utf8", cwd: flat });
expect("naive sandbox claude-code --install runs the install and says what it did",
  viaCli.status === 0 && /naive rules: 2 files/.test(viaCli.stdout), (viaCli.stdout + viaCli.stderr).trim().split("\n").slice(-3).join(" / "));

// The command a person runs, inside the business folder.
const cli = spawnSync(process.execPath, [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "upgrade", dir, "--layout", "hidden"], { encoding: "utf8" });
expect("naive upgrade --layout hidden brings an existing business's rules up to date and says so",
  cli.status === 0 && /naive rules: \d+ files/.test(cli.stdout), (cli.stdout + cli.stderr).trim().split("\n").slice(-2).join(" / "));

rmSync(base, { recursive: true, force: true });
console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
