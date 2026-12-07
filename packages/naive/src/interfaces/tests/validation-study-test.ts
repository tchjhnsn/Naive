// Tests the validation study's support (VALIDATION_STUDY_DESIGN section 5): the interview, feedback and bug
// records, the shared telemetry schema and writer, the plugin beta's gate and the feedback router. No network:
// Jev and the telemetry sender are stubs.
//
//   node packages/naive/src/interfaces/tests/validation-study-test.ts

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { call, lockRoutes, resolve } from "../../router/router.ts";
import { blocked, giveFeedback, manifest, refusal, status, unlock } from "../beta-gate.ts";
import { route } from "../../engine/feedback-route.ts";
import { events, flush, record, refuse, ventureHash } from "../../engine/telemetry.ts";
import { summary } from "../../engine/bugs.ts";
import { check } from "../../checks/check-validation-study.ts";
import { runPromise } from "../../core/effect/run.ts";

const repo = new URL("../../../../..", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); if (!ok) failed++; };
const ws = mkdtempSync(join(tmpdir(), "validation-study-test-"));
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
delete env.MENTURA_ACTOR_ID;
delete process.env.MENTURA_ACTOR_ID;
const cli = (...a: string[]) => spawnSync("node", [join(repo, "packages/naive/src/interfaces/cli/mentura.ts"), ...a], { encoding: "utf8", env });
const naive = (...a: string[]) => spawnSync("node", [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), ...a], { encoding: "utf8", env: { ...env, NAIVE_BETA_TESTER: "t1" } });
const routesMd = () => readFileSync(join(repo, "docs/reference/ROUTES.md"), "utf8");
const json = (o: unknown) => JSON.stringify(o, null, 2) + "\n";
const put = (f: string, o: unknown) => { mkdirSync(join(f, ".."), { recursive: true }); writeFileSync(f, json(o)); };
const valid = (schema: string, o: unknown) => { const f = join(ws, `v-${Math.random().toString(36).slice(2)}.json`); writeFileSync(f, JSON.stringify(o)); const r = spawnSync(process.execPath, [join(repo, "packages/naive/src/records/validate.ts"), "--schema", schema, "--file", f], { encoding: "utf8" }); rmSync(f); return r.status === 0; };

// A stand-in judge (EE-252): answers every question with one Choice, the option and confidence its arguments name,
// counts each call in a log when given one, and fails like a network error when the option is "fail".
const fakeJudge = join(ws, "fake-judge.ts");
writeFileSync(fakeJudge, `import { appendFileSync } from "node:fs";
let s = ""; for await (const c of process.stdin) s += c;
const [choice, conf, log] = process.argv.slice(2);
if (log) appendFileSync(log, "asked\\n");
if (choice === "fail") { console.error("network"); process.exit(1); }
const req = JSON.parse(s);
console.log(JSON.stringify({ model: "jev-test", answers: Object.fromEntries(Object.keys(req.questions).map((k) => [k, { type: "choice", choice, probabilities: {}, confidence: Number(conf) }])) }));
`);
const judgeSays = (choice: string, conf: number, log?: string) => ["node", fakeJudge, choice, String(conf), ...(log ? [log] : [])];
const init = cli("init", join(ws, "ventures/vs"), "--id", "vs", "--layers", "purpose");
expect("a venture to test in", init.status === 0, init.stderr);
const dir = join(ws, "ventures/vs");
const cfg = (c: unknown) => writeFileSync(join(dir, "naive.config.json"), json(c));

// Records.
{
  const interview = { id: "i-01", person: "p-01", icp: "solo-founder", consent: { given: true, at: "2026-10-30T10:00:00Z", method: "verbal-recorded" }, transcript: { source: "raw/sources/i-01" },
    bottlenecks: ["deciding what to build next"], current_solutions: [{ for: "deciding what to build next", what_it_does: "a Notion list", what_it_doesnt: "rank by value" }],
    chosen_problem: "deciding what to build next", prediction: { with_naive: "decides in a day", status_quo: "a week" }, follow_up: { date: "2026-11-13", outcome_vs_prediction: "matched", evidence: ["e-1"] } };
  expect("an interview record is valid", valid("validation-interview.schema.json", interview));
  expect("an interview needs consent", !valid("validation-interview.schema.json", { ...interview, consent: undefined }));
  expect("an interview's person is an anonymised ref, not a name", !valid("validation-interview.schema.json", { ...interview, person: "Jane Doe" }));
  expect("a bug needs severity P0 to P3", valid("bug.schema.json", { id: "b-1", title: "crash", severity: "P1", status: "open", found_in: "0.5.0" }) && !valid("bug.schema.json", { id: "b-1", title: "crash", severity: "P5", status: "open", found_in: "0.5.0" }));
  expect("a feedback record is valid", valid("validation-feedback.schema.json", { id: "f-1", at: "2026-10-30T10:00:00Z", tester: "t", capability: "venture", checkpoint: "venture-created", answers: { ease: 4 }, routed_to: "validation/feedback", routing: { model: "fallback", confidence: 0.5, fallback: true } }));
  const routes = ["validation/interviews/[id]", "validation/feedback/[id]", "product/bugs/[id]"];
  const r = await call({ venture: "vs", route: "validation/interviews", action: "layout", workspace: ws });
  expect("the router has routes for interviews, feedback and bugs", r.ok && routes.every((x) => resolve(x).r?.route === x && resolve(x).r?.actions.includes("write")), JSON.stringify(r).slice(0, 200));
  const w = await call({ venture: "vs", route: "validation/interviews/i-01", action: "write", input: interview, actor: "person", workspace: ws });
  expect("a person writes an interview through the router", w.ok && existsSync(join(dir, "validation/interviews/i-01.json")), JSON.stringify(w));
  const problems = await runPromise(check(dir));
  expect("check-validation-study names an interview whose ICP profile is missing", problems.some((p) => /no ICP profile solo-founder/.test(p)), problems.join("; "));
  put(join(dir, "product/bugs/b-1.json"), { id: "b-1", title: "setup crashes", severity: "P0", status: "open", found_in: "0.5.0" });
  put(join(dir, "product/bugs/b-2.json"), { id: "b-2", title: "typo", severity: "P3", status: "open", found_in: "0.5.0" });
  put(join(dir, "product/bugs/b-3.json"), { id: "b-3", title: "slow", severity: "P1", status: "fixed", found_in: "0.5.0", fixed_in: "0.5.1" });
  const s = summary(dir);
  expect("naive bugs: not stable while a P0 is open; fixed and P3 bugs do not count", !s.stable && s.blocking.length === 1 && s.blocking[0].id === "b-1", JSON.stringify(s));
  const out = naive("bugs", "--venture", dir);
  expect("naive bugs prints the open P0/P1", out.status === 0 && /not stable: 1 open P0\/P1/.test(out.stdout) && /b-1/.test(out.stdout), out.stdout + out.stderr);
}

// Telemetry.
{
  const e = { name: "route.write", capability: "foundation", session: "s-1234", duration_ms: 12, outcome: "ok", source: "plugin-beta" };
  expect("telemetry is off by default: nothing is written", !record(dir, e).written && !existsSync(join(dir, ".naive/telemetry.jsonl")));
  cfg({ telemetry: { enabled: true } });
  const w = record(dir, e);
  expect("opted in, an event is written to .naive/telemetry.jsonl with the venture id hashed", w.written && events(dir).length === 1 && events(dir)[0].venture === ventureHash(dir, "vs") && !JSON.stringify(events(dir)).includes('"vs"'), JSON.stringify(w));
  const salted = mkdtempSync(join(tmpdir(), "vs-salt-"));
  writeFileSync(join(salted, "venture.json"), JSON.stringify({ id: "vs" }));
  expect("the venture hash is salted per venture: the bare id's hash and another venture's hash of the same id differ", events(dir)[0].venture !== createHash("sha256").update("vs").digest("hex").slice(0, 16) && ventureHash(salted, "vs") !== events(dir)[0].venture);
  expect("telemetry refuses free text in at", !record(dir, { ...e, at: "Jane Doe said pricing is too high" }).written);
  expect("telemetry refuses free text in source", !record(dir, { ...e, source: "customer list: Bob, Alice" }).written && !refuse({ ...events(dir)[0], source: "mentura" }));
  expect("an event is valid against telemetry.schema.json", valid("telemetry.schema.json", events(dir)[0]));
  expect("telemetry refuses record contents", !record(dir, { ...e, input: { statement: "secret plan" } }).written);
  expect("telemetry refuses a _private path", !record(dir, { ...e, name: "route.read", capability: "foundation", session: "_private/x" }).written && !valid("telemetry.schema.json", { ...events(dir)[0], path: "_private/people.json" }));
  let sent: unknown[] = [];
  const send = async (b: unknown[]) => { sent = sent.concat(b); };
  expect("nothing is sent while telemetry.send is off", (await flush(dir, { send })).sent === 0 && sent.length === 0);
  cfg({ telemetry: { enabled: true, send: true } });
  expect("send without a person who set it sends nothing", (await flush(dir, { send })).sent === 0 && sent.length === 0);
  cfg({ telemetry: { enabled: true, send: true, set_by: { person: "Torian", at: "2026-10-30T10:00:00Z" } } });
  expect("a person turned sending on: waiting events are sent once", (await flush(dir, { send })).sent === 1 && (await flush(dir, { send })).sent === 0 && sent.length === 1);
  expect("check-config accepts the telemetry and beta settings", spawnSync("node", [join(repo, "packages/naive/src/checks/check-config.ts"), dir], { encoding: "utf8", env }).status === 0);
  rmSync(join(dir, "naive.config.json"));
}

// Feedback routing, through the judge seam with a stand-in judge.
{
  const fb = { capability: "venture", answers: { confusing: "setup crashed when I named the venture" } };
  const calls = join(ws, "no-consent.log");
  const noConsent = await route(fb, { cmd: judgeSays("decisions", 0.99, calls) });
  expect("with no consent the fallback routes and the judge is never asked", noConsent.fallback && noConsent.destination === "product/bugs" && noConsent.model === "fallback" && !existsSync(calls), JSON.stringify(noConsent));
  const sure = await route(fb, { cmd: judgeSays("decisions", 0.97), send: true });
  expect("with beta.jev's consent, the judge's Choice at 0.95 or more is accepted, named by its model", sure.model === "jev-test" && sure.destination === "decisions" && !sure.fallback, JSON.stringify(sure));
  const unsure = await route(fb, { cmd: judgeSays("decisions", 0.9), fallback: () => ({ destination: "inbox", confidence: 0.6, model: "stub" }), send: true });
  expect("below 0.95 the injected fallback decides", unsure.fallback && unsure.destination === "inbox" && unsure.model === "stub", JSON.stringify(unsure));
  const broken = await route(fb, { cmd: judgeSays("fail", 0), send: true });
  expect("a judge failure falls back", broken.fallback && broken.destination === "product/bugs");
  const offList = await route(fb, { cmd: judgeSays("the moon", 0.99), send: true });
  expect("an answer that is not one of the destinations is not used", offList.fallback && offList.destination === "product/bugs", JSON.stringify(offList));
}

// The beta gate.
{
  const m = manifest();
  expect("the manifest: core is venture, docket and foundation, in order", m.capabilities.filter((c: { core?: boolean }) => c.core).map((c: { id: string }) => c.id).join() === "venture,docket,foundation" && m.capabilities.findIndex((c: { core?: boolean }) => !c.core) === 3);
  expect("the gate is off by default: a non-core route is not blocked", blocked(dir, "validation/solution", { tester: "t1" }) === null);
  // The router imports no harness: until one registers the gate, as the CLI and the MCP server do, no
  // route is locked, even with the gate on.
  cfg({ beta: { enabled: true } });
  const bare = await call({ venture: "vs", route: "ideas/map", action: "read", workspace: ws });
  expect("with no lock registered, the router locks no route", bare.beta_locked === undefined, JSON.stringify(bare).slice(0, 200));
  cfg({ telemetry: { enabled: true, send: true, set_by: { person: "Torian", at: "2026-10-30T10:00:00Z" } } });
  lockRoutes(refusal);
  const off = await call({ venture: "vs", route: "ideas/map", action: "read", workspace: ws });
  expect("off, the router behaves as before", !off.beta_locked, JSON.stringify(off).slice(0, 200));
  cfg({ beta: { enabled: true } });
  expect("on, core routes are open", blocked(dir, "foundation/telos", { tester: "t1" }) === null && blocked(dir, "decisions/d-1", { tester: "t1", table: "decisions/[id]" }) === null);
  expect("on, feedback and bugs are always open", blocked(dir, "validation/feedback/x", { tester: "t1", table: "validation/feedback/[id]" }) === null && blocked(dir, "product/bugs/b-1", { tester: "t1" }) === null);
  const b = blocked(dir, "ideas/map", { tester: "t1" });
  expect("on, the first non-core capability is locked until feedback on foundation", b?.capability === "ideas" && b.needs.capability === "foundation" && /naive beta feedback foundation/.test(b.message), JSON.stringify(b));
  process.env.NAIVE_BETA_TESTER = "t1";
  const refused = await call({ venture: "vs", route: "ideas/map", action: "read", workspace: ws, actor_id: "builder" });
  expect("the router refuses a locked capability's route, naming the feedback to give", !refused.ok && refused.beta_locked === "ideas" && /feedback on foundation/.test(String(refused.error)), JSON.stringify(refused).slice(0, 300));
  expect("unlock before the feedback is refused", !unlock(dir, "t1").ok);
  const missing = await giveFeedback(dir, "foundation", { wrong: "the ICP" }, { tester: "t1", routing: {} });
  expect("feedback missing a required answer is refused, naming the question", !missing.ok && /sounds_like_you/.test(missing.error ?? ""));
  expect("feedback on a locked capability is refused", !(await giveFeedback(dir, "validation", { next_test: "yes", trust: 3 }, { tester: "t1", routing: {} })).ok);
  const given = await giveFeedback(dir, "foundation", { sounds_like_you: "4", wrong: "the ICP is too broad" }, { tester: "t1", routing: {} });
  expect("checkpoint feedback is recorded as validation/feedback/<id>.json with its routing", given.ok && given.written !== undefined && existsSync(given.written) && given.record?.routing?.fallback === true && given.next?.ready, JSON.stringify(given));
  expect("the feedback record is valid", valid("validation-feedback.schema.json", given.record));
  expect("another tester's feedback does not unlock for t2", !unlock(dir, "t2").ok);
  const u = unlock(dir, "t1");
  expect("unlock opens the next capability for that tester, kept in .naive/beta.json", u.ok && u.unlocked === "ideas" && JSON.parse(readFileSync(join(dir, ".naive/beta.json"), "utf8")).testers.t1.unlocked.includes("ideas"));
  expect("the unlocked route is open; the one after stays locked", blocked(dir, "ideas/map", { tester: "t1" }) === null && blocked(dir, "validation/solution", { tester: "t1" })?.needs.capability === "ideas");
  const st = status(dir, "t1");
  expect("status lists each capability, open or locked, and the next step", st.enabled && st.capabilities.find((c: { id: string }) => c.id === "ideas")?.unlocked && st.next?.capability === "validation" && !st.next.ready);
  const cliStatus = naive("beta", "status", "--venture", dir);
  expect("naive beta status", cliStatus.status === 0 && /next: validation/.test(cliStatus.stdout), cliStatus.stdout + cliStatus.stderr);
  const form = naive("beta", "feedback", "ideas", "--venture", dir);
  expect("naive beta feedback <capability> with no answers shows the form", form.status === 0 && /found_home \(required\)/.test(form.stdout), form.stdout + form.stderr);
  const fbCli = naive("beta", "feedback", "ideas", "--answer", "found_home=yes", "--venture", dir);
  const unCli = naive("beta", "unlock", "--venture", dir);
  expect("naive beta feedback and unlock from the CLI", fbCli.status === 0 && unCli.status === 0 && /unlocked validation/.test(unCli.stdout), fbCli.stdout + fbCli.stderr + unCli.stdout + unCli.stderr);
  expect("check-validation-study passes the feedback records", !(await runPromise(check(dir))).some((p) => /feedback/.test(p)));
  // The tester is one id everywhere: an agent's role changes nothing, and the CLI and the router agree.
  const asRole = spawnSync("node", [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "beta", "status", "--venture", dir], { encoding: "utf8", env: { ...env, MENTURA_ACTOR_ID: "builder", NAIVE_BETA_TESTER: "t1" } });
  expect("the CLI's tester is NAIVE_BETA_TESTER, not the actor's role", /tester t1\b/.test(asRole.stdout), asRole.stdout + asRole.stderr);
  process.env.MENTURA_ACTOR_ID = "builder";
  const open = await call({ venture: "vs", route: "ideas/map", action: "read", workspace: ws, actor_id: "builder" });
  expect("a tester's unlock opens the router for an agent with any role", open.beta_locked === undefined, JSON.stringify(open));
  const flag = naive("beta", "status", "--tester", "someone-else", "--venture", dir);
  expect("the CLI refuses --tester, so it cannot differ from the router", flag.status !== 0 && /NAIVE_BETA_TESTER/.test(flag.stderr), flag.stdout + flag.stderr);
  delete process.env.MENTURA_ACTOR_ID;

  // A tester is an anonymous id, refused before anything is written.
  const q = manifest().capabilities[0];
  const answers = Object.fromEntries(q.checkpoint.questions.filter((x: { required?: boolean }) => x.required).map((x: { id: string, kind: string }) => [x.id, x.kind === "scale-1-5" ? "4" : x.kind === "yes-no" ? "yes" : "fine"]));
  for (const bad of ["jane@example.com", "Jane Doe", "../../etc/x", "a/b", "__proto__", "Jane", "-x", "a".repeat(65)]) {
    const before = readdirSync(join(dir, "validation/feedback")).length;
    const r = await giveFeedback(dir, q.id, answers, { tester: bad, routing: {} });
    expect(`feedback refuses the tester ${bad.slice(0, 20)}`, !r.ok && /tester/.test(r.error ?? "") && readdirSync(join(dir, "validation/feedback")).length === before, JSON.stringify(r));
    expect(`unlock refuses the tester ${bad.slice(0, 20)}`, !unlock(dir, bad).ok);
  }
  const rec = (tester: string) => ({ id: "f-2", at: "2026-10-30T10:00:00Z", tester, capability: "venture", checkpoint: "c", answers: {} });
  expect("the schema takes an id and refuses an email as a tester", valid("validation-feedback.schema.json", rec("t-1")) && !valid("validation-feedback.schema.json", rec("jane@example.com")));

  // A judge alone is not consent: feedback goes to the judge only with beta.jev.send and a named person, or judge.send.
  const sentLog = join(ws, "sent.log");
  const sentCount = () => existsSync(sentLog) ? readFileSync(sentLog, "utf8").split("\n").filter(Boolean).length : 0;
  const cmd = judgeSays("decisions", 0.99, sentLog);
  await route({ capability: "venture", answers: { confusing: "x" } }, { cmd });
  await giveFeedback(dir, q.id, answers, { tester: "t3", routing: { cmd } });
  await giveFeedback(dir, q.id, answers, { tester: "t3", routing: { cmd, send: true } });
  expect("a judge alone sends nothing, and a caller cannot opt in for the venture", sentCount() === 0, String(sentCount()));
  const conf = JSON.parse(readFileSync(join(dir, "naive.config.json"), "utf8"));
  put(join(dir, "naive.config.json"), { ...conf, beta: { ...conf.beta, jev: { send: true } } });
  await giveFeedback(dir, q.id, answers, { tester: "t3", routing: { cmd } });
  expect("send without a named person sends nothing", sentCount() === 0, String(sentCount()));
  put(join(dir, "naive.config.json"), { ...conf, beta: { ...conf.beta, jev: { send: true, set_by: { person: "torian", at: "2026-10-30T10:00:00Z" } } } });
  const consented = await giveFeedback(dir, q.id, answers, { tester: "t3", routing: { cmd } });
  expect("beta.jev with a named person routes through the judge seam", sentCount() === 1 && consented.record?.routing?.model === "jev-test" && consented.record?.routed_to === "decisions", JSON.stringify(consented));
  const logged = readFileSync(join(dir, ".naive/judge-answers.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)).at(-1);
  expect("the routed answer is in the judge answer log with its site and model", logged?.site === "feedback-route" && logged?.model === "jev-test" && logged?.asked.join() === "destination", JSON.stringify(logged));
  for (const person of [{ x: 1 }, 1, true, "", "  "]) {
    put(join(dir, "naive.config.json"), { ...conf, beta: { ...conf.beta, jev: { send: true, set_by: { person, at: "2026-10-30T10:00:00Z" } } } });
    rmSync(sentLog, { force: true });
    await giveFeedback(dir, q.id, answers, { tester: "t3", routing: { cmd: judgeSays("decisions", 0.99, sentLog) } });
    expect(`beta.jev refuses set_by.person ${JSON.stringify(person)}`, sentCount() === 0, String(sentCount()));
  }
  put(join(dir, "naive.config.json"), { ...conf, judge: { send: true, set_by: { person: "torian", at: "2026-11-28T10:00:00Z" } } });
  rmSync(sentLog, { force: true });
  // New words, so the judgment cache cannot answer them and the judge is asked.
  await giveFeedback(dir, q.id, Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, v === "fine" ? "fine, said under judge.send" : v])), { tester: "t3", routing: { cmd } });
  expect("the venture's judge.send also lets feedback reach the judge", sentCount() === 1, String(sentCount()));
  put(join(dir, "naive.config.json"), conf);

  // Telemetry slugs are bounded, and flush re-checks each line.
  const ev = { name: "route.write", capability: "core", session: "abcd-1234", outcome: "ok" };
  const at = "2026-10-30T10:00:00Z";
  const venture = "0123456789abcdef";
  const bounded = (o: Record<string, unknown>) => refuse({ ...ev, at, venture, ...o });
  expect("telemetry takes a slug at the bound", !bounded({ name: `a${"b".repeat(31)}`, capability: `a${"b".repeat(31)}` }));
  for (const o of [{ name: "jane-doe-at-x-com-said-pricing-is-too-high" }, { capability: "jane-doe-at-x-com-said-pricing-is-too-high" }, { session: "a".repeat(65) }, { session: "abc" }]) {
    expect(`telemetry refuses ${Object.keys(o)[0]} ${Object.values(o)[0].slice(0, 12)}`, !!bounded(o) && !valid("telemetry.schema.json", { ...ev, at, venture, ...o }));
  }
  for (const person of [{ x: 1 }, " "]) {
    put(join(dir, "naive.config.json"), { telemetry: { enabled: true, send: true, set_by: { person, at } } });
    expect(`telemetry refuses set_by.person ${JSON.stringify(person)}`, (await flush(dir, { send: () => { throw new Error("sent"); } })).sent === 0);
  }
  put(join(dir, "naive.config.json"), { telemetry: { enabled: true, send: true, set_by: { person: "torian", at } } });
  await flush(dir, { send: () => {} });
  const tf = join(dir, ".naive/telemetry.jsonl");
  const good = JSON.stringify({ ...ev, at, venture });
  writeFileSync(tf, readFileSync(tf, "utf8") + [JSON.stringify({ ...ev, at, venture, note: "SECRET" }), JSON.stringify({ ...ev, at, venture: "SECRET" }), "not json", good].join("\n") + "\n");
  const flushed: unknown[] = [];
  const fl = await flush(dir, { send: (b) => flushed.push(...b) });
  expect("flush skips bad lines and sends the good one", fl.sent === 1 && "skipped" in fl && fl.skipped === 3 && JSON.stringify(flushed) === `[${good}]`, JSON.stringify(fl));
  expect("flush does not retry skipped lines", (await flush(dir, { send: () => { throw new Error("resent"); } })).sent === 0);
  put(join(dir, "naive.config.json"), conf);

  // Study data never reaches a release, confirmed or not.
  {
    const name = "rel";
    const rd = join(ws, "ventures", name);
    const r = (...a: string[]) => cli(...a);
    expect("release venture created", r("init", rd, "--id", name, "--layers", "purpose").status === 0);
    const fb = { id: "f-9", at, tester: "t1", capability: "venture", checkpoint: "venture-created", answers: { ease: 4, confusing: "SECRET-FEEDBACK" } };
    const iv = { id: "i-01", person: "p-01", icp: "solo-founder", consent: { given: true, at, method: "verbal-recorded" }, transcript: { source: "raw/sources/i-01" }, bottlenecks: ["SECRET-INTERVIEW"], current_solutions: [{ for: "x", what_it_does: "a", what_it_doesnt: "b" }], chosen_problem: "x", prediction: { with_naive: "a", status_quo: "b" }, follow_up: { date: "2026-11-13", outcome_vs_prediction: "matched", evidence: ["e-1"] } };
    expect("a person writes feedback", (await call({ venture: name, route: "validation/feedback/f-9", action: "write", input: fb, actor: "person", workspace: ws })).ok);
    const wi = await call({ venture: name, route: "validation/interviews/i-01", action: "write", input: iv, actor: "person", workspace: ws });
    expect("a person writes an interview", wi.ok, JSON.stringify(wi).slice(0, 300));
    const build = () => spawnSync("node", [join(repo, "packages/naive/src/router/orchestration/build-release.ts"), rd, "--now", "2026-10-30T00:00:00Z"], { encoding: "utf8", env });
    const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]);
    const leaks = (d: string) => walk(d).filter((f) => readFileSync(f, "utf8").includes("SECRET-"));
    const left = () => JSON.parse(readFileSync(join(rd, ".release/release.json"), "utf8")).left_out.map((x: { file: string }) => x.file);
    const study = ["validation/feedback/f-9.json", "validation/interviews/i-01.json"];
    const b1 = build();
    expect("a person's feedback and interview stay out of the release", b1.status === 0 && !leaks(join(rd, ".release")).length && study.every((f) => left().includes(f)), b1.stderr + leaks(join(rd, ".release")));
    const base = r("baseline", "--venture", name, "--as", "person");
    const b2 = build();
    expect("they stay out after mentura baseline --as person", base.status === 0 && b2.status === 0 && !leaks(join(rd, ".release")).length && study.every((f) => left().includes(f)), base.stderr + b2.stderr);
    const out = join(ws, "release-export");
    const ex = spawnSync("node", ["-e", `import(${JSON.stringify(join(repo, "packages/naive/src/router/orchestration/releases.ts"))}).then((m) => m.exportRelease(${JSON.stringify(rd)}, ${JSON.stringify(out)}))`], { encoding: "utf8", env });
    expect("the export holds neither", ex.status === 0 && !leaks(out).length, ex.stderr);
  }

  // .naive/ is never routed: telemetry stays on this machine.
  expect("system/telemetry is not a route", await call({ venture: "vs", route: "system/telemetry", action: "read", workspace: ws, actor: "person" }).then((r: { ok: boolean }) => !r.ok));
  expect("the route table has no route into .naive/", !routesMd().includes("`.naive/"));
  delete process.env.NAIVE_BETA_TESTER;
}

rmSync(ws, { recursive: true, force: true });
console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
