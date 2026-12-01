#!/usr/bin/env node
// The capability registry and the lock on it (P6 of docs/design/PHASES_SUBPHASES_BUILD_PLAN_2026-11-30.md, after the
// design in docs/design/PHASES_SUBPHASES_AND_PLAYBOOKS_2026-11-30.md): what each capability a subphase's exit unlocks
// covers, and the refusal the router gives while it is locked.
//
//   node packages/naive/src/engine/capabilities.ts <venture dir> [--json]      (naive capabilities)
//
// A capability is something a venture may do: build the website, publish it, take a booking, send outreach, take
// payments. Which checkpoint opens one is the subphase's own `unlocks` in packages/naive/src/phases/<id>/phase.json,
// the one source, read here through positionOf (packages/naive/src/engine/position.ts). What a capability covers is
// the registry, packages/naive/src/engine/capabilities.json: its routes, the function workflows it opens, and
// anything it requires beyond its checkpoint, in the shape the EE-217 prerequisites lock reads, so that the offer
// statement site-publish and outreach need is judged by the lock's own code and not by a rule of its own.
//
// How it holds. refusal() is a route lock a harness registers with the router's lockRoutes
// (packages/naive/src/router/router.ts), beside the plugin beta's gate, and the router asks every registered lock
// before each action. The router imports nothing from here, so a process that loads no harness locks no route, as
// with the beta gate. The lock holds a person and an agent alike, as the prerequisites lock does, and an outside
// effect keeps its own decision class on top: a capability says whether the work may start, never who approves it.
//
// What it refuses. A capability is the doing, so only a write, an append, a claim or a run on a covered route is
// refused, and every read stays open: a founder reads the sitemap they may not write yet, and the refusal names what
// the checkpoint still needs. It fails closed, like the lock it reads: when the position cannot be worked out, a
// covered action is refused with the reason. A route no capability covers is never touched, which is also what keeps
// the cost of a write where it was: the position is worked out only for a covered route, once per action scope
// (packages/naive/src/core/action-scope.ts), and shared by every caller in it.
//
// What is not built: a person's override of a capability lock (the prerequisites lock has one, this does not, so a
// capability opens only by meeting its checkpoint); the lock reaching the workflows a capability names, which are
// held today by the routes their steps write; and `naive publish`, which writes outside the router
// (packages/naive/src/platform/direct-writes.json), so no route lock reaches it.

import { Effect } from "effect";
import { readFileSync } from "node:fs";
import { memo } from "../core/action-scope.ts";
import { runSync } from "../core/effect/run.ts";
import { patternRe } from "./gate.ts";
import { positionOf } from "./position.ts";
import { gatherFacts, judge, requirementsIn } from "./prerequisites.ts";
import type { Missing, Requirement } from "./prerequisites.ts";
import { loadPhases } from "../phases/phases.ts";
import { routes } from "../records/routes/routes.ts";
import type { CapabilityRegistry } from "../records/types/records.d.ts";

/** Where the registry lives, from the repository root, so a check on a copy can read the copy's own. */
export const REGISTRY = "packages/naive/src/engine/capabilities.json";
/** One capability, as the registry defines it. */
export type Capability = CapabilityRegistry["capabilities"][number];

let loaded: CapabilityRegistry | undefined;
/** The capability registry. Framework data, the same for every venture, so it is read once per process. */
export function registry(): CapabilityRegistry {
  if (!loaded) loaded = JSON.parse(readFileSync(new URL("./capabilities.json", import.meta.url), "utf8")) as CapabilityRegistry;
  return loaded;
}

/** The routes in the table a pattern matches, by their table route. Pure, given the table. */
export const patternRoutes = (pattern: string): string[] => routes().filter((r) => patternRe(pattern).test(r.route)).map((r) => r.route);

/**
 * The capabilities that cover a route: the concrete route asked for, or its pattern in the route table, matched the
 * way the gate's own patterns are matched. The check holds one route to one capability, so this is one or none.
 */
export const covering = (route: string, table?: string, m = registry()): Capability[] =>
  m.capabilities.filter((c) => (c.routes ?? []).some((p) => patternRe(p).test(route) || (table !== undefined && patternRe(p).test(table))));

/** The capabilities that cover a function workflow, `<function>/<workflow>`. */
export const coveringWorkflow = (workflow: string, m = registry()): Capability[] =>
  m.capabilities.filter((c) => (c.workflows ?? []).includes(workflow));

let opens: Map<string, string[]> | undefined;
/**
 * Where each capability is unlocked: the phase and the subphase whose exit opens it, as `<phase> <subphase>`. Read
 * from the phase modules, the one source of which checkpoint opens what, and the same for every venture, so it is
 * read once per process. check-capabilities.ts holds this set and the registry's to each other.
 */
export function unlockedBy(m = registry()): Map<string, string[]> {
  if (opens && m === registry()) return opens;
  const out = new Map<string, string[]>(m.capabilities.map((c) => [c.id, []]));
  for (const p of runSync(loadPhases())) for (const s of p.subphases) for (const c of s.unlocks) out.set(c, [...(out.get(c) ?? []), `${p.id} ${s.id}`]);
  if (m === registry()) opens = out;
  return out;
}

/** One capability in one venture: open or not, what still stands in the way, and what it covers. */
export type CapabilityState = {
  readonly id: string;
  readonly title: string;
  readonly what: string;
  readonly open: boolean;
  /** The checkpoints that open it, as `<phase> <subphase>`. */
  readonly unlocked_by: readonly string[];
  /** One sentence: what it waits for, or that it is open. */
  readonly why: string;
  /** What is still missing: the unlocking subphase's own unmet entries, then the capability's own `requires`. Empty when open. */
  readonly needs: readonly Missing[];
  readonly routes: readonly string[];
  readonly workflows: readonly string[];
};

/** What a capability's own `requires` still misses, judged by the EE-217 lock's own code. Empty when it has none. */
const ownNeeds = (dir: string, c: Capability): readonly Missing[] => {
  const reqs: Requirement[] = requirementsIn(c.requires);
  if (!reqs.length) return [];
  return memo(`capability-requires:${c.id}`, () => runSync(Effect.gen(function* () {
    return judge(reqs, yield* gatherFacts(dir, reqs)).missing;
  })), { dir });
};

/**
 * Every capability in this venture, open or locked, in the registry's order. Worked out from the records on each
 * call and stored nowhere, so it cannot drift: positionOf says which checkpoints the venture has passed, and the
 * capability's own `requires` is judged beside it. It throws what positionOf throws, which `refusal` catches.
 */
export function capabilityStates(dir: string): CapabilityState[] {
  return memo("capabilities", () => {
    const p = memo("position", () => positionOf(dir), { dir });
    const where = unlockedBy();
    const subphase = new Map(p.subphases.map((s) => [s.id, s]));
    return registry().capabilities.map((c): CapabilityState => {
      const at = where.get(c.id) ?? [];
      const passed = p.unlocked.includes(c.id);
      // The subphase that opens it, when it is one of this phase's: its own checkpoint says what is still needed.
      const here = at.map((x) => subphase.get(x.split(" ")[1])).find((s) => s !== undefined);
      const checkpoint = passed ? [] : [...(here?.entry && !here.entry.met ? here.entry.needs : []), ...(here?.exit && !here.exit.met ? here.exit.needs : [])];
      const own = passed ? ownNeeds(dir, c) : [];
      const needs = [...checkpoint, ...own];
      const openedBy = at.length ? at.join(" or ") : "nothing";
      return {
        id: c.id, title: c.title, what: c.what, open: passed && !own.length, unlocked_by: at,
        why: !passed ? `it opens when ${openedBy} exits${here ? `, which is ${here.state}` : `, and the venture is in ${p.phase}`}`
          : own.length ? `${openedBy} has exited, and it also needs ${own.map((n) => n.ref).join(", ")}`
          : `${openedBy} has exited`,
        needs, routes: c.routes ?? [], workflows: c.workflows ?? [],
      };
    });
  }, { dir });
}

/** One capability's state in this venture, or undefined when the registry has no such capability. */
export const capabilityState = (dir: string, id: string): CapabilityState | undefined => capabilityStates(dir).find((s) => s.id === id);

/** The actions a capability holds: doing the thing. A read is never refused, so a founder sees what they may not write yet. */
export const EFFECTING = new Set(["write", "append", "claim", "run"]);

/** What the router answers for an action a locked capability covers. */
export type CapabilityRefusal = {
  ok: false;
  error: string;
  capability_locked: string;
  fix: { capability: string; unlocked_by: readonly string[]; needs: { kind: string; ref: string; why: string }[]; command: string; then: string };
};

/**
 * The router's answer for an action a locked capability covers, or null: the route lock a harness registers with
 * lockRoutes (packages/naive/src/router/router.ts). A read, and a route no capability covers, pass through. It fails
 * closed: a position that cannot be worked out refuses the action and says why.
 */
export function refusal(dir: string, route: string, table: string, ctx: { readonly action: string }): CapabilityRefusal | null {
  if (!dir || !EFFECTING.has(ctx.action)) return null;
  const caps = covering(route, table);
  if (!caps.length) return null;
  let states: CapabilityState[];
  try { states = caps.map((c) => capabilityState(dir, c.id)).filter((s): s is CapabilityState => s !== undefined); } catch (e) {
    const why = String((e as { message?: string }).message ?? e);
    const cap = caps[0];
    return { ok: false, error: `${route} needs the capability ${cap.id}, and where the venture stands cannot be worked out, so it is refused: ${why}`, capability_locked: cap.id,
      fix: { capability: cap.id, unlocked_by: [], needs: [], command: "naive position", then: "fix what the message names, then retry this call" } };
  }
  const shut = states.find((s) => !s.open);
  if (!shut) return null;
  return {
    ok: false,
    error: `${route} is part of ${shut.id} (${shut.what}), which is not open yet: ${shut.why}${shut.needs.length ? `. It needs ${shut.needs.map((n) => `${n.kind} ${n.ref}`).join(", ")}` : ""}`,
    capability_locked: shut.id,
    fix: {
      capability: shut.id, unlocked_by: shut.unlocked_by,
      needs: shut.needs.map((n) => ({ kind: n.kind, ref: n.ref, why: n.why })),
      command: "naive capabilities", then: "write what the checkpoint needs, then retry this call",
    },
  };
}

const MARK = (s: CapabilityState) => (s.open ? "open  " : "locked");

/** The capabilities as text, one line each with what a locked one still needs under it. */
export function capabilitiesText(dir: string, states: readonly CapabilityState[]): string {
  const lines = [`Capabilities in ${dir}: ${states.filter((s) => s.open).length} of ${states.length} open.`];
  for (const s of states) {
    lines.push(`  ${MARK(s)}  ${s.id.padEnd(24)} ${s.title.padEnd(34)} ${s.why}`);
    for (const n of s.needs) lines.push(`      ○ ${n.kind} ${n.ref}: ${n.why}`);
    const covers = [...s.routes.map((r) => `route ${r}`), ...s.workflows.map((w) => `workflow ${w}`)];
    if (!s.open && covers.length) lines.push(`      it holds ${covers.join(", ")}`);
  }
  lines.push("");
  lines.push("A capability opens when the checkpoint that unlocks it is met (naive position). A read is never refused; a write, an append, a claim or a run on a route it holds is.");
  return lines.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith("--"));
  if (!dir) { console.error("usage: node packages/naive/src/engine/capabilities.ts <venture dir> [--json]"); process.exit(2); }
  const states = capabilityStates(dir);
  console.log(args.includes("--json") ? JSON.stringify({ capabilities: states }, null, 2) : capabilitiesText(dir, states));
}
