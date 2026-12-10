// Product Anatomy Matrix runner, version 0.3.0 (unevaluated).
//
//   node anatomy.ts request <venture>                      print the Jev request; sends nothing
//   node anatomy.ts score   <venture> <answers.json> --send ask the judge, write the answers file
//   node anatomy.ts matrix  <venture> <answers.json> [--json] deduce portfolio roles for every phase (Markdown, or JSON)
//
// <venture> is a venture folder (venture.json plus products/*.json, EE-011) or a
// single input file with `venture`, `core`, `products` and `flows`.
//
// Order matters: the venture's core product (promise, who it is made to, what it must
// not deliver, the competence behind it) is fixed first, and every product is
// judged against it. Jev answers the typed questions in product-anatomy.questions.json (EE-253), one per
// product. Spillover comes from each product's `flows_to` (or the input's `flows`). A wedge flows into the
// flagship or is a standalone part of it (`part_of`); a revenue engine needs a revenue score of at least
// must_hold.revenue_engine. Must-holds are checked in
// code, never by Jev. Weights live in phases.json, so re-weighting a phase never
// needs re-scoring. score asks through the one judge seam (EE-252, judge in
// packages/naive/src/engine/caching.ts): NAIVE_JUDGE_CMD on a laptop, the host's judge hook
// when hosted. --send is the person's consent to send the products; the scorer is the
// model the judge reports. Without a judge, a reasoning model fills the same answers file
// by hand and says so in its `scorer` field.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ventureFile } from "../../../../core/venture-paths.ts";
import { runSync } from "../../../../core/effect/run.ts";
import type { JudgeQuestion } from "../../../../core/judge-protocol.ts";
import { question, questionsBeside } from "../../../../core/judge-questions.ts";
import { judge, type Judged, JudgeWithheld } from "../../../../engine/caching.ts";
import { loadPhases } from "../../../../phases/phases.ts";
import type { Product, Venture } from "../../../../records/types/records.d.ts";
import { now as clockNow } from "../../../../platform/clock.ts";

/** The runner's input: a venture folder read as one, or a single input file. */
type Input = { venture: Venture; core?: Venture["core"]; products: Record<string, Product>; flows?: { from: string; to: string }[] };
/** Each product's answers by question id, and `<question>_confidence`. */
type AnswersFile = { scorer: string; scored?: string; answers: Record<string, Record<string, number>> };
type Weights = Record<string, Record<string, number>>;
type MustHold = { flagship: { promise_delivery_at_least: number; promise_breach_below: number }; revenue_engine: { revenue_at_least: number } };

const here = dirname(fileURLToPath(import.meta.url));
const load = (p: string) => JSON.parse(readFileSync(p, "utf8"));
/** One typed question Jev answers per product, from product-anatomy.questions.json (EE-253). */
const QUESTIONS = questionsBeside(import.meta.url, "product-anatomy");
const { weights, must_hold, tie } = load(join(here, "phases.json")) as { weights: Weights; must_hold: MustHold; tie: number };
// The phases, their questions and gates come from the phase modules (EE-126); phases.json holds only the weights.
// Discovery has no weights: no product is ranked before the core product exists.
const phases = runSync(loadPhases()).filter((p) => weights[p.id])
  .map(({ id, name, question, binding_constraint, gate, references }) => ({ id, name, question, binding_constraint, gate: gate.name, references, weights: weights[id] }));

// A venture folder is read as one input: venture.json, products/*.json, flows from flows_to.
function readVenture(path: string): Input {
  if (!statSync(path).isDirectory()) {
    const input = load(path) as Input & { company?: Venture };
    if (input.company) input.venture ??= input.company;
    return input;
  }
  const venture = load(ventureFile(path, "venture.json")) as Venture;
  const dir = join(path, "products");
  const cards = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => load(ventureFile(dir, f)) as Product) : [];
  const products = Object.fromEntries(cards.map((c) => [c.id, c]));
  const flows = cards.flatMap((c) => (c.flows_to ?? []).map((to) => ({ from: c.id, to })));
  return { venture, core: venture.core, products, flows };
}

function request(input: Input) {
  const qs: Record<string, JudgeQuestion> = {};
  for (const pid of Object.keys(input.products)) {
    for (const qid of Object.keys(QUESTIONS.questions)) qs[`${qid}:${pid}`] = question(QUESTIONS, qid, { product: pid });
  }
  return { state: { venture: { ...input.venture, core: input.core }, products: input.products }, questions: qs };
}

async function score(input: Input, outPath: string, dir: string | null) {
  let judged: Judged;
  try { judged = await judge(dir, request(input), { site: "product-anatomy", send: true }); }
  catch (e) {
    if (!(e instanceof JudgeWithheld)) throw e;
    console.error(`${e.message}. Fill the answers file with a reasoning model instead, and name it in \`scorer\`.`);
    process.exit(3);
  }
  const scorer = judged.model ?? "judge";
  const out: { scorer: string; scored: string; answers: Record<string, Record<string, number | null>> } = { scorer, scored: clockNow().toISOString(), answers: {} };
  for (const [key, a] of Object.entries(judged.answers)) {
    const [qid, pid] = key.split(":");
    out.answers[pid] ??= {};
    out.answers[pid][qid] = a.type === "noul" ? a.noul : a.type === "score" ? a.score : null;
    out.answers[pid][`${qid}_confidence`] = a.type === "score" ? a.confidence : null;
  }
  writeFileSync(outPath, JSON.stringify(out, null, 2) + "\n");
  console.log(`wrote ${outPath} (${Object.keys(judged.answers).length} answers from ${scorer})`);
}

function norm(qid: string, v: number) {
  const q = QUESTIONS.questions[qid];
  return q.type === "score" && "criteria" in q ? v / (q.criteria.length - 1) : v;
}

function deduce(input: Input, answersFile: AnswersFile) {
  const A = answersFile.answers;
  const pids = Object.keys(input.products);
  const out = Object.fromEntries(pids.map((p) => [p, 0]));
  for (const f of input.flows ?? []) out[f.from] += 1;
  const maxOut = Math.max(1, ...Object.values(out));
  const phaseIndex = Object.fromEntries(phases.map((p, i) => [p.id, i]));
  const now = phaseIndex[input.venture.phase] ?? -1; // -1: still in discovery, every phase is a projection

  // Substrate: the product that is the core competence itself, phase-independent.
  const substrate = pids.filter((p) => A[p].competence_draw >= 2.5)
    .sort((a, b) => A[b].competence_draw - A[a].competence_draw || out[b] - out[a])[0] ?? null;

  const byPhase = phases.map((ph, i) => {
    const allowed = (p: string) => i >= phaseIndex[input.products[p].allowed_from ?? phases[0].id];
    const rows = pids.map((p) => {
      const w = ph.weights;
      let sum = 0, total = 0;
      for (const [c, wt] of Object.entries(w)) {
        sum += wt * (c === "spillover" ? out[p] / maxOut : norm(c, A[p][c]));
        total += wt;
      }
      const fails: string[] = [];
      if (!allowed(p)) fails.push(`not allowed until ${input.products[p].allowed_from}`);
      if (A[p].promise_delivery < must_hold.flagship.promise_delivery_at_least) fails.push("does not deliver the promise directly");
      if (A[p].promise_breach >= must_hold.flagship.promise_breach_below) fails.push("could breach the promise");
      return { p, score: sum / total, fails };
    }).sort((a, b) => b.score - a.score);

    const eligible = rows.filter((r) => !r.fails.length);
    const flagship = eligible[0]?.p ?? null;
    const tied = eligible.filter((r) => r.p !== flagship && eligible[0].score - r.score < tie).map((r) => r.p);
    // A revenue engine needs real revenue, not merely the most of very little.
    const topRevenue = Math.max(...pids.filter(allowed).map((p) => A[p].revenue));
    const revenue = topRevenue < must_hold.revenue_engine.revenue_at_least ? []
      : pids.filter((p) => allowed(p) && A[p].revenue === topRevenue);
    // A wedge leads users into the flagship: it flows into it, or it is a part of the
    // flagship kit that also stands alone (part_of, EE-015).
    const leadsIn = (p: string) => (input.flows ?? []).some((f) => f.from === p && f.to === flagship)
      || (flagship !== null && (input.products[p].part_of ?? []).includes(flagship));
    // Each role is kept as an id (for data) and as the words the Markdown shows.
    const role: Record<string, string> = {}, roleIds: Record<string, { roles: string[]; revenue_engine_tied?: boolean; allowed_from?: string }> = {};
    for (const p of pids) {
      const r: string[] = [], ids: string[] = [];
      const add = (id: string, text: string) => { ids.push(id); r.push(text); };
      if (p === flagship) add("flagship", "flagship");
      if (p === substrate) add("substrate", "substrate");
      if (revenue.includes(p)) add("revenue-engine", revenue.length > 1 ? "revenue engine (tied)" : "revenue engine");
      if (!r.length) {
        if (!allowed(p)) add("option", `option (allowed from ${input.products[p].allowed_from})`);
        else if (leadsIn(p) && A[p].ready >= 2) add("wedge", "wedge");
        else if (A[p].promise_delivery <= 1 && A[p].competence_draw <= 1) add("unassigned", "unassigned: weak tie to the core");
        else add("end-product", "end product");
      }
      role[p] = r.join(" + ");
      roleIds[p] = { roles: ids, ...(revenue.includes(p) && revenue.length > 1 ? { revenue_engine_tied: true } : {}), ...(!allowed(p) ? { allowed_from: input.products[p].allowed_from } : {}) };
    }
    return { phase: ph, rows, flagship, tied, role, roleIds, projection: i > now, successor: undefined as string | undefined };
  });

  byPhase.forEach((b, i) => {
    const next = byPhase[i + 1];
    if (next && next.flagship && next.flagship !== b.flagship) b.successor = next.flagship;
  });
  return { substrate, byPhase, out };
}

// The matrix as data (A-001): what the Markdown report shows, for tests and agents to read.
type Deduced = ReturnType<typeof deduce>;

function toJson(input: Input, answersFile: AnswersFile, d: Deduced) {
  return {
    venture: input.venture.id ?? input.venture.name, phase: input.venture.phase, scorer: answersFile.scorer,
    substrate: d.substrate,
    phases: d.byPhase.map((b) => ({
      id: b.phase.id, name: b.phase.name, projection: b.projection, flagship: b.flagship, tied: b.tied, successor: b.successor ?? null,
      roles: b.roleIds,
      role_text: b.role,
      scores: Object.fromEntries(b.rows.map((r) => [r.p, { score: +r.score.toFixed(2), flagship_fails: r.fails }])),
    })),
  };
}

function report(input: Input, answersFile: AnswersFile, d: Deduced) {
  const name = (p: string) => input.products[p].name;
  const lines = [`# Product Anatomy Matrix: ${input.venture.name}`, "",
    `Scored by: ${answersFile.scorer.replace(/\.$/, "")}. Current phase: ${input.venture.phase}. Later phases are projections from today's answers; re-answer at each gate.`, "",
    `Core promise: ${input.core?.promise}`, ""];
  lines.push("Portfolio role by phase:", "", `| Product | ${phases.map((p) => p.name).join(" | ")} |`, `| --- |${phases.map(() => " --- |").join("")}`);
  for (const p of Object.keys(input.products)) lines.push(`| ${name(p)} | ${d.byPhase.map((b) => b.role[p]).join(" | ")} |`);
  for (const b of d.byPhase) {
    lines.push("", `## ${b.phase.name}${b.projection ? " (projection)" : ""}: ${b.phase.binding_constraint}. Gate: ${b.phase.gate}.`, "",
      "| Product | Phase score | Flagship must-holds |", "| --- | ---: | --- |");
    for (const r of b.rows) lines.push(`| ${name(r.p)} | ${r.score.toFixed(2)} | ${r.fails.length ? r.fails.join("; ") : "pass"} |`);
    lines.push("", `Flagship: ${b.flagship ? name(b.flagship) : "none passes the must-holds"}${b.tied.length ? ` (tie within ${tie} with ${b.tied.map(name).join(", ")})` : ""}.${b.successor ? ` Successor: ${name(b.successor)}.` : ""}`);
  }
  return lines.join("\n");
}

const [cmd, inputPath, answersPath] = process.argv.slice(2).filter((a) => a !== "--send" && a !== "--json");
if (!inputPath) { console.error("usage: node anatomy.ts request|score|matrix <input.json> [answers.json] [--send]"); process.exit(2); }
const input = readVenture(inputPath);
if (!input.core) { console.error("This venture has no core product yet. State it before ranking products (it is required once the venture leaves discovery)."); process.exit(2); }
if (cmd === "request") console.log(JSON.stringify(request(input), null, 2));
else if (cmd === "score") {
  if (!process.argv.includes("--send")) { console.log(JSON.stringify(request(input), null, 2)); console.error("Printed only. Add --send to ask the judge."); }
  else await score(input, answersPath, statSync(inputPath).isDirectory() ? inputPath : null);
} else if (cmd === "matrix") {
  const answers = load(answersPath);
  const d = deduce(input, answers);
  console.log(process.argv.includes("--json") ? JSON.stringify(toJson(input, answers, d), null, 2) : report(input, answers, d));
} else { console.error(`unknown command ${cmd}`); process.exit(2); }
