// The one list of the venture graph's node kinds (EE-300, EE-305). The door's registry (`kinds()`), the Lean
// generator (scripts/graph-lean.ts) and the coverage check (checks/check-graph-coverage.ts) read this list, so a
// kind is added in one place and none of the three can miss it.
//
// Two sorts of kind sit in it. A hand-written kind is a module beside this one, for a lifecycle whose guards read
// records. A generated kind comes from a record schema's `transitions` block, resolved into blocks.ts by
// `node scripts/record-kinds.ts` and turned into a kind here by `kindFrom`; adding one of those is a data-only
// change to a schema, never a line here (packages/naive/src/engine/kinds/README.md).

import type { RegisteredKind } from "../../platform/graph/machine.ts";
import { kinds, register } from "../../platform/graph/machine.ts";
import { BLOCKS } from "./blocks.ts";
import { connection } from "./connection.ts";
import { copyElement } from "./copy-element.ts";
import { decision } from "./decision.ts";
import { document } from "./document.ts";
import { gap } from "./gap.ts";
import { ideaSlot } from "./idea-slot.ts";
import { loopOccurrence } from "./loop-occurrence.ts";
import { permission } from "./permission.ts";
import { phase } from "./phase.ts";
import { publication } from "./publication.ts";
import { reasoningLoopKind } from "./reasoning-loop.ts";
import { recipe } from "./recipe.ts";
import { kindFrom } from "./record-kind.ts";
import { role } from "./role.ts";
import { route } from "./route.ts";
import { signingKey } from "./signing-key.ts";
import { start } from "./start.ts";
import { syncCopy } from "./sync-copy.ts";
import { targetPart } from "./target-part.ts";
import { worker } from "./worker.ts";
import { workflowRun } from "./workflow-run.ts";

/** The kinds written by hand, each in its own module, in id order. */
const HAND = [connection, copyElement, decision, document, gap, ideaSlot, loopOccurrence, permission, phase, publication, reasoningLoopKind, recipe, role, route, signingKey, start, syncCopy, targetPart, worker, workflowRun] as const;

/** The kinds generated from the record schemas' transitions blocks, in id order. */
export const BLOCK_KINDS = BLOCKS.map(kindFrom);

/** Every kind layer B defines, hand-written and generated alike, in id order. */
export const KINDS = [...HAND, ...BLOCK_KINDS].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/** Puts every kind in the one registry. Safe to call more than once. */
export function registerKinds(): readonly RegisteredKind[] {
  const have = kinds();
  for (const k of KINDS) if (!have.has(k.id)) register(k as Parameters<typeof register>[0]);
  return [...kinds().values()];
}
