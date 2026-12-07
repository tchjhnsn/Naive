// One element of a public page's words as a node kind (EE-216, EE-300). Every element a page shows is one
// `marketing-message` record at marketing/message/<element>.json, settled by its own decision, `copy-<element>`, then
// `copy-<element>-2` and on once a person withdrew the one before. Until now the element had no state of its own:
// copy.ts read the record, a held draft and the decision's status each time and held its own rules for which step
// came next. This file is the table those rules read now.
//
//   transition("missing", "draft", "agent")                    // { to: "undecided" }: copy-<element> is filed
//   transition("decided", "draft", "agent")                    // refused: it names mentura merge
//   transition("withdrawn", "draft", "agent", { named: true }) // { to: "undecided" }: copy-<element>-2 is filed
//   elementStatus({ record, held, decisions })                 // what the business folder says, read as events
//
// Six states, after the TLC-checked model (docs/design/models/copy/Copy.tla, CopyFixed.cfg). An element is `missing`
// with no record and no question asked, `held` while an agent's draft of its record waits for a person at the gate,
// `undecided` while its decision is open or deferred, `decided` once a person answered and `mentura merge` has not
// written the record, `withdrawn` once a person took the question off the table, and `live` once its record exists.
// Only `live` is done, so only a live element passes the copy gate (GateOK). Nothing absorbs: a withdrawn decision
// is absorbing on the decision kind, and that is why the element is a node of its own, because the element is asked
// again under a fresh decision while the old one stays withdrawn.
//
// Where this differs from the model. The model's element has two variables, the decision's status and the record;
// here they are one status, because a decision merged with its record live is just `live`. The model has no held
// draft, which the gate already names (`mentura accept`), so `held` is added with the gate's own reactions. The model
// never removes a record; `removed` is added so a merged decision whose record was deleted by hand reads `missing`
// and not `live`. The model's Fix is the table: a decided element has no `draft` row, so draft is refused and the
// refusal names `mentura merge` (AdviceWorks), and `draft` leaves `withdrawn` only on the `named` guard, the element
// named with --element, which files copy-<element>-<n+1>.
//
// Who may do what. The decision kind (decision.ts) holds who decides, withdraws and reopens; this kind does not hold
// those rules again. It hears that they happened as reactions the projector fires when the decision record is
// written, and a person or an agent who fires one is refused (`wrong-party`). Drafting is anyone's, because the
// marketing and sales agent drafts the options and a person may too. Merging is anyone's here, because the merge
// door (`merge` in engine/decisions.ts) holds its own rule of who may merge, delegation included.
//
// How the copy element relates to the document kind (document.ts). They do not overlap. A copy element is one part:
// one message record and the decision that settles its words. A document rung is a whole: an artifact rendered from
// many records, such as the `site-copy` kind's reading copy, which reads the message records. A message record going
// live, or changing after it did, is a write the document rung hears as `bound-record-changed`; nothing here moves a
// rung, and nothing on a rung moves an element.
//
// Not built. Nothing logs the element's events yet, so `elementStatus` reads them back from the business folder each
// time, in the order they happened, the way the gap kind reads its readings (gap.ts). The door does not admit a
// message record's write through this kind, so it has no `stored`. The one-shot decision (`site-copy-one-shot`) is
// a decision node the copy gate reads beside the elements, not a state of any element.

import type { Actor, EventOf, EventSpec, Instant, KindId, NodeId, NodeKind, NodeState, Parsed, RegisteredKind, StepCtx } from "../../platform/graph/machine.ts";
import { describe, nodeId, step } from "../../platform/graph/machine.ts";

const KIND = "copy-element" as KindId;
/** No guard of this kind reads the clock, so one step of it answers the same at every instant. */
const NO_CLOCK = "" as Instant;

/** The six states of one element. */
export const STATUSES = ["missing", "held", "undecided", "decided", "withdrawn", "live"] as const;
export type CopyStatus = typeof STATUSES[number];
/** The nine events. */
export const EVENTS = ["draft", "merge", "decided", "withdrawn", "reopened", "held", "written", "rejected", "removed"] as const;
export type CopyEvent = typeof EVENTS[number];

/** What a draft carries: whether the element was named with --element, which the `named` guard reads. */
export interface DraftPayload { readonly named: boolean }
type Empty = Record<string, never>;
export type CopyEvents = {
  draft: DraftPayload;
  merge: Empty;
  decided: Empty;
  withdrawn: Empty;
  reopened: Empty;
  held: Empty;
  written: Empty;
  rejected: Empty;
  removed: Empty;
};

const asIs = <P,>(): ((_raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const anyone = <P,>(why: string): EventSpec<P> => ({ class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why, parse: asIs<P>() });
/** A write somewhere else that this element hears: the projector fires it, and nobody else may. */
const heard = <P,>(why: string): EventSpec<P> =>
  ({ class: "reaction", by: { who: "system", id: "projector" }, agent: "refuse", refuse_rule: "wrong-party", why, parse: asIs<P>() });

/** The sentence a blanket draft over a withdrawn element hears. */
export const NAME_IT = "a person withdrew this element's decision: name the element (naive copy draft --element <element> --propose) to ask again under a new decision";

export const copyElement: NodeKind<CopyStatus, Empty, CopyEvents> = {
  id: KIND,
  source: "events",
  states: {
    missing: { stage: "absent" },
    held: { stage: "proposed" },
    undecided: { stage: "proposed" },
    decided: { stage: "open" },
    withdrawn: { stage: "absent" },
    live: { stage: "done" },
  },
  initial: { s: "missing", data: {} },
  events: {
    draft: anyone("anyone drafts options for an element with no record, as an open decision a person answers"),
    merge: anyone("mentura merge writes the chosen option as the element's record; the merge door holds who may merge"),
    decided: heard("the element's decision was decided, on the decision kind's door"),
    withdrawn: heard("the element's decision was withdrawn, on the decision kind's door"),
    reopened: heard("the element's decision was reopened, on the decision kind's door"),
    held: heard("the gate held an agent's draft of the element's record for a person"),
    written: heard("the element's record was written live: a person's write, or a held draft a person accepted"),
    rejected: heard("a person rejected the held draft of the element's record"),
    removed: heard("the element's record is gone"),
  },
  moves: [
    { from: "missing", on: "draft", to: "undecided" },
    { from: "undecided", on: "draft", to: "same" },
    { from: "withdrawn", on: "draft", to: "undecided", when: ["named"] },
    { from: "decided", on: "merge", to: "live" },
    { from: "undecided", on: "decided", to: "decided" },
    { from: "live", on: "decided", to: "same" },
    { from: "undecided", on: "withdrawn", to: "withdrawn" },
    { from: "decided", on: "reopened", to: "undecided" },
    { from: "live", on: "reopened", to: "same" },
    { from: ["missing", "undecided", "decided", "withdrawn"], on: "held", to: "held" },
    { from: ["missing", "held", "undecided", "decided", "withdrawn"], on: "written", to: "live" },
    { from: "live", on: "written", to: "same" },
    { from: "held", on: "rejected", to: "missing" },
    { from: "live", on: "removed", to: "missing" },
  ],
  guards: {
    named: ({ payload }) => ((payload as Partial<DraftPayload> | null)?.named === true ? null : NAME_IT),
  },
};

/** The kind described, for the Lean generator, the registry and `transition`. */
const described: RegisteredKind = describe(copyElement);
export const REGISTERED: readonly RegisteredKind[] = [described];

/** The node of one element: `copy-element/<element>`. */
export const elementNode = (element: string): NodeId => nodeId(KIND, element);

/** Whether an element in this state holds the copy gate shut: every state but a done one does. */
export const blocks = (s: CopyStatus): boolean => described.stageOf(s) !== "done";

/** The elements the copy gate names, in the order given: the ones whose state blocks it. Pure. */
export const unapproved = (elements: readonly (readonly [string, CopyStatus])[]): string[] =>
  elements.filter(([, s]) => blocks(s)).map(([e]) => e);

/**
 * The step that moves an element that is not live, and who takes it: what the copy gate tells a person to do
 * (AdviceWorks). A held draft is accepted, which the gate's own door writes, so it is heard here as `written`.
 */
export const NEXT: Readonly<Record<Exclude<CopyStatus, "live">, { event: CopyEvent; by: "person" | "agent" | "projector"; payload?: Partial<DraftPayload> }>> = {
  missing: { event: "draft", by: "agent" },
  held: { event: "written", by: "projector" },
  undecided: { event: "decided", by: "projector" },
  decided: { event: "merge", by: "person" },
  withdrawn: { event: "draft", by: "agent", payload: { named: true } },
};

const PERSON: Actor = { kind: "person", id: "a person", verified: true };
const AGENT: Actor = { kind: "agent", id: "an agent", session: null };
const PROJECTOR: Actor = { kind: "system", id: "projector" };
const actorOf = (by: "person" | "agent" | "projector"): Actor => (by === "person" ? PERSON : by === "agent" ? AGENT : PROJECTOR);
const ctxOf = (actor: Actor): StepCtx => ({ actor, at: NO_CLOCK, depends: () => [], override: null, party: () => false, admitted: false });

/** Why a draft has no row from a state, in words that name the step that does move it. */
const NO_DRAFT: Partial<Record<CopyStatus, string>> = {
  decided: "a person decided this element's decision and mentura merge has not written the record: mentura merge <decision> --by <your name> writes it",
  held: "an agent's draft of this element's record waits for a person: mentura accept marketing/message/<element> takes it, or reject it first",
  live: "this element has a record a person stands behind: change it through its route, or reopen its decision",
};

/**
 * One step of the machine as copy.ts asks it. Total: a move the table lacks leaves the state as it was with the
 * reason, in words that name the step that moves it instead.
 */
export function transition(from: CopyStatus, event: CopyEvent, by: "person" | "agent" | "projector", payload: Partial<DraftPayload> = {}):
  { to: CopyStatus; held: boolean; refused: { rule: string; refuse_rule: string | null; why: string } | null } {
  const out = described.stepRaw({ s: from, data: {}, causes: [] }, event, payload, ctxOf(actorOf(by)));
  if (out.moved) return { to: out.to.s as CopyStatus, held: false, refused: null };
  if (out.held) return { to: from, held: true, refused: null };
  const why = out.refused?.rule === "no-row" && event === "draft" ? NO_DRAFT[from] ?? out.refused.why : out.refused?.why ?? copyElement.events[event].why;
  return { to: from, held: false, refused: { rule: out.refused?.rule ?? "no-row", refuse_rule: out.refused?.refuse_rule ?? null, why } };
}

/** One of an element's decisions, in the order they were filed: copy-<element>, then copy-<element>-2 and on. */
export interface ElementDecision { readonly id: string; readonly status: string; readonly unmerged: boolean }
/** What the business folder says about one element. */
export interface ElementFacts {
  /** Whether marketing/message/<element>.json exists. */
  readonly record: boolean;
  /** Whether the gate holds an agent's draft of it. */
  readonly held: boolean;
  readonly decisions: readonly ElementDecision[];
}

/** One event of an element with the actor who fired it. */
type Fired = { readonly event: EventOf<CopyEvents>; readonly actor: Actor };

/**
 * What the business folder says happened to one element, in order. First the questions a person closed: each one
 * filed (the second and later only because the element was named), withdrawn questions before decided ones, then
 * what the person did and the merge. Then the record as it stands, or its removal after a merge. Then each question
 * still asked, and last a held draft. A question still open comes after everything closed, whatever its id or its
 * place in the folder, so a decision of any id open over the record reads undecided and the gate never asks for a
 * second one. Pure.
 */
export function elementEvents(f: ElementFacts): readonly Fired[] {
  const out: Fired[] = [];
  let merged = false;
  let filed = 0;
  const file = (): void => { out.push({ event: { kind: "draft", payload: { named: filed > 0 } }, actor: AGENT }); filed++; };
  for (const d of [...f.decisions.filter((x) => x.status === "withdrawn"), ...f.decisions.filter((x) => x.status === "decided")]) {
    file();
    if (d.status === "withdrawn") { out.push({ event: { kind: "withdrawn", payload: {} }, actor: PROJECTOR }); continue; }
    out.push({ event: { kind: "decided", payload: {} }, actor: PROJECTOR });
    if (!d.unmerged) { out.push({ event: { kind: "merge", payload: {} }, actor: PERSON }); merged = true; }
  }
  if (f.record) out.push({ event: { kind: "written", payload: {} }, actor: PROJECTOR });
  else if (merged) out.push({ event: { kind: "removed", payload: {} }, actor: PROJECTOR });
  const asking = f.decisions.filter((x) => x.status !== "withdrawn" && x.status !== "decided").length;
  for (let i = 0; i < asking; i++) file();
  if (!f.record && f.held) out.push({ event: { kind: "held", payload: {} }, actor: PROJECTOR });
  return out;
}

/**
 * The decision an element's status is about, so the gate and a refused draft name the decision the kind read: a
 * decided one not merged when the status is decided, the one still asking when it is undecided, the last withdrawn
 * one when it is withdrawn, else the last one. Pure.
 */
export function decisionFor<D extends ElementDecision>(status: CopyStatus, decisions: readonly D[]): D | undefined {
  const last = (p: (d: D) => boolean): D | undefined => decisions.filter(p).at(-1);
  if (status === "decided") return last((d) => d.status === "decided" && d.unmerged);
  if (status === "undecided") return decisions.find((d) => d.status === "open" || d.status === "deferred");
  if (status === "withdrawn") return last((d) => d.status === "withdrawn");
  return decisions.at(-1);
}

/** An element's state now: its events read from the business folder, stepped through the table in order. Pure. */
export function elementStatus(f: ElementFacts): CopyStatus {
  let state: NodeState<CopyStatus, Empty> = { s: copyElement.initial.s, data: copyElement.initial.data, causes: [] };
  for (const { event, actor } of elementEvents(f)) state = step(copyElement, state, event, ctxOf(actor)).to;
  return state.s;
}
