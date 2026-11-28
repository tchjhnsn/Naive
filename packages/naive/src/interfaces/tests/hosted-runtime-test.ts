// Tests hosted mode (packages/naive/src/core/runtime.ts): under NAIVE_RUNTIME=hosted each feature that reaches
// outside the tenant refuses with a message naming the feature and why, environment commands are ignored, and
// a host's registered hooks (judge, site, sandbox, git) stand in. Without NAIVE_RUNTIME the laptop path still runs.
//
//   node packages/naive/src/interfaces/tests/hosted-runtime-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { HostedRefusal, clearHooks, envCommand, git, hostHook, registerHook } from "../../core/runtime.ts";
import { syncCommand } from "../../core/sync.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { activity } from "../../engine/activity.ts";
import { judge } from "../../engine/caching.ts";
import { planOne } from "../../engine/port-venture.ts";
import { runHandoff } from "../../engine/run-handoff.ts";
import { updateFramework } from "../../engine/upgrades.ts";
import { canClassify, classify } from "../../engine/venture-type.ts";
import { ventureHealth } from "../../router/boundaries.ts";
import { runAgent } from "../../router/orchestration/migrate-venture.ts";
import { connect } from "../../store/connectors/filesystem.ts";
import { scan } from "../harness/site.ts";

const repo = fileURLToPath(new URL("../../../../..", import.meta.url));
let failed = 0;
const ok = (name: string, cond: boolean, detail = "") => { console.log(`${cond ? "pass" : "FAIL"}  ${name}${cond || !detail ? "" : `: ${detail}`}`); if (!cond) failed++; };
const refusal = async (fn: () => unknown): Promise<string> => {
  try { await fn(); return "(no refusal)"; } catch (e) { return e instanceof HostedRefusal ? e.message : `(not a refusal: ${e instanceof Error ? e.message : String(e)})`; }
};
const HOSTED = /is refused in hosted mode \(NAIVE_RUNTIME=hosted\): /;

const ws = mkdtempSync(join(tmpdir(), "hosted-runtime-"));
const dir = join(ws, "kettle");
const init = spawnSync("node", [join(repo, "packages/naive/src/engine/init-venture.ts"), dir, "kettle", "--layers", "purpose"], { encoding: "utf8" });
if (init.status !== 0) throw new Error(init.stderr);
// A whole handoff: run-handoff writes it back through the shared record writer, which refuses one its schema refuses.
const HANDOFF = { title: "Hosted runtime test", venture: "v", role: "builder", brief: "h.md", decision_classes: ["implementation-detail"], status: "ready", attempts: 0, max_attempts: 3, run_cap: "2h" };
const handoffs = ventureFile(dir, "operations/handoffs");
mkdirSync(handoffs, { recursive: true });
writeFileSync(join(handoffs, "h1.json"), JSON.stringify({ ...HANDOFF, id: "h1", done_criteria: [{ id: "c1", kind: "conformance", check: "true" }] }, null, 2) + "\n");
const judgeScript = join(ws, "judge.ts");
writeFileSync(judgeScript, "let s='';process.stdin.on('data',(d)=>s+=d).on('end',()=>{const r=JSON.parse(s);console.log(JSON.stringify({model:'cmd',answers:Object.fromEntries(Object.keys(r.questions).map((k)=>[k,{noul:0.25}]))}));});\n");
// A person let judgments leave the machine (EE-252); without it the judge seam sends nothing, laptop or hosted.
writeFileSync(join(dir, "naive.config.json"), JSON.stringify({ judge: { send: true, set_by: { person: "Ana", at: "2026-11-28T00:00:00Z" } } }));
process.env.NAIVE_JUDGE_CMD = `node ${judgeScript}`;
process.env.NAIVE_SYNC_RHO = "echo synced";
process.env.NAIVE_CACHE = "off";
const ask = (q: string) => judge(dir, { questions: { q: { type: "noul", instructions: q } } }, { now: Date.now() });

// The laptop path: no NAIVE_RUNTIME. Hooks are ignored and environment commands run.
delete process.env.NAIVE_RUNTIME;
registerHook("judge", () => ({ status: 0, stdout: JSON.stringify({ model: "hook", answers: { q: { noul: 0.75 } } }), stderr: "" }));
ok("laptop: an environment command is read", envCommand("NAIVE_JUDGE_CMD") === `node ${judgeScript}`);
ok("laptop: a registered hook is not consulted", hostHook("judge") === undefined);
const laptopAnswer = await ask("laptop");
ok("laptop: the judge runs NAIVE_JUDGE_CMD", laptopAnswer.model === "cmd" && JSON.stringify(laptopAnswer.answers.q) === '{"type":"noul","noul":0.25}', JSON.stringify(laptopAnswer));
ok("laptop: git runs", git("a test", ["--version"], { encoding: "utf8" }).status === 0);
ok("laptop: NAIVE_SYNC_* names the sync command", syncCommand("rho") === "echo synced");
ok("laptop: a judge command can classify a type", canClassify());
const laptopRun = await runHandoff(dir, "h1", { log: () => {} });
ok("laptop: run-handoff runs a bash criterion", laptopRun.evidence.passed && !String(laptopRun.evidence.subject.version).startsWith("naive-framework@"));
const laptopCli = spawnSync("node", [join(repo, "packages/naive/src/engine/run-handoff.ts"), dir, "h1"], { encoding: "utf8", env: { ...process.env } });
ok("laptop: the run-handoff command passes and writes evidence", laptopCli.status === 0 && laptopCli.stdout.includes("pass c1") && laptopCli.stdout.includes("every criterion run passed"), `${laptopCli.status} ${laptopCli.stdout}${laptopCli.stderr}`);
let laptopActivity = "ran";
try { activity({ root: dir, dir: join(ws, "transcripts") }); } catch (e) { laptopActivity = e instanceof Error ? e.message : String(e); }
ok("laptop: activity reads a transcript folder outside the venture", laptopActivity === "ran", laptopActivity);
clearHooks();

// Hosted, with nothing registered: each feature refuses and says why.
process.env.NAIVE_RUNTIME = "hosted";
ok("hosted: an environment command is ignored", envCommand("NAIVE_JUDGE_CMD") === undefined);
ok("hosted: NAIVE_SYNC_* is ignored", syncCommand("rho") === null);
ok("hosted: a judge command no longer classifies a type", !canClassify());

const judged = await refusal(() => ask("hosted"));
ok("hosted: the judge refuses without a judge hook", HOSTED.test(judged) && judged.startsWith("judging 1 uncached question(s)") && judged.includes("NAIVE_JUDGE_CMD is ignored") && judged.includes('registerHook("judge", fn)'), judged);

const read = await refusal(() => scan("https://example.com"));
ok("hosted: reading a site refuses without a site hook", HOSTED.test(read) && read.startsWith("reading a site") && read.includes("NAIVE_SITE_CMD is ignored"), read);

const ran = await refusal(() => runHandoff(dir, "h1", { log: () => {} }));
ok("hosted: run-handoff refuses bash done-criteria without a sandbox", HOSTED.test(ran) && ran.startsWith("running a handoff's bash done-criteria") && ran.includes("Naive never runs a tenant's shell on the host") && ran.includes('registerHook("sandbox", fn)'), ran);

// An effect criterion runs on the venture runtime, so hosted it needs no sandbox (EE-161).
writeFileSync(join(dir, "done-check.ts"), "export default async () => ({ passed: true, output: 'ran on the venture runtime' });\n");
writeFileSync(join(handoffs, "h2.json"), JSON.stringify({ ...HANDOFF, id: "h2", done_criteria: [{ id: "e1", kind: "conformance", runs: "effect", check: "done-check.ts" }] }, null, 2) + "\n");
const effectRun = await runHandoff(dir, "h2", { log: () => {} });
ok("hosted: an effect done-criterion runs with no sandbox", effectRun.evidence.passed && effectRun.evidence.results[0]?.output === "ran on the venture runtime", JSON.stringify(effectRun.evidence.results));

const cli = spawnSync("node", [join(repo, "packages/naive/src/engine/run-handoff.ts"), dir, "h1"], { encoding: "utf8", env: { ...process.env } });
ok("hosted: the run-handoff command exits 2 with the refusal", cli.status === 2 && HOSTED.test(cli.stderr), `${cli.status} ${cli.stderr}`);

const transcripts = await refusal(() => activity({ root: dir, dir: join(homedir(), ".claude/projects") }));
ok("hosted: activity refuses to read ~/.claude/projects", HOSTED.test(transcripts) && transcripts.startsWith("reading harness transcripts") && transcripts.includes("outside the venture"), transcripts);

const g = git("a test", ["--version"]);
ok("hosted: git is refused like a missing git, with the refusal attached", g.status === null && g.error instanceof HostedRefusal && HOSTED.test(g.stderr) && g.stderr.startsWith("a test") && g.stderr.includes("it runs git") && g.stderr.includes('registerHook("git", fn)'), g.stderr);

const update = updateFramework(repo);
ok("hosted: updating the framework refuses without a git working copy", !update.ok && HOSTED.test(String(update.error)) && String(update.error).startsWith("updating the installed framework"), String(update.error));

const folder = join(ws, "old-repo");
mkdirSync(folder);
spawnSync("git", ["init", "-q"], { cwd: folder });
const ported = await refusal(() => planOne(folder, dir));
ok("hosted: porting a git repository refuses without a git working copy", HOSTED.test(ported) && ported.startsWith("porting a git repository"), ported);

const typed = await refusal(() => classify("a coffee shop", { send: true }));
ok("hosted: classifying a venture's type goes to the judge seam, which refuses without a judge hook", HOSTED.test(typed) && typed.startsWith("judging ") && typed.includes('registerHook("judge", fn)'), typed);

const agent = await refusal(() => runAgent("hello"));
ok("hosted: the migration agent refuses", HOSTED.test(agent) && agent.startsWith("running the migration agent") && agent.includes("MENTURA_AGENT_CMD is ignored"), agent);

const harness = spawnSync("node", [join(repo, "packages/naive/src/interfaces/harness/run.ts"), "discovery"], { encoding: "utf8", env: { ...process.env } });
ok("hosted: the discovery harness exits 2 with the refusal", harness.status === 2 && harness.stderr.startsWith("the discovery harness is refused in hosted mode"), `${harness.status} ${harness.stderr}`);

const store = connect({ root: dir, venture: true });
const venture = await store.read("venture.json");
ok("hosted: the filesystem connector still reads, without a commit", venture !== null && !("commit" in venture));

const broken = join(ws, "broken");
mkdirSync(broken);
writeFileSync(join(broken, "venture.json"), "{");
const health = ventureHealth(broken);
ok("hosted: a broken venture.json's recovery says git is refused", health !== null && health.recovery.some((r: string) => r.startsWith("restoring venture.json from git is refused in hosted mode")), JSON.stringify(health?.recovery));

// Hosted, with hooks: the host's functions stand in.
registerHook("judge", async (args, input) => ({ status: 0, stdout: JSON.stringify({ model: "hook", answers: Object.fromEntries(Object.keys(JSON.parse(input ?? "{}").questions).map((k) => [k, { noul: 0.75 }])) }), stderr: "" }));
const hooked = await ask("hosted with a hook");
ok("hosted: the judge hook answers in place of NAIVE_JUDGE_CMD", hooked.model === "hook" && JSON.stringify(hooked.answers.q) === '{"type":"noul","noul":0.75}', JSON.stringify(hooked));
ok("hosted: with a judge hook a type can be classified, and the hook classifies it", canClassify());
const hostedType = await classify("a coffee shop", { send: true });
ok("hosted: the venture type classifier asks the judge hook instead of refusing", hostedType.model === "hook" && hostedType.best !== null && hostedType.ranked.every((r) => r.p === 0.75), JSON.stringify(hostedType));

const checks: string[] = [];
registerHook("sandbox", (command) => { checks.push(command); return { status: 0, stdout: "sandboxed\n", stderr: "" }; });
const sandboxed = await runHandoff(dir, "h1", { log: () => {} });
ok("hosted: run-handoff sends each check to the sandbox", sandboxed.evidence.passed && checks.join() === "true" && sandboxed.evidence.results[0].output === "sandboxed");
ok("hosted: without a git working copy the evidence names the package version", String(sandboxed.evidence.subject.version) === `naive-framework@${JSON.parse(readFileSync(join(repo, "package.json"), "utf8")).version}`, String(sandboxed.evidence.subject.version));

const gitCalls: string[][] = [];
registerHook("git", (args) => { gitCalls.push(args); return { status: 0, stdout: args[0] === "rev-parse" ? "abc1234\n" : "", stderr: "" }; });
const withGit = await runHandoff(dir, "h1", { log: () => {} });
ok("hosted: a registered git working copy answers git calls", withGit.evidence.subject.version === "abc1234" && gitCalls.some((a) => a[0] === "rev-parse"), String(withGit.evidence.subject.version));

let unknownHook = "";
try { registerHook("shell" as "git", () => ({ status: 0, stdout: "", stderr: "" })); } catch (e) { unknownHook = e instanceof Error ? e.message : String(e); }
ok("an unknown hook name is refused", unknownHook.startsWith("no host hook shell"), unknownHook);

clearHooks();
delete process.env.NAIVE_RUNTIME;
if (failed) { console.error(`${failed} hosted runtime check(s) failed`); process.exit(1); }
console.log("hosted runtime: every refusal names its feature and why; the laptop path is unchanged");
