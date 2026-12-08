// strategy/competitor-review as a TypeScript module, the pilot of workflows as Effect programs
// (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md). competitor-review.json beside it is generated from this
// file by scripts/workflow-json.ts and must not be edited by hand.
//
// What moved from prose into code: naming the open decisions the review serves is a query; checking that every
// competitor claim on public sources cites a dated source is a rule; whether a prediction is worth making turns on a
// date comparison (a signal seen since the last finished review); counting won and lost sales is arithmetic.
// Identifying competitors is web research, so it is generate, not code as the JSON once said. Trying the product
// signs up under the business's real name, so it is a person's step.

import { Effect } from "effect";
import { VentureFs } from "../../../core/effect/fs.ts";
import { readJson } from "../../../core/effect/fs.ts";
import { ventureFile } from "../../../core/venture-paths.ts";
import { now } from "../../../platform/clock.ts";
import { readRuns } from "../../../engine/due.ts";
import { code, consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import type { Competitor, DecisionRecord, Opportunity } from "../../../records/types/records.d.ts";

/** The record types an open decision may settle for this review to serve it. */
const BEARS_ON = new Set(["competitor", "competitor-signals", "product", "icp", "problem", "bet", "value-proposition"]);

/** Every JSON record in one logical folder of the business, each with its file name. Unreadable files are left out. */
const recordsIn = Effect.fnUntraced(function* <T>(dir: string, folder: string, suffix = ".json") {
  const fs = yield* VentureFs;
  const at = ventureFile(dir, folder);
  if (!(yield* fs.exists(at))) return [] as { name: string; record: T }[];
  const out: { name: string; record: T }[] = [];
  for (const name of (yield* fs.list(at)).toSorted()) {
    if (!name.endsWith(suffix)) continue;
    const record = yield* readJson(`${at}/${name}`).pipe(Effect.orElseSucceed((): unknown => null));
    if (record !== null && typeof record === "object") out.push({ name, record: record as T });
  }
  return out;
});

/** When this workflow last finished a run, or null. */
const lastFinished = Effect.fnUntraced(function* (ctx: StepContext) {
  const runs = (yield* readRuns(ctx.dir)).filter((r) => r.workflow === ctx.workflow && r.outcome === "done" && r.run !== ctx.run);
  return runs.length ? runs.map((r) => r.at).toSorted().at(-1) ?? null : null;
});

/** The open decisions the review serves: those whose record is one a competitor bears on. */
export const nameTheDecision = Effect.fn("nameTheDecision")(function* (ctx: StepContext) {
  const open = (yield* recordsIn<DecisionRecord>(ctx.dir, "decisions", ".decision.json"))
    .map((d) => d.record)
    .filter((d) => d.status === "open" && BEARS_ON.has(d.decides?.record ?? ""));
  if (!open.length) return { ok: true, why: "no open decision settles a competitor, product, customer profile, problem, bet or value proposition, so this review only brings the competitor records up to date" };
  const named = open.map((d) => `${d.id}${d.due ? ` (due ${d.due.slice(0, 10)})` : ""}`).join(", ");
  return { ok: true, why: `the review serves ${open.length} open decision${open.length === 1 ? "" : "s"}: ${named}` };
});

/** Every competitor on public sources cites at least one source, and no source was read after today. */
export const checkSources = Effect.fn("checkSources")(function* (ctx: StepContext) {
  const today = now().toISOString().slice(0, 10);
  const all = yield* recordsIn<Competitor>(ctx.dir, "competitors");
  const bad: string[] = [];
  for (const { record: c } of all) {
    if ((c.kind ?? "competitor") === "competitor" && c.basis === "public-source" && !(c.sources ?? []).length) bad.push(`${c.id} rests on public sources and cites none`);
    for (const s of c.sources ?? []) if (s.read > today) bad.push(`${c.id} cites ${s.url} as read on ${s.read}, after today`);
  }
  if (bad.length) return { ok: false, why: `competitor sources fail the rule: ${bad.join("; ")}` };
  return { ok: true, why: `all ${all.length} competitor records hold the rule: a competitor on public sources cites a source, and no source is dated after today` };
});

/** A signal about a competitor was seen since the last finished review (or there is no finished review yet). */
export const newSignals = Effect.fn("newSignals")(function* (ctx: StepContext) {
  const since = (yield* lastFinished(ctx))?.slice(0, 10) ?? null;
  const fs = yield* VentureFs;
  const root = ventureFile(ctx.dir, "competitors");
  const seen: string[] = [];
  if (yield* fs.exists(root)) {
    for (const name of (yield* fs.list(root)).toSorted()) {
      const file = `${root}/${name}/signals.json`;
      if (!(yield* fs.exists(file))) continue;
      const s = yield* readJson(file).pipe(Effect.orElseSucceed((): unknown => null));
      const last = s !== null && typeof s === "object" && "last_seen" in s && typeof s.last_seen === "string" ? s.last_seen : null;
      if (last && (since === null || last > since)) seen.push(`${name} (last seen ${last})`);
    }
  }
  if (!seen.length) return { holds: false, why: since ? `no competitor signal was seen since the last finished review on ${since}, so there is nothing new to predict from` : "no competitor has a signal, so there is nothing to predict from" };
  return { holds: true, why: `signals seen ${since ? `since ${since}` : "with no finished review before"}: ${seen.join(", ")}` };
});

const closed = Effect.fnUntraced(function* (ctx: StepContext) {
  return (yield* recordsIn<Opportunity>(ctx.dir, "sales/opportunities")).map((o) => o.record).filter((o) => (o.pipeline_stage === "won" || o.pipeline_stage === "lost") && o.outcome);
});

/** At least one won or lost sale records its reason. */
export const anyClosedWithReason = Effect.fn("anyClosedWithReason")(function* (ctx: StepContext) {
  const n = (yield* closed(ctx)).length;
  return n ? { holds: true, why: `${n} closed sale${n === 1 ? "" : "s"} record${n === 1 ? "s" : ""} a reason` } : { holds: false, why: "no won or lost sale records a reason, so there is nothing to count" };
});

/** Won and lost sales by competitor and by kind of reason. */
export const winLoss = Effect.fn("winLoss")(function* (ctx: StepContext) {
  const all = yield* closed(ctx);
  const tally = (key: (o: Opportunity) => string) => {
    const n = new Map<string, number>();
    for (const o of all) n.set(key(o), (n.get(key(o)) ?? 0) + 1);
    return [...n].map(([k, v]) => `${k} ${v}`).join(", ");
  };
  const won = all.filter((o) => o.pipeline_stage === "won").length;
  return { ok: true, why: `${won} won and ${all.length - won} lost with a reason; by competitor: ${tally((o) => o.outcome?.competitor ?? "none named")}; by reason: ${tally((o) => o.outcome?.category ?? "uncategorized")}` };
});

export default workflow({
  id: "competitor-review",
  function: "strategy",
  title: "Review competitors and the customer's alternatives",
  goal: "Each competitor and alternative that bears on an open decision has a current record with its sources, and every finding is attached to the decision it confirms or changes.",
  measures: ["learning"],
  trigger: { kind: "schedule", cadence: "monthly" },
  requires: { records: ["foundation/problem", "foundation/icp"] },
  reads: ["decisions/*", "foundation/icp", "foundation/problem", "product", "purpose/competitor", "purpose/competitor-signals", "sales/opportunities", "validation/*"],
  steps: [
    code("name-the-decision", { do: "Name the open decisions this review serves, those that settle a competitor, a product, a customer profile, the problem, a bet or the value proposition, with the date each is due, and when there is none say so and keep the review to bringing the records up to date." }, nameTheDecision),
    generate("identify-competitors", { do: "List who serves the same customer with an offering that can replace the venture's, from public sources only, and write or update one competitor record each, naming every source and the date it was read.", skill: "competitor-research", activity: "1.1.1.1", writes: ["purpose/competitor/[id]"] }),
    code("check-sources", { do: "Check that every competitor resting on public sources cites at least one source and that no source is dated after today, and stop the review when one does not." }, checkSources),
    generate("identify-alternatives", { do: "List what the customer does today in place of the venture's offering, doing nothing included, from the interview records, and mark each one a guess where no interview says it.", skill: "competitor-research", activity: "1.1.1.3", writes: ["purpose/competitor/[id]"] }),
    generate("evaluate", { do: "For each competitor that bears on the decision, write what it does and does not do next to the venture's product as the records describe it, and say which claims rest on the competitor's own words.", skill: "competitor-research", activity: "1.1.1.2", writes: ["purpose/competitor/[id]"] }),
    consider(
      generate("predict-next-move", { do: "For each competitor that bears on the decision, write what it is likely to do next from its goals, its assumptions, its present strategy and its capabilities, and what would show the prediction wrong.", skill: "competitor-research", activity: "1.1.1.2" }),
      { why: "What a competitor does next can change what the venture should build or say first.", when: "A signal about a competitor was seen since the last finished review." },
      newSignals,
    ),
    consider(
      person("try-the-product", { do: "Sign up for the competitor's product as an ordinary customer under the venture's real name, use it for the customer's main task, and record what it does." }),
      { why: "A product page says what a competitor claims, and using the product shows what it does." },
    ),
    consider(
      code("win-loss", { do: "Count the won and lost sales that record a reason, by the competitor the buyer chose and by the kind of reason." }, winLoss),
      { why: "Buyers say which alternatives they weighed, which a competitor's site cannot.", when: "At least one won or lost sale records its reason." },
      anyClosedWithReason,
    ),
    consider(
      generate("propose-stance", { do: "Propose the venture's stance toward a competitor (compete, ignore, partner or build on) as a decision for the founder, with the evidence for each option.", skill: "competitor-research", raises: ["strategy-or-constitution"] }),
      { why: "A competitor can also be a supplier, a channel or a partner, and only the founder chooses how to stand toward it.", when: "A competitor that bears on an open decision has no stance on its record." },
    ),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "For each finding, name the open decision it confirms or changes and add it there as evidence, and raise what to look into next to the strategy lead.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-claim-sourced", kind: "review", check: "Does every competitor record written in this review cite a public source and the date it was read, and is every alternative with no interview behind it marked a guess?", reviewer: "strategy-lead" },
  ],
});
