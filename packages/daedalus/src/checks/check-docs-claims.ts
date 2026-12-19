#!/usr/bin/env node
// Checks that the docs describe only what is built. Scans docs/master/*.md,
// packages/naive/library/packages/*/playbooks/*.md, every SKILL.md and every README.md for claims in backticks and code blocks, and fails on any that the code does not have:
//
//   naive <cmd> / mentura <cmd>   the command is dispatched by packages/naive/src/interfaces/cli/naive.ts or mentura.ts
//   --flag after a naive command  the command (or the script it runs) reads that flag
//   schema/..., interface/..., purpose/..., packages/naive/library/packages/..., docs/...   the repository path exists
//   strategy/problem            a record route in the route table (packages/naive/src/records/routes/routes.ts routes())
//   [text](../other/README.md)    a relative Markdown link, inline or reference-style, resolves to a file or folder
//                                 next to the doc (HTML href and src are not checked)
//   [text](../code.ts#L3-L9)      a pinned claim: the lines still hash as they did when someone confirmed the claim
//                                 in doc-claims.lock.json (doc-pins.ts); the root AGENTS.md and CLAUDE.md are read too
//
// Venture-relative paths (k-base/, meta/, codebase/, artifacts/, ...) and placeholders (<id>) are allowed.
// A line describing something not built says "not built", or carries <!-- claim-ok: reason -->.
//
//   node packages/daedalus/src/checks/check-docs-claims.ts [--root <dir>] [files...]
//   node packages/daedalus/src/checks/check-docs-claims.ts --fix-pins --by <who>   records new pins, repins moved ones,
//                                                         drops retracted ones
//   node packages/daedalus/src/checks/check-docs-claims.ts --confirm <doc>[:<line>] --by <who>   the claim still holds for
//                                                         its lines as they are now
//   node packages/daedalus/src/checks/check-docs-claims.ts --scanned < paths   prints the repo-relative paths this linter scans
//   node packages/daedalus/src/checks/check-docs-claims.ts --code < paths      prints the changed paths the docs-required check counts as code
//   node packages/daedalus/src/checks/check-docs-claims.ts --readmes < paths   prints the README.md nearest each changed code file that
//                                                         the change leaves untouched (docs next to the code)
// Prints each failure as file:line: claim: why. Exit 1 if any.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { nowIso } from "../../../naive/src/platform/clock.ts";
import { findPins, formatLock, hashLines, LOCK, matchEntries, repin, stateOf, type LockEntry, type Pin } from "./doc-pins.ts";

const argv = process.argv.slice(2);
const valued = ["--root", "--by", "--confirm", "--lock", "--pin-root"];
const opt = (k: string) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : undefined; };
const repo = opt("--root") ?? new URL("../../../..", import.meta.url).pathname;
const only = argv.filter((a, i) => !valued.includes(a) && !valued.includes(argv[i - 1]) && a !== "--fix-pins");
const read = (p: string) => readFileSync(join(repo, p), "utf8");

const walk = (d: string): string[] => !existsSync(d) ? [] : readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.name === "node_modules" || e.name.startsWith(".") ? [] : e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
// The docs this linter scans. The docs-required CI check counts a change as docs only when it touches one of these.
// tools/repos/ holds vendored source that agents read as reference (AGENTS.md, Vendored repositories), and dist/ the compiled
// package's copies of these docs (EE-159); neither is Naive's docs.
const scanned = (r: string) => !r.startsWith("tools/repos/") && !r.startsWith("dist/") && !r.split("/").some((p) => p === "node_modules" || p.startsWith(".")) && (/^docs\/master\/[^/]+\.md$/.test(r) || /(^|\/)(SKILL|README|BUILDERS|SPEC-WRITERS|AGENTS|CLAUDE)\.md$/.test(r) || /^packages\/daedalus\/work-instructions\/.*\.md$/.test(r) || /^packages\/naive\/library\/packages\/[^/]+\/playbooks\/[^/]+\.md$/.test(r));
const stdinPaths = () => readFileSync(0, "utf8").split("\n").map((l) => l.trim()).filter(Boolean);
if (argv[0] === "--scanned") {
  for (const r of stdinPaths()) if (scanned(r)) console.log(r);
  process.exit(0);
}
// The README.md nearest a code file, searched up to its top-level folder (never the repo root README).
// Anything under a playbooks/ folder is content, not code (Torian's decision for now).
const CODE = /^(schema|interface|packages|purpose)\/(?!(?:.*\/)?playbooks\/).*(?<!\.mdx?)$/;
const nearestReadme = (r: string) => {
  for (let d = r.split("/").slice(0, -1); d.length; d.pop()) if (existsSync(join(repo, ...d, "README.md"))) return [...d, "README.md"].join("/");
  return null;
};
if (argv[0] === "--code") {
  for (const r of stdinPaths()) if (CODE.test(r)) console.log(r);
  process.exit(0);
}
if (argv[0] === "--readmes") {
  const changed = stdinPaths();
  const owed = new Set(changed.filter((r) => CODE.test(r)).map(nearestReadme).filter((r) => r && !changed.includes(r)));
  for (const r of [...owed].sort()) console.log(r);
  process.exit(0);
}
const docs = only.length ? only.map((f) => f.startsWith("/") ? f : join(repo, f)) : walk(repo).filter((f) => scanned(relative(repo, f)));

// --- What the code has ---
const naiveSrc = read("packages/naive/src/interfaces/cli/naive.ts");
const menturaSrc = read("packages/naive/src/interfaces/cli/mentura.ts");
const literals = (src: string) => new Set([...src.matchAll(/cmd === "([a-z-]+)"/g)].map((m) => m[1])
  .concat([...src.matchAll(/\[((?:"[a-z-]+",?\s*)+)\]\.includes\(cmd\)/g)].flatMap((m) => [...m[1].matchAll(/"([a-z-]+)"/g)].map((x) => x[1]))));
const naiveCmds = literals(naiveSrc);
const menturaCmds = literals(menturaSrc);
const { routes, resolve } = await import(join(repo, "packages/naive/src/records/routes/routes.ts"));
const table: { route: string }[] = routes();
const routeTop = new Set(table.map((r) => r.route.split("/")[0]));
// packages/<name> is a route alias for a venture package (packages/naive/src/router/package-routes.ts), not a folder: the
// packages live at packages/naive/library/packages/<name> (EE-116).
const packageAlias = (c: string) => /^packages\/[a-z0-9-]+$/.test(c) && existsSync(join(repo, "packages/naive/library", c, "package.json"));
const isRoute = (c: string) => !!resolve(c.replace(/<[^>]+>/g, "x")).r || table.some((r) => r.route === c.replace(/<[^>]+>/g, "[id]")) || packageAlias(c);

// The flags a naive command reads: in naive.ts's branch for it and in the scripts that branch runs.
// Only flag definitions count: a literal --name, or a name passed to a flag reader. Any other string is not a flag.
const flagWords = (src: string) => new Set([...src.matchAll(/--([a-z][a-z-]*)/g), ...src.matchAll(/(?<![\w.])(?:opt|flag|has|pass)\(\s*"([a-z][a-z-]*)"/g)].map((m) => m[1]));
const branchOf = (cmd: string) => {
  const lines = naiveSrc.split("\n");
  const start = lines.findIndex((l) => new RegExp(`cmd === "${cmd}"`).test(l) && /if \(/.test(l));
  if (start < 0) return "";
  const end = lines.findIndex((l, i) => i > start && /^(\} )?else|^\}/.test(l));
  return lines.slice(start, end < 0 ? undefined : end).join("\n").replaceAll("${cmd}", cmd);
};
const fnSrc = (name: string) => { const m = naiveSrc.match(new RegExp(`(?:async )?function ${name}\\([\\s\\S]*?\\n\\}`)); return m ? m[0] : ""; };
const flagCache: Record<string, Set<string>> = {};
function flagsOf(cmd: string) {
  if (flagCache[cmd]) return flagCache[cmd];
  const branch = branchOf(cmd);
  let src = branch + [...branch.matchAll(/\b([a-zA-Z]+)\(here\(\)\)|\b(dev|check|info)\(/g)].map((m) => fnSrc(m[1] ?? m[2])).join("\n") + fnSrc("here");
  // A branch names the script it runs, which since EE-087 may be .ts or .mjs, and a script's own flag readers count.
  for (const [, s] of branch.matchAll(/"((?:schema|interface|packages\/naive\/src\/[a-z]+)\/[^"]+\.(?:mjs|ts))"/g)) if (existsSync(join(repo, s))) src += read(s);
  for (const [, s] of branch.matchAll(/`((?:schema|packages\/naive\/src\/[a-z]+)\/[^`]+\.(?:mjs|ts))`/g)) if (existsSync(join(repo, s))) src += read(s);
  return (flagCache[cmd] = flagWords(src));
}

// --- The claims ---
const REPO_DIRS = ["scripts", "tools", "company", ".github", "packages", "docs", "schema", "interface", "purpose"];
const MCP_METHODS = new Set(["tools/list", "tools/call"]);
const VENTURE = /^(k-base|meta|codebase|artifacts|raw|inbox|founder|_drafts|_private|my-|\.release|\.naive|operations|evidence)\b/;
const failures: string[] = [];
let claims = 0;
const fail = (f: string, n: number, claim: string, why: string) => failures.push(`${relative(repo, f)}:${n}: ${claim}: ${why}`);

function checkCommand(f: string, n: number, line: string) {
  for (const m of line.matchAll(/(?:^|[\s`(|;&$])(?:npx )?(naive|mentura) ([a-z][a-z-]*)((?:\s+(?:"[^"]*"|'[^']*'|<[^>]+>|\[[^\]]*\]|[^\s`|;&#]+))*)/g)) {
    const [, bin, cmd, tail] = m;
    claims++;
    if (bin === "naive") {
      // naive runs every mentura command it does not have itself (naive.ts), and naive help lists both.
      if (!naiveCmds.has(cmd)) { if (cmd !== "help" && !menturaCmds.has(cmd) && !routeTop.has(cmd) && !isRoute(cmd) && cmd !== "venture") fail(f, n, `naive ${cmd}`, "neither packages/naive/src/interfaces/cli/naive.ts nor mentura.ts has such a command"); continue; }
      const known = flagsOf(cmd);
      for (const [, fl] of (tail ?? "").replace(/"[^"]*"|'[^']*'|\[[^\]]*\]/g, (s) => s.startsWith("[") ? s.slice(1, -1) : "").matchAll(/(?:^|\s)--([a-z][a-z-]*)/g)) {
        claims++;
        if (!known.has(fl)) fail(f, n, `naive ${cmd} --${fl}`, `naive ${cmd} never reads --${fl}`);
      }
    } else if (!menturaCmds.has(cmd) && !routeTop.has(cmd) && !isRoute(cmd) && cmd !== "venture") fail(f, n, `mentura ${cmd}`, "packages/naive/src/interfaces/cli/mentura.ts has no such command or route");
  }
}

const INLINE_LINK = /\]\(\s*(?:<([^>\n]+)>|((?:[^()\s]|\([^()\s]*\))+))(?:\s+(?:"[^"]*"|'[^']*'|\([^)]*\)))?\s*\)/g;
const LINK_DEFINITION = /^ {0,3}\[(?!\^)[^\]]+\]:\s*(?:<([^>\n]+)>|(\S+))/g;

function checkLink(f: string, n: number, t: string) {
  if (/^([a-z][a-z0-9+.-]*:|#|\/)/i.test(t)) return;
  claims++;
  let path;
  try { path = decodeURIComponent(t.split(/[?#]/)[0]); } catch { return fail(f, n, t, "the link has malformed percent-encoding"); }
  const to = join(f, "..", path);
  const targets = f.endsWith(".mdx") ? [to, `${to}.mdx`, join(to, "index.mdx")] : [to];
  if (!targets.some((x) => existsSync(x))) fail(f, n, t, "the link points at nothing");
}

function checkInline(f: string, n: number, c: string) {
  c = c.trim();
  if (/^(naive|mentura|npx) /.test(c)) return checkCommand(f, n, c);
  const top = c.split("/")[0];
  if (REPO_DIRS.includes(top) && c.includes("/") && !/[<*{$\s]/.test(c) && !MCP_METHODS.has(c)) {
    claims++;
    const clean = c.replace(/[#:].*$/, "");
    if (![join(repo, clean), join(dirname(f), clean)].some((p) => existsSync(p)) && !isRoute(c.replace(/\.(json|md)$/, ""))) fail(f, n, c, "no such file in the repository, and not a route");
    return;
  }
  if (VENTURE.test(c) || /[<\s.@:]/.test(c)) return;
  if (/^[a-z][a-z0-9-]*(\/[a-z0-9-]+|\/\[id\])+$/.test(c) && routeTop.has(top)) {
    claims++;
    if (!isRoute(c)) fail(f, n, c, "not a route in the route table (packages/naive/src/records/routes/routes.ts)");
  }
}

for (const f of docs) {
  const lines = readFileSync(f, "utf8").split("\n");
  let fence: string | null = null;
  lines.forEach((line, i) => {
    const n = i + 1;
    if (/^\s*(```|~~~)/.test(line)) { fence = fence ? null : line.trim().slice(3) || "text"; return; }
    if (/claim-ok:|not built/i.test(line)) return;
    if (fence) { if (!/^(json|ts|js|tsx|jsx|yaml|mermaid)$/.test(fence)) checkCommand(f, n, line); return; }
    for (const [, c] of line.matchAll(/`([^`\n]+)`/g)) checkInline(f, n, c);
    const prose = line.replace(/`[^`\n]+`/g, "");
    for (const [, angled, bare] of [...prose.matchAll(INLINE_LINK), ...prose.matchAll(LINK_DEFINITION)]) checkLink(f, n, angled ?? bare);
  });
}

// --- Pinned claims (doc-pins.ts) ---
// The scanned docs plus the root AGENTS.md and CLAUDE.md, whose claims are the ones agents act on. Pins resolve
// from --pin-root (the repository by default), so a test can pin files in a folder of its own.
const pinRoot = opt("--pin-root") ?? repo;
const pinDocs = [...new Set([...docs, ...(only.length ? [] : ["AGENTS.md", "CLAUDE.md"].map((d) => join(repo, d)).filter((d) => existsSync(d)))])];
const lockFile = opt("--lock") ?? join(pinRoot, LOCK);
const lock: LockEntry[] = existsSync(lockFile) ? JSON.parse(readFileSync(lockFile, "utf8")) : [];
const confirmAt = opt("--confirm");
const fixing = argv.includes("--fix-pins");
// Every write to the lock names who stands behind it.
const byArg = opt("--by");
if ((fixing || confirmAt) && (!byArg || byArg.startsWith("--"))) {
  console.error(`${fixing ? "--fix-pins" : "--confirm"} needs --by <who>: the lock records who confirmed each claim`);
  process.exit(2);
}
const by = byArg ?? "";
const scannedDocs = new Set(docs);
const pins: Pin[] = [];
const texts = new Map<string, string[]>();
for (const f of pinDocs) {
  const doc = relative(pinRoot, f);
  if (doc.startsWith("..")) continue;
  const text = readFileSync(f, "utf8");
  texts.set(doc, text.split("\n"));
  pins.push(...findPins(doc, text));
}
const fileLines = (t: string) => existsSync(join(pinRoot, t)) ? readFileSync(join(pinRoot, t), "utf8").split("\n") : null;
let commit: string | null = null;
try { commit = execFileSync("git", ["rev-parse", "--short", "HEAD"], { cwd: pinRoot, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || null; } catch { commit = null; }
const record = (p: Pin, file: string[], lines: [number, number]): LockEntry =>
  ({ doc: p.doc, claim: p.claim, target: p.target, lines, sha256: hashLines(file.slice(lines[0] - 1, lines[1])), confirmed: { by, at: nowIso().replace(/\.\d+Z$/, "Z"), commit } });
const matched = matchEntries(pins, lock);
const next = new Map<LockEntry, LockEntry | null>(lock.map((e) => [e, e]));
const added: LockEntry[] = [];
const warnings: string[] = [];
const repins: { pin: Pin; lines: [number, number] }[] = [];
let fresh = 0;
for (const p of pins) {
  // A pin in a scanned doc was already counted as a relative link; the root AGENTS.md and CLAUDE.md were not.
  if (!scannedDocs.has(join(pinRoot, p.doc))) claims++;
  const entry = matched.get(p);
  const file = fileLines(p.target);
  const at = `${p.doc}:${p.docLine}`;
  const name = `${p.target}#L${p.lines[0]}-L${p.lines[1]}`;
  if (confirmAt && (confirmAt === p.doc || confirmAt === at) && file && p.lines[1] <= file.length) {
    const e = record(p, file, p.lines);
    if (entry) next.set(entry, e); else added.push(e);
    console.log(`confirmed ${at} -> ${name} (by ${by})`);
    continue;
  }
  const st = stateOf(p, entry, file);
  if (st.kind === "fresh") { fresh++; continue; }
  if (st.kind === "moved") {
    if (fixing && entry) {
      repins.push({ pin: p, lines: st.lines });
      next.set(entry, { ...entry, claim: p.claim, lines: st.lines });
      console.log(`repinned ${at} to ${p.target}#L${st.lines[0]}-L${st.lines[1]}`);
    } else warnings.push(`${at}: moved ${name} is now at lines ${st.lines[0]}-${st.lines[1]}; run with --fix-pins`);
    continue;
  }
  if (st.kind === "unlocked" && fixing && file && p.lines[1] <= file.length) {
    added.push(record(p, file, p.lines));
    console.log(`recorded ${at} -> ${name} (by ${by})`);
    continue;
  }
  const why = st.kind === "stale" && st.rescoped ? "the pin's range is not the range that was confirmed; read the new lines, then confirm (--confirm <doc>:<line> --by <you>) or put the range back"
    : st.kind === "stale" ? "the lines changed since the claim was confirmed; read them, then confirm (--confirm <doc>:<line> --by <you>), revise or retract the claim"
    : st.kind === "broken" ? `${st.why}; revise or retract the claim`
    : "the pin is not in doc-claims.lock.json; run with --fix-pins --by <you>";
  fail(join(pinRoot, p.doc), p.docLine, `${st.kind} ${name}`, why);
}
// A lock entry for a doc in scope that no pin answers to was retracted.
const scope = new Set(texts.keys());
const used = new Set(matched.values());
for (const e of lock) if (scope.has(e.doc) && !used.has(e)) {
  if (fixing) { next.set(e, null); console.log(`dropped ${e.doc}: it no longer pins ${e.target}#L${e.lines[0]}-L${e.lines[1]}`); }
  else warnings.push(`${e.doc}: no longer pins ${e.target}#L${e.lines[0]}-L${e.lines[1]}; run with --fix-pins to drop its lock entry`);
}
// Repins on one line run right to left, so each pin's column still points at its link.
for (const { pin, lines } of repins.sort((a, b) => b.pin.col - a.pin.col)) {
  const text = texts.get(pin.doc)!;
  text[pin.docLine - 1] = repin(text[pin.docLine - 1], pin, lines);
}
if (fixing || confirmAt) {
  for (const [doc, lines] of texts) { const f = join(pinRoot, doc); const text = lines.join("\n"); if (text !== readFileSync(f, "utf8")) writeFileSync(f, text); }
  writeFileSync(lockFile, formatLock([...[...next.values()].filter((e): e is LockEntry => e !== null), ...added]));
}

for (const x of warnings) console.log(`warn  ${x}`);
for (const x of failures) console.log(x);
console.log(`${failures.length ? "FAIL" : "pass"}  ${claims} claims in ${docs.length} docs checked against the code, ${pins.length} pinned to lines (${fresh} fresh)${failures.length ? `, ${failures.length} failing` : ""}`);
process.exit(failures.length ? 1 : 0);
