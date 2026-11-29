// Workspace decisions that flow down (EE-264): the pure merge, a workspace decision written through the router at the
// workspace scope, a venture that inherits it, the check that fails on a loosening and the router refusing one.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyInherited, inheritedSettings, settingsOf, workspaceOf, type Inherited } from "../../engine/workspace-rules.ts";
import { configFor, inheritedConfig } from "../../engine/naive-config.ts";
import { levels } from "../../checks/premise-lint.ts";
import { check } from "../../checks/check-config.ts";
import { call } from "../../router/router.ts";
import type { DecisionRecord } from "../../records/types/records.d.ts";

let pass = 0;
const t = async (n: string, f: () => void | Promise<void>) => { await f(); pass++; console.log(`pass  ${n}`); };
const floor: Inherited[] = [
  { path: "premise_lint.rules.no-owner", value: "error", decision: "lint-floor" },
  { path: "premise_lint.rules.orphan", value: "warn", decision: "lint-floor" },
  { path: "gate.fail_closed", value: ["foundation"], decision: "lint-floor" },
  { path: "thresholds.confidence", value: 0.8, decision: "lint-floor" },
];

await t("the merge fills what the venture leaves out, keeps what it tightens and refuses what it loosens", () => {
  const { config, loosened, unordered } = applyInherited({ premise_lint: { rules: { "no-owner": "off", orphan: "error" } }, gate: { fail_closed: ["finance"] }, thresholds: { confidence: 0.5 } }, floor);
  assert.equal(config.premise_lint?.rules?.["no-owner"], "error", "a looser level keeps the workspace's");
  assert.equal(config.premise_lint?.rules?.orphan, "error", "a tighter level stands");
  assert.deepEqual(config.gate?.fail_closed, ["foundation", "finance"], "a list missing an inherited route gets it back and keeps its own");
  assert.equal(config.thresholds?.confidence, 0.5, "a setting with no order keeps the venture's value");
  assert.deepEqual(loosened.map((l) => l.path), ["premise_lint.rules.no-owner", "gate.fail_closed"]);
  assert.deepEqual(unordered.map((u) => u.path), ["thresholds.confidence"]);
  const empty = applyInherited({}, floor);
  assert.equal(empty.config.premise_lint?.rules?.orphan, "warn");
  assert.equal(empty.config.thresholds?.confidence, 0.8);
  assert.equal(empty.loosened.length + empty.unordered.length, 0);
});

const decided = (over: Partial<DecisionRecord>): DecisionRecord => ({
  id: "lint-floor", question: "Which premise rules fail in every venture?", status: "decided", decided_by: "torian", decided_at: "2026-11-29T10:00:00Z",
  provenance: { drafted_by: { kind: "person", id: "torian" }, approved_by: "torian", approved_at: "2026-11-29T10:00:00Z", phase: "discovery" }, ...over,
} as DecisionRecord);

await t("a decided decision sets the config fields of its chosen candidate or its applies_to; an open one sets nothing", () => {
  const patch = decided({ answer: "strict", candidates: [
    { id: "strict", label: "Owners required", proposed_by: { kind: "person" }, patch: [{ file: "naive.config.json", field: "premise_lint.rules", value: { "no-owner": "error" } }, { file: "venture.json", field: "name", value: "x" }] },
    { id: "loose", label: "Owners optional", proposed_by: { kind: "person" }, patch: [{ file: "naive.config.json", field: "premise_lint.rules.no-owner", value: "off" }] },
  ] });
  assert.deepEqual(settingsOf(patch), [{ path: "premise_lint.rules.no-owner", value: "error", decision: "lint-floor" }]);
  const label = decided({ answer: "error", options: ["warn", "error"], applies_to: [{ file: "naive.config.json", field: "artifact_lint.rules.length" }] });
  assert.deepEqual(settingsOf(label), [{ path: "artifact_lint.rules.length", value: "error", decision: "lint-floor" }]);
  assert.deepEqual(settingsOf({ ...patch, status: "open" }), []);
});

// A workspace with one venture, bees, whose own config turns no-owner off.
const root = mkdtempSync(join(tmpdir(), "naive-ws-rules-"));
const put = (f: string, o: unknown) => { mkdirSync(join(root, f, ".."), { recursive: true }); writeFileSync(join(root, f), JSON.stringify(o, null, 2)); };
put("naive-workspace.json", { schema: "everything-ecosystem", schema_version: "0.5.0", name: "Naive workspace", ventures: ["bees"], scope: "global" });
put("bees/venture.json", { id: "bees", name: "Bees", parent: null, phase: "discovery", owner: "self", status: "active", layers: { purpose: false, knowledge: false, operations: false, evidence: false } });
put("bees/naive.config.json", { premise_lint: { rules: { "no-owner": "off" } } });
const bees = join(root, "bees");

await t("the workspace scope writes a decision through the router into decisions/ beside the workspace file, with provenance", async () => {
  assert.equal(workspaceOf(bees), root);
  const input = decided({ answer: "strict", candidates: [{ id: "strict", label: "Owners required", proposed_by: { kind: "person", id: "torian" }, patch: [{ file: "naive.config.json", field: "premise_lint.rules.no-owner", value: "error" }] }] });
  const w = await call({ scope: "global", workspace: bees, route: "decisions/lint-floor", action: "write", input, actor: "person" });
  assert.ok(w.ok, String(w.error));
  assert.ok(existsSync(join(root, "decisions/lint-floor.decision.json")));
  assert.ok(!existsSync(join(bees, "decisions/lint-floor.decision.json")), "nothing lands in the venture");
  assert.match(readFileSync(join(root, "provenance.jsonl"), "utf8"), /decisions\/lint-floor\.decision\.json/);
  const r = await call({ scope: "global", workspace: bees, route: "decisions/lint-floor", action: "read" });
  assert.equal((r.result as DecisionRecord).answer, "strict");
  const byAgent = await call({ scope: "global", workspace: root, route: "decisions/agent-floor", action: "write", input: { ...input, id: "agent-floor" } });
  assert.equal((byAgent.result as { draft?: boolean }).draft, true, "an agent's decided decision waits as a draft for a person");
  assert.ok(!existsSync(join(root, "decisions/agent-floor.decision.json")));
  const other = await call({ scope: "global", workspace: bees, route: "system/naive-config", action: "read" });
  assert.equal(other.ok, false, "the workspace scope serves only decisions");
  const none = await call({ scope: "global", workspace: mkdtempSync(join(tmpdir(), "no-ws-")), route: "decisions", action: "read" });
  assert.match(String(none.error), /no workspace/);
});

await t("the venture inherits it: the resolved config and the premise lint read error, and check-config fails on the loosening", () => {
  assert.deepEqual(inheritedSettings(root).map((s) => s.path), ["premise_lint.rules.no-owner"]);
  assert.equal(inheritedConfig(bees).premise_lint?.rules?.["no-owner"], "error");
  assert.equal(configFor(bees).premise_lint?.rules?.["no-owner"], "error");
  assert.equal(levels(inheritedConfig(bees))["no-owner"], "error");
  const c = check(bees);
  assert.equal(c.errors.length, 1, c.errors.join("\n"));
  assert.match(c.errors[0], /premise_lint\.rules\.no-owner is "off" here, looser than "error", which workspace decision lint-floor set/);
});

await t("the router refuses a config write that loosens an inherited rule, for a person too, and takes one that tightens", async () => {
  const loose = await call({ venture: "bees", workspace: root, route: "system/naive-config", action: "write", input: { premise_lint: { rules: { "no-owner": "warn" } } }, actor: "person" });
  assert.equal(loose.ok, false);
  assert.match(String(loose.error), /never loosen it \(EE-264\)/);
  const tight = await call({ venture: "bees", workspace: root, route: "system/naive-config", action: "write", input: { premise_lint: { rules: { "no-owner": "error", orphan: "error" } } }, actor: "person" });
  assert.ok(tight.ok, String(tight.error));
  assert.deepEqual(check(bees).errors, []);
});

await t("the CLI reads the workspace's decision with --scope workspace from inside a venture", () => {
  const cli = spawnSync("node", [new URL("../cli/mentura.ts", import.meta.url).pathname, "decisions/lint-floor", "read", "--scope", "workspace", "--json"], { cwd: bees, encoding: "utf8" });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /"answer": "strict"/);
});

console.log(`\n${pass} passing`);
