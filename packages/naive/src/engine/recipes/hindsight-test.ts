// Tests that hindsight resolves a decision forecast (packages/naive/src/engine/recipes/render.ts, hindsightDoc): a
// forecast whose settles resolve it by a person deciding its decision is scored as the plan scores it
// (forecastOutcomes), so a person's decision decided inside the window after the render's as-of point makes the
// outcome 1, and no decision, one decided after the window or one for another subject makes it 0. Before this a
// decision forecast in hindsight had outcome null and paid nothing. It runs the example recipe on the example
// library's signals, in the sandbox, with no venture written.
//
//   node packages/naive/src/engine/recipes/hindsight-test.ts

import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadSignals, recordTypeFor } from "./eval-set.ts";
import { forecastOutcomes, recipeInput, settledRecord, type Decided } from "./outcomes.ts";
import { hindsightDoc } from "./render.ts";
import { runRecipe, recipeExports } from "./sandbox.ts";
import { durationMs, rowLoss, type Settles } from "./scoring.ts";
import type { Reception } from "../../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const repo = fileURLToPath(new URL("../../../../../", import.meta.url));
const examples = join(repo, "packages/naive/src/records/examples/signals");
const PATTERN = "competitors/[id]/signals", SUBJECT = "acme-robotics";
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");
const tmp = mkdtempSync(join(tmpdir(), "naive-hindsight-"));
const round = (x: number) => Math.round(x * 1e9) / 1e9; // as render.ts rounds a loss

try {
  const dir = join(tmp, "signals");
  cpSync(examples, dir, { recursive: true });
  const { known, types } = await loadSignals(dir);
  const source = readFileSync(join(examples, "competitors/[id]/signals.recipe.ts"), "utf8");
  const ex = await recipeExports(source);
  if (!ex.ok) throw new Error(ex.reason);
  const ranges = ex.output.hears.signals as string[];
  const doc0 = JSON.parse(readFileSync(join(examples, `competitors/${SUBJECT}/signals.reception.json`), "utf8")) as Reception;
  const doc: Reception = { ...doc0, receptions: doc0.receptions.map(({ hindsight: _h, ...r }) => r) };
  const base = recordTypeFor(PATTERN)?.settles as Settles;
  // The same record type with its forecast resolved by a person deciding act-<subject> within 90 days.
  const settles: Settles = { ...base, forecasts: { p_raise_90d: { resolved_by: { decision: "decided-or-dismissed", proposal: "act" }, window: "90d" } } };
  const t = Date.parse(doc.as_of), h = durationMs(settles.horizon);
  const now = t + h + DAY;
  const decision = (id: string, at: number): Decided => ({ id, decided_at: iso(at), known: iso(at) });

  // What the plan would score: the recipe's record at the as-of point against the settled record, with the outcome given.
  const ran = await runRecipe(source, recipeInput(known, ranges, PATTERN, SUBJECT, t), null, { subjects: [SUBJECT] });
  if (!ran.ok) throw new Error(ran.reason);
  const predicted = ran.output.record as Record<string, unknown>;
  const settled = settledRecord(known, types, PATTERN, SUBJECT, t, h);
  const expected = (o: 0 | 1) => round(rowLoss(settles, predicted, settled, { p_raise_90d: o }));
  expect("the example recipe forecasts a raise that is neither 0 nor 1, so the two outcomes score differently", typeof predicted.p_raise_90d === "number" && expected(1) !== expected(0), predicted.p_raise_90d);

  const label = async (decided?: readonly Decided[]) => {
    const r = await hindsightDoc({ doc, source, ranges, pattern: PATTERN, subject: SUBJECT, schema: "competitor-signals.schema.json", known, types, settles, facts: {}, now, ...(decided ? { decided } : {}) });
    if (!r.ok) throw new Error(r.reason);
    return r.doc.receptions.map((x) => x.hindsight?.loss_with);
  };

  const inside = [decision(`act-${SUBJECT}`, t + 10 * DAY)];
  expect("forecastOutcomes resolves the forecast to 1 by a person's decision inside the window", forecastOutcomes(settles, known, inside, types, SUBJECT, t).p_raise_90d === 1);
  const withDecision = await label(inside);
  expect("hindsight scores the forecast with outcome 1 when a person decided its decision inside the window after the as-of point",
    withDecision.length > 0 && withDecision.every((l) => l === expected(1)), [withDecision, expected(1)]);
  const none = await label();
  expect("with no decision the forecast's outcome is 0, not null: the forecast pays for its probability", none.every((l) => l === expected(0)), [none, expected(0)]);
  const late = await label([decision(`act-${SUBJECT}`, t + 120 * DAY)]);
  expect("a decision decided after the window counts as no decision", late.every((l) => l === expected(0)), late);
  const other = await label([decision("act-someone-else", t + 10 * DAY)]);
  expect("another subject's decision does not resolve this subject's forecast", other.every((l) => l === expected(0)), other);
  const before = await label([decision(`act-${SUBJECT}`, t - 5 * DAY)]);
  expect("a decision decided before the as-of point counts as no decision", before.every((l) => l === expected(0)), before);

  // The shipped type resolves its forecast by signals, and that path is unchanged.
  const bySignals = await hindsightDoc({ doc, source, ranges, pattern: PATTERN, subject: SUBJECT, schema: "competitor-signals.schema.json", known, types, settles: base, facts: {}, now });
  const o = forecastOutcomes(base, known, [], types, SUBJECT, t).p_raise_90d;
  expect("a forecast resolved by signals is scored by its settled signals as before",
    bySignals.ok && (o === 0 || o === 1) && bySignals.doc.receptions.every((x) => x.hindsight?.loss_with === round(rowLoss(base, predicted, settled, { p_raise_90d: o }))), bySignals.ok ? bySignals.doc.receptions : bySignals);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(failed === 0 ? "\nall passed" : `\n${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
