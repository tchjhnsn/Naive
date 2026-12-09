// Tests the weekly reviews' judge sites (EE-263) with a stand-in judge, each through judgeStep as the observed runner
// calls it, and the postmortem screen end to end through naive workflow run with a stand-in agent: the rule when there
// is nothing to judge, the fallback with no judge or no consent, bug triage walking the product tree in staged requests,
// stage moves only when every criterion is met, leads screened out before a reply is drafted, due dates computed in
// code, a screen's none settling every later step, and bet evidence flagged without a bet ever being resolved.
//
//   node packages/naive/src/interfaces/tests/weekly-judges-test.ts

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runPromise, runSync } from "../../core/effect/run.ts";
import { register as registerPlan } from "../../router/orchestration/pre-registration.ts";
import { call } from "../../router/router.ts";
import { workflowsOf, type DueWorkflow } from "../../engine/due.ts";
import { sessionOf, type Step } from "../../engine/run-proof.ts";
import { judgeStepEffect, type JudgeStepOutcome } from "../../engine/step-judge.ts";
import { failedTwice, walk } from "../../engine/weekly-judges.ts";
import { finished, runWorkflow } from "../../engine/workflow-run.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
process.env.NAIVE_CACHE = "off";
for (const k of ["MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_SESSION", "NAIVE_AGENT_CMD", "NAIVE_JUDGE_CMD", "NAIVE_RUNTIME", "NAIVE_DURABLE_KILL"]) Reflect.deleteProperty(process.env, k);

const line = { yes: 0.7, no: 0.3 };
const ch = (choice: string, confidence: number) => ({ type: "choice" as const, choice, confidence });
const nl = (noul: number) => ({ type: "noul" as const, noul });
const sc = (score: number, confidence: number) => ({ type: "score" as const, score, confidence });

// ---- Pure.
const nodes = new Map([["billing", { id: "billing", name: "Billing", kind: "category", parent: null, product: "app" }], ["invoices", { id: "invoices", name: "Invoices", kind: "capability", parent: "billing", product: "app" }]]);
expect("the walk descends through a category picked above the line to a capability",
  walk({ "area:b:0": ch("billing", 0.9), "area:b:1": ch("invoices", 0.8) }, "b", nodes, line).path.map((n) => n.id).join() === "billing,invoices");
expect("the walk asks the next level when it reached a category and the level below is not asked yet",
  walk({ "area:b:0": ch("billing", 0.9) }, "b", nodes, line).ask === true);
expect("the walk stops, not asking further, at a pick below the line or none",
  walk({ "area:b:0": ch("billing", 0.5) }, "b", nodes, line).stopped?.top === "billing" && !walk({ "area:b:0": ch("none", 0.9) }, "b", nodes, line).ask);
expect("failed twice is code: two attempts and not done", failedTwice({ attempts: 2, status: "escalated" }) && !failedTwice({ attempts: 2, status: "done" }) && !failedTwice({ attempts: 1, status: "escalated" }));

// ---- A venture and a stand-in judge.
const ws = mkdtempSync(join(tmpdir(), "weekly-judges-"));
const dir = join(ws, "v");
const asked = join(ws, "asked.jsonl"), answers = join(ws, "answers.json"), ran = join(ws, "ran.jsonl");
const judgeScript = join(ws, "judge.ts"), harness = join(ws, "harness.ts");
// The stand-in judge answers a question by its whole key, else by the key's first part (`severity` for `severity:b1`).
writeFileSync(judgeScript, `import { appendFileSync, readFileSync } from "node:fs";
let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
appendFileSync(${JSON.stringify(asked)}, JSON.stringify(req) + "\\n");
const a = JSON.parse(readFileSync(${JSON.stringify(answers)}, "utf8"));
const pick = (k) => a[k] ?? a[k.split(":")[0]];
console.log(JSON.stringify({ model: "jev-stand-in-1", usage: { input_tokens: 42 }, answers: Object.fromEntries(Object.keys(req.questions).filter((k) => pick(k) !== undefined).map((k) => [k, pick(k)])) }));
`);
writeFileSync(harness, `import { appendFileSync, writeFileSync } from "node:fs";
let prompt = ""; for await (const c of process.stdin) prompt += c;
appendFileSync(${JSON.stringify(ran)}, JSON.stringify({ run: process.env.NAIVE_RUN, step: process.env.NAIVE_STEP, prompt }) + "\\n");
writeFileSync(process.env.NAIVE_STEP_RESULT, JSON.stringify({ status: "skipped", why: "the stand-in agent writes nothing" }));
`);
const lines = (f: string) => (existsSync(f) ? readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const requests = () => lines(asked) as { state: Record<string, unknown>; questions: Record<string, { instructions?: string; criteria?: Record<string, unknown> }> }[];
const CONSENT = { judge: { send: true, set_by: { person: "Ana", at: "2026-11-28T00:00:00Z" } } };
const config = (c: unknown) => writeFileSync(join(dir, "naive.config.json"), JSON.stringify(c));
const say = (a: unknown) => writeFileSync(answers, JSON.stringify(a));
const put = async (route: string, input: unknown) => {
  // A person writes the fixtures, past the workflows' prerequisites, which this test does not walk.
  const r = await call({ venture: "v", workspace: ws, route, action: "write", actor: "person", input, provenance: { override: { by: "Ana", why: "test fixtures" } } });
  if (!r.ok) throw new Error(`${route}: ${r.error}`);
};
const flowOf = (key: string): DueWorkflow => { const f = runSync(workflowsOf(dir)).find((w) => `${w.function}/${w.id}` === key); if (!f) throw new Error(`no ${key}`); return f; };
const ask = (key: string, id: string, run = "r1"): Promise<JudgeStepOutcome> => {
  const flow = flowOf(key);
  const step = flow.steps?.find((s) => s.id === id) as Step;
  return runPromise(judgeStepEffect(dir, step, run, sessionOf(run, id), flow));
};
const handoff = (o: JudgeStepOutcome) => (o.kind === "judged" ? o.handoff : null);

try {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["products", "marketing-and-sales", "risk-and-compliance", "capabilities", "strategy"] }));
  config(CONSENT);

  // ---- bug-triage.
  const before = await ask("products/weekly-product-review", "triage-bugs");
  expect("bug triage with no bug is a rule: nothing to record, and no judge is asked", before.kind === "judged" && before.handoff.call === "none" && before.result.engine?.by === "rule" && requests().length === 0, before);
  await put("product/capabilities/billing", { id: "billing", name: "Billing", product: "app", kind: "category", parent: null, owner: "billing-agent", status: "live" });
  await put("product/capabilities/invoices", { id: "invoices", name: "Invoices", product: "app", kind: "capability", parent: "billing", owner: "invoices-agent", status: "live", summary: "Sends invoices" });
  await put("product/capabilities/onboarding", { id: "onboarding", name: "Onboarding", product: "app", kind: "category", parent: null, owner: "onboarding-agent", status: "live" });
  await put("product/bugs/b1", { id: "b1", title: "Invoices go out with no total", severity: "P2", status: "open", found_in: "1.0", repro: ["create an invoice", "send it"] });
  await put("product/bugs/b2", { id: "b2", title: "The welcome email has a typo", severity: "P1", status: "open", found_in: "1.0" });
  writeFileSync(answers, "{}");
  const noJudge = await ask("products/weekly-product-review", "triage-bugs");
  expect("with no judge the step falls back to the agent, saying there is no judge", noJudge.kind === "fallback" && /there is no judge/.test(noJudge.why), noJudge);
  process.env.NAIVE_JUDGE_CMD = `${process.execPath} ${judgeScript}`;
  config({});
  const noConsent = await ask("products/weekly-product-review", "triage-bugs");
  expect("with no consent the step falls back and nothing is sent", noConsent.kind === "fallback" && /no person has let/.test(noConsent.why) && requests().length === 0, noConsent);
  config(CONSENT);
  say({ "severity:b1": sc(2, 0.9), "severity:b2": sc(0, 0.5), "area:b1:0": ch("billing", 0.92), "area:b1:1": ch("invoices", 0.88), "area:b2:0": ch("onboarding", 0.4) });
  const bugs = await ask("products/weekly-product-review", "triage-bugs");
  const [r1, r2] = requests().slice(-2);
  expect("bug triage asks the severity and the top of the tree for every bug in the first request, over one state",
    "severity:b1" in r1.questions && "area:b1:0" in r1.questions && "area:b2:0" in r1.questions && Object.keys(r1.questions["area:b1:0"].criteria ?? {}).sort().join() === "billing,none,onboarding", r1.questions);
  expect("then asks one level down only where a category was picked above the line",
    Object.keys(r2.questions).join() === "area:b1:1" && Object.keys(r2.questions["area:b1:1"].criteria ?? {}).sort().join() === "invoices,none", r2.questions);
  const bt = handoff(bugs);
  expect("the write step is told the sure severity and capability, and to raise a P1 the judge was unsure of to the product lead",
    !!bt && bt.to === "triage-bugs-write" && /b1 \(Invoices go out with no total\): severity P1 at 0\.90, the record says P2; capability invoices \(Billing > Invoices\)/.test(bt.task) && /b2 .*severity unsure.*capability unsure.*raise it to the product lead/.test(bt.task), bt?.task);
  expect("a staged step cites both answer lines", bugs.kind === "judged" && /answer lines [0-9a-f]{12}, [0-9a-f]{12}/.test(bugs.result.why ?? ""), bugs.kind === "judged" ? bugs.result.why : bugs);

  // ---- pipeline-stages.
  await put("sales/opportunities/acme", { id: "acme", title: "Arm for Acme's shop", pipeline_stage: "lead", source: "inbound", created: "2026-11-20T00:00:00Z", first_response: "2026-11-20T01:00:00Z", qualification: { economic_buyer: "the owner", decision_criteria: "price and setup time", pain: "two machinists left" } });
  await put("sales/opportunities/bolt", { id: "bolt", title: "Arm for Bolt Ltd", pipeline_stage: "qualified", source: "outbound", created: "2026-11-01T00:00:00Z", first_response: "2026-11-01T01:00:00Z" });
  say({ "meets:acme:next:0": nl(0.9), "meets:acme:next:1": nl(0.85), "meets:acme:next:2": nl(0.8), "meets:bolt:own:0": nl(0.1), "meets:bolt:own:1": nl(0.5), "meets:bolt:own:2": nl(0.9), "meets:bolt:next:0": nl(0.05) });
  const st = handoff(await ask("marketing-and-sales/weekly-pipeline-review", "check-stages"));
  const sr = requests().at(-1);
  expect("pipeline stages asks one Noul per criterion of the stage and the next, naming the criterion",
    !!sr && Object.keys(sr.questions).length === 7 && /an offer was sent/.test(String(sr.questions["meets:bolt:next:0"].instructions)), sr?.questions);
  expect("a move is proposed only when every criterion of the next stage is met, and a shortfall goes to the founder",
    !!st && /acme .*every criterion of qualified is met, so propose moving it there/.test(st.task) && /bolt .*stays; it falls short of its own stage: the buyer's economic buyer/.test(st.task) && /unsure, for the founder to look at: how the buyer will judge/.test(st.task) && /Stage age is code/.test(st.task), st?.task);

  // ---- lead-screen.
  await put("sales/opportunities/spam", { id: "spam", title: "SEO services offer", pipeline_stage: "lead", source: "inbound", created: "2026-11-27T00:00:00Z", first_response: null });
  say({ "real-lead:spam": nl(0.05), "urgent:spam": nl(0.1) });
  const none = handoff(await ask("marketing-and-sales/campaign-daily-review", "screen-leads"));
  expect("leads all screened out: the call is none, and it goes to answer-leads, the step after the screen", none?.call === "none" && none.to === "answer-leads" && !none.rest, none);
  await put("sales/opportunities/shop", { id: "shop", title: "A shop asking for a demo", pipeline_stage: "lead", source: "inbound", created: "2026-11-27T00:00:00Z", first_response: null, note: "Can we see it this week? Our line is down." });
  say({ "real-lead:spam": nl(0.05), "real-lead:shop": nl(0.95), "urgent:shop": nl(0.9), urgent: nl(0.1) });
  const ls = handoff(await ask("marketing-and-sales/campaign-daily-review", "screen-leads"));
  expect("a real lead gets a drafted reply, urgent first, and a screened-out one none; the founder sends",
    ls?.call === "screen" && /Draft a reply for these prospective buyers, urgent ones first:\n- shop \(A shop asking for a demo, 0\.95, urgent\)/.test(ls.task) && /Draft nothing for these[^\n]*\n- spam/.test(ls.task) && /The founder sends every reply/.test(ls.task), ls?.task);

  // ---- compliance-duties.
  await put("assets/leases/unit-4", { id: "unit-4", kind: "premises", counterparty: "Landlord LLC", start: "2026-12-01", end: "2027-06-30", rent: { amount: 2000, currency: "USD", cadence: "monthly" }, auto_renews: true, notice_days: 60, personal_guarantee: false, status: "active" });
  mkdirSync(join(dir, "governance"), { recursive: true });
  writeFileSync(join(dir, "governance/ownership.json"), JSON.stringify({ updated: "2026-11-01", unit: "shares", classes: [{ id: "common", name: "Common" }], holders: [{ id: "ana", name: "Ana" }], grants: [{ holder: "ana", class: "common", amount: 1000, granted: "2026-11-01", vesting: { start: "2026-11-01", months: 48, cliff_months: 12 } }] }));
  say({ "creates:grant-1:83b": nl(0.9), "creates:lease-unit-4:notice": nl(0.85), "creates:lease-unit-4:insurance": nl(0.5) });
  const cd = handoff(await ask("risk-and-compliance/weekly-compliance-check", "catch-new"));
  expect("compliance: a duty at the yes line is to add with its due date computed in code, and the unsure one to look at",
    !!cd && cd.to === "catch-new-write" && /grant-1: an 83\(b\) election[^\n]*due 2026-12-01/.test(cd.task) && /lease-unit-4: a notice[^\n]*due 2027-05-01/.test(cd.task) && /Look at each of these[^\n]*\n- lease-unit-4: insurance/.test(cd.task), cd?.task);
  const cq = requests().at(-1);
  expect("the duty questions name the duty, and no question asks for a date", !!cq && Object.keys(cq.questions).length === 3 && !JSON.stringify(cq.questions).includes("2027"), cq?.questions);

  // ---- postmortem-trigger, end to end: a screen's none settles every later step.
  await put("operations/handoff/fix-invoices", { id: "fix-invoices", title: "Fix invoice totals", venture: "v", role: "builder", brief: "fix-invoices.md", decision_classes: ["implementation-detail"], done_criteria: [{ id: "tests", kind: "conformance", check: "npm test" }], status: "done", attempts: 1, max_attempts: 3, run_cap: "2h" });
  say({ "customer-visible": nl(0.05), "data-loss": nl(0.02), "reversed-door": nl(0.01), requested: nl(0.03) });
  const run = async () => {
    const r = finished(await runWorkflow(dir, "capabilities/postmortem", { harness: `${process.execPath} ${harness}`, log: () => {} }));
    return { r, by: new Map((r.run.results ?? []).map((x) => [x.step, x])), handed: (lines(ran) as { run: string; step: string; prompt: string }[]).filter((x) => x.run === r.run.run) };
  };
  const p1 = await run();
  expect("no trigger: every later step records nothing to record citing the screen's answer line, no agent starts, and the run verifies",
    p1.handed.length === 0 && ["draft", "draft-check-citations", "act"].every((s) => p1.by.get(s)?.status === "nothing-to-record" && !!p1.by.get(s)?.judged?.line) && p1.r.check.verdict === "verified", { by: [...p1.by.values()], check: p1.r.check.steps });
  await put("operations/handoff/fix-invoices", { id: "fix-invoices", title: "Fix invoice totals", venture: "v", role: "builder", brief: "fix-invoices.md", decision_classes: ["implementation-detail"], done_criteria: [{ id: "tests", kind: "conformance", check: "npm test" }], status: "escalated", attempts: 2, max_attempts: 3, run_cap: "2h", lesson: "Customers received invoices with no total for two days" });
  say({ "customer-visible": nl(0.9), "data-loss": nl(0.02), "reversed-door": nl(0.01), requested: nl(0.03) });
  const p2 = await run();
  const draft = p2.handed.find((h) => h.step === "draft");
  expect("a trigger: the draft step runs, told which handoff met which trigger, failed twice decided in code",
    !!draft && /fix-invoices \(Fix invoice totals\): failed twice \(code\), customer-visible \(0\.90\)/.test(draft.prompt), draft?.prompt.slice(-900));

  // ---- bet-screen: the search step's appended evidence, screened as the run wrote it.
  await put("foundation/pre-registration/count-the-filings", {
    id: "count-the-filings", status: "draft", tests: ["small-teams"],
    thesis: { statement: "The share can be counted from filings", falsified_if: "Fewer than half the companies file anything readable" },
    assumptions: [{ id: "filings-say", statement: "A filing says the headcount", criticality: "high", uncertainty: "high" }],
    method: { who: "companies founded in or after 2024", how_many: 200, recruitment: "every company in the sample frame, no selection", asked_or_observed: "the revenue and the headcount at the time it was reached" },
    measures: [{ id: "share", statement: "the share that reached a million with five or fewer people", threshold: { operator: ">=", value: 10, unit: "%", set_by: "Ana" }, judged_by: "2027-06-30" }],
    exclusions: [{ statement: "a company's own blog post with no filing behind it", why: "nobody checked it" }],
    on_pass: { action: "persevere", what: "write the mission from this bet" }, on_fail: { action: "pivot", what: "narrow the claim to one industry" },
  });
  await registerPlan(dir, "count-the-filings", { by: "Ana" });
  const bet = { id: "small-teams", kind: "forecast", status: "proposed", owner: "Ana", statement: "Small teams will reach a million in revenue more often than they do today.",
    claim: { population: "software companies founded in or after 2024", measure: "the share that reached a million in annual revenue with five or fewer people", comparator: ">=", threshold: { value: 10, unit: "%", set_by: "Ana" }, resolves_by: "2027-06-30", source: "the company's own statement or a filing" },
    falsified_by: "Under 10 % of them did, as of 2027-06-30." };
  await put("foundation/bets/small-teams", bet);
  mkdirSync(join(dir, "evidence"), { recursive: true });
  writeFileSync(join(dir, "evidence/blog.json"), JSON.stringify({ text: "Our five-person team crossed a million, says the founder's blog." }));
  process.env.MENTURA_SESSION = sessionOf("r9", "search-for-and-against");
  process.env.MENTURA_ACTOR_ID = "strategy-agent";
  const appended = await call({ venture: "v", workspace: ws, route: "foundation/bets/small-teams", action: "write", actor_id: "strategy-agent", input: { ...bet, evidence: [{ ref: "evidence/blog", supports: true, note: "a five-person company says it crossed a million" }] } });
  Reflect.deleteProperty(process.env, "MENTURA_SESSION");
  Reflect.deleteProperty(process.env, "MENTURA_ACTOR_ID");
  expect("the search step's append waits as a held draft, as an agent's bet write does", appended.ok && (appended.result as { draft?: boolean }).draft === true, appended);
  say({ "relevant:small-teams-1": nl(0.9), "stance:small-teams-1": ch("supports", 0.8), "excluded:small-teams-1:0": nl(0.92) });
  const bs = await ask("strategy/bet-review", "screen-evidence", "r9");
  const bq = requests().at(-1);
  const bh = handoff(bs);
  expect("bet screen asks relevance, stance and each registered exclusion over the entry the run appended, the record it names in the state",
    !!bq && Object.keys(bq.questions).sort().join() === "excluded:small-teams-1:0,relevant:small-teams-1,stance:small-teams-1" && /blog post with no filing/.test(String(bq.questions["excluded:small-teams-1:0"].instructions)) && JSON.stringify(bq.state).includes("crossed a million, says"), bq);
  expect("an excluded entry is flagged for the write step, which never resolves the bet",
    !!bh && bh.to === "screen-evidence-write" && /small-teams entry 1 \(evidence\/blog\): the registered plan excludes it/.test(bh.task) && /never resolve a bet/.test(bh.task), bh?.task);
  const noNew = await ask("strategy/bet-review", "screen-evidence", "r10");
  expect("a run that appended no evidence is a rule, and no judge is asked", noNew.kind === "judged" && noNew.handoff.call === "none" && noNew.result.engine?.by === "rule", noNew);
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("weekly-judges: all passed");
