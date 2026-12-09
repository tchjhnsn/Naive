// Tests the step checks' judge sites (packages/naive/src/engine/judge-sites.ts) with a stand-in judge, each through
// judgeStepEffect as the observed runner calls it: the citation check, customer case triage, spend matching and a step
// whose judge questions are written inline. For each: the rule when code settles it and no judge is asked, the judge
// answering yes, no and unsure, and the fallback to the agent with no judge or no consent, saying why. A judged result
// verifies under run proof by citing its answer line, and one run through naive workflow run shows a judge step's own
// agent acting on the call.
//
//   node packages/naive/src/interfaces/tests/judge-sites-test.ts

import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runPromise, runSync } from "../../core/effect/run.ts";
import { workflowsOf, type DueWorkflow } from "../../engine/due.ts";
import { proofFacts, sessionOf, verifyStep, type Step } from "../../engine/run-proof.ts";
import { judgeStepEffect, type JudgeStepOutcome } from "../../engine/step-judge.ts";
import { finished, runWorkflow } from "../../engine/workflow-run.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
process.env.NAIVE_CACHE = "off";
for (const k of ["MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_SESSION", "NAIVE_AGENT_CMD", "NAIVE_JUDGE_CMD", "NAIVE_RUNTIME", "NAIVE_DURABLE_KILL"]) Reflect.deleteProperty(process.env, k);

const ch = (choice: string, confidence: number) => ({ type: "choice" as const, choice, confidence });
const nl = (noul: number) => ({ type: "noul" as const, noul });
const sc = (score: number, confidence: number) => ({ type: "score" as const, score, confidence });

const ws = mkdtempSync(join(tmpdir(), "judge-sites-"));
const dir = join(ws, "v");
const asked = join(ws, "asked.jsonl"), answers = join(ws, "answers.json"), ran = join(ws, "ran.jsonl");
const judgeScript = join(ws, "judge.ts"), harness = join(ws, "harness.ts");
// The stand-in judge answers a question by its whole key, else by the part after a case's `<case>|`, else by the part before `:`.
writeFileSync(judgeScript, `import { appendFileSync, readFileSync } from "node:fs";
let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
appendFileSync(${JSON.stringify(asked)}, JSON.stringify(req) + "\\n");
const a = JSON.parse(readFileSync(${JSON.stringify(answers)}, "utf8"));
const pick = (k) => { const t = k.split("|").pop(); return a[k] ?? a[t] ?? a[t.split(":")[0]]; };
console.log(JSON.stringify({ model: "jev-stand-in-1", usage: { input_tokens: 42 }, answers: Object.fromEntries(Object.keys(req.questions).filter((k) => pick(k) !== undefined).map((k) => [k, pick(k)])) }));
`);
writeFileSync(harness, `import { appendFileSync, writeFileSync } from "node:fs";
let prompt = ""; for await (const c of process.stdin) prompt += c;
appendFileSync(${JSON.stringify(ran)}, JSON.stringify({ run: process.env.NAIVE_RUN, step: process.env.NAIVE_STEP, prompt }) + "\\n");
writeFileSync(process.env.NAIVE_STEP_RESULT, JSON.stringify({ status: "skipped", why: "the stand-in agent writes nothing" }));
`);
const lines = (f: string) => (existsSync(f) ? readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const requests = () => lines(asked) as { state: Record<string, unknown>; questions: Record<string, { type: string; instructions?: string; criteria?: Record<string, unknown> }> }[];
const CONSENT = { judge: { send: true, set_by: { person: "Ana", at: "2026-11-28T00:00:00Z" } } };
const config = (c: unknown) => writeFileSync(join(dir, "naive.config.json"), JSON.stringify(c));
const say = (a: unknown) => writeFileSync(answers, JSON.stringify(a));
const file = (rel: string, body: unknown) => { mkdirSync(dirname(join(dir, rel)), { recursive: true }); writeFileSync(join(dir, rel), JSON.stringify(body)); };
// A record a run's step wrote: the file, and its provenance line under the step's session.
const wrote = (run: string, step: string, rel: string, body: unknown) => {
  file(rel, body);
  appendFileSync(join(dir, "provenance.jsonl"), `${JSON.stringify({ at: new Date().toISOString(), activity: "write", entity: rel, route: rel.replace(/\.json$/, ""), agent: { kind: "agent", session: sessionOf(run, step) } })}\n`);
};
const flowOf = (key: string): DueWorkflow => { const f = runSync(workflowsOf(dir)).find((w) => `${w.function}/${w.id}` === key); if (!f) throw new Error(`no ${key}`); return f; };
const stepOf = (key: string, id: string) => flowOf(key).steps?.find((s) => s.id === id) as Step;
const ask = (key: string, id: string, run: string): Promise<JudgeStepOutcome> => runPromise(judgeStepEffect(dir, stepOf(key, id), run, sessionOf(run, id), flowOf(key)));
const n = () => requests().length;
// A judged result verifies under run proof: its answer line is in the log, and its reason is given.
const verifies = async (key: string, id: string, run: string, o: JudgeStepOutcome) => {
  if (o.kind !== "judged") return `not judged: ${o.kind}`;
  const facts = await runPromise(proofFacts(dir));
  return verifyStep(stepOf(key, id), o.result, { run, by: "agent", started: null, at: new Date().toISOString() }, facts).verdict;
};

const CITE = "assets/10-1-3-provide-workspace-and-facilities", CITE_STEP = "acquire-workspace-and-facilities-check-citations", CITE_PREV = "acquire-workspace-and-facilities";
const CASE = "customer-service/case-triage";
const SPEND = "finance/monthly-spend-review";
const INLINE = "assets/10-3-2-manage-asset-maintenance", INLINE_STEP = "undertake-quality-control", INLINE_PREV = "obtain-required-resources";

try {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["assets", "customer-service", "finance", "it", "external-relationships"] }));
  config(CONSENT);
  writeFileSync(answers, "{}");
  file("assets/leases/unit-4.json", { id: "unit-4", note: "The lease on unit 4 runs until the end of June 2027 and renews on its own." });

  // ---- citation-check: code first.
  const c0 = await ask(CITE, CITE_STEP, "c0");
  expect("citation check with nothing cited is a rule: nothing to record, engine.by rule, no judge asked",
    c0.kind === "judged" && c0.handoff.call === "none" && c0.result.engine?.by === "rule" && c0.result.status === "nothing-to-record" && n() === 0, c0);
  expect("and that rule verifies under run proof on its reason", (await verifies(CITE, CITE_STEP, "c0", c0)) === "reasoned");
  wrote("c1", CITE_PREV, "assets/register/desk.json", { id: "desk", note: "The lease ends soon.\n> The lease on unit 4 runs until the end of 2030\nSource: assets/leases/unit-4#note" });
  const c1 = await ask(CITE, CITE_STEP, "c1");
  expect("a fabricated quote is settled by code: the step's own agent files a decision, and no judge is asked",
    c1.kind === "act" && c1.judged === null && /File one open decision/.test(c1.task) && /The lease ends soon/.test(c1.task) && /no judge was asked/.test(c1.why) && n() === 0, c1);
  wrote("c2", CITE_PREV, "assets/register/desk.json", { id: "desk", note: "Unit 4 is ours into mid 2027.\nSource: assets/leases/unit-4#note" });
  const noJudge = await ask(CITE, CITE_STEP, "c2");
  expect("with no judge a paraphrase falls back to the agent, saying there is no judge", noJudge.kind === "fallback" && /there is no judge/.test(noJudge.why), noJudge);
  process.env.NAIVE_JUDGE_CMD = `${process.execPath} ${judgeScript}`;
  config({});
  const noConsent = await ask(CITE, CITE_STEP, "c2");
  expect("with no consent it falls back and nothing is sent", noConsent.kind === "fallback" && /no person has let/.test(noConsent.why) && n() === 0, noConsent);
  config(CONSENT);
  say({ "support:1": ch("supports", 0.9) });
  const yes = await ask(CITE, CITE_STEP, "c2");
  const cq = requests().at(-1);
  expect("a paraphrase goes to the judge, one support Choice over the sentence and the cited field",
    !!cq && Object.keys(cq.questions).join() === "support:1" && JSON.stringify(cq.state).includes("into mid 2027") && JSON.stringify(cq.state).includes("runs until the end of June 2027"), cq);
  expect("supported at the line: nothing to record, citing the answer line, with no agent",
    yes.kind === "judged" && yes.handoff.call === "none" && yes.handoff.to === null && !!yes.result.judged?.line && /answer line [0-9a-f]{12}/.test(yes.result.why ?? ""), yes);
  expect("the judged result verifies under run proof by its answer line", (await verifies(CITE, CITE_STEP, "c2", yes)) === "reasoned");
  say({ "support:1": ch("contradicts", 0.9) });
  const no = await ask(CITE, CITE_STEP, "c2");
  expect("contradicted at the line: the step's own agent files a decision, the answer line carried for its result",
    no.kind === "act" && !!no.judged?.line && /File one open decision/.test(no.task) && /contradicts it/.test(no.task), no);
  say({ "support:1": ch("supports", 0.5) });
  const unsure = await ask(CITE, CITE_STEP, "c2");
  expect("supported below the line is unsupported, so it is sent back too", unsure.kind === "act" && /0\.50, line 0\.7/.test(unsure.kind === "act" ? unsure.task : ""), unsure);
  const facts = await runPromise(proofFacts(dir));
  expect("an acting step's answer line is in the answer log, so its result can cite it", no.kind === "act" && !!no.judged && !!facts.answers?.has(no.judged.line));

  // ---- case-triage.
  const k0n = n();
  const k0 = await ask(CASE, "classify", "k0");
  expect("case triage with no new case is a rule, and no judge is asked", k0.kind === "judged" && k0.handoff.call === "none" && k0.result.engine?.by === "rule" && n() === k0n, k0);
  expect("and that rule verifies under run proof", (await verifies(CASE, "classify", "k0", k0)) === "reasoned");
  file("support/policy.json", { channels: [{ channel: "email" }], targets: [{ first_response_hours: 24 }], refunds: { rule: "none" }, escalate_when: ["complaint"], reasons: ["reorder-drafts", "billing"] });
  file("product/capabilities/reorder-draft.json", { id: "reorder-draft", name: "Reorder draft", status: "live" });
  file("product/bugs/empty-draft.json", { id: "empty-draft", title: "The weekend reorder draft comes back empty", severity: "P1", status: "open" });
  wrote("seed", "seed", "support/cases/c1.json", { id: "c1", opened: "2026-11-20T10:00:00Z", channel: "email", kind: "problem", customer: "ana-cafe", summary: "The weekend reorder draft is empty", status: "resolved" });
  wrote("seed", "seed", "support/cases/c3.json", { id: "c3", opened: "2026-11-27T10:00:00Z", channel: "email", kind: "problem", customer: "ana-cafe", summary: "The weekend reorder draft is empty again", status: "new" });
  say({ "c3|severity": sc(2, 0.85), "c3|reason": ch("reorder-drafts", 0.9), "c3|concerns": ch("bug:empty-draft", 0.9), "c3|route": ch("defect", 0.9), "c3|earlier-case:c1": ch("same issue", 0.92), "c3|escalate:complaint": nl(0.05) });
  const k1 = await ask(CASE, "classify", "k1");
  const kq = requests().at(-1);
  expect("a new open case is asked in one request, its questions keyed by the case, the closed one never",
    !!kq && "c3|severity" in kq.questions && "c3|escalate:complaint" in kq.questions && !Object.keys(kq.questions).some((k) => k.startsWith("c1|")) && !JSON.stringify(kq.state).includes("ana-cafe"), kq && Object.keys(kq.questions));
  expect("sure labels: the step's own agent writes the proposed fields, told the route and the answer line",
    k1.kind === "act" && !!k1.judged?.line && /c3: set [^\n]*severity=P1/.test(k1.task) && /route defect/.test(k1.task) && /never decide an escalation/.test(k1.task), k1);
  say({ "c3|severity": sc(2, 0.4), "c3|reason": ch("billing", 0.5), "c3|concerns": ch("none", 0.9), "c3|route": ch("defect", 0.5), "c3|earlier-case:c1": ch("different", 0.9), "c3|escalate:complaint": nl(0.5) });
  const k2 = await ask(CASE, "classify", "k2");
  expect("unsure labels are left for the agent, and an escalation rule that is not a clear no goes to the founder",
    k2.kind === "act" && /left for you: [^\n]*reason/.test(k2.task) && /route unsure/.test(k2.task) && /to the founder, who decides the escalation: complaint/.test(k2.task), k2);

  // ---- spend-match.
  const s0 = await ask(SPEND, "find-unused", "s0");
  expect("spend matching with no active line is a rule, and no judge is asked", s0.kind === "judged" && s0.handoff.call === "none" && s0.result.engine?.by === "rule", s0);
  expect("and that rule verifies under run proof", (await verifies(SPEND, "find-unused", "s0", s0)) === "reasoned");
  file("it/connections/zoom.json", { id: "zoom", status: "declared" });
  file("finance/spend/zoom-line.json", { id: "zoom-line", vendor: "Zoom", purpose: "Video calls", status: "active", connection: "zoom" });
  const before = n();
  const s1 = await ask(SPEND, "find-unused", "s1");
  expect("a line naming a connection that is not connected is flagged by code, no judge asked, and handed to propose-cuts",
    s1.kind === "judged" && s1.handoff.call === "flag" && s1.handoff.to === "propose-cuts" && /zoom-line \(Zoom\) names zoom, which is declared, not connected/.test(s1.handoff.task) && n() === before, s1);
  file("it/connections/slack.json", { id: "slack", title: "Slack workspace", status: "connected" });
  file("finance/spend/slack-tech.json", { id: "slack-tech", vendor: "Slack Technologies", purpose: "Team chat", status: "active" });
  file("finance/spend/chat-pro.json", { id: "chat-pro", vendor: "Slack", purpose: "Team chat seats", status: "active" });
  say({ "pays:slack-tech:slack": ch("same tool", 0.9), "pays:chat-pro:slack": ch("related", 0.9), "same:slack-tech:chat-pro": ch("same tool", 0.85), "same:chat-pro:slack-tech": ch("same tool", 0.85) });
  const s2 = await ask(SPEND, "find-unused", "s2");
  const sq = requests().at(-1);
  expect("the pairs code short-listed go to the judge, and no amount is sent",
    !!sq && Object.keys(sq.questions).sort().join() === "pays:chat-pro:slack,pays:slack-tech:slack,same:chat-pro:slack-tech" && !/amount/.test(JSON.stringify(sq.state)), sq && Object.keys(sq.questions));
  expect("sure answers: the link and the duplicate are flagged with the code's own flag, for propose-cuts, citing the answer line",
    s2.kind === "judged" && s2.handoff.to === "propose-cuts" && /slack-tech names no connection and pays for slack/.test(s2.handoff.task) && /chat-pro and slack-tech pay for the same tool/.test(s2.handoff.task) && /zoom-line/.test(s2.handoff.task) && !!s2.result.judged?.line, s2);
  say({ "pays:slack-tech:slack": ch("same tool", 0.5), "pays:chat-pro:slack": ch("different", 0.9), "same:chat-pro:slack-tech": ch("different", 0.9) });
  const s3 = await ask(SPEND, "find-unused", "s3");
  expect("an answer below the line is left for the agent to look at", s3.kind === "judged" && /the judge was unsure, so look yourself/.test(s3.handoff.task), s3);
  const s4 = await ask("it/quarterly-access-review", "match-spend", "s4");
  expect("the access review's match-spend asks through the same site", s4.kind !== "fallback" && /spend line/.test(s4.kind === "judged" ? s4.result.why ?? "" : s4.why), s4);

  // ---- step-criteria: inline questions.
  const i0 = await ask(INLINE, INLINE_STEP, "i0");
  expect("an inline step with nothing written before it is a rule: its own agent does the step, and no judge is asked",
    i0.kind === "act" && i0.judged === null && /wrote no record before this step/.test(i0.why), i0);
  const eq0 = n();
  const eq = await ask("external-relationships/12-5-5-issue-press-releases", "confirm-the-text-is-the-approved-one", "e0");
  expect("a criterion that asks for word for word equality is code's: no judge is asked, and the agent does the step",
    eq.kind === "act" && eq.judged === null && /word for word/.test(eq.why) && n() === eq0, eq);
  wrote("i1", INLINE_PREV, "assets/register/press.json", { id: "press", jobs: [{ id: "j1", done: "replaced the seal", found: "worn bearing", checked_against_plan: true, sent_back: false }] });
  say({ meets: nl(0.9) });
  const i1 = await ask(INLINE, INLINE_STEP, "i1");
  const iq = requests().at(-1);
  expect("the inline criterion becomes a Noul over the records the run wrote before the step",
    !!iq && iq.questions.meets?.type === "noul" && /Check each finished job against its work plan/.test(JSON.stringify(iq.questions.meets.criteria)) && JSON.stringify(iq.state).includes("worn bearing"), iq);
  expect("met at the line: nothing to record, citing the answer line, and it verifies under run proof",
    i1.kind === "judged" && i1.handoff.call === "none" && !!i1.result.judged?.line && (await verifies(INLINE, INLINE_STEP, "i1", i1)) === "reasoned", i1);
  say({ meets: nl(0.1) });
  const i2 = await ask(INLINE, INLINE_STEP, "i2");
  expect("a criterion with no records of this run before it is still a rule", i2.kind === "act" && i2.judged === null);
  wrote("i3", INLINE_PREV, "assets/register/press.json", { id: "press", jobs: [{ id: "j1", done: "replaced the seal" }] });
  const i3 = await ask(INLINE, INLINE_STEP, "i3");
  expect("not met: the step's own agent does its work, told what the judge read, with the answer line",
    i3.kind === "act" && !!i3.judged?.line && /not met at 0\.10/.test(i3.task) && /Do the step's work/.test(i3.task), i3);
  say({ meets: nl(0.5) });
  const i4 = await ask(INLINE, INLINE_STEP, "i3");
  expect("unsure between the lines: the agent does the step", i4.kind === "act" && /unsure at 0\.50/.test(i4.task), i4);

  // ---- End to end: a judge step's own agent acting on the call, through the observed runner. A person takes the
  // workflow's intake meeting off its prerequisites, which this test does not walk.
  config({ ...CONSENT, prerequisites: { set_by: { person: "Ana", at: "2026-11-28T00:00:00Z" }, workflows: { [INLINE]: { off: ["assets/intake"] } } } });
  const r = finished(await runWorkflow(dir, INLINE, { harness: `${process.execPath} ${harness}`, log: () => {} }));
  const res = (r.run.results ?? []).find((x) => x.step === INLINE_STEP);
  const handed = (lines(ran) as { run: string; step: string; prompt: string }[]).filter((x) => x.run === r.run.run && x.step === INLINE_STEP);
  expect("through naive workflow run, the inline step is handed to its own agent with engine.by agent, saying it acts on the judge's call",
    handed.length === 1 && res?.engine?.by === "agent" && res.engine.declared === "judge" && /act on the judge's call/.test(res.engine.why ?? ""), { res, handed: handed.length });
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("judge-sites: all passed");
