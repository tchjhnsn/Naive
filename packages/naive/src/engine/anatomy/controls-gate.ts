// The controls gate on activating a worker (EE-302). The refusal is pure. The reader is the one
// Effect, and it asks the element graph, which is the one owner of an element's neighbours.
//
//   activationRefusal(facts, profiles)   // null, or the cell that blocks activation
//   readActivationFacts(element)          // the graph's element, its performer and its controls
//
// A worker with no element is not gated. A worker whose element a person performs is not gated.
// A worker whose element an agent performs is refused while the framework controls cell is absent
// or declared. The cell is named <hierarchy id>#controls.
//
// A control neighbour is a member in state built. Built is the ceiling, because no checker and no
// example exercise a control, so verified is not reached. No neighbour means absent. A venture's
// assignment replacing the verb rule, and a source that names controls, are not built.

import { Effect } from "effect";
import { join } from "node:path";
import { readJson } from "../../core/effect/fs.ts";
import type { NaiveError } from "../../core/effect/errors.ts";
import type { AnatomyProfiles, AnatomyProfilesPerformer } from "../../records/types/records.d.ts";
import { readCatalog } from "../activity-proposals.ts";
import { kindOf, type Kind } from "../activity-kinds.ts";
import { buildGraph, elementNeighbours, elementOf, shippedInput } from "../element-graph.ts";
import { cellOf, type Cell, type Level, type RuleDefect } from "./cells.ts";

/** The repository root, five levels above this file. */
const repoRoot = new URL("../../../../../", import.meta.url).pathname;

/** The part this gate reads. */
export const CONTROLS_PART = "controls";

/** One control the element graph already holds. */
export type ControlNeighbour = { readonly id: string };

/** The element as the graph has it. */
export type KnownElement = {
  readonly id: string;
  readonly name: string;
  readonly level: Level;
  readonly controls: readonly ControlNeighbour[];
};

/** What activation needs, gathered before the pure refusal. */
export type ActivationFacts = {
  /** The hierarchy id on the worker, or null when the worker names none. */
  readonly element: string | null;
  /** The element as the graph has it, or null when the graph has no such element. */
  readonly known: KnownElement | null;
  /** Who performs the element by the verb rule, or null when the element is unknown. */
  readonly performer: AnatomyProfilesPerformer | null;
};

/** Why activation is refused. `cell` is `<hierarchy id>#controls`. */
export type ActivationRefusal = {
  readonly rule: "controls-cell";
  readonly cell: string;
  readonly message: string;
};

const PROFILES = "packages/naive/src/functions/anatomy-profiles.json";

/** The cell's name, the same shape as the design's derived part node. */
export const cellName = (element: string): string => `${element}#${CONTROLS_PART}`;

const asLevel = (n: number): Level | null => (n === 1 || n === 2 || n === 3 || n === 4 || n === 5 ? n : null);

/** Who performs an element by the activity kind rule (EE-179). No matching kind means an agent. */
export function performerOf(kinds: readonly Kind[], name: string): AnatomyProfilesPerformer {
  return kindOf(kinds, name)?.performer === "person" ? "person" : "agent";
}

const isDefect = (value: Cell | RuleDefect): value is RuleDefect => "_tag" in value && value._tag === "RuleDefect";

/**
 * Whether activation is refused. Null means it may proceed: no element, a person performs it,
 * the cell is not applicable, or the cell is built or verified.
 */
export function activationRefusal(facts: ActivationFacts, profiles: AnatomyProfiles): ActivationRefusal | null {
  const element = facts.element?.trim() || null;
  if (!element) return null;
  const cell = cellName(element);
  const known = facts.known;
  if (!known || known.id !== element || !facts.performer) {
    return { rule: "controls-cell", cell, message: `the controls cell ${cell} is not in the element graph` };
  }
  if (facts.performer !== "agent") return null;
  const graded = cellOf({
    element, level: known.level, performer: "agent", part: CONTROLS_PART, layer: "framework", profiles,
    members: known.controls.map((control) => ({ id: control.id, state: "built" as const })),
  });
  if (isDefect(graded)) {
    const count = graded.found === 0 ? "no profile rule" : `${graded.found} profile rules`;
    return { rule: "controls-cell", cell, message: `the controls cell ${cell} has ${count}` };
  }
  if (graded.state === "absent" || graded.state === "declared") {
    return { rule: "controls-cell", cell, message: `the controls cell ${cell} is ${graded.state}, and an agent performs ${element}` };
  }
  return null;
}

/** The shipped profiles. */
export const readProfiles = (): Effect.Effect<AnatomyProfiles, NaiveError, "naive/VentureFs"> =>
  Effect.map(readJson(join(repoRoot, PROFILES)), (value) => value as AnatomyProfiles);

/** The framework facts for one element: the graph node, the verb-rule performer and the control neighbours. */
export const readActivationFacts = (element: string): Effect.Effect<ActivationFacts, NaiveError, "naive/VentureFs"> => Effect.gen(function* () {
  const catalog = yield* readCatalog();
  const graph = buildGraph(yield* shippedInput());
  const node = elementOf(graph, element);
  const level = node ? asLevel(node.level) : null;
  if (!node || level === null) return { element, known: null, performer: null };
  const near = elementNeighbours(graph, element);
  return {
    element,
    known: { id: node.id, name: node.name, level, controls: near.controls.map((control) => ({ id: control.id })) },
    performer: performerOf(catalog.kinds ?? [], node.name),
  };
});
