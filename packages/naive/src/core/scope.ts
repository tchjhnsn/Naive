// The scope levels (EE-264): how far a setting, a rule or a record reaches.
//
//   global   the workspace (naive-workspace.json): the tenant, one builder's whole instance of the system
//   project  a venture (venture.json): a resource in a resource hierarchy, and a venture may hold ventures
//   local    a working copy or a session: this checkout, this run
//
// The ids are the words a configuration scope already carries, global and local as in `git config --global`
// and `--local`, with project the resource hierarchy's own name for the level that holds the work. SCOPE_NAME
// gives Naive's own word for each, because a founder and an agent say workspace and venture, never global and
// project. Settings flow down a level and a lower level may tighten a rule but never loosen it; that rule is on
// the levels, and packages/naive/src/engine/workspace-rules.ts enforces it for workspace decisions over a venture's
// lint levels and fail-closed routes. Every other setting is not built.
//
// Pure but for reading whether a folder declares itself: `scopeOf` is total, so a folder that declares nothing
// is local rather than an error, which is why it stays plain and is not written as an Effect. Imports nothing
// in the repository.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Where a workspace declares itself (packages/naive/src/records/workspace.schema.json). */
export const WORKSPACE_FILE = "naive-workspace.json";

/** The three scope levels, widest first. */
export const SCOPE_LEVELS = ["global", "project", "local"] as const;

/** One scope level: global (the workspace), project (a venture) or local (a working copy or a session). */
export type ScopeLevel = (typeof SCOPE_LEVELS)[number];

/** Naive's own name for each level. */
export const SCOPE_NAME: Readonly<Record<ScopeLevel, string>> = Object.freeze({
  global: "workspace",
  project: "venture",
  local: "local",
});

// Other tools also use the name workspace.json (Nx, for one), so that file counts only when it says it is ours.
const ours = (file: string): boolean => {
  try { return JSON.parse(readFileSync(file, "utf8"))?.schema === "everything-ecosystem"; } catch { return false; }
};

/** The level dir is: global when it declares a workspace, project when it holds a venture record, else local.
 *  A folder that is both, a venture at the root of its workspace, is global, because the wider level holds the narrower.
 *  A venture on the hidden layout keeps its record at .naive/business.json, so that file counts as well; this file
 *  imports nothing in the repository, so it spells the path rather than reading BUSINESS from venture-paths.ts. */
export function scopeOf(dir: string): ScopeLevel {
  if (existsSync(join(dir, WORKSPACE_FILE)) || ours(join(dir, "workspace.json"))) return "global";
  if (existsSync(join(dir, "venture.json")) || existsSync(join(dir, ".naive", "business.json"))) return "project";
  return "local";
}
