// The recipe as a node kind (EE-300): one route pattern's recipe on recipes/<pattern>, on the one machine every node
// kind runs (packages/naive/src/platform/graph/machine.ts). This file is the table and the fold that admits a
// recipe's events; the route that writes, accepts and monitors a recipe is packages/naive/src/router/recipes.ts, which
// asks this table before a write lands, before an accept and before the monitor files a rollback question. The table
// was checked first as a TLA+ model, docs/design/models/recipe/Recipe.tla.
//
//   recipeStateOf({ before: "a1", lines: [{ kind: "experiment", candidate: "b2", verdict: "keep", person: false }], open: [], at })
//     // { state: { s: "held", data: { live: "a1", held: "b2", previous: null, rollback: null } }, refused: [] }
//
// Four states. A recipe is `none` until a person makes one live, `held` while an agent's kept candidate is the tip a
// person still has to accept, `live` when the tip is the live recipe, and `rollback-proposed` when an open rollback
// question names the live recipe. A held tip is read before an open question, so a held recipe may carry one in its
// data. Nothing is absorbing: a recipe can always be written again.
//
// Who fires what. A person's own write lands the recipe live (`own-write`), and an agent's attempt is held: the router
// writes it as a draft for a person whatever the venture's gate says, which is the hold the table answers. The
// evaluator scores a write inside it, so the keep that makes an agent's candidate the held tip is the evaluator's
// observation (`keep`), never the agent's claim. Only a person accepts a held tip, and only once its holdout check
// passed or over a failed one (`accept`); an agent is refused, because an agent never accepts its own work. The
// monitor is the evaluator's forward check: it files a rollback question (`propose-rollback`) and changes nothing
// else, and it files none while a question naming the live recipe is open. Only a person answers that question
// (`decide-rollback`), on its decision record, and rolling back is then the person's own write.
//
// How a recipe becomes events. Nothing stores a recipe's state: the experiment log (<pattern>.experiments.jsonl) and
// the rollback questions' decision records are read on every call, and `recipeStateOf` admits what they say one event
// at a time through `step`. A recipe live before the log is a person's own write (`naive recipes init` is a person's).
//
// Not built: the rollback questions are read as they stand now and folded in after the log, because a decision's
// filing and answering times are not on the experiment log, so a question naming a recipe that went live before is
// counted only when that recipe is live at the end; nothing fires `decide-rollback` yet, because the decision door
// answers the question and a question no longer open is simply not read; and the recipe's events on the timeline.

import type { Actor, EventOf, Instant, KindId, NodeKind, NodeState, Parsed, StepCtx } from "../../platform/graph/machine.ts";
import { describe, step } from "../../platform/graph/machine.ts";

/** The four states of a recipe. */
export type RecipeState = "none" | "held" | "live" | "rollback-proposed";
export const RECIPE_STATES: readonly RecipeState[] = ["none", "held", "live", "rollback-proposed"];
/** What a recipe's own events leave behind, each a recipe's sha: the live one, the held tip, the one live before, and the open rollback question that names the live one. */
export interface RecipeData {
  readonly live: string | null;
  readonly held: string | null;
  readonly previous: string | null;
  readonly rollback: string | null;
}
export type RecipeEvents = {
  keep: { readonly candidate: string };
  "own-write": { readonly candidate: string };
  accept: { readonly candidate: string; readonly result: "pass" | "fail"; readonly over: boolean };
  "propose-rollback": { readonly decision: string };
  "decide-rollback": { readonly decision: string };
};
export type RecipeEvent = keyof RecipeEvents;

/** The payload a caller hands in is taken as it stands: these events are built here and in the route, never read from a file. */
const asIs = <P,>(): ((_raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const payloadOf = (raw: unknown): Record<string, unknown> => (raw !== null && typeof raw === "object" ? raw as Record<string, unknown> : {});
const short = (sha: unknown): string => String(sha).slice(0, 12);

export const recipe: NodeKind<RecipeState, RecipeData, RecipeEvents> = {
  id: "recipe" as KindId,
  source: "events",
  states: {
    none: { stage: "absent" },
    held: { stage: "proposed" },
    live: { stage: "open" },
    "rollback-proposed": { stage: "open" },
  },
  initial: { s: "none", data: { live: null, held: null, previous: null, rollback: null } },
  events: {
    keep: { class: "observation", by: { who: "system", id: "evaluator" }, agent: "refuse", refuse_rule: "wrong-party",
      why: "the evaluator scores an agent's write inside it, and its keep makes the candidate the tip a person still has to accept", parse: asIs() },
    "own-write": { class: "act", by: { who: "person" }, agent: "hold", refuse_rule: null,
      why: "only a person's own write lands a recipe live: an agent's keep is held as a draft for a person, whatever the gate says", parse: asIs() },
    accept: { class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: "person-originates",
      why: "only a person accepts a recipe: an agent never accepts its own work", parse: asIs() },
    "propose-rollback": { class: "observation", by: { who: "system", id: "monitor" }, agent: "refuse", refuse_rule: "wrong-party",
      why: "the forward check files a rollback question for a person and changes nothing else", parse: asIs() },
    "decide-rollback": { class: "act", by: { who: "person" }, agent: "hold", refuse_rule: null,
      why: "only a person answers a rollback question, on its decision record", parse: asIs() },
  },
  moves: [
    // A write is never the tip itself: the route refuses that before it scores anything, so with no held tip a
    // candidate always differs from the live recipe.
    { from: "none", on: "keep", to: "held" },
    { from: ["live", "rollback-proposed"], on: "keep", to: "held", when: ["differs-from-live"] },
    // A keep of the live recipe's own bytes while another tip is held makes the live recipe the tip again.
    { from: "held", on: "keep", to: "held", when: ["differs-from-live"] },
    { from: "held", on: "keep", to: "rollback-proposed", when: ["rollback-open"] },
    { from: "held", on: "keep", to: "live" },
    { from: "none", on: "own-write", to: "live" },
    { from: ["live", "rollback-proposed"], on: "own-write", to: "live", when: ["differs-from-live"] },
    { from: "held", on: "own-write", to: "rollback-proposed", when: ["rewrites-live", "rollback-open"] },
    { from: "held", on: "own-write", to: "live" },
    { from: "held", on: "accept", to: "live", when: ["holds-the-tip", "passed-or-over"] },
    { from: "live", on: "propose-rollback", to: "rollback-proposed" },
    { from: "held", on: "propose-rollback", to: "same", when: ["has-live", "no-rollback-open"] },
    { from: "rollback-proposed", on: "decide-rollback", to: "live", when: ["answers-the-open"] },
    { from: "held", on: "decide-rollback", to: "same", when: ["answers-the-open"] },
  ],
  guards: {
    "differs-from-live": ({ state, payload }) => (payloadOf(payload)["candidate"] !== state.data.live ? null : "the candidate is the live recipe"),
    "rewrites-live": ({ state, payload }) => (payloadOf(payload)["candidate"] === state.data.live ? null : "the write is not the live recipe"),
    "rollback-open": ({ state }) => (state.data.rollback !== null ? null : "no rollback question names the live recipe"),
    "no-rollback-open": ({ state }) => (state.data.rollback === null ? null : `a rollback question for the live recipe is open already: ${state.data.rollback}`),
    "has-live": ({ state }) => (state.data.live !== null ? null : "no recipe is live, so there is nothing to roll back"),
    "holds-the-tip": ({ state, payload }) => (payloadOf(payload)["candidate"] === state.data.held ? null : `${short(payloadOf(payload)["candidate"])} is not the held tip`),
    "passed-or-over": ({ payload }) => {
      const p = payloadOf(payload);
      return p["result"] === "pass" || p["over"] === true ? null : `the holdout check of ${short(p["candidate"])} failed: the draft stays; accept over it with --over-holdout, which is logged`;
    },
    "answers-the-open": ({ state, payload }) => (state.data.rollback !== null && payloadOf(payload)["decision"] === state.data.rollback ? null : "the answer names no open rollback question of the live recipe"),
  },
  reduce: (data, event): RecipeData => {
    switch (event.kind) {
      case "keep": return { ...data, held: event.payload.candidate === data.live ? null : event.payload.candidate };
      case "own-write": return { live: event.payload.candidate, held: null, previous: data.live, rollback: event.payload.candidate === data.live ? data.rollback : null };
      case "accept": return { live: event.payload.candidate, held: null, previous: data.live, rollback: null };
      case "propose-rollback": return { ...data, rollback: event.payload.decision };
      case "decide-rollback": return { ...data, rollback: null };
    }
  },
};

/** The recipe kind as the Lean generator and `kindProblems` read it. */
export const RECIPE = describe(recipe);
/** The kinds this module offers the Lean generator, described. */
export const REGISTERED = [RECIPE] as const;

/** One line of the experiment log as the fold reads it. `person` is whether the line's actor is a person. */
export interface LineSeen {
  readonly kind: "experiment" | "holdout";
  readonly candidate: string;
  readonly verdict?: string;
  readonly person: boolean;
  readonly result?: string;
  readonly over?: boolean;
}
/** What the fold reads: the recipe live before the log, the log's lines in order, and the open rollback questions with the recipe each names. */
export interface RecipeSeen {
  readonly before: string | null;
  readonly lines: readonly LineSeen[];
  readonly open: readonly { readonly decision: string; readonly live: string }[];
}

export const PERSON: Actor = { kind: "person", id: "a person", verified: true };
export const AGENT: Actor = { kind: "agent", id: "an agent", session: null };
const EVALUATOR: Actor = { kind: "system", id: "evaluator" };
const MONITOR: Actor = { kind: "system", id: "monitor" };
type Fired = { readonly event: EventOf<RecipeEvents>; readonly actor: Actor };

/**
 * What the log says happened, in order. Pure. An agent's keep is the evaluator's keep; a person's write that is not a
 * fail is their own write, a discard too, because a person decides; a holdout line that passed or was accepted over is
 * a person's accept. An agent's discard, a fail and a failed check accepted over nothing moved nothing, so they are no
 * event.
 */
export function recipeEvents(seen: Pick<RecipeSeen, "before" | "lines">): readonly Fired[] {
  const out: Fired[] = [];
  if (seen.before !== null) out.push({ event: { kind: "own-write", payload: { candidate: seen.before } }, actor: PERSON });
  for (const l of seen.lines) {
    if (l.kind === "holdout") {
      if (l.result === "pass" || l.over === true) out.push({ event: { kind: "accept", payload: { candidate: l.candidate, result: l.result === "pass" ? "pass" : "fail", over: l.over === true } }, actor: PERSON });
    } else if (l.person && (l.verdict === "keep" || l.verdict === "discard")) out.push({ event: { kind: "own-write", payload: { candidate: l.candidate } }, actor: PERSON });
    else if (!l.person && l.verdict === "keep") out.push({ event: { kind: "keep", payload: { candidate: l.candidate } }, actor: EVALUATOR });
  }
  return out;
}

const ctxOf = (actor: Actor, at: Instant): StepCtx => ({ actor, at, depends: () => [], override: null, party: () => false, admitted: false });

/**
 * A recipe's own state now: the log's events admitted one by one through the machine, then a propose-rollback for
 * each open question that names the live recipe. Pure. `refused` lists every event the table did not move, which an
 * honest log never has: a second open question on one live recipe, which the route filed before this kind, is one.
 */
export function recipeStateOf(seen: RecipeSeen & { readonly at: Instant }): { readonly state: NodeState<RecipeState, RecipeData>; readonly refused: readonly { readonly event: RecipeEvent; readonly why: string }[] } {
  let state: NodeState<RecipeState, RecipeData> = { s: recipe.initial.s, data: recipe.initial.data, causes: [] };
  const refused: { event: RecipeEvent; why: string }[] = [];
  const fire = ({ event, actor }: Fired): void => {
    const out = step(recipe, state, event, ctxOf(actor, seen.at));
    if (out.moved) state = out.to;
    else refused.push({ event: event.kind, why: out.refused?.why ?? "held for a person" });
  };
  for (const f of recipeEvents(seen)) fire(f);
  const live = state.data.live;
  for (const o of seen.open) if (o.live === live) fire({ event: { kind: "propose-rollback", payload: { decision: o.decision } }, actor: MONITOR });
  return { state, refused };
}

/** What the table answers one actor's event: it moved, it is held for a person, or it is refused with the machine's rule. */
export interface Asked {
  readonly to: NodeState<RecipeState, RecipeData>;
  readonly moved: boolean;
  readonly held: boolean;
  readonly refused: { readonly rule: string; readonly why: string } | null;
}

/** One event of the table as the route asks it, for a person, an agent or the monitor. Pure. */
export function askRecipe<K extends RecipeEvent>(state: NodeState<RecipeState, RecipeData>, kind: K, payload: RecipeEvents[K], by: "person" | "agent" | "monitor", at: Instant): Asked {
  const actor = by === "person" ? PERSON : by === "agent" ? AGENT : MONITOR;
  const out = step(recipe, state, { kind, payload } as EventOf<RecipeEvents>, ctxOf(actor, at));
  return { to: out.to, moved: out.moved, held: out.held, refused: out.refused ? { rule: out.refused.rule, why: out.refused.why } : null };
}

/**
 * A state and an event the table has a row for, whose guards pass, so `step` reaches the authority column instead of
 * stopping at no row or a guard. One per event.
 */
const AUTHORITY_AT = "2026-01-01T00:00:00.000Z" as Instant;
const authorityProbe = (kind: RecipeEvent): { readonly state: NodeState<RecipeState, RecipeData>; readonly event: EventOf<RecipeEvents> } => {
  const blank: RecipeData = { live: null, held: null, previous: null, rollback: null };
  const none: NodeState<RecipeState, RecipeData> = { s: "none", data: blank, causes: [] };
  switch (kind) {
    case "keep": return { state: none, event: { kind, payload: { candidate: "c" } } };
    case "own-write": return { state: none, event: { kind, payload: { candidate: "c" } } };
    case "accept": return { state: { s: "held", data: { ...blank, live: "a", held: "b" }, causes: [] }, event: { kind, payload: { candidate: "b", result: "pass", over: false } } };
    case "propose-rollback": return { state: { s: "live", data: { ...blank, live: "a" }, causes: [] }, event: { kind, payload: { decision: "r1" } } };
    case "decide-rollback": return { state: { s: "rollback-proposed", data: { ...blank, live: "a", rollback: "r1" }, causes: [] }, event: { kind, payload: { decision: "r1" } } };
  }
};

/**
 * Whether an actor may fire an event at all. `step` answers, on a row whose guards pass, so an agent's accept is
 * refused as an agent's and never answered with a guard about the tip. Pure.
 */
export const mayAct = (kind: RecipeEvent, by: "person" | "agent"): boolean => {
  const probe = authorityProbe(kind);
  const out = step(recipe, probe.state, probe.event, ctxOf(by === "person" ? PERSON : AGENT, AUTHORITY_AT));
  if (out.moved) return true;
  if (out.held) return false;
  return out.refused?.rule !== "authority";
};
