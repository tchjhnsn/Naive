#!/usr/bin/env node
// Tests version scopes through the router (EE-264, the hook in packages/naive/src/router/router.ts over
// packages/naive/src/engine/version-scopes.ts): an agent proposes a cut of the vision and the write lands, because
// proposing commits nothing; an agent's write that commits, ships or supersedes a scope is held as a draft for a
// person, as a write that settles a goal is (EE-210); a person's commit lands; and check-ventures passes on what the
// router wrote. The venture lives in a temporary workspace.
//
//   node packages/naive/src/interfaces/tests/version-scope-test.ts

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { call } from "../../router/router.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { VERSIONS } from "../../engine/version-scopes.ts";
import type { VersionScope } from "../../records/types/records.d.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 500)}`}`); if (!ok) failed++; };
const ws = mkdtempSync(join(tmpdir(), "version-scope-test-"));
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
for (const k of ["MENTURA_READS_AS_OF", "MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_MODEL"]) { delete process.env[k]; delete env[k]; }

interface Reply { ok: boolean, error?: string, result?: { written?: string, draft?: boolean, note?: string } }
const write = async (input: Partial<VersionScope>, who: { actor: string, actor_id?: string }): Promise<Reply> =>
  await call({ venture: "lab", workspace: ws, route: `${VERSIONS}/${input.id}`, action: "write", input, ...who }) as Reply;

const dir = join(ws, "ventures/lab");
const scope = (over: Partial<VersionScope> & { id: string }): VersionScope => ({
  version: "1.0.0", product: "cli", vision: { statement: "One command installs it, the same way everywhere." },
  includes: [{ kind: "capability", id: "releasing" }], status: "proposed", ...over,
});
const live = (id: string): VersionScope | null => { const f = ventureFile(dir, `${VERSIONS}/${id}.json`); return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) as VersionScope : null; };

try {
  const made = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/init-venture.ts"), dir, "lab", "--type", "software-startup"], { encoding: "utf8", env });
  if (made.status !== 0) throw new Error(made.stderr || made.stdout);
  // The product and the capability the cut names. They are the venture's own records, written as files here so the
  // test stays about the version scope.
  mkdirSync(ventureFile(dir, "product/capabilities"), { recursive: true });
  writeFileSync(ventureFile(dir, "product/cli.json"), JSON.stringify({ id: "cli", name: "Lab CLI", description: "The command-line tool." }, null, 2));
  writeFileSync(ventureFile(dir, "product/capabilities/releasing.json"), JSON.stringify({ id: "releasing", name: "Releasing", product: "cli", kind: "category", parent: null, owner: "releasing-agent", status: "live" }, null, 2));

  // An agent proposes a cut. Nothing is committed, so the write lands.
  const proposed = await write(scope({ id: "1-0-0" }), { actor: "agent", actor_id: "products-agent" });
  expect("an agent's proposed cut lands, because proposing commits nothing", proposed.ok && proposed.result?.draft !== true && live("1-0-0")?.status === "proposed", proposed);

  // An agent that would commit it is held, whatever the record's class: only a person stands behind a version.
  const committing = await write({ ...scope({ id: "1-0-0" }), status: "committed", committed_by: "products-agent" }, { actor: "agent", actor_id: "products-agent" });
  expect("an agent's write that commits a version is held, not live",
    committing.ok && committing.result?.draft === true && !!committing.result?.note?.includes("only a person commits what a version ships"), committing);
  expect("the live scope is still proposed", live("1-0-0")?.status === "proposed", live("1-0-0"));

  // A person commits it.
  const committed = { ...scope({ id: "1-0-0" }), status: "committed" as const, committed_by: "Ada", committed_at: "2026-11-29T00:00:00Z" };
  const byPerson = await write(committed, { actor: "person" });
  expect("a person's commit lands", byPerson.ok && live("1-0-0")?.committed_by === "Ada" && live("1-0-0")?.status === "committed", byPerson);

  // An agent may still write a proposed cut: another version, nothing committed, lands.
  const next = await write(scope({ id: "1-1-0", version: "1.1.0" }), { actor: "agent", actor_id: "products-agent" });
  expect("an agent writes the next version's proposed cut", next.ok && next.result?.draft !== true && live("1-1-0")?.status === "proposed", next);

  // Superseding is a commitment too, so an agent's write of it waits for a person.
  const superseding = await write({ ...committed, superseded_by: "1-1-0" }, { actor: "agent", actor_id: "products-agent" });
  expect("an agent's write that supersedes a committed scope is held", superseding.ok && superseding.result?.draft === true && live("1-0-0")?.superseded_by === undefined, superseding);

  // A scope that arrives committed is held too, so a first write cannot skip the person.
  const born = await write({ ...scope({ id: "2-0-0", version: "2.0.0" }), status: "committed", committed_by: "products-agent" }, { actor: "agent", actor_id: "products-agent" });
  expect("an agent's first write of an already committed scope is held", born.ok && born.result?.draft === true && !live("2-0-0"), born);

  // check-ventures reads what the router wrote: one committed cut of 1.0.0 and one proposed cut of 1.1.0.
  const check = spawnSync(process.execPath, [join(repo, "packages/naive/src/checks/check-ventures.ts"), dir], { encoding: "utf8", env });
  expect("check-ventures passes on the venture the router wrote", check.status === 0, check.stdout + check.stderr);
} finally {
  rmSync(ws, { recursive: true, force: true });
}

console.log(failed ? `${failed} failed` : "version scopes through the router: all pass");
process.exitCode = failed ? 1 : 0;
