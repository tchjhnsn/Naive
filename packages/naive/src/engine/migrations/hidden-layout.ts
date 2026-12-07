// Moves a venture onto the hidden layout (docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 4,
// shape B): the whole store goes under .naive/, so the folder a person opens holds the rules for agents and
// nothing else. Only the files move: every record keeps its logical path (foundation/problem.json stays
// foundation/problem.json to the router, the provenance log and every citation), because
// packages/naive/src/core/venture-paths.ts resolves it under .naive/ once the venture record says the layout is
// hidden. So the old routes and paths keep working with no alias table, as they did for the src layout.
//
// It works from any earlier layout. venture.json moves to .naive/business.json and naive.config.json to
// .naive/config.json, so neither is a file a person has to see. A structured venture's k-base/ and meta/ empty
// out, and its profile keeps its README.md, as venture.json says. A nested venture moves whole, by its logical
// path, the way the src layout moves one. A venture already on the hidden layout is left alone.
//
// What does not see a hidden venture yet: every checker, lint and CLI that finds a venture by a venture.json at
// the top of the folder (166 files hold that path today). The router finds one, so reads, writes, provenance,
// the blob store and sync work; `naive check` does not. Moving those callers onto `isVentureDir` and
// `ventureFile` is not built.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { BUSINESS, HIDDEN, PACKAGE_FUNCTION, RECORDS, hiddenPath, isVentureDir, layoutOf, logical, logicalFiles, physical } from "../../core/venture-paths.ts";
import { git } from "../../core/runtime.ts";

/** The part of the upgrade context this migration uses; naive upgrade --layout passes dry for --check. */
type Ctx = { dry?: boolean; escalate(msg: string): void; note(msg: string): void };

export const id = "hidden-layout";
export const describe = "Moves a venture onto the hidden layout: the whole store under .naive/, with the rules for agents the only thing a person sees (the business folder, 2026-12-06)";

/** Remove the folders a move emptied, deepest first, never the venture folder itself. */
function prune(dir: string, sub: string): void {
  const d = join(dir, sub);
  if (!existsSync(d) || !statSync(d).isDirectory()) return;
  for (const e of readdirSync(d)) prune(dir, join(sub, e));
  if (!readdirSync(d).length) rmdirSync(d);
}

export function apply(dir: string, ctx: Ctx) {
  if (layoutOf(dir) === "hidden") return;
  const from = layoutOf(dir);
  const tracked = (p: string) => git("moving a tracked file with git mv", ["ls-files", "--error-unmatch", p], { cwd: dir, stdio: "pipe" }).status === 0;
  // Where each file is now, by its logical path, read before the venture record names the new layout.
  const files = logicalFiles(dir).filter((l) => !l.startsWith(".git/"));
  const before = new Map(files.map((l) => [l, physical(dir, l)]));
  // A nested venture (a folder with its own venture record, such as portfolio/kilnworks) moves whole, by its
  // logical path, so it ends up inside the parent's store with the parent's other records.
  const nested: string[] = [];
  const walk = (sub: string) => {
    for (const e of readdirSync(join(dir, sub), { withFileTypes: true })) {
      if (!e.isDirectory() || e.name === ".git" || e.name === "node_modules" || e.name === HIDDEN) continue;
      const rel = sub ? `${sub}/${e.name}` : e.name;
      if (isVentureDir(join(dir, rel))) nested.push(rel); else walk(rel);
    }
  };
  walk("");
  const moves: [string, string][] = [];
  for (const was of nested) {
    const to = hiddenPath(logical(dir, was));
    if (to !== was) { if (existsSync(join(dir, to))) ctx.escalate(`${to} already exists, so ${was} stayed where it is; move it yourself`); else moves.push([was, to]); }
  }
  for (const [l, was] of before) {
    const to = hiddenPath(l);
    if (to === was) continue;
    if (l === "profile.md" && was === "README.md") continue; // a structured venture's profile stays README.md, as venture.json says
    if (existsSync(join(dir, to))) { ctx.escalate(`${to} already exists, so ${was} stayed where it is; move it yourself`); continue; }
    moves.push([was, to]);
  }
  if (!ctx.dry) {
    for (const [was, to] of moves) {
      mkdirSync(dirname(join(dir, to)), { recursive: true });
      if (!(tracked(was) && git("moving a tracked file with git mv", ["mv", was, to], { cwd: dir, stdio: "pipe" }).status === 0)) renameSync(join(dir, was), join(dir, to));
    }
    for (const top of [...new Set(moves.map(([was]) => was.split("/")[0]))]) prune(dir, top);
    // A package folder with no files yet moves too, so what the founder had stays where the new layout puts it.
    for (const pkg of Object.keys(PACKAGE_FUNCTION)) {
      if (!existsSync(join(dir, pkg)) || !statSync(join(dir, pkg)).isDirectory()) continue;
      prune(dir, pkg);
      if (!existsSync(join(dir, pkg))) mkdirSync(join(dir, hiddenPath(pkg)), { recursive: true });
    }
    mkdirSync(join(dir, RECORDS), { recursive: true });
    // The venture record moved with the rest, so the layout is written where it now sits, by its physical path:
    // layoutOf reads .naive/business.json once the top of the folder holds no venture.json.
    const vfile = join(dir, BUSINESS);
    const v = JSON.parse(readFileSync(vfile, "utf8"));
    v.layout = "hidden";
    // A structured venture keeps its org chart in venture.json functions (EE-086), so the hidden layout reads it there too.
    if (from === "structured" && v.functions === undefined) v.functions = {};
    writeFileSync(vfile, JSON.stringify(v, null, 2) + "\n");
  }
  const folders = [...new Set(moves.map(([, to]) => `${to.startsWith(`${RECORDS}/`) ? RECORDS : to.split("/").slice(0, 2).join("/")}/`))].sort();
  ctx.note(`moved ${moves.length} entries from the ${from} layout into ${folders.join(", ") || "nothing"}`);
  ctx.note(`${BUSINESS}: layout hidden`);
  ctx.note("the router, provenance, the blob store and sync read this layout; every checker and lint that looks for a venture.json at the top of the folder does not see it yet");
}
