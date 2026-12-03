// A part of a target architecture as a node kind (EE-266, EE-300). It is the second kind on the one machine,
// and the first one the door admits besides the worker. The rules are the ones targetWriteRefusal shipped,
// unchanged: a person may write a part, and an agent may add or reword a part nobody has accepted, but may not
// set, change or remove an acceptance, and may not change or remove a part a person accepted.
//
// Each part is its own node, `target-part/<id>`. The record claims the state the door passes in: absent when
// the part is new, proposed when it is there and unaccepted, accepted when it names who accepted it or when.
// Judging each intent against that state, rather than against the state the previous intent of the same write
// reached, is enough for these rows, because an agent's first refusal is the one the old rule returned. Chaining
// the state through a write is not built.
//
// Accepting is door-elsewhere: the decision's merge, and `naive target accept`, are the doors that accept a
// part. The sentences are the ones the router already returned, with `{id}` and `{by}` filled from the payload.

import type { Actor, FieldPath, Instant, KindId, NodeId, NodeKind, Parsed, RegisteredKind } from "../../platform/graph/machine.ts";
import { describe, nodeId } from "../../platform/graph/machine.ts";
import type { Admission, Intent } from "../../platform/graph/admit.ts";
import { actorOf, admit } from "../../platform/graph/admit.ts";
import type { TargetArchitecture } from "../../records/types/records.d.ts";
import { isAccepted, partsById, samePart } from "../target-parts.ts";

const id = (s: string): KindId => s as KindId;
const f = (s: string): FieldPath => s as FieldPath;
const KIND = id("target-part");
const NO_CLOCK = "" as Instant;

/** The three states a part is in. Proposed is unaccepted. Accepted names who accepted it, or when. */
export const STATUSES = ["absent", "proposed", "accepted"] as const;
export type PartStatus = typeof STATUSES[number];

interface PartData { readonly id: string }
type PartEvents = {
  add: { readonly id: string };
  accept: { readonly id: string };
  amend: { readonly id: string; readonly by: string };
  remove: { readonly id: string; readonly by: string };
};

const asIs = <P,>(): (value: unknown) => Parsed<P> => (value): Parsed<P> => ({ ok: true, value: value as P });
const PROPOSE = "naive target propose --part <file.json>";
const acceptWhy = "only a person accepts a part of the target: an agent may not set or change accepted_by or accepted_at (part {id}). Propose it with " + PROPOSE + ", and a person accepts it with naive target accept {id} --by <person>";
const amendWhy = "part {id} was accepted by {by}, so an agent may not change it: propose the change as a new part with " + PROPOSE + ", and a person accepts it";
const removeWhy = "part {id} was accepted by {by}, so an agent may not remove it: a person removes it";

/** The kind. `add` is anyone's. The three that touch an acceptance, or a part a person accepted, are a person's and refuse an agent. */
export const targetPart: NodeKind<PartStatus, PartData, PartEvents> = {
  id: KIND,
  source: "events",
  states: {
    absent: { stage: "absent" },
    proposed: { stage: "proposed" },
    accepted: { stage: "done" },
  },
  initial: { s: "absent", data: { id: "" } },
  events: {
    add: { class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may add a part nobody has accepted", parse: asIs() },
    accept: { class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: "door-elsewhere", why: acceptWhy, parse: asIs() },
    amend: { class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: "door-elsewhere", why: amendWhy, parse: asIs() },
    remove: { class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: "door-elsewhere", why: removeWhy, parse: asIs() },
  },
  moves: [
    { from: "absent", on: "add", to: "proposed" },
    { from: ["absent", "proposed", "accepted"], on: "accept", to: "accepted" },
    { from: "accepted", on: "amend", to: "same" },
    { from: "accepted", on: "remove", to: "absent" },
  ],
  stored: {
    record: "target-architecture",
    parts: f("parts"),
    // The record holds many parts. The door reads each one, so the whole record claims no single status.
    read: (record: unknown) => (typeof record === "object" ? null : null),
    write: () => ({}),
  },
};

/** The kind described, for the Lean generator and the door. */
export const REGISTERED: readonly RegisteredKind[] = [describe(targetPart)];
const KINDS = new Map(REGISTERED.map((k) => [k.id, k]));

const partNode = (part: string): NodeId => nodeId(KIND, part);
const stateOf = (was: boolean, accepted: boolean): PartStatus => (was ? (accepted ? "accepted" : "proposed") : "absent");

/**
 * The events one write of a target is, in the order the old rule checked them: a new part, then an acceptance
 * change, then a change to a part a person accepted, and then a removal of one. The first refusal is the one
 * that rule returned.
 */
function intentsOf(stored: Partial<TargetArchitecture> | null, input: Partial<TargetArchitecture> | null): { intent: Intent; s: PartStatus }[] {
  const before = partsById(stored);
  const after = partsById(input);
  const out: { intent: Intent; s: PartStatus }[] = [];
  for (const [part, p] of after) {
    const was = before.get(part);
    const s = stateOf(!!was, isAccepted(was));
    if (!was) out.push({ s: "absent", intent: { node: partNode(part), kind: "add", payload: { id: part } } });
    if ((p.accepted_by ?? null) !== (was?.accepted_by ?? null) || (p.accepted_at ?? null) !== (was?.accepted_at ?? null))
      out.push({ s, intent: { node: partNode(part), kind: "accept", payload: { id: part } } });
    if (was && isAccepted(was) && !samePart(p, was))
      out.push({ s: "accepted", intent: { node: partNode(part), kind: "amend", payload: { id: part, by: was.accepted_by ?? "a person" } } });
  }
  for (const [part, was] of before) if (isAccepted(was) && !after.has(part))
    out.push({ s: "accepted", intent: { node: partNode(part), kind: "remove", payload: { id: part, by: was.accepted_by ?? "a person" } } });
  return out;
}

/**
 * Why a write of a target is refused, or null. The same shape the tests called before the door: a person may write
 * acceptance, and an agent hears the sentence `targetAdmission` returns. The decision is `admit`'s.
 */
export function targetWriteRefusal({ stored, input, person }: { stored: Partial<TargetArchitecture> | null; input: Partial<TargetArchitecture>; person: boolean }): string | null {
  const admitted = targetAdmission(stored, input, actorOf(person ? "person" : "agent", null));
  return admitted.then === "pass" ? null : admitted.why;
}

/** Admits a write of a target. A pass changes nothing about who may accept a part. */
export function targetAdmission(stored: unknown, input: unknown, actor: Actor): Admission {
  const before = stored && typeof stored === "object" ? stored as Partial<TargetArchitecture> : null;
  const after = input && typeof input === "object" ? input as Partial<TargetArchitecture> : null;
  const built = intentsOf(before, after);
  const states = new Map(built.map((b) => [b.intent.node, { s: b.s, data: {}, causes: [] as never[] }]));
  return admit({
    intents: built.map((b) => b.intent), states, actor, at: NO_CLOCK, override: null, unverified_counts: true,
  }, KINDS);
}
