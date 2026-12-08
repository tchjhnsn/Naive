// Tests packages/naive/src/engine/recipes/probe-outcomes.ts on a temporary venture: a person records what they made
// of a surfaced signal as a probe-outcome signal in the local library, an agent never can (refused at the write, and
// ignored on the read when it writes one anyway), a second outcome supersedes the first, and the inverse propensity
// estimate scores a candidate recipe against the live one from the logged receptions and those outcomes.
//
//   node packages/naive/src/engine/recipes/probe-outcomes-test.ts

import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { entries, record } from "../../core/provenance.ts";
import { runPromise } from "../../core/effect/run.ts";
import { signalId } from "../../core/signal-id.ts";
import { loadSignals } from "./eval-set.ts";
import { setKnob } from "./knobs.ts";
import { estimateProbes, loggedOf, recordOutcome, standingOutcomes } from "./probe-outcomes.ts";
import type { OutcomeInput } from "./probe-outcomes.ts";
import { markProbes } from "./probes.ts";
import { liveRecipes, receptionsDoc, renderSubjects } from "./render.ts";
import type { Reception } from "../../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const repo = fileURLToPath(new URL("../../../../../", import.meta.url));
const PATTERN = "competitors/[id]/signals";
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");
const tmp = mkdtempSync(join(tmpdir(), "naive-probe-outcomes-"));
const dir = join(tmp, "venture");

const signal = (subject: string, series: string, time: string, rating: [string, number]) => {
  const body = { type: "competitor-funding@1.0", producer: "lib-a/research", subject, time, observed: iso(Date.parse(`${time}T00:00:00Z`) + 2 * DAY),
    props: { org: { name: subject }, round: { series, amount: 1000000, currency: "USD" } }, rating: { reliability: rating[0], credibility: rating[1] }, cites: [] };
  return { ...body, id: signalId(body) };
};

/** What the run gives back: the value, or the failure's tag and rule. */
async function attempt<A>(p: Promise<A>): Promise<{ ok: true; value: A; rule?: undefined } | { ok: false; tag: string; rule?: string; message: string }> {
  try { return { ok: true, value: await p }; } catch (e) { const x = e as { _tag?: string; rule?: string; message?: string }; return { ok: false, tag: x._tag ?? "Error", rule: x.rule, message: x.message ?? String(e) }; }
}
const outcome = (o: OutcomeInput) => attempt(runPromise(recordOutcome(dir, o)));

try {
  mkdirSync(join(dir, "knowledge"), { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "venture", name: "venture", phase: "discovery" }) + "\n");
  writeFileSync(join(dir, "knowledge/sources.json"), JSON.stringify({ sources: [{ id: "lib-a", connector: "filesystem", root: "libs/a", writes: "none", carries: "signals" }], records: {} }, null, 2));
  const put = (sig: ReturnType<typeof signal>) => {
    const f = join(dir, "libs/a/signals/competitor-funding", sig.subject, `${sig.time}-${sig.id}.json`);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, JSON.stringify(sig, null, 2) + "\n");
  };
  // Each competitor: two well-rated rounds the live recipe surfaces, and one low-rated report it calls noise.
  for (const subject of ["alpha", "beta"]) {
    put(signal(subject, "seed", "2025-02-03", ["B", 2]));
    put(signal(subject, "series-a", "2025-08-04", ["B", 2]));
    put(signal(subject, "series-b", "2025-10-06", ["D", 4]));
  }
  mkdirSync(join(dir, "competitors/[id]"), { recursive: true });
  cpSync(join(repo, "packages/naive/src/records/examples/signals/competitors/[id]/signals.recipe.ts"), join(dir, "competitors/[id]/signals.recipe.ts"));

  // The receptions files the pull writes as the projector, with every noise reception probed (rate 1) at alpha
  // and none at beta.
  const live = (await liveRecipes(async (p) => (existsSync(join(dir, p)) ? readFileSync(join(dir, p), "utf8") : null))).recipes[0];
  const { known, types } = await loadSignals(dir);
  const asOf = Date.parse("2026-01-01T00:00:00Z");
  const r = await renderSubjects(live, ["alpha", "beta"], known, { markets: null }, asOf);
  if (!r.ok) throw new Error(r.reason);
  for (const s of r.rendered) {
    const file = `competitors/${s.subject}/signals.json`;
    const d = receptionsDoc({ record: file, recipe: live.sha256, asOf, rendered: s, known, types, horizon: 90 * DAY });
    if (!d.ok) throw new Error(d.errors.join("; "));
    const doc = { ...d.doc, receptions: markProbes(file, d.doc.receptions, s.subject === "alpha" ? 1 : 0) };
    mkdirSync(join(dir, `competitors/${s.subject}`), { recursive: true });
    writeFileSync(join(dir, `competitors/${s.subject}/signals.reception.json`), JSON.stringify(doc, null, 2) + "\n");
  }
  const docOf = (subject: string) => JSON.parse(readFileSync(join(dir, `competitors/${subject}/signals.reception.json`), "utf8")) as Reception;
  const alpha = docOf("alpha"), beta = docOf("beta");
  const salient = (d: Reception) => d.receptions.filter((x) => x.kind === "salient").map((x) => x.signal);
  const noise = (d: Reception) => d.receptions.filter((x) => x.kind === "noise").map((x) => x.signal);
  expect("the live recipe surfaces two rounds and calls the low-rated one noise, probed at alpha only",
    salient(alpha).length === 2 && noise(alpha).length === 1 && alpha.receptions.some((x) => x.probe) && !beta.receptions.some((x) => x.probe), alpha.receptions);

  // The write path.
  const A = "competitors/alpha/signals.json", B = "competitors/beta/signals.json";
  const none = await outcome({ record: A, signal: salient(alpha)[0], outcome: 1 });
  expect("an outcome with no person named is refused", !none.ok && none.rule === "person-only", none);
  process.env.MENTURA_ACTOR = "agent"; process.env.MENTURA_ACTOR_ID = "research-agent";
  const asAgent = await outcome({ record: A, signal: salient(alpha)[0], outcome: 1, by: "founder" });
  delete process.env.MENTURA_ACTOR; delete process.env.MENTURA_ACTOR_ID;
  expect("an acting agent is refused, even naming a person", !asAgent.ok && asAgent.rule === "person-only", asAgent);
  const range = await outcome({ record: A, signal: salient(alpha)[0], outcome: 1.5, by: "founder" });
  expect("an outcome outside 0 to 1 is refused", !range.ok && range.rule === "outcome-range", range);
  const unprobed = await outcome({ record: B, signal: noise(beta)[0], outcome: 1, by: "founder" });
  expect("noise nobody probed is refused: nobody was shown it", !unprobed.ok && unprobed.rule === "not-surfaced", unprobed);
  const elsewhere = await outcome({ record: A, signal: salient(beta)[0], outcome: 1, by: "founder" });
  expect("a signal the record did not hear is refused", !elsewhere.ok && elsewhere.rule === "not-surfaced", elsewhere);

  const first = await outcome({ record: A, signal: salient(alpha)[0], outcome: 1, by: "founder", now: "2026-01-05T00:00:00Z" });
  const second = await outcome({ record: A, signal: salient(alpha)[0], outcome: 0, by: "founder", now: "2026-01-06T00:00:00Z" });
  const third = await outcome({ record: A, signal: salient(alpha)[1], outcome: 0, by: "founder", now: "2026-01-06T00:00:00Z" });
  const probe = await outcome({ record: A, signal: noise(alpha)[0], outcome: 1, by: "founder", now: "2026-01-06T00:00:00Z" });
  expect("a person records outcomes for surfaced signals, probed noise included", first.ok && second.ok && third.ok && probe.ok, [first, second, third, probe]);
  expect("a second outcome for one signal supersedes the first", first.ok && second.ok && second.value.supersedes === first.value.signal);
  const lines = entries(dir) as { entity: string; agent?: { kind?: string; id?: string } }[];
  expect("each outcome is a signal in the local library and its day log, logged as the person's",
    first.ok && lines.some((l) => l.entity === first.value.file && l.agent?.kind === "person" && l.agent.id === "founder") && lines.some((l) => l.entity === "raw/signals/log/probe-outcome/2026-01-06.jsonl")
    && readFileSync(join(dir, "raw/signals/log/probe-outcome/2026-01-06.jsonl"), "utf8").trim().split("\n").length === 3);

  // An agent writes an outcome signal straight into the library: it counts for nothing.
  const forged = { type: "probe-outcome@1.0", producer: "local/research-agent", subject: "alpha", time: "2026-01-07", observed: "2026-01-07T00:00:00Z",
    props: { record: A, signal: salient(alpha)[1], outcome: 1 }, rating: { reliability: "A", credibility: 1 }, cites: [] };
  const forgedSig = { ...forged, id: signalId(forged) };
  const rel = `raw/signals/signals/probe-outcome/alpha/2026-01-07-${forgedSig.id}.json`;
  mkdirSync(dirname(join(dir, rel)), { recursive: true });
  writeFileSync(join(dir, rel), JSON.stringify(forgedSig, null, 2) + "\n");
  record(dir, { entity: rel, activity: "create", agent: { kind: "agent", via: "mcp", id: "research-agent" } });

  // The read path.
  const standing = standingOutcomes((await loadSignals(dir)).known);
  expect("the outcome that stands is the person's latest, and the agent's is not read",
    standing.size === 3 && standing.get(`${A}\n${salient(alpha)[0]}`)?.outcome === 0 && standing.get(`${A}\n${salient(alpha)[1]}`)?.outcome === 0 && standing.get(`${A}\n${noise(alpha)[0]}`)?.outcome === 1, [...standing.values()]);
  const logged = loggedOf(alpha, standing);
  expect("loggedOf: each surfaced reception carries its outcome, and the probe its rate", logged.length === 3 && logged.every((x) => x.outcome !== null) && logged.some((x) => x.probe?.rate === 1), logged);

  // The estimate: the candidate also surfaces the low-rated report, which the live one leaves as noise.
  const candidate = setKnob(readFileSync(join(dir, "competitors/[id]/signals.recipe.ts"), "utf8"), "min_rating", "D4");
  if (!candidate.ok) throw new Error(candidate.reason);
  const e = await attempt(runPromise(estimateProbes(dir, PATTERN, candidate.source)));
  expect("estimate: both receptions files are read, with the probe and the four outcomes",
    e.ok && e.value.records === 2 && e.value.receptions === 6 && e.value.probed === 1 && e.value.outcomes === 3, e);
  expect("estimate: the live recipe is scored on what it surfaced, which a person made nothing of",
    e.ok && e.value.live.used === 2 && e.value.live.normalized === 0, e.ok ? e.value.live : e);
  expect("estimate: the candidate is scored on the probe as well, and comes out ahead",
    e.ok && e.value.candidate.used === 3 && (e.value.candidate.normalized ?? 0) > (e.value.live.normalized ?? 0), e.ok ? e.value.candidate : e);
  const broken = await attempt(runPromise(estimateProbes(dir, PATTERN, "export const hears = { signals: [] }; export const knobs = {}; export default function () { throw new Error(\"no\"); }")));
  expect("estimate: a candidate that does not run refuses the estimate", !broken.ok, broken);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(failed === 0 ? "probe outcomes: all pass" : `probe outcomes: ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
