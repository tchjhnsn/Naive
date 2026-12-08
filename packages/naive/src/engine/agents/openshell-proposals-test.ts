// OpenShell policy proposals become Naive decisions (docs/design/AGENT_STACK_2026-12-01.md section 6.5).
// A stand-in CLI, as the bridge test uses. One pending rule files one decision, a rerun files none,
// each class is named, allow approves and records the rule, deny rejects with the person's reason,
// an agent cannot decide, automatic approval is refused, and writes stay as they were.
//
//   node packages/naive/src/engine/agents/openshell-proposals-test.ts

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runPromise, runSync } from "../../core/effect/run.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { approve, founderName } from "../decisions.ts";
import { policyFor } from "../runtime-policy.ts";
import { deploy, move } from "./workers.ts";
import { RULES_LOG, syncProposals, syncSandboxes } from "./openshell-bridge.ts";
import type { CommandRunner } from "./openshell-bridge.ts";
import { REACH_CLASS, applyChoice, automaticApprovalOn, candidateYaml, decisionIdFor, evidenceOfNote, parsePending, proposalClass, proposalNote, proverEvidence, ruleFromNote } from "./openshell-proposals.ts";
import { roleReach } from "./reach.ts";

const repo = new URL("../../../../..", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 800)}`}`);
  if (!ok) failed++;
};

const payment = { host: "payments.example.com", action: "GET" };
const send = { host: "mail.example.com", action: "send" };
expect("a payment host is spend-money", proposalClass(payment) === "spend-money");
expect("a payment action is spend-money", proposalClass({ host: "api.example.com", action: "payment" }) === "spend-money");
expect("send, post and publish are public-commitment",
  proposalClass(send) === "public-commitment"
  && proposalClass({ host: "api.example.com", action: "post" }) === "public-commitment"
  && proposalClass({ host: "api.example.com", action: "publish" }) === "public-commitment");
expect("a signature or terms acceptance is legal-or-terms",
  proposalClass({ host: "sign.example.com", action: "signature" }) === "legal-or-terms"
  && proposalClass({ host: "legal.example.com", action: "accept-terms" }) === "legal-or-terms");
expect("anything else is security-loosening, the reach class", proposalClass({ host: "api.example.com", action: "get" }) === REACH_CLASS && REACH_CLASS === "security-loosening");
expect("a connection endpoint names the class, ahead of the host's words",
  proposalClass(payment, [{ endpoints: [{ host: "payments.example.com" }], actions: [{ kind: "send", approval: "public-commitment" }] }]) === "public-commitment");
expect("a connection action with no approval is classed from its kind",
  proposalClass({ host: "vendor.example.com", action: "get" }, [{ endpoints: [{ host: "vendor.example.com" }], actions: [{ kind: "signature", approval: null }] }]) === "legal-or-terms");

const parsed = parsePending(JSON.stringify([{ host: "payments.example.com", action: "payment", rule: "allow payments" }]));
const emptyPending = parsePending("");
expect("one JSON rule parses, and an empty answer is no rules", parsed.ok && parsed.rules.length === 1 && emptyPending.ok && emptyPending.rules.length === 0);
expect("a rule that is not JSON is refused", !parsePending("not json").ok);
const rule = parsed.ok ? parsed.rules[0] : undefined;
expect("the decision id is sandbox, the worker and the rule hash", !!rule && decisionIdFor("strategy-agent-worker-1", rule.hash) === `sandbox-strategy-agent-worker-1-${rule.hash}`);
const noted = rule ? proposalNote("not checked", rule) : "";
expect("the note keeps the evidence and the rule", evidenceOfNote(noted) === "not checked" && ruleFromNote(noted)?.host === "payments.example.com");
// An MCP rule: protocol mcp, a method and the tool it names. Its tool is read as words, it keeps its fields through
// the note, a rest rule hashes as before, and its candidate policy is an mcp endpoint for that method and tool.
const mcpParsed = parsePending(JSON.stringify([{ host: "mcp.mailer.test", protocol: "mcp", method: "tools/call", params: { name: "send_email" } }]));
const mcpRule = mcpParsed.ok ? mcpParsed.rules[0] : undefined;
const restAgain = parsePending(JSON.stringify([{ host: "payments.example.com", action: "payment", rule: "allow payments" }]));
expect("an MCP rule parses its protocol, method and tool, and a rest rule keeps its hash",
  !!mcpRule && mcpRule.protocol === "mcp" && mcpRule.action === "tools/call" && mcpRule.tool === "send_email"
  && restAgain.ok && !!rule && restAgain.rules[0].hash === rule.hash && rule.protocol === "rest" && rule.tool === "",
  mcpRule);
expect("an MCP tool is read as words for the class, and kept through the note",
  !!mcpRule && proposalClass({ host: mcpRule.host, action: mcpRule.action, path: mcpRule.path, tool: mcpRule.tool }) === "public-commitment"
  && proposalClass({ host: "mcp.mailer.test", action: "tools/call", tool: "list_templates" }) === REACH_CLASS
  && ruleFromNote(proposalNote("not checked", mcpRule))?.tool === "send_email"
  && ruleFromNote(proposalNote("not checked", mcpRule))?.protocol === "mcp");
expect("an MCP rule's candidate policy is an mcp endpoint allowing that method and tool",
  !!mcpRule && candidateYaml(mcpRule).includes("protocol: mcp") && candidateYaml(mcpRule).includes('method: "tools/call"')
  && candidateYaml(mcpRule).includes('tool: "send_email"') && !!rule && candidateYaml(rule).includes("protocol: rest"));
expect("no prover verdict is not checked", proverEvidence(null) === "not checked" && proverEvidence("  within the boundary\n") === "within the boundary");
expect("automatic approval is on only when the CLI says so", automaticApprovalOn("true") && automaticApprovalOn('{"automatic_approval":true}') && !automaticApprovalOn("") && !automaticApprovalOn("false"));
expect("an open decision waits, a recorded one is skipped, deny keeps the person's reason",
  applyChoice({ status: "open", answer: null, approvedBy: null, recorded: false }).act === "wait"
  && applyChoice({ status: "decided", answer: "allow", approvedBy: "Ana", recorded: true }).act === "skip"
  && applyChoice({ status: "decided", answer: "deny", approvedBy: "Ana", recorded: false, reasons: [{ claim: "not checked", kind: "context" }, { claim: "the host is not ours", kind: "against" }] }).act === "reject"
  && (applyChoice({ status: "decided", answer: "deny", approvedBy: "Ana", recorded: false, reasons: [{ claim: "the host is not ours", kind: "against" }] }) as { reason?: string }).reason === "the host is not ours");

const api = { host: "api.naive.test", port: 443 };
type Call = string[];
const calls: Call[] = [];
let automatic = false;
let pending: { host: string; action: string; rule: string }[] = [];
const run: CommandRunner = (args) => {
  calls.push([...args]);
  if (args[0] === "config" && args[1] === "get") return { status: 0, stdout: automatic ? "true" : "false", stderr: "" };
  if (args[0] === "sandbox" && args[1] === "create") return { status: 0, stdout: "sbx-1\n", stderr: "" };
  if (args[0] === "rule" && args[1] === "get") return { status: 0, stdout: JSON.stringify(pending), stderr: "" };
  return { status: 0, stdout: "", stderr: "" };
};
const missingProver: CommandRunner = () => ({ status: null, stdout: "", stderr: "", error: Object.assign(new Error("not found"), { code: "ENOENT" }) });
const ruleCalls = (verb: string): Call[] => calls.filter((args) => args[0] === "rule" && args[1] === verb);
const creates = (): Call[] => calls.filter((args) => args[0] === "sandbox" && args[1] === "create");

for (const key of ["MENTURA_READS_AS_OF", "MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_MODEL", "NAIVE_RUNTIME"]) delete process.env[key];
const ws = mkdtempSync(join(tmpdir(), "openshell-proposals-"));
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
const dir = join(ws, "ventures/lab");

try {
  const made = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/init-venture.ts"), dir, "lab", "--type", "software-startup"], { encoding: "utf8", env });
  if (made.status !== 0) throw new Error(made.stderr || made.stdout);
  const person = founderName(dir);
  const venture = JSON.parse(readFileSync(ventureFile(dir, "venture.json"), "utf8")) as { id: string };
  const proposed = runSync(deploy(dir, { role: "strategy-agent", by: "strategy-agent", sponsor: person, task: "Read a pending network rule.", writes: ["purpose/competitor/*"] }));
  runSync(move(dir, proposed.id, { event: "activate", by: person }));
  const workerFile = ventureFile(dir, `operations/workers/${proposed.id}.json`);
  const writesBefore = JSON.stringify((JSON.parse(readFileSync(workerFile, "utf8")) as { writes: string[] }).writes);
  const created = await runPromise(syncSandboxes(dir, { api, run }));
  expect("the worker's sandbox is created before any proposal", created.ok && creates().length === 1 && created.applied[0]?.sandbox_id === "sbx-1", created);

  pending = [{ host: "payments.example.com", action: "payment", rule: "allow payments.example.com" }];
  const first = await runPromise(syncProposals(dir, { api, run, prover: missingProver }));
  const filed = first.filed[0];
  const decisionPath = filed ? ventureFile(dir, `decisions/${filed.decision}.decision.json`) : "";
  const decision = decisionPath ? JSON.parse(readFileSync(decisionPath, "utf8")) as { options?: string[]; class?: string; note?: string; provenance?: { drafted_by?: { kind?: string } }; decides?: { path?: string } } : null;
  expect("one proposal files one decision, drafted by the framework, with allow and deny",
    first.ok && first.filed.length === 1 && filed?.class === "spend-money" && filed.evidence === "not checked"
    && decision?.options?.join(",") === "allow,deny" && decision.class === "spend-money"
    && decision.provenance?.drafted_by?.kind === "framework" && decision.decides?.path === `operations/workers/${proposed.id}.json`
    && decision?.note?.startsWith("Evidence: not checked") === true,
    first.ok ? decision : first);
  const again = await runPromise(syncProposals(dir, { api, run, prover: missingProver }));
  expect("a rerun files nothing already filed", again.ok && again.filed.length === 0 && again.skipped.length === 1 && again.skipped[0] === filed?.decision, again);

  pending = [
    ...pending,
    { host: "mail.example.com", action: "send", rule: "allow mail.example.com" },
    { host: "sign.example.com", action: "signature", rule: "allow sign.example.com" },
    { host: "api.example.com", action: "get", rule: "allow api.example.com" },
  ];
  const rest = await runPromise(syncProposals(dir, { api, run, prover: missingProver }));
  const classes = [...first.filed, ...rest.filed].map((row) => row.class).sort();
  expect("each class is filed from the target", rest.ok && rest.filed.length === 3 && classes.join(",") === ["legal-or-terms", "public-commitment", REACH_CLASS, "spend-money"].sort().join(","), { rest, classes });

  const allow = [...first.filed, ...rest.filed].find((row) => row.class === "spend-money");
  const deny = [...first.filed, ...rest.filed].find((row) => row.class === "public-commitment");
  const legal = [...first.filed, ...rest.filed].find((row) => row.class === "legal-or-terms");
  if (!allow || !deny || !legal) throw new Error("missing a class");
  const allowed = approve(dir, allow.decision, { by: person, answer: "allow" });
  const denied = approve(dir, deny.decision, { by: person, answer: "deny", reasons: [{ claim: "the host is not ours", kind: "against" }] });
  expect("a person can decide allow and deny", allowed.ok && denied.ok, { allowed, denied });
  const beforeApply = ruleCalls("approve").length + ruleCalls("reject").length;
  const applied = await runPromise(syncProposals(dir, { api, run, prover: missingProver }));
  const allowHash = allow.decision.slice(`sandbox-${proposed.id}-`.length);
  const denyHash = deny.decision.slice(`sandbox-${proposed.id}-`.length);
  const approved = ruleCalls("approve").find((args) => args[2] === allowHash);
  const rejected = ruleCalls("reject").find((args) => args[2] === denyHash);
  const rules = readFileSync(ventureFile(dir, RULES_LOG), "utf8");
  const writesAfter = JSON.stringify((JSON.parse(readFileSync(workerFile, "utf8")) as { writes: string[] }).writes);
  expect("allow approves the rule and records it for the worker",
    applied.ok && applied.applied.some((row) => row.decision === allow.decision && row.answer === "allow")
    && approved?.[1] === "approve" && approved?.includes("--sandbox") === true && approved?.includes("sbx-1") === true
    && rules.includes(allow.decision) && rules.includes("allow payments.example.com"),
    { applied, approved, rules });
  expect("deny rejects with the person's reason",
    applied.applied.some((row) => row.decision === deny.decision && row.answer === "deny")
    && rejected?.includes("--reason") === true && rejected?.[rejected.indexOf("--reason") + 1] === "the host is not ours",
    rejected);
  expect("an approved rule leaves writes unchanged", writesBefore === writesAfter, { writesBefore, writesAfter });
  const roleWrites = roleReach("strategy-agent", dir) ?? [];
  const widened = policyFor({ worker: { id: proposed.id, status: "active", role: "strategy-agent", writes: ["customers/*"] }, roleWrites, venture: venture.id, api });
  expect("policyFor still refuses a worker wider than its role", !widened.ok && /outside/.test(widened.ok ? "" : widened.error), widened);
  const settled = ruleCalls("approve").length + ruleCalls("reject").length;
  const replay = await runPromise(syncProposals(dir, { api, run, prover: missingProver }));
  expect("a rerun does not approve or reject again", replay.ok && replay.applied.length === 0 && replay.filed.length === 0 && ruleCalls("approve").length + ruleCalls("reject").length === settled && settled > beforeApply, replay);

  process.env.MENTURA_ACTOR = "agent";
  process.env.MENTURA_ACTOR_ID = "strategy-agent";
  const agent = approve(dir, legal.decision, { by: person, answer: "allow" });
  const agentError = agent.ok ? "" : agent.error;
  delete process.env.MENTURA_ACTOR;
  delete process.env.MENTURA_ACTOR_ID;
  const approves = ruleCalls("approve").length;
  const afterAgent = await runPromise(syncProposals(dir, { api, run, prover: missingProver }));
  expect("an agent cannot decide, and the rule is not approved", !agent.ok && /agent/.test(agentError) && afterAgent.applied.length === 0 && ruleCalls("approve").length === approves, agent.ok ? afterAgent : agent);

  pending = [...pending, { host: "logs.example.com", action: "get", rule: "allow logs.example.com" }];
  const checked = await runPromise(syncProposals(dir, { api, run, prover: () => ({ status: 0, stdout: "within the boundary\n", stderr: "" }) }));
  expect("the prover's verdict is the decision's evidence", checked.ok && checked.filed.length === 1 && checked.filed[0]?.evidence === "within the boundary", checked);

  // The boundary the proposals path proves against is the one create proves against: with mcp, naive-mcp is in it.
  pending = [...pending, { host: "mcp.mailer.test", protocol: "mcp", action: "tools/call", tool: "send_email", rule: "allow send_email" } as { host: string; action: string; rule: string }];
  let seenBoundary = "";
  const withMcp = await runPromise(syncProposals(dir, { api, mcp: { host: "mcp.naive.test", port: 8443 }, run, prover: (args) => { seenBoundary = readFileSync(String(args[3]), "utf8"); return { status: 0, stdout: "within the boundary\n", stderr: "" }; } }));
  expect("the proposals boundary names naive-mcp, and an MCP rule files a decision that names its tool",
    withMcp.ok && withMcp.filed.length === 1 && withMcp.filed[0]?.class === "public-commitment"
    && seenBoundary.includes("  naive-mcp:") && seenBoundary.includes("mentura_write")
    && readFileSync(ventureFile(dir, `decisions/${withMcp.filed[0]?.decision}.decision.json`), "utf8").includes("send_email"),
    { withMcp, seenBoundary: seenBoundary.slice(0, 200) });

  automatic = true;
  const other = runSync(deploy(dir, { role: "strategy-agent", by: "strategy-agent", sponsor: person, task: "Stay stopped while approval is automatic.", writes: ["purpose/competitor/*"] }));
  runSync(move(dir, other.id, { event: "activate", by: person }));
  const beforeCreates = creates().length;
  const refused = await runPromise(syncSandboxes(dir, { api, run }));
  expect("automatic approval refuses to start the worker", !refused.ok && refused.errors.some((error) => error.worker === other.id && /automatic approval/.test(error.error)) && creates().length === beforeCreates, refused);
}
catch (error) { expect("the test ran", false, error instanceof Error ? error.stack ?? error.message : String(error)); }
finally { rmSync(ws, { recursive: true, force: true }); }

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
