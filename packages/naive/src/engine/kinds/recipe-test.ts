// Tests the recipe kind (EE-300, recipe.ts) against the rules its TLA+ model checks
// (docs/design/models/recipe/Recipe.tla): the table breaks none of the machine's rules, only a person makes a recipe
// live, an agent's keep is held for a person, an agent never accepts, a failed holdout goes live only over it, the
// monitor changes neither the live recipe nor the tip and files one question per live recipe, and the experiment log
// folds to the state the route reads.
//
//   node packages/naive/src/engine/kinds/recipe-test.ts

import type { Actor, EventOf, Instant, NodeState, StepCtx } from "../../platform/graph/machine.ts";
import { kindProblems, step } from "../../platform/graph/machine.ts";
import type { RecipeData, RecipeEvents, RecipeState } from "./recipe.ts";
import { askRecipe, mayAct, recipe, RECIPE_STATES, recipeEvents, recipeStateOf, REGISTERED } from "./recipe.ts";

const at = "2026-01-01T00:00:00Z" as Instant;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const PERSON: Actor = { kind: "person", id: "p", verified: true };
const AGENT: Actor = { kind: "agent", id: "strategy-researcher", session: null };
const EVALUATOR: Actor = { kind: "system", id: "evaluator" };
const MONITOR: Actor = { kind: "system", id: "monitor" };
const ACTORS = [PERSON, AGENT, EVALUATOR, MONITOR];
const ctx = (actor: Actor): StepCtx => ({ actor, at, depends: () => [], override: null, party: () => false, admitted: false });
const state = (s: RecipeState, data: Partial<RecipeData> = {}): NodeState<RecipeState, RecipeData> => ({ s, data: { ...recipe.initial.data, ...data }, causes: [] });
const fire = (st: NodeState<RecipeState, RecipeData>, event: EventOf<RecipeEvents>, actor: Actor) => step(recipe, st, event, ctx(actor));

const described = REGISTERED[0]!;
const problems = kindProblems(new Map([[described.id, described]]));
expect("the kind's table breaks none of the machine's rules", problems.length === 0, problems);
expect("every state reads as a stage: none absent, held proposed, live and rollback-proposed open, and none absorbs",
  described.stageOf("none") === "absent" && described.stageOf("held") === "proposed" && described.stageOf("live") === "open"
  && described.stageOf("rollback-proposed") === "open" && RECIPE_STATES.every((s) => recipe.states[s].absorbing !== true));

// Every state the route can be in, each with the data that state carries.
const STATES: readonly NodeState<RecipeState, RecipeData>[] = [
  state("none"),
  state("held", { held: "b" }),
  state("held", { live: "a", held: "b" }),
  state("held", { live: "a", held: "b", rollback: "r1" }),
  state("live", { live: "a" }),
  state("rollback-proposed", { live: "a", rollback: "r1" }),
];
const EVENTS: readonly EventOf<RecipeEvents>[] = [
  { kind: "keep", payload: { candidate: "c" } },
  { kind: "keep", payload: { candidate: "a" } },
  { kind: "keep", payload: { candidate: "b" } },
  { kind: "own-write", payload: { candidate: "c" } },
  { kind: "own-write", payload: { candidate: "a" } },
  { kind: "accept", payload: { candidate: "b", result: "pass", over: false } },
  { kind: "accept", payload: { candidate: "b", result: "fail", over: false } },
  { kind: "accept", payload: { candidate: "b", result: "fail", over: true } },
  { kind: "propose-rollback", payload: { decision: "r2" } },
  { kind: "decide-rollback", payload: { decision: "r1" } },
];
const everything = STATES.flatMap((st) => EVENTS.flatMap((e) => ACTORS.map((a) => ({ st, e, a, out: fire(st, e, a) }))));

// OnlyAPersonMakesLive: a move that changes the live recipe was fired by a person.
const madeLive = everything.filter(({ st, out }) => out.moved && out.to.data.live !== st.data.live);
expect("only a person makes a recipe live, by their own write or their accept", madeLive.length > 0 && madeLive.every(({ a }) => a.kind === "person"),
  madeLive.filter(({ a }) => a.kind !== "person").map(({ st, e, a }) => [st.s, e.kind, a.kind]));
// HeldIsNotLive and the status order: a held state always holds a tip that is not live; no other state holds one.
const reached = everything.filter(({ out }) => out.moved).map(({ out }) => out.to);
expect("a held recipe holds a tip that is not the live recipe, and no other state holds a tip",
  reached.every((t) => (t.s === "held") === (t.data.held !== null) && (t.data.held === null || t.data.held !== t.data.live)), reached.filter((t) => (t.s === "held") !== (t.data.held !== null)));
expect("rollback-proposed always names an open question on a live recipe", reached.filter((t) => t.s === "rollback-proposed").every((t) => t.data.rollback !== null && t.data.live !== null));
// MonitorNeverChangesLive.
const proposals = everything.filter(({ e, out }) => e.kind === "propose-rollback" && out.moved);
expect("the monitor's question changes neither the live recipe nor the held tip", proposals.length > 0 && proposals.every(({ st, out }) => out.to.data.live === st.data.live && out.to.data.held === st.data.held));
// OneOpenRollbackPerLive.
expect("a second rollback question on a live recipe that has one open has no row", fire(state("rollback-proposed", { live: "a", rollback: "r1" }), { kind: "propose-rollback", payload: { decision: "r2" } }, MONITOR).refused?.rule === "no-row");
expect("nor while a tip is held over a live recipe that has one open", (() => { const o = fire(state("held", { live: "a", held: "b", rollback: "r1" }), { kind: "propose-rollback", payload: { decision: "r2" } }, MONITOR); return o.refused?.rule === "guard" && /open already: r1/.test(o.refused.why); })());
expect("and none with no live recipe to roll back", fire(state("held", { held: "b" }), { kind: "propose-rollback", payload: { decision: "r2" } }, MONITOR).refused?.rule === "guard"
  && fire(state("none"), { kind: "propose-rollback", payload: { decision: "r2" } }, MONITOR).refused?.rule === "no-row");

// Authority.
const live = state("live", { live: "a" });
const held = state("held", { live: "a", held: "b" });
expect("an agent's own write is held for a person, never landed", (() => { const o = fire(live, { kind: "own-write", payload: { candidate: "c" } }, AGENT); return o.held && !o.moved && o.to.s === "live"; })());
expect("an agent claiming the evaluator's keep is refused as the wrong party", fire(live, { kind: "keep", payload: { candidate: "c" } }, AGENT).refused?.refuse_rule === "wrong-party");
expect("the evaluator's keep holds the agent's candidate for a person", (() => { const o = fire(live, { kind: "keep", payload: { candidate: "c" } }, EVALUATOR); return o.to.s === "held" && o.to.data.held === "c" && o.to.data.live === "a"; })());
expect("an agent's accept is refused as one that only a person originates", fire(held, { kind: "accept", payload: { candidate: "b", result: "pass", over: false } }, AGENT).refused?.refuse_rule === "person-originates");
expect("mayAct reads the authority column before any guard: a person accepts, an agent does not", mayAct("accept", "person") && !mayAct("accept", "agent") && !mayAct("keep", "person"));
expect("an agent claiming the monitor's question is refused as the wrong party", fire(live, { kind: "propose-rollback", payload: { decision: "r1" } }, AGENT).refused?.refuse_rule === "wrong-party");

// FailedHoldoutNeedsOverride.
expect("a person accepts the held tip once its holdout passed", (() => { const o = fire(held, { kind: "accept", payload: { candidate: "b", result: "pass", over: false } }, PERSON); return o.to.s === "live" && o.to.data.live === "b" && o.to.data.previous === "a" && o.to.data.held === null; })());
expect("a failed holdout with no override leaves the tip held and says how to accept over it", (() => { const o = fire(held, { kind: "accept", payload: { candidate: "b", result: "fail", over: false } }, PERSON); return o.to.s === "held" && o.refused?.rule === "guard" && /--over-holdout/.test(o.refused.why); })());
expect("a person accepts over a failed holdout", fire(held, { kind: "accept", payload: { candidate: "b", result: "fail", over: true } }, PERSON).to.s === "live");
expect("an accept of anything but the held tip is refused", fire(held, { kind: "accept", payload: { candidate: "c", result: "pass", over: false } }, PERSON).refused?.rule === "guard");
expect("with no held tip there is nothing to accept", fire(live, { kind: "accept", payload: { candidate: "a", result: "pass", over: false } }, PERSON).refused?.rule === "no-row");

// Writes against the tip.
expect("a person's own write lands live and clears the held tip", (() => { const o = fire(held, { kind: "own-write", payload: { candidate: "c" } }, PERSON); return o.to.s === "live" && o.to.data.live === "c" && o.to.data.held === null; })());
expect("a person writing the live recipe back over a held tip keeps its open question", fire(state("held", { live: "a", held: "b", rollback: "r1" }), { kind: "own-write", payload: { candidate: "a" } }, PERSON).to.s === "rollback-proposed");
expect("a write of the live recipe with no tip held is refused: it is the tip", fire(live, { kind: "own-write", payload: { candidate: "a" } }, PERSON).refused?.rule === "guard");
expect("a person's write over an open question settles it by going live", (() => { const o = fire(state("rollback-proposed", { live: "a", rollback: "r1" }), { kind: "own-write", payload: { candidate: "p" } }, PERSON); return o.to.s === "live" && o.to.data.rollback === null && o.to.data.previous === "a"; })());
expect("a keep of the live recipe while a tip is held makes the live recipe the tip again", fire(held, { kind: "keep", payload: { candidate: "a" } }, EVALUATOR).to.s === "live");
expect("only a person answers a rollback question: an agent is held", fire(state("rollback-proposed", { live: "a", rollback: "r1" }), { kind: "decide-rollback", payload: { decision: "r1" } }, AGENT).held
  && fire(state("rollback-proposed", { live: "a", rollback: "r1" }), { kind: "decide-rollback", payload: { decision: "r1" } }, PERSON).to.s === "live");

// askRecipe is the route's question.
expect("askRecipe answers the route: an agent's own write is held, a person's lands", askRecipe(live, "own-write", { candidate: "c" }, "agent", at).held && askRecipe(live, "own-write", { candidate: "c" }, "person", at).moved);
expect("askRecipe gives the monitor's refusal with its rule", askRecipe(state("rollback-proposed", { live: "a", rollback: "r1" }), "propose-rollback", { decision: "r2" }, "monitor", at).refused?.rule === "no-row");

// The fold from the experiment log.
expect("a log line becomes the event it says: a person's discard is their own write, an agent's discard is nothing",
  recipeEvents({ before: "a", lines: [{ kind: "experiment", candidate: "b", verdict: "discard", person: true }, { kind: "experiment", candidate: "c", verdict: "discard", person: false }, { kind: "experiment", candidate: "d", verdict: "fail", person: true }] })
    .map((f) => `${f.event.kind}:${f.actor.kind}`).join() === "own-write:person,own-write:person");
const s1 = recipeStateOf({ before: "a", lines: [{ kind: "experiment", candidate: "b", verdict: "keep", person: false }], open: [], at });
expect("an agent's keep over a live recipe folds to held", s1.state.s === "held" && s1.state.data.held === "b" && s1.state.data.live === "a" && s1.refused.length === 0, s1);
const s2 = recipeStateOf({ before: "a", lines: [
  { kind: "experiment", candidate: "b", verdict: "keep", person: false },
  { kind: "holdout", candidate: "b", result: "fail", over: false, person: true },
], open: [], at });
expect("a failed holdout with no override folds to held", s2.state.s === "held" && s2.state.data.held === "b", s2);
const s3 = recipeStateOf({ before: "a", lines: [
  { kind: "experiment", candidate: "b", verdict: "keep", person: false },
  { kind: "holdout", candidate: "b", result: "fail", over: true, person: true },
], open: [{ decision: "r1", live: "b" }], at });
expect("an accept over a failed holdout, then an open question on the new live recipe, folds to rollback-proposed", s3.state.s === "rollback-proposed" && s3.state.data.live === "b" && s3.state.data.rollback === "r1", s3);
const s4 = recipeStateOf({ before: "a", lines: [], open: [{ decision: "r1", live: "a" }, { decision: "r2", live: "a" }], at });
expect("a second open question on one live recipe is reported refused, never counted", s4.state.data.rollback === "r1" && s4.refused.length === 1 && s4.refused[0]!.event === "propose-rollback", s4);
const s5 = recipeStateOf({ before: null, lines: [], open: [{ decision: "r1", live: "a" }], at });
expect("a question naming a recipe that is not live is not read", s5.state.s === "none" && s5.refused.length === 0, s5);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("recipe kind: all pass");
