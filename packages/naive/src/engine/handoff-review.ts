#!/usr/bin/env node
// Done criteria against handoff evidence (EE-262, C30 of the Jev inventory). A handoff's requester verifies done work
// (packages/naive/src/router/handoff-claim.ts): conformance criteria are rerun as commands, and a self-proof or review
// criterion is judged against the evidence the claimant attached. This module prepares that judgment for the
// requester and decides nothing:
//
//   1. code reads each done criterion's evidence results (evidence/results/*.json, named by the handoff's evidence):
//      a conformance criterion passes or fails on its results alone and is never asked of a model, and a criterion
//      with no passing result, or no output to read, is missing;
//   2. the citation check's support Choice (packages/naive/src/engine/citations.ts, supportCheck, site citation-check)
//      asks, for each self-proof and review criterion, whether its results' output supports the criterion;
//   3. the suggestion is accept when every criterion passed and every asked one is supported, rework when one failed,
//      is missing or is contradicted or unsupported, and unsure otherwise.
//
//   reviewItems(handoff, results)          pure: what code settles and what goes to the judge
//   suggestion(checked)                    pure: accept, rework or unsure, with the reasons
//   reviewHandoff(dir, id)                 reads the records, asks through the seam, suggests
//
//   node packages/naive/src/engine/handoff-review.ts <venture dir> <handoff id> [--json]
//
// It writes nothing: only the requester writes the verification. With no judge or no consent every self-proof and
// review criterion is not asked, the suggestion is unsure, and the output says the judge was not asked. A clarity
// Score over the brief before a claim is not built.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { ventureFile } from "../core/venture-paths.ts";
import { supportCheck, type Verdict } from "./citations.ts";
import { redact } from "../platform/redact.ts";
import type { Evidence, Handoff } from "../records/types/records.d.ts";

/** At most this much of a criterion's evidence output goes to the judge. */
const MAX_OUTPUT = 8_000;

export type Criterion = Handoff["done_criteria"][number];
export type Result = Evidence["results"][number];
/** One criterion as the review reads it: settled by code, or waiting on the judge with the text it is read against. */
export type Item = { id: string; kind: Criterion["kind"]; check: string; verdict?: Verdict | "passed" | "failed" | "missing"; why: string; cited?: string };
export type Suggestion = { suggest: "accept" | "rework" | "unsure"; reasons: string[] };

/** What code settles from the results alone, and the text each self-proof or review criterion is judged against. Pure. */
export function reviewItems(handoff: Pick<Handoff, "done_criteria">, results: readonly Result[]): Item[] {
  return handoff.done_criteria.map((c): Item => {
    const mine = results.filter((r) => r.criterion === c.id);
    const base = { id: c.id, kind: c.kind, check: c.check };
    if (!mine.length) return { ...base, verdict: "missing", why: "no evidence result names it" };
    if (!mine.some((r) => r.passed)) return { ...base, verdict: "failed", why: "every evidence result for it failed" };
    if (c.kind === "conformance") return { ...base, verdict: "passed", why: "its command passed; conformance is code and never asked of a model" };
    const output = mine.filter((r) => r.passed).map((r) => [r.command ? `$ ${r.command}` : "", r.output ?? "", r.artifact ? `artifact: ${r.artifact}` : ""].filter(Boolean).join("\n")).join("\n\n").trim();
    if (!output) return { ...base, verdict: "missing", why: "its passing result holds no output or artifact to read" };
    return { ...base, why: `the ${c.kind} criterion, read against its evidence output`, cited: String(redact(output.slice(0, MAX_OUTPUT))) };
  });
}

/** Accept, rework or unsure from the checked criteria. Pure: no I/O and no model. */
export function suggestion(items: readonly Item[]): Suggestion {
  const bad = items.filter((i) => i.verdict === "failed" || i.verdict === "missing" || i.verdict === "contradicted" || i.verdict === "unsupported" || i.verdict === "fabricated" || i.verdict === "unresolved");
  if (bad.length) return { suggest: "rework", reasons: bad.map((i) => `${i.id} (${i.kind}): ${i.verdict}: ${i.why}`) };
  const open = items.filter((i) => i.verdict !== "passed" && i.verdict !== "supported");
  if (open.length) return { suggest: "unsure", reasons: open.map((i) => `${i.id} (${i.kind}): ${i.verdict ?? "not checked"}: ${i.why}`) };
  return { suggest: "accept", reasons: ["every criterion passed and its evidence supports it"] };
}

const load = <T>(f: string): T => JSON.parse(readFileSync(f, "utf8")) as T;

/** Reviews one handoff's done work through the citation check. It writes nothing; withheld says why nothing was asked. */
export async function reviewHandoff(dir: string, id: string, { cmd, send }: { cmd?: string | string[]; send?: boolean } = {}): Promise<{ handoff: string; items: Item[]; model: string | null; withheld?: string } & Suggestion> {
  const file = ventureFile(dir, `operations/handoffs/${id}.json`);
  if (!existsSync(file)) throw new Error(`no handoff operations/handoffs/${id}.json`);
  const h = load<Handoff>(file);
  const results: Result[] = [];
  for (const p of h.evidence ?? []) {
    const f = resolve(dirname(file), p);
    if (!existsSync(f)) continue;
    const e = load<Evidence>(f);
    if (e.subject?.kind === "handoff" && e.subject.id === h.id) results.push(...e.results);
  }
  const items = reviewItems(h, results);
  const asked = items.filter((i) => i.cited !== undefined);
  const { results: checked, support } = await supportCheck(dir, asked.map((i) => ({ claim: `The work meets this done criterion: ${i.check}`, ref: `${id}#${i.id}`, cited: i.cited, why: i.why })), { cmd, send });
  asked.forEach((i, n) => { i.verdict = checked[n].verdict; i.why = checked[n].why; delete i.cited; });
  return { handoff: id, items, model: support.model ?? null, ...(support.asked || !asked.length ? {} : { withheld: support.why ?? "the support check was not asked" }), ...suggestion(items) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, id] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  if (!dir || !id || !existsSync(join(dir, "venture.json"))) { console.error("usage: node packages/naive/src/engine/handoff-review.ts <venture dir> <handoff id> [--json]"); process.exit(2); }
  const r = await reviewHandoff(dir, id);
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else {
    if (r.withheld) console.log(`judge not asked: ${r.withheld}`);
    for (const i of r.items) console.log(`${i.id} (${i.kind}): ${i.verdict ?? "not checked"}: ${i.why}`);
    console.log(`\nsuggested: ${r.suggest}${r.suggest === "accept" ? "" : `, because ${r.reasons.join("; ")}`}`);
    console.log("Nothing was written; the requester reruns the conformance checks and writes the verification, accepted or rework.");
  }
}
