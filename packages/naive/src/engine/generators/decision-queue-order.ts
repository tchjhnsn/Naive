// Record generator for a person's own order of the decision queue (EE-127): the decision ids whose themes come
// first, in that order, and a note per decision. The generator drops a repeated id and refuses a draft that names
// neither an order nor a note, or names no person who set it. The draft goes to the write chain for
// operations/decision-queue.json (route operations/decision-queue), which only a person writes.
import { cli, drop, questions, schemaOf, validate } from "./generate.ts";
import type { DecisionQueueOrder } from "../../records/types/records.d.ts";

export const record = "decision-queue-order";
export const describe = () => ({ record, ask: questions(schemaOf(record)) });

export function draft(a: Partial<DecisionQueueOrder>) {
  const order = a.order ? [...new Set(a.order)] : undefined;
  const notes = a.notes && Object.keys(a.notes).length ? a.notes : undefined;
  if (!order?.length && !notes) return { ok: false, record, errors: ["a queue order names decision ids in order, notes on decisions, or both"] };
  if (!a.set_by?.person) return { ok: false, record, errors: ["a queue order names the person who set it (set_by), because only a person orders the queue"] };
  const rec = drop({ order, notes, set_by: a.set_by }) as DecisionQueueOrder;
  const v = validate(record, rec);
  return { ok: v.ok, record, route: "operations/decision-queue", draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
