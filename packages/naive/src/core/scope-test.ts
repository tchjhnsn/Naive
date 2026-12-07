// Tests the scope levels (packages/naive/src/core/scope.ts, EE-264): which level a folder is, that every level
// has a Naive name, and that the two record schemas carrying a level agree with the levels themselves, so
// renaming one half breaks here instead of drifting.
//
//   node packages/naive/src/core/scope-test.ts

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Venture, Workspace } from "../records/types/records.d.ts";
import { SCOPE_LEVELS, SCOPE_NAME, scopeOf, WORKSPACE_FILE } from "./scope.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
  if (!ok) failed++;
};

const tmp = mkdtempSync(join(tmpdir(), "naive-scope-test-"));
// A folder holding the files named, each with the JSON given.
const folder = (name: string, files: Record<string, unknown>): string => {
  const dir = join(tmp, name);
  mkdirSync(dir, { recursive: true });
  for (const [file, body] of Object.entries(files)) writeFileSync(join(dir, file), JSON.stringify(body, null, 2) + "\n");
  return dir;
};
const workspace = { schema: "everything-ecosystem", schema_version: "0.1.0", ventures: [] };
const venture = { id: "one", name: "one", parent: null, phase: "discovery", owner: "self", status: "active", layers: {} };

expect("a folder declaring a workspace is global", scopeOf(folder("ws", { [WORKSPACE_FILE]: workspace })) === "global");
expect("the earlier workspace.json counts when it says it is ours", scopeOf(folder("old-ws", { "workspace.json": workspace })) === "global");
expect("another tool's workspace.json does not", scopeOf(folder("nx", { "workspace.json": { version: 2, projects: {} } })) === "local");
expect("a folder holding a venture.json is project", scopeOf(folder("venture", { "venture.json": venture })) === "project");
expect("a venture at the root of its workspace is global, the wider level", scopeOf(folder("both", { [WORKSPACE_FILE]: workspace, "venture.json": venture })) === "global");
// A venture on the hidden layout keeps its record in the hidden store, so the folder a person opens holds no venture.json.
const hidden = folder("hidden", {});
mkdirSync(join(hidden, ".naive"), { recursive: true });
writeFileSync(join(hidden, ".naive/business.json"), JSON.stringify({ ...venture, layout: "hidden" }, null, 2) + "\n");
expect("a venture on the hidden layout is project, from .naive/business.json", scopeOf(hidden) === "project");
expect("a folder declaring neither is local", scopeOf(folder("plain", {})) === "local");
expect("a folder that is not there is local", scopeOf(join(tmp, "missing")) === "local");
const broken = folder("broken", {});
writeFileSync(join(broken, "workspace.json"), "{ not json\n");
expect("a workspace.json that does not parse is not read as ours", scopeOf(broken) === "local");

expect("the levels are global, project and local, widest first", SCOPE_LEVELS.join(",") === "global,project,local", SCOPE_LEVELS);
expect("every level has a Naive name", SCOPE_LEVELS.every((l) => SCOPE_NAME[l]), SCOPE_NAME);
expect("the names are workspace, venture and local", SCOPE_LEVELS.map((l) => SCOPE_NAME[l]).join(",") === "workspace,venture,local", SCOPE_NAME);

// The record schemas and the levels are one thing: each schema fixes the level of the record it describes, and
// the generated types carry that, so a schema edit that renames a level fails the type gate on these two lines.
const workspaceScope: Workspace["scope"] = "global";
const ventureScope: Venture["scope"] = "project";
expect("workspace.schema.json fixes scope to the global level", workspaceScope === SCOPE_LEVELS[0], workspaceScope);
expect("venture.schema.json fixes scope to the project level", ventureScope === SCOPE_LEVELS[1], ventureScope);

rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : "scope levels: all pass");
process.exit(failed ? 1 : 0);
