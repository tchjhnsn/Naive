// The one list of the venture graph's node kinds (EE-300, EE-305). The door's registry (`kinds()`), the Lean
// generator (scripts/graph-lean.ts) and the coverage check (checks/check-graph-coverage.ts) read this list, so a
// kind is added in one place and none of the three can miss it.

import type { RegisteredKind } from "../../platform/graph/machine.ts";
import { kinds, register } from "../../platform/graph/machine.ts";
import { connection } from "./connection.ts";
import { copyElement } from "./copy-element.ts";
import { decision } from "./decision.ts";
import { document } from "./document.ts";
import { gap } from "./gap.ts";
import { loopOccurrence } from "./loop-occurrence.ts";
import { permission } from "./permission.ts";
import { phase } from "./phase.ts";
import { role } from "./role.ts";
import { route } from "./route.ts";
import { signingKey } from "./signing-key.ts";
import { start } from "./start.ts";
import { syncCopy } from "./sync-copy.ts";
import { targetPart } from "./target-part.ts";
import { worker } from "./worker.ts";
import { workflowRun } from "./workflow-run.ts";

/** Every kind layer B defines, in id order. */
export const KINDS = [connection, copyElement, decision, document, gap, loopOccurrence, permission, phase, role, route, signingKey, start, syncCopy, targetPart, worker, workflowRun] as const;

/** Puts every kind in the one registry. Safe to call more than once. */
export function registerKinds(): readonly RegisteredKind[] {
  const have = kinds();
  for (const k of KINDS) if (!have.has(k.id)) register(k as Parameters<typeof register>[0]);
  return [...kinds().values()];
}
