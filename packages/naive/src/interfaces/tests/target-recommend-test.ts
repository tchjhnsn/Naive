#!/usr/bin/env node
// Borrowed parts recommended from the original parts end to end (EE-268, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md
// section 7a) on a venture made with init-venture, with a stand-in judge: with no judge, and with no consent, the short
// list for the empty business model slot is shown in catalog order, says why and files nothing; the judge ranks it;
// --propose files target-borrow-business-model drafted by strategy-agent with each recommended block as a candidate
// part adopted from the library; a rerun files nothing; an agent cannot adopt; a person adopts through decide and
// merge, and through naive target accept on a copy; and the slot, once filled, is no longer recommended for.
//
//   node packages/naive/src/interfaces/tests/target-recommend-test.ts

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { approve, merge } from "../../engine/decisions.ts";
import type { DecisionRecord, TargetArchitecture } from "../../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
const src = new URL("../../", import.meta.url).pathname;
const NAIVE = join(src, "interfaces/cli/naive.ts");
const CHECK = join(src, "checks/check-target.ts");
const ws = mkdtempSync(join(tmpdir(), "target-recommend-"));
const dir = join(ws, "v");
const copy = join(ws, "w");
const answersFile = join(ws, "answers.json"), judgeScript = join(ws, "judge.mjs"), asked = join(ws, "asked.jsonl");
const CATALOG = "st-gallen-business-models";
const DECISION = "foundation/target/decisions/business.borrow-business-model.decision.json";

writeFileSync(judgeScript, `import { appendFileSync, readFileSync } from "node:fs";
let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
appendFileSync(${JSON.stringify(asked)}, JSON.stringify(req) + "\\n");
const a = JSON.parse(readFileSync(${JSON.stringify(answersFile)}, "utf8"));
console.log(JSON.stringify({ model: "jev-stand-in-1", answers: Object.fromEntries(Object.keys(req.questions).filter((k) => k in a).map((k) => [k, a[k]])) }));
`);

/** The environment of a child: no agent acting and no judge unless the case says so, and no judgment cache. */
const env = ({ agent, judge }: { agent?: string; judge?: boolean } = {}): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env, NAIVE_CACHE: "off" };
  for (const k of ["MENTURA_ACTOR", "MENTURA_ACTOR_ID", "MENTURA_MODEL", "MENTURA_PERSON", "MENTURA_SESSION", "NAIVE_JUDGE_CMD", "NAIVE_AGENT_CMD", "NAIVE_RUNTIME"]) Reflect.deleteProperty(e, k);
  return { ...e, ...(agent ? { MENTURA_ACTOR_ID: agent } : {}), ...(judge ? { NAIVE_JUDGE_CMD: `${process.execPath} ${judgeScript}` } : {}) };
};
const naive = (args: string[], o: { agent?: string; judge?: boolean; cwd?: string } = {}) => {
  const r = spawnSync(process.execPath, [NAIVE, ...args], { cwd: o.cwd ?? dir, encoding: "utf8", env: env(o) });
  return { status: r.status, out: r.stdout + r.stderr, stdout: r.stdout };
};
type Slot = { slot: string; ranked: boolean; why: string | null; shortlist: { block: string }[]; picks: { block: string; part: string; p: number }[]; decision: { id: string; filed: boolean; status: string | null } | null };
type Report = { slots: Slot[]; filled: string[]; originals: { id: string }[]; why: string | null };
const recommend = (args: string[], o: { agent?: string; judge?: boolean; cwd?: string } = {}) => {
  const r = naive(["target", "recommend", "--json", ...args], o);
  let report: Report | null = null;
  try { report = JSON.parse(r.stdout) as Report; } catch { /* left null, and the case fails with the output */ }
  return { ...r, report, model: report?.slots.find((s) => s.slot === "business-model") };
};
const json = <T>(file: string): T => JSON.parse(readFileSync(file, "utf8")) as T;
const config = (v: string, extra: Record<string, unknown>) => {
  const f = join(v, "naive.config.json");
  writeFileSync(f, JSON.stringify({ ...(existsSync(f) ? json<Record<string, unknown>>(f) : {}), ...extra }, null, 2));
};

try {
  const init = spawnSync(process.execPath, [join(src, "engine/init-venture.ts"), dir, "v"], { encoding: "utf8", env: env() });
  expect("init-venture makes the venture", init.status === 0, init.stderr);
  mkdirSync(join(dir, "people"), { recursive: true });
  writeFileSync(join(dir, "people/people.json"), JSON.stringify({ venture: "v", mode: "solo", people: [{ id: "founder", name: "Torian", role: "founder" }] }, null, 2));

  const before = recommend([], { judge: true });
  expect("with no accepted original part nothing is ranked or asked, and the report says to accept a part of your own first",
    before.status === 0 && before.model?.ranked === false && /no accepted original part/.test(before.report?.why ?? "") && !existsSync(asked), before.out);

  // The maker accepts one part of their own: the customer segment.
  const partFile = join(ws, "teams.json");
  writeFileSync(partFile, JSON.stringify({ id: "small-teams", slot: { anatomy: "customer", cell: "segment" }, value: "Founding teams of one to five people who pay monthly for tools.", origin: { kind: "original" } }));
  const proposed = naive(["target", "propose", "--part", partFile], { agent: "strategy-agent" });
  const accepted = naive(["target", "accept", "small-teams", "--by", "Torian"]);
  expect("the maker's own part is proposed and accepted", proposed.status === 0 && accepted.status === 0, { proposed, accepted });

  // No consent: nothing leaves the machine, nothing is ranked or filed.
  const noConsent = recommend(["--propose"], { judge: true });
  expect("with no consent the short list is shown in catalog order, the report says no person let it leave, and nothing is filed",
    noConsent.status === 0 && noConsent.model?.ranked === false && /no person has let/.test(noConsent.model?.why ?? "") && noConsent.model?.shortlist[0]?.block === `${CATALOG}/add-on`
    && noConsent.model?.shortlist.length === 55 && !existsSync(join(dir, DECISION)) && !existsSync(asked), noConsent.out);

  // Consent, and no judge: the same, saying there is no judge.
  config(dir, { judge: { send: true, set_by: { person: "Torian", at: "2026-11-29T00:00:00Z" } } });
  const noJudge = recommend(["--propose"]);
  expect("with no judge the short list is shown in catalog order, the report says there is no judge, and nothing is filed",
    noJudge.status === 0 && noJudge.model?.ranked === false && /there is no judge/.test(noJudge.model?.why ?? "") && noJudge.model?.shortlist.map((b) => b.block).slice(0, 2).join() === `${CATALOG}/add-on,${CATALOG}/affiliation`
    && noJudge.model?.picks.length === 0 && noJudge.model?.decision === null && !existsSync(join(dir, DECISION)), noJudge.out);
  const words = naive(["target", "recommend"]);
  expect("in words, naive target recommend names the empty slot, why nothing is ranked and that nothing is adopted for the maker",
    words.status === 0 && /empty slot business-model: 55 block\(s\) on the short list/.test(words.out) && /there is no judge/.test(words.out) && /Nothing is adopted for you/.test(words.out), words.out);

  // The judge ranks the short list.
  writeFileSync(answersFile, JSON.stringify({
    block: { type: "choice", choice: `${CATALOG}/subscription`, confidence: 0.82, probabilities: { [`${CATALOG}/subscription`]: 0.82, [`${CATALOG}/freemium`]: 0.41, [`${CATALOG}/add-on`]: 0.1, none: 0.02 } },
    "block-none": { type: "noul", noul: 0.08 },
  }));
  const ranked = recommend([], { judge: true });
  const req = JSON.parse(readFileSync(asked, "utf8").trim().split("\n")[0]) as { state: { slot: string; original_parts: Record<string, { value: string }> }; questions: Record<string, { criteria?: Record<string, string> }> };
  expect("one request for the slot sends the maker's original part's value and the short list's blocks with none",
    req.state.slot === "business-model" && /Founding teams/.test(req.state.original_parts["small-teams"]?.value ?? "") && Object.keys(req.questions).sort().join() === "block,block-none"
    && Object.keys(req.questions.block.criteria ?? {}).length === 56, req);
  expect("the judge's sure pick leads, with the next block at or above the no line, and without --propose nothing is filed",
    ranked.status === 0 && ranked.model?.ranked === true && ranked.model?.picks.map((p) => p.block).join() === `${CATALOG}/subscription,${CATALOG}/freemium` && !existsSync(join(dir, DECISION)), ranked.out);

  // --propose files one open decision with a candidate per recommended block.
  const filed = recommend(["--propose"], { judge: true });
  const d = json<DecisionRecord>(join(dir, DECISION));
  const sub = d.candidates?.find((c) => c.id === "subscription");
  const subPart = (sub?.patch?.find((t) => t.field === "parts")?.value as { origin?: { kind: string; block?: string }; slot?: { anatomy?: string } }[] | undefined)?.[0];
  expect("--propose files target-borrow-business-model, open and drafted by strategy-agent, with one candidate per recommended block",
    filed.status === 0 && filed.model?.decision?.filed === true && d.id === "target-borrow-business-model" && d.status === "open" && d.provenance?.drafted_by?.id === "strategy-agent"
    && (d.candidates ?? []).map((c) => c.id).join() === "subscription,freemium", { out: filed.out, d });
  expect("each candidate is a part adopted from the library into the business model slot, and its why names the original part and the judge's answer",
    subPart?.origin?.kind === "adopted" && subPart.origin.block === `${CATALOG}/subscription` && subPart.slot?.anatomy === "business-model"
    && /small-teams/.test(sub?.why ?? "") && /0\.82/.test(sub?.why ?? "") && /none fits at 0\.08/.test(sub?.why ?? ""), sub);
  expect("nothing is adopted by filing: the target holds only the maker's own part", json<TargetArchitecture>(join(dir, "foundation/target/business.json")).parts.map((p) => p.id).join() === "small-teams");
  const shown = naive(["target"]);
  expect("naive target show points at naive target recommend", shown.status === 0 && /naive target recommend/.test(shown.out), shown.out);

  const again = recommend(["--propose"], { judge: true });
  expect("a rerun leaves the filed decision as it is and adds no candidate",
    again.status === 0 && again.model?.decision?.filed === false && again.model.decision.status === "open" && (json<DecisionRecord>(join(dir, DECISION)).candidates ?? []).length === 2, again.out);

  // Only a person adopts. An agent's accept is refused; a person's decide and merge adopts, and so does accept, on a copy.
  cpSync(dir, copy, { recursive: true });
  const agentAccepts = naive(["target", "accept", "subscription", "--by", "Torian"], { agent: "strategy-agent" });
  expect("an agent running naive target accept on a borrowed candidate is refused", agentAccepts.status === 1 && /only a person accepts a part/.test(agentAccepts.out), agentAccepts.out);
  const decided = approve(dir, "target-borrow-business-model", { by: "Torian", answer: "subscription" });
  const merged = decided.ok ? merge(dir, "target-borrow-business-model", { by: "Torian" }) : decided;
  const t = json<TargetArchitecture>(join(dir, "foundation/target/business.json"));
  const adopted = t.parts.find((p) => p.id === "subscription");
  expect("a person's decide and merge adopts the block as a part accepted in their name, keeping the maker's own part",
    merged.ok && adopted?.origin.kind === "adopted" && adopted.origin.block === `${CATALOG}/subscription` && adopted.accepted_by === "Torian" && t.parts.some((p) => p.id === "small-teams" && p.accepted_by === "Torian"), { decided, merged, t });
  const viaAccept = naive(["target", "accept", "freemium", "--by", "Torian", "--json"], { cwd: copy });
  const tc = json<TargetArchitecture>(join(copy, "foundation/target/business.json"));
  expect("naive target accept also adopts a borrowed candidate, deciding and merging its decision in the person's name",
    viaAccept.status === 0 && (JSON.parse(viaAccept.stdout || "{}") as { decision?: string }).decision === "target-borrow-business-model"
    && tc.parts.find((p) => p.id === "freemium")?.accepted_by === "Torian" && json<DecisionRecord>(join(copy, DECISION)).status === "decided", { out: viaAccept.out, tc });

  const after = recommend(["--propose"], { judge: true });
  expect("once the business model slot holds an accepted part it is filled, and nothing more is recommended or filed for it",
    after.status === 0 && after.report?.filled.includes("business-model") === true && !after.model, after.out);
  const ok = spawnSync(process.execPath, [CHECK, dir], { encoding: "utf8" });
  expect("check-target passes on the target with the adopted part", ok.status === 0, ok.stdout + ok.stderr);
} finally {
  rmSync(ws, { recursive: true, force: true });
}
if (failed) { console.error(`\n${failed} failing`); process.exit(1); }
console.log("\nall passing");
