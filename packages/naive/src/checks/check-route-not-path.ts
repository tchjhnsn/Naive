#!/usr/bin/env node
// Route, not path (docs/design/AGENT_STACK_2026-12-01.md section 12, tier 1): an agent writes a record through the
// router, so the words that tell an agent what to write name the route, never the file. Skills (SKILL.md), function
// agents (agent.md) and the harness adapters are read clause by clause; a clause where a write verb comes before a
// record file a write route serves, and names neither that route nor a naive or mentura command, fails, with the route to name. The
// file may stay in the line beside the route, for a reader who wants to find it.
//
//   node packages/naive/src/checks/check-route-not-path.ts [--root <dir>] [--json]
//
// It reads words, so it is a lint: a clause that only mentions a file, with no write verb before it, passes,
// and a write described without a verb is not caught (not built).
//
// The files are read through VentureFs (EE-125), and the CLI runs that one Effect at the edge.

import { Effect } from "effect";
import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { CannotRun } from "../core/effect/errors.ts";
import { VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { globRegExp } from "../records/index.ts";
import { routes } from "../records/routes/routes.ts";

export type Finding = { file: string; line: number; path: string; routes: string[]; text: string };
export type WriteRoute = { route: string; files: readonly string[] };

const WRITE = /\b(write|writes|writing|written|edit|edits|create|creates|save|saves|update|updates|append|appends)\b/i;
const COMMAND = /\b(mentura|naive) [a-z]/;
const PATH = /[a-z0-9_.-]+(?:\/[a-z0-9_.<>*[\]{}-]+)+\.(?:json|jsonl|md)\b/gi;
/** A placeholder in a path (`<id>`, `[id]`, `{id}`, `*`) stands for one path segment's worth of name. */
const concrete = (p: string): string => p.replace(/<[^>]*>|\[[^\]]*\]|\{[^}]*\}|\*/g, "x");

/** The record routes that take a write, each with the files it serves. */
export function writeRoutes(): WriteRoute[] {
  return routes().filter((r) => r.kind === "record" && r.actions.includes("write") && (r.files ?? []).length > 0).map((r) => ({ route: r.route, files: r.files ?? [] }));
}

/** The findings in one file's text. Pure. */
export function findingsIn(file: string, text: string, table: readonly WriteRoute[]): Finding[] {
  const matchers = table.map((r) => ({ route: r.route, res: r.files.map((f) => globRegExp(f)) }));
  const out: Finding[] = [];
  text.split("\n").forEach((line, i) => {
    if (COMMAND.test(line)) return;
    // A route counts only where the line names it outside a file path, since marketing/brand.json holds marketing/brand.
    const words = line.replace(PATH, " ");
    // The verb must come before the file in the same clause: "writes x.json" fails, "reads x.json; writes a brief" and
    // "if x.json names a CRM, write a pointer" pass.
    for (const clause of line.split(/;|\.\s/)) {
      for (const m of clause.matchAll(PATH)) {
        if (!WRITE.test(clause.slice(0, m.index))) continue;
        const path = m[0], p = concrete(path);
        const serving = matchers.filter((x) => x.res.some((re) => re.test(p))).map((x) => x.route);
        if (!serving.length || serving.some((r) => words.includes(r.replace(/\/\[id\]$/, "")))) continue;
        out.push({ file, line: i + 1, path, routes: serving, text: line.trim() });
      }
    }
  });
  return out;
}

/** The files the check reads, by path from the root: every tracked SKILL.md and agent.md, and the harness adapters. */
export function filesUnder(root: string): string[] {
  const tracked = execFileSync("git", ["ls-files", "*SKILL.md", "*agent.md", "packages/naive/src/interfaces/adapters/*.json"], { cwd: root, encoding: "utf8" });
  return tracked.split("\n").filter((f) => f && !f.startsWith("repos/")).sort();
}

/** Every finding in the skills, function agents and harness adapters of the repository at root. */
export const checkRouteNotPath = Effect.fn("checkRouteNotPath")(function* (root: string): Effect.fn.Return<{ files: string[], findings: Finding[] }, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const table = writeRoutes();
  const files = filesUnder(root);
  const findings: Finding[] = [];
  for (const f of files) {
    const text = yield* fs.readText(join(root, f)).pipe(Effect.mapError((e) => new CannotRun({ message: e.message, cause: e })));
    findings.push(...findingsIn(f, text, table));
  }
  return { files, findings };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const i = argv.indexOf("--root");
  const root = resolve(i < 0 ? new URL("../../../../", import.meta.url).pathname : argv[i + 1] ?? ".");
  await runMain(Effect.map(checkRouteNotPath(root), ({ files, findings }) => {
    if (argv.includes("--json")) console.log(JSON.stringify({ files: files.length, findings }, null, 2));
    else {
      for (const f of findings) console.log(`FAIL  ${f.file}:${f.line}: ${f.path} is written through ${f.routes.join(" or ")}: name the route, not the file`);
      console.log(`${findings.length ? "fail" : "pass"}  route, not path: ${files.length} skills, agents and adapters read, ${findings.length} lines name a record file to write instead of its route`);
    }
    if (findings.length) process.exitCode = 1;
  }));
}
