// The rules a person's agents read in the business folder, and the harness settings that back them
// (docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 5, section 9 row 3). The business itself is
// hidden under .naive/ on the hidden layout, so the rules stay where a harness already looks for them: a visible
// AGENTS.md at the top of the folder, one inside each function folder, and the hidden folders Claude Code and Cursor
// read. Rules alone are a request, so the same install writes the settings that make the harness itself refuse a
// direct edit to the store (section 5.2, rule 2), which `naive sandbox claude-code` could only print before this.
//
//   naive render folders                                      installs them, then writes the pages
//   naive sandbox claude-code --install [--worker <id> | --element <id>]   installs the harness settings alone
//   node packages/naive/src/interfaces/rules.ts <venture dir> [--json]
//   node packages/naive/src/interfaces/rules.ts <venture dir> --sandbox claude-code [--worker <id> | --element <id>] [--json]
//
// What it writes, by its reason:
//   AGENTS.md                            Naive's rules for the whole business, and the person's own below them
//   <Function>/AGENTS.md                 what that folder is, the routes its agent writes, and never .naive/
//   .claude/CLAUDE.md                    imports AGENTS.md, so Claude Code reads one set of rules
//   .claude/agents/<fn>-agent.md         one subagent per function the business runs, from its function agent
//   .claude/settings.json                the Edit deny rules and the sandbox from engine/harness-sandbox.ts
//   .mcp.json                            the naive MCP server, the one door a write goes through
//   .cursor/rules/business-folder.mdc    the same rules for Cursor, always applied
//   .naive/agent-rules.json              the marker: every file this install wrote, with the sha256 it wrote
//
// It is idempotent, by the rule engine/adapters.ts already uses for a harness adapter's entry files: a file whose
// words have not changed is left alone, and a file a person wrote, or changed after an install wrote it, is kept and
// said so, never written over. A file the install wrote and no longer wants, such as the AGENTS.md of a function the
// business stopped running, is removed when nobody changed it. So the person's own edits are the one thing that wins.
//
// Not built: the Codex config, which is a machine-level file (~/.codex/config.toml) and not a file in the business
// folder, so `naive sandbox codex` still only prints it; the Stop citation hook of the claude-code adapter (EE-260),
// which is not named in .claude/settings.json yet; a subagent per library role (92 of them, EE-229), since only the
// function agents are generated here; and reading a person's edit to a rules file back into anything, because a rules
// file is not a record and has no route. A function folder's AGENTS.md is a generated file and not a record written
// through the router: its logical path is a record of the route layout, which the hidden layout would file into the
// store under .naive/records/, and the rules must stay where the harness reads them (section 5.1).
//
// The pure half (rulesFor and the one function per file it calls) reads nothing and writes nothing; installRules
// reads the business and writes the folder.

import { createHash } from "node:crypto";
import { Effect } from "effect";
import { join, resolve } from "node:path";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runVenture } from "../core/effect/run.ts";
import { IoError, NotFound, ParseError, Refused } from "../core/effect/errors.ts";
import { CODE_OVER_DOCS } from "../core/code-over-docs.ts";
import { HIDDEN, layoutOf, ventureFile } from "../core/venture-paths.ts";
import { nowIso } from "../platform/clock.ts";
import { claudeCode, placesOf, protectedPlaces, sandboxFor } from "../engine/harness-sandbox.ts";
import { findFunctionAgent } from "../engine/agents/function-spec.ts";
import { DECISIONS, functionFolder } from "./folders.ts";

/** The marker: the files the last install wrote, with the sha256 of each, inside the hidden store. */
export const MARKER = `${HIDDEN}/agent-rules.json`;
/** What the marker says about itself, so a person who opens it knows what wrote it. */
export const MARKER_SAYS = "The rules files naive wrote for the agents working in this business folder, each with the sha256 it wrote. A file you change is yours from then on: the next install keeps it and says so.";
/** The Cursor rule's own name. The cursor adapter owns .cursor/rules/naive.mdc, so this never collides with it. */
export const CURSOR_RULE = ".cursor/rules/business-folder.mdc";
/** Where Claude Code reads a subagent of this project. */
export const SUBAGENTS = ".claude/agents";
/** What the report says when the root AGENTS.md is a person's own, so this install wrote none of the business
 *  folder's rules into it. Claude Code and Cursor still get them from their own files; Codex reads only AGENTS.md. */
export const KEPT_ROOT = "it says nothing about the hidden store, so an agent that reads only AGENTS.md, such as Codex, is not told to leave .naive/ alone: add that rule yourself, or delete the file and run this again";

const sha = (s: string): string => createHash("sha256").update(s).digest("hex");

/** The text a file holds now, or null when it is not there. A read that fails any other way is not swallowed: only
 *  NotFound is an answer here, so a file this install cannot read is a failure and never a file it writes over. */
const heldText = Effect.fnUntraced(function* (path: string): Effect.fn.Return<string | null, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  return yield* Effect.catchTag(fs.readText(path), "NotFound", () => Effect.succeed(null));
});

/** One rules file: where it goes, its whole text, and why it is there. */
export type RuleFile = { path: string; text: string; why: string };
/** What the rules are worked out from: who the business is, the functions it runs, and the places to protect. */
export type RulesInput = {
  /** The business's name, as a person reads it. */
  business: string;
  phase: string;
  /** The functions the business runs, in venture.json departments order. */
  functions: readonly string[];
  /** The business folder's absolute path, which Claude Code's sandbox names. */
  abs: string;
  /** The places an agent may not write directly, from engine/harness-sandbox.ts. */
  places: readonly string[];
};
/** What one install did. */
export type Installed = {
  folder: string; files: RuleFile[];
  wrote: string[]; current: string[]; kept: { path: string; why: string }[]; removed: string[];
};

/**
 * The rules at the top of the business folder: what the folder is, how a write happens, and what is never edited.
 * The `## Yours` section is the person's own: once they write in this file the install keeps their version. The
 * `## Instructions` block is what the router hands an agent with a route's layout (packages/naive/src/router/
 * reads.ts parseInstructions), so every line of it is shaped `key: value` and no other line is. Pure.
 */
export function rootRules(input: Pick<RulesInput, "business" | "phase">): string {
  return [
    `# AGENTS.md: ${input.business}`,
    "",
    "The map of this business for agents. Read it before you write anything here, then the AGENTS.md of the folder you work in.",
    "",
    "## What this folder is",
    "",
    "- Each folder named in plain words is one function this business runs. Its pages are rendered from the records, and its `Decisions/` folder holds the questions that function needs a person to answer.",
    "- `.naive/` is the business itself: every record, its whole history and the rules. You never open it and you never write in it.",
    "- A page is a view of the records. Change the record it was rendered from and the page is written again.",
    "",
    "## How to work here",
    "",
    `- ${CODE_OVER_DOCS}`,
    "- Write through the router, which is the naive MCP server (`mcp__naive__*`) or the `naive` command, and never by editing a file. Every write is checked against its schema, meets the gate and is recorded with who made it.",
    "- Never edit anything under `.naive/`. An edit there is not recorded, and `naive watch` brings it back to a person as a question to keep or undo.",
    "- List what you may write with `naive routes`, and read a route's layout and template before you write to it.",
    "- A write that fails closed comes back as a draft. A person accepts it with `naive accept`.",
    "- Only a person decides. Raise what needs one as a decision record instead of settling it yourself.",
    "- Never read anything under `_private/`, and never send it to a model.",
    "- A deeper AGENTS.md adds to this one for the folder under it, and the nearer one wins.",
    "",
    "## Yours",
    "",
    "Write your own rules below this line. Naive keeps a file a person changed and says so, instead of writing over it.",
    "",
    "## Instructions",
    "",
    `phase: ${input.phase}`,
    "voice: plain words, in the founder's own terms",
    "private: _private/",
    "",
  ].join("\n");
}

/**
 * The rules inside one function's folder: what the folder holds, the routes that function's agent writes, and that a
 * page is never edited by hand. It is read by a harness walking the folder, never by the router, whose layout chain
 * is built from a route's own logical folders and never reaches a rendered folder. Pure.
 */
export function functionRules(fn: string, input: Pick<RulesInput, "business">): string {
  const spec = findFunctionAgent(fn);
  const folder = functionFolder(fn);
  const label = spec?.label ?? folder;
  return [
    `# AGENTS.md: ${folder}`,
    "",
    `This folder is ${label.toLowerCase()} for ${input.business}.${spec?.purpose ? ` ${spec.purpose}` : ""}`,
    "",
    `The pages here are rendered from the records, and \`${DECISIONS}/\` holds the questions this function needs a person to answer.`,
    "",
    "## How to work here",
    "",
    "- Read the AGENTS.md at the top of the business folder first. This file adds to it for this folder, and where the two differ this one wins.",
    ...(spec
      ? [`- The agent for this folder is \`${spec.role}\`. Its brief comes from the naive MCP server (\`mentura_agent_brief\`, role \`${spec.role}\`), which carries its instructions, its workflows, its decision matrix and its skills from the installed Naive, so nothing here goes stale.`]
      : []),
    "- Never edit a page in this folder, and never edit anything under `.naive/`. Change the record a page was rendered from and the page is written again.",
    "- Raise what needs a person as a decision record on `decisions/*`. Only a person decides.",
    ...(spec
      ? ["", "## Routes this function writes", "", ...spec.writes.map((w) => `- \`${w}\``)]
      : []),
    ...(spec
      ? ["", "## What this function answers for", "", `- ${spec.charter.apqc}`, `- ${spec.charter.governance}`, `- ${spec.charter.operations}`]
      : []),
    "",
  ].join("\n");
}

/**
 * Claude Code's own entry file, hidden so AGENTS.md stays the one rules file a person sees. It states the two rules
 * that must reach the agent whatever AGENTS.md says, because a business moved onto this layout keeps the AGENTS.md
 * its person already held and this install never writes over it. Pure.
 */
export const claudeMd = (): string => [
  CODE_OVER_DOCS,
  "",
  "Write records through the naive MCP server (`mcp__naive__*`) or the `naive` command, never by editing a file. Never edit anything under `.naive/`, which holds every record of this business and its whole history.",
  "",
  "@AGENTS.md",
  "",
].join("\n");

/**
 * One function agent as a Claude Code subagent: its frontmatter, what it answers for, and the routes it writes. It
 * names the MCP tool that carries the whole brief rather than copying it, so the installed Naive stays the one place
 * the agent's instructions, workflows and skills are defined. Pure.
 */
export function subagent(fn: string): string | null {
  const spec = findFunctionAgent(fn);
  if (!spec) return null;
  return [
    "---",
    `name: ${spec.role}`,
    `description: ${spec.label} for this business. ${spec.charter.governance}. Use it for work in the ${functionFolder(fn)} folder and on the routes that function writes.`,
    "---",
    "",
    `# ${spec.label} agent`,
    "",
    spec.purpose ?? `${spec.label} for this business.`,
    "",
    "## What you answer for",
    "",
    `- ${spec.charter.apqc}`,
    `- ${spec.charter.governance}`,
    `- ${spec.charter.operations}`,
    "",
    "## How you work here",
    "",
    "- Read AGENTS.md at the top of the business folder, then the AGENTS.md of the folder you work in.",
    `- Get your brief from the naive MCP server: \`mentura_agent_brief\`, role \`${spec.role}\`. It carries your instructions, your workflows, your decision matrix and your skills from the installed Naive.`,
    "- Write only through the naive MCP server, and only the routes below. A write to anything else is refused before its schema.",
    "- Never edit a file under `.naive/`, and never edit a page: change the record it was rendered from.",
    "- Raise what needs a person as a decision record on `decisions/*`. Only a person decides.",
    "",
    "## Routes you write",
    "",
    ...spec.writes.map((w) => `- \`${w}\``),
    "",
  ].join("\n");
}

/** The Cursor rule, always applied, pointing at the same AGENTS.md chain. Pure. */
export function cursorRule(input: Pick<RulesInput, "business">): string {
  return [
    "---",
    `description: How to work in ${input.business}, a business folder Naive keeps`,
    "alwaysApply: true",
    "---",
    "",
    "Read AGENTS.md at the top of this business folder, and the AGENTS.md of the folder you work in, before you write anything.",
    "",
    "Write records through the naive MCP server or the `naive` command, never by editing a file. Never edit anything under `.naive/`, which holds every record and its history. Never read `_private/`. Only a person decides, so raise what needs one as a decision record.",
    "",
    CODE_OVER_DOCS,
    "",
  ].join("\n");
}

/**
 * Every rules file the business folder gets, in the order it is written. Pure, so a test reads the whole set without
 * a business on disk, and a rerun over the same business plans the same bytes.
 */
export function rulesFor(input: RulesInput): RuleFile[] {
  const out: RuleFile[] = [
    { path: "AGENTS.md", text: rootRules(input), why: "the rules for any agent working in this business, and the person's own below them" },
  ];
  for (const fn of input.functions) {
    out.push({ path: `${functionFolder(fn)}/AGENTS.md`, text: functionRules(fn, input), why: `what the ${functionFolder(fn)} folder is and the routes ${fn} writes` });
    const agent = subagent(fn);
    if (agent) out.push({ path: `${SUBAGENTS}/${fn}-agent.md`, text: agent, why: `the ${fn} agent as a Claude Code subagent` });
  }
  out.push({ path: ".claude/CLAUDE.md", text: claudeMd(), why: "Claude Code's entry file, which imports AGENTS.md" });
  const harness = claudeCode(input.abs, input.places, null) as Record<string, unknown>;
  for (const [path, body] of Object.entries(harness)) {
    out.push({
      path,
      text: `${JSON.stringify(body, null, 2)}\n`,
      why: path === ".mcp.json" ? "the naive MCP server, the one door a write goes through" : "the settings that make Claude Code itself refuse a direct edit to the store",
    });
  }
  out.push({ path: CURSOR_RULE, text: cursorRule(input), why: "the same rules for Cursor, always applied" });
  return out;
}

const marker = (dir: string) => join(dir, MARKER);

/** What the last install wrote, by path, with the sha256 it wrote, or nothing when there is no marker. A marker that
 *  is there but is not readable JSON fails: it is the store's own file, so a person deletes it and runs again rather
 *  than have an install treat its own files as a person's and leave a dropped function's rules behind. */
export const lastInstall = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<Record<string, string>, IoError | ParseError, "naive/VentureFs"> {
  const body = yield* Effect.catchTag(readJson(marker(dir)), "NotFound", () => Effect.succeed(null));
  const files = body && typeof body === "object" && !Array.isArray(body) ? (body as { files?: unknown }).files : null;
  if (!files || typeof files !== "object" || Array.isArray(files)) return {} as Record<string, string>;
  return Object.fromEntries(Object.entries(files as Record<string, unknown>).filter(([, v]) => typeof v === "string")) as Record<string, string>;
});

/** Reads the business and works out every rules file it should hold. */
export const readRules = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<RuleFile[], Refused | IoError | NotFound | ParseError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const layout = layoutOf(dir);
  if (layout !== "hidden") return yield* Effect.fail(new Refused({
    rule: "layout-not-hidden",
    message: `${dir} is on the ${layout} layout, where the records are the folder a person opens, so there is no function folder to put rules in`,
    hint: "Move it with naive upgrade --layout hidden, which puts the whole store under .naive/, and the rules are written then.",
  }));
  const file = ventureFile(dir, "venture.json");
  if (!(yield* fs.exists(file))) return yield* Effect.fail(new Refused({
    rule: "no-venture",
    message: `${dir} is no business folder: it holds no venture record`,
    hint: "Start one with naive new, or pass the folder of a business.",
  }));
  const venture = (yield* readJson(file)) as { name?: unknown; id?: unknown; phase?: unknown; departments?: unknown };
  const functions = Array.isArray(venture.departments) ? venture.departments.filter((d): d is string => typeof d === "string") : [];
  const business = typeof venture.name === "string" && venture.name ? venture.name : typeof venture.id === "string" ? venture.id : "this business";
  const phase = typeof venture.phase === "string" ? venture.phase : "discovery";
  // The places to protect are the business's record and log files, plus the places the rules files themselves sit in:
  // a function folder holds only derived pages and its own rules, so an agent changes it by writing the record and
  // never the file, and an agent that could rewrite .claude/settings.json or an AGENTS.md could lift its own rules.
  // The paths come from the same table, planned once with no places, so the two can never drift; planning them here
  // is also what makes one install settle, instead of the next one widening the deny list to what this one wrote.
  const plan = { business, phase, functions, abs: resolve(dir) };
  const paths = rulesFor({ ...plan, places: [] }).map((f) => f.path);
  const places = yield* Effect.sync(() => protectedPlaces([...placesOf(dir), ...paths]));
  return rulesFor({ ...plan, places });
});

/** What one tracked write did, file by file. */
export type Tracked = Pick<Installed, "wrote" | "current" | "kept" | "removed">;

/**
 * Writes `files` into the business folder by the marker's rule: a file whose words have not changed is left alone; a
 * file a person wrote, or changed after an install wrote it, is kept and said so; a file the marker names that `owns`
 * covers and that is no longer wanted is removed when nobody changed it, with the folder it emptied. The marker keeps
 * every entry `owns` does not cover as it was, so two installs that each own their own files share one marker.
 */
export const writeTracked = Effect.fnUntraced(function* (dir: string, files: readonly RuleFile[], { at, owns }: { at: string; owns: (path: string) => boolean }): Effect.fn.Return<Tracked, IoError | ParseError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const mine = yield* lastInstall(dir);
  const wrote: string[] = [], current: string[] = [], kept: { path: string; why: string }[] = [], removed: string[] = [];
  const want = new Set(files.map((f) => f.path));
  const now: Record<string, string> = Object.fromEntries(Object.entries(mine).filter(([path]) => !owns(path) && !want.has(path)));
  for (const f of files) {
    const path = join(dir, f.path);
    const held = yield* heldText(path);
    if (held === f.text) { current.push(f.path); now[f.path] = sha(f.text); continue; }
    if (held !== null && mine[f.path] !== sha(held)) {
      // A business moved onto this layout holds the AGENTS.md it already had, which says nothing about the store, so
      // the one kept file whose words matter is named with what to do about it.
      const theirs = mine[f.path] ? "a person changed it after the last install, so it is theirs now" : "it was there before any install, so it is a person's own file";
      kept.push({ path: f.path, why: f.path === "AGENTS.md" ? `${theirs}; ${KEPT_ROOT}` : theirs });
      if (mine[f.path]) now[f.path] = mine[f.path];
      continue;
    }
    yield* fs.writeText(path, f.text);
    wrote.push(f.path);
    now[f.path] = sha(f.text);
  }
  for (const [path, was] of Object.entries(mine).sort()) {
    if (want.has(path) || !owns(path)) continue;
    const held = yield* heldText(join(dir, path));
    if (held === null) continue;
    if (sha(held) !== was) { kept.push({ path, why: "no longer needed, but a person changed it, so it is kept" }); now[path] = was; continue; }
    yield* fs.remove(join(dir, path));
    removed.push(path);
  }
  // A folder this install emptied goes with its file, so a function the business stopped running leaves nothing behind.
  for (const path of removed) {
    let folder = path.includes("/") ? path.replace(/\/[^/]*$/, "") : "";
    while (folder && !(yield* fs.list(join(dir, folder))).length) {
      yield* fs.remove(join(dir, folder));
      folder = folder.includes("/") ? folder.replace(/\/[^/]*$/, "") : "";
    }
  }
  yield* fs.writeText(marker(dir), `${JSON.stringify({ says: MARKER_SAYS, at, files: Object.fromEntries(Object.entries(now).sort()) }, null, 2)}\n`);
  return { wrote, current, kept, removed } satisfies Tracked;
});

/**
 * Writes the rules files into the business folder through writeTracked, owning every file the marker names: a file
 * this install wrote and no longer wants, such as a dropped function's AGENTS.md, is removed when nobody changed it.
 * Refused on any layout but hidden. Named, so one install is one span in the business's trace (EE-121) with every
 * read and write of it inside.
 */
export const installRules = Effect.fn("installRules")(function* (dir: string, { at = nowIso() }: { at?: string } = {}): Effect.fn.Return<Installed, Refused | IoError | NotFound | ParseError, "naive/VentureFs"> {
  const files = yield* readRules(dir);
  const done = yield* writeTracked(dir, files, { at, owns: () => true });
  return { folder: dir, files, ...done } satisfies Installed;
});

/** The two files the harness settings are: Claude Code's project settings and the MCP file. */
export const HARNESS_FILES = [".claude/settings.json", ".mcp.json"] as const;

/**
 * Installs the settings `naive sandbox claude-code` prints (engine/harness-sandbox.ts), so the harness itself refuses
 * a direct write to a record, through writeTracked and the same marker, owning only its two files. On the hidden
 * layout those two files are part of the rules install, which acts as the person, so a plain install is installRules
 * and an install for a worker or an element is refused there: a worker runs in its own sandbox (naive workers sandbox
 * sync), not in the folder a person opens. On every other layout it writes the two files, with `.claude/` and
 * `.mcp.json` themselves among the denied places, so an agent cannot lift its own settings. Codex reads
 * ~/.codex/config.toml, a machine-level file outside the business folder, so it is refused and only printed.
 */
export const installSandbox = Effect.fn("installSandbox")(function* (dir: string, { harness, worker, element, at = nowIso() }: { harness: string; worker?: string; element?: string; at?: string }): Effect.fn.Return<Installed, Refused | IoError | NotFound | ParseError, "naive/VentureFs"> {
  if (harness !== "claude-code") return yield* Effect.fail(new Refused({
    rule: "sandbox-install-harness",
    message: harness === "codex"
      ? "Codex reads its sandbox and MCP settings from ~/.codex/config.toml, a machine-level file outside the business folder, so naive installs nothing for it"
      : `no harness ${harness} to install settings for`,
    hint: harness === "codex" ? "Run naive sandbox codex without --install and copy what it prints into your Codex config." : "Install claude-code, or print codex with naive sandbox codex.",
  }));
  if (layoutOf(dir) === "hidden") {
    if (worker || element) return yield* Effect.fail(new Refused({
      rule: "sandbox-install-hidden",
      message: "on the hidden layout the business folder's harness settings are the rules install's, which acts as the person who opens the folder, so they are not installed for one worker or one element",
      hint: "Run naive sandbox claude-code --install with neither flag, or run the worker in its own sandbox with naive workers sandbox sync.",
    }));
    return yield* installRules(dir, { at });
  }
  const r = yield* Effect.sync(() => sandboxFor(dir, harness, { ...(worker ? { worker } : {}), ...(element ? { element } : {}) }));
  if (!r.ok) return yield* Effect.fail(new Refused({ rule: "sandbox-install", message: r.error ?? "the settings could not be worked out", hint: "Fix what the message names and run it again." }));
  const places = [...new Set([...r.places, ".claude/", ".mcp.json"])].sort();
  const files: RuleFile[] = Object.entries(claudeCode(resolve(dir), places, r.actor)).map(([path, body]) => ({
    path,
    text: `${JSON.stringify(body, null, 2)}\n`,
    why: path === ".mcp.json" ? "the naive MCP server, the one door a write goes through" : "the settings that make Claude Code itself refuse a direct edit to a record",
  }));
  const owned = new Set<string>(HARNESS_FILES);
  const done = yield* writeTracked(dir, files, { at, owns: (path) => owned.has(path) });
  return { folder: dir, files, ...done } satisfies Installed;
});

/** What one install did, as a person reads it: one line, then every file it did not write and why. */
export function rulesReport(r: Installed): string[] {
  const out = [`naive rules: ${r.files.length} ${r.files.length === 1 ? "file" : "files"} of rules for the agents working here (wrote ${r.wrote.length}, left ${r.current.length} unchanged${r.removed.length ? `, removed ${r.removed.length}` : ""}).`];
  for (const k of r.kept) out.push(`  yours, left as it is, ${k.path}: ${k.why}`);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const flag = (n: string): string | undefined => { const i = args.indexOf(n); return i < 0 ? undefined : args[i + 1]; };
  const valued = new Set(["--worker", "--element", "--sandbox"]);
  const dir = args.find((a, i) => !a.startsWith("--") && !valued.has(args[i - 1] ?? ""));
  if (!dir) {
    console.error("usage: node packages/naive/src/interfaces/rules.ts <venture dir> [--sandbox claude-code [--worker <id> | --element <id>]] [--json]");
    process.exit(2);
  }
  const harness = flag("--sandbox");
  const install = harness === undefined ? installRules(dir) : installSandbox(dir, { harness, worker: flag("--worker"), element: flag("--element") });
  // On this business's own runtime, so the work's spans go to its trace files (EE-121).
  await runVenture(dir, Effect.map(install, (r) => {
    // The files themselves are on disk, so --json lists where each one went and leaves its words out.
    if (args.includes("--json")) console.log(JSON.stringify({ ...r, files: r.files.map((f) => ({ path: f.path, why: f.why })) }, null, 2));
    else for (const line of rulesReport(r)) console.log(line);
  }));
}
