// The pure rules of a target architecture's parts (EE-266, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md
// sections 1, 2, 4 and 7). A part is accepted when it carries accepted_by and accepted_at, and only a person accepts
// one. Three doors apply these rules:
//
//   - the router (packages/naive/src/router/target.ts) refuses an agent's write that sets, changes or removes a part's
//     acceptance, or changes a part a person accepted, before the gate, naming the command to run instead;
//   - mentura merge of a decided target decision (merge in packages/naive/src/engine/decisions.ts) adds the chosen
//     part through applyTargetPatch, which stamps it accepted by the person who merges, and never by a role;
//   - naive target (packages/naive/src/engine/target.ts) and packages/naive/src/checks/check-target.ts read the same
//     slot and origin rules.
//
// No I/O, no clock and no model: the caller passes the stored record, the time and who is acting.

import type { TargetArchitecture, TargetArchitecturePart } from "../records/types/records.d.ts";

/** One part of a target. */
export type Part = TargetArchitecturePart;
/** The part's slot. */
export type Slot = Part["slot"];
/** The record type the rules apply to. */
export const RECORD = "target-architecture";
/** The business target's file, and each product target's. */
export const BUSINESS_FILE = "foundation/target/business.json";
export const productFile = (product: string): string => `foundation/target/products/${product}.json`;
/** The route of the business target, and of a product's. */
export const BUSINESS_ROUTE = "foundation/target";
export const productRoute = (product: string): string => `foundation/target/products/${product}`;
/** The field that holds the concept of operations (ISO/IEC/IEEE 29148), and the id its part carries. */
export const CONOPS_FIELD = "concept_of_operations";
export const CONOPS_ID = "concept-of-operations";
/** The open decision that carries the borrowed parts recommended for one empty slot of the business target (EE-268,
 *  packages/naive/src/engine/borrowed-parts.ts), and the file name it takes beside the target's own decisions. */
export const BORROW_PREFIX = "target-borrow-";
export const borrowId = (slot: string): string => `${BORROW_PREFIX}${slot}`;
export const borrowName = (slot: string): string => `business.borrow-${slot}`;

/** Which kind of slot a part fills. */
export const slotKind = (slot: Slot): "anatomy" | "product_anatomy" | "record" =>
  "anatomy" in slot ? "anatomy" : "product_anatomy" in slot ? "product_anatomy" : "record";
/** A slot as one line of text. */
export const slotText = (slot: Slot): string =>
  "anatomy" in slot ? `anatomy ${slot.anatomy}${slot.cell ? `/${slot.cell}` : ""}` : "product_anatomy" in slot ? `product anatomy ${slot.product_anatomy}` : `record ${slot.record}`;
/** Whether a part is accepted: it names who accepted it, or when. */
export const isAccepted = (p: Partial<Part> | null | undefined): boolean => !!p && (p.accepted_by !== undefined || p.accepted_at !== undefined);

/** Every part of a target keyed by its id, the concept of operations included. */
export function partsById(t: Partial<TargetArchitecture> | null | undefined): Map<string, Part> {
  const out = new Map<string, Part>();
  for (const p of Array.isArray(t?.parts) ? t.parts : []) if (p && typeof p.id === "string") out.set(p.id, p);
  if (t?.concept_of_operations) out.set(t.concept_of_operations.id ?? CONOPS_ID, t.concept_of_operations);
  return out;
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** A part without its acceptance, its keys in one order, so two proposals of the same part compare equal whoever accepted either. */
export function unaccepted(p: Part): Part {
  const s = p.slot;
  const slot: Slot = "anatomy" in s ? { anatomy: s.anatomy, ...(s.cell !== undefined ? { cell: s.cell } : {}) } : "product_anatomy" in s ? { product_anatomy: s.product_anatomy } : { record: s.record };
  const origin: Part["origin"] = p.origin?.kind === "adopted" ? { kind: "adopted", block: p.origin.block } : { kind: "original" };
  return { id: p.id, slot, ...(p.value !== undefined ? { value: p.value } : {}), origin, ...(p.why !== undefined ? { why: p.why } : {}) };
}
/** Whether two parts say the same thing, acceptance aside. */
export const samePart = (a: Part, b: Part): boolean => same(unaccepted(a), unaccepted(b));

const ACCEPT_CMD = (id: string) => `naive target accept ${id} --by <person>`;
const PROPOSE_CMD = "naive target propose --part <file.json>";

/**
 * Why a write of a target is refused, or null. A person may write anything the schema allows. An agent may add or
 * reword parts nobody has accepted, but may not set, change or remove any part's accepted_by or accepted_at, and may
 * not change or remove a part a person accepted: an accepted part changes by a new proposal a person accepts.
 */
export function targetWriteRefusal({ stored, input, person }: { stored: Partial<TargetArchitecture> | null; input: Partial<TargetArchitecture>; person: boolean }): string | null {
  if (person) return null;
  const before = partsById(stored), after = partsById(input);
  for (const [id, p] of after) {
    const was = before.get(id);
    if ((p.accepted_by ?? null) !== (was?.accepted_by ?? null) || (p.accepted_at ?? null) !== (was?.accepted_at ?? null))
      return `only a person accepts a part of the target: an agent may not set or change accepted_by or accepted_at (part ${id}). Propose it with ${PROPOSE_CMD}, and a person accepts it with ${ACCEPT_CMD(id)}`;
    if (was && isAccepted(was) && !samePart(p, was))
      return `part ${id} was accepted by ${was.accepted_by ?? "a person"}, so an agent may not change it: propose the change as a new part with ${PROPOSE_CMD}, and a person accepts it`;
  }
  for (const [id, was] of before) if (isAccepted(was) && !after.has(id))
    return `part ${id} was accepted by ${was.accepted_by ?? "a person"}, so an agent may not remove it: a person removes it`;
  return null;
}

/**
 * What mentura merge writes for one patch target of a chosen target candidate, or null when the rule does not apply
 * and merge sets the field as it does for every other record. parts takes an array of parts, each added or put in
 * place of the part with its id; concept_of_operations takes one part. Each is stamped accepted by `person` at `at`,
 * which is how a person's decision counts as their acceptance. A merge by a role (a delegated agent) stamps nothing
 * and drops any acceptance the patch carried, because only a person accepts a part.
 */
export function applyTargetPatch(recordType: string | null, rec: Record<string, unknown>, field: string, value: unknown, { person, at }: { person: string | null; at: string }): Record<string, unknown> | null {
  if (recordType !== RECORD) return null;
  const stamp = (p: Part): Part => (person ? { ...unaccepted(p), accepted_by: person, accepted_at: at } : unaccepted(p));
  if (field === "parts" && Array.isArray(value)) {
    const parts = (Array.isArray(rec.parts) ? rec.parts : []) as Part[];
    const next = [...parts];
    for (const p of value as Part[]) {
      const i = next.findIndex((x) => x.id === p.id);
      if (i >= 0) next[i] = stamp(p); else next.push(stamp(p));
    }
    return { ...rec, parts: next };
  }
  if (field === CONOPS_FIELD && value && typeof value === "object") return { ...rec, [CONOPS_FIELD]: stamp(value as Part) };
  return null;
}
