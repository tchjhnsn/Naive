// Checks the capability registry (packages/naive/src/engine/capabilities.json, P6 of
// docs/design/PHASES_SUBPHASES_BUILD_PLAN_2026-11-30.md) against the phase modules and the route table.
//
//   node packages/naive/src/checks/check-capabilities.ts [--json] [--root <repo copy>]
//
// The registry says what a capability covers; the phase modules say which checkpoint unlocks it, in each subphase's
// `unlocks`, and that stays the one source. This holds the two to each other, both ways, and it fails on:
//   - a registry that does not match capability-registry.schema.json, or an id listed twice;
//   - a capability no subphase unlocks, so nothing could ever open it;
//   - a capability some subphase unlocks that the registry does not have, so the router would not know what it covers;
//   - a route pattern that matches no route the router serves;
//   - a route or a workflow claimed by two capabilities, which would leave it open to whichever is open;
//   - a workflow that is no function workflow;
//   - a `requires` naming a record that is no record route, a meeting that is no function workflow, a decision (a
//     venture's decision ids are its own) or the brand, which no capability ever requires;
//   - a capability that covers no route and no workflow and does not say so in a note.
// Exit 1 on a finding, 2 when a framework file it reads cannot be read.

import { Effect } from "effect";
import { join } from "node:path";
import { CannotRun, SchemaInvalid } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { REGISTRY, patternRoutes } from "../engine/capabilities.ts";
import { phaseFile, phaseIds } from "../phases/phases.ts";
import { resolve as resolveRoute } from "../records/routes/routes.ts";
import { validateValue } from "../records/validate.ts";

const args = process.argv.slice(2);
const at = args.indexOf("--root");
const root = at >= 0 ? args[at + 1] : new URL("../../../..", import.meta.url).pathname;
const asJson = args.includes("--json");

type Finding = { capability: string, error: string };
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const rel = (p: string) => p.slice(root.replace(/\/$/, "").length + 1);

// A framework file the check needs; one it cannot read means the check cannot run (exit 2).
const framework = (path: string) => readJson(path).pipe(Effect.mapError((e) => new CannotRun({ message: `cannot read ${rel(path)} (${e._tag})`, cause: e })));

export const checkCapabilities = Effect.gen(function* () {
  const fs = yield* VentureFs;
  const findings: Finding[] = [];
  const fail = (capability: string, error: string) => { findings.push({ capability, error }); };

  const file = join(root, REGISTRY);
  if (!(yield* fs.exists(file))) return yield* Effect.fail(new CannotRun({ message: `no capability registry at ${REGISTRY}` }));
  const registry = yield* framework(file);
  const v = validateValue("capability-registry.schema.json", registry);
  if (v.status !== 0) for (const e of (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l))) fail("registry", e);
  const caps = list(isObject(registry) ? registry.capabilities : []).filter(isObject);

  // What the phase modules unlock, and where. The phase data is the one source of which checkpoint opens a capability.
  const unlockedBy = new Map<string, string[]>();
  for (const id of yield* phaseIds({ root })) {
    const p = yield* framework(phaseFile(id, { root }));
    for (const s of list(isObject(p) ? p.subphases : []).filter(isObject)) {
      for (const c of list(s.unlocks).map(String)) unlockedBy.set(c, [...(unlockedBy.get(c) ?? []), `${id} ${String(s.id)}`]);
    }
  }

  const seen = new Set<string>();
  // A route and a workflow belong to one capability, so a covered action has one verdict and not a race between two.
  const routeOwner = new Map<string, string>(), workflowOwner = new Map<string, string>();
  for (const c of caps) {
    const id = String(c.id);
    if (seen.has(id)) fail(id, "is listed twice");
    seen.add(id);
    if (!unlockedBy.has(id)) fail(id, "no subphase unlocks it: a capability is opened by a checkpoint, and `unlocks` in a phase module is the one place that says which");

    for (const pattern of list(c.routes).map(String)) {
      const owner = routeOwner.get(pattern);
      if (owner) fail(id, `claims route ${pattern}, which ${owner} already claims: one route belongs to one capability`);
      else routeOwner.set(pattern, id);
      // The route table is the one this install ships, because the router serves routes from code, not from the copy.
      if (!patternRoutes(pattern).length) fail(id, `claims route ${pattern}, which matches no route the router serves`);
    }
    for (const w of list(c.workflows).map(String)) {
      const owner = workflowOwner.get(w);
      if (owner) fail(id, `claims workflow ${w}, which ${owner} already claims: one workflow belongs to one capability`);
      else workflowOwner.set(w, id);
      const [fn, wf] = w.split("/");
      if (!fn || !wf || !(yield* fs.exists(join(root, "packages/naive/src/functions", fn, "workflows", `${wf}.json`)))) fail(id, `claims workflow ${w}, which no function module has`);
    }
    if (!list(c.routes).length && !list(c.workflows).length && typeof c.note !== "string") fail(id, "covers no route and no workflow, and says nothing: a capability that locks nothing yet says in its note what it waits for");

    const requires = isObject(c.requires) ? c.requires : undefined;
    for (const ref of list(requires?.records).map(String)) {
      const route = resolveRoute(ref).r;
      if (!route || route.kind !== "record") fail(id, `requires record ${ref}, which the router serves no record route for`);
      else if (route.record === "marketing-brand") fail(id, `requires ${ref}, the brand: a brand is never required, because the website opens on the default theme`);
    }
    for (const ref of list(requires?.meetings).map(String)) {
      const [fn, wf] = ref.split("/");
      if (!fn || !wf || !(yield* fs.exists(join(root, "packages/naive/src/functions", fn, "workflows", `${wf}.json`)))) fail(id, `requires meeting ${ref}, which is no function workflow, so no meeting can walk it`);
    }
    for (const ref of list(requires?.decisions).map(String)) fail(id, `requires decision ${ref}: a venture's decision ids are its own, so the framework names none and only a venture's naive.config.json does`);
  }
  for (const [id, where] of unlockedBy) if (!seen.has(id)) fail(id, `is unlocked by ${where.join(", ")} and is not in the registry: the router cannot say what it covers (${rel(join(root, REGISTRY))})`);

  return { capabilities: caps.length, unlocks: unlockedBy.size, findings };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  await runMain(Effect.gen(function* () {
    const { capabilities, findings } = yield* checkCapabilities;
    if (asJson) console.log(JSON.stringify({ ok: findings.length === 0, findings }, null, 2));
    else {
      for (const f of findings) console.log(`FAIL  ${f.capability}: ${f.error}`);
      if (!findings.length) console.log(`capability registry: ${capabilities} checked`);
    }
    if (findings.length) return yield* Effect.fail(new SchemaInvalid({ schema: "capability registry", errors: [`${findings.length} finding${findings.length === 1 ? "" : "s"}`] }));
  }));
}
