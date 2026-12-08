// OpenShell policy proposals as Naive decisions (docs/design/AGENT_STACK_2026-12-01.md
// section 6.5, build step 4). Pure: no files, no clock, no network. The bridge in
// openshell-bridge.ts reads the pending rules, files the decisions and applies a person's answer.
//
//   proposalClass(target, connections)   the decision class for one blocked request
//   parsePending(stdout)                  the rules `openshell rule get --status pending` printed
//   decisionIdFor(worker, hash)           sandbox-<worker>-<hash>
//   proposalNote(evidence, rule)          the decision note: the prover verdict, then the rule
//   applyChoice(decision)                 approve, reject, wait or skip
//   automaticApprovalOn(stdout)           whether this OpenShell approves rules by itself
//
// The class is spend-money for a payment host or a payment action, public-commitment for a send,
// post or publish, and legal-or-terms for a signature or a terms acceptance. Anything else is
// security-loosening, the class governance/decision-rights.json uses for widening permissions.
// Where a connection's endpoints name the host, the class is that connection's action instead.
// The connection record stores endpoints (EE-304). This function reads them.
//
// A pending rule is a REST rule (an action and a path) or an MCP rule (protocol mcp, an MCP method and, for
// tools/call, a tool name). An MCP rule's tool is read as words too, so a tool named send_email is a
// public-commitment, and its candidate policy for the prover is an mcp endpoint allowing that method and tool.
//
// An approved rule widens network reach only. Nothing here changes worker.writes.

import { createHash } from "node:crypto";

/** Widening permissions. governance/decision-rights.json, class security-loosening. */
export const REACH_CLASS = "security-loosening";

export type ProposalDecisionClass = "spend-money" | "public-commitment" | "legal-or-terms" | typeof REACH_CLASS;

export type ProposalTarget = {
  readonly host: string;
  readonly action: string;
  readonly path?: string;
  /** The MCP tool a tools/call rule names. */
  readonly tool?: string;
};

export type ConnectionAction = {
  readonly kind: string;
  readonly approval?: string | null;
};

/** A connection as this function reads it. endpoints come from the connection record. */
export type ConnectionForClass = {
  readonly endpoints?: readonly { readonly host: string }[];
  readonly actions: readonly ConnectionAction[];
};

export type PendingRule = {
  readonly hash: string;
  readonly host: string;
  /** rest for an HTTP rule, mcp for an MCP rule (OpenShell's `protocol: mcp`). */
  readonly protocol: "rest" | "mcp";
  /** The HTTP method of a rest rule, or the MCP method of an mcp rule, such as tools/call. */
  readonly action: string;
  readonly path: string;
  /** The tool an mcp tools/call rule names, else empty. */
  readonly tool: string;
  readonly rule: string;
  readonly yaml: string | null;
};

export type ApplyChoice =
  | { readonly act: "wait" }
  | { readonly act: "skip" }
  | { readonly act: "approve" }
  | { readonly act: "reject"; readonly reason: string };

const CLASSES: readonly { readonly decision: ProposalDecisionClass; readonly words: readonly string[] }[] = [
  { decision: "spend-money", words: ["payment", "pay", "charge", "checkout", "billing"] },
  { decision: "public-commitment", words: ["send", "post", "publish"] },
  { decision: "legal-or-terms", words: ["signature", "sign", "terms"] },
];

function tokens(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 0);
}

function wordMatches(token: string, word: string): boolean {
  if (token === word) return true;
  return word.length >= 7 && token.startsWith(word);
}

/** The class the words name, or null when they name none. */
export function classFromText(text: string): ProposalDecisionClass | null {
  const parts = tokens(text);
  for (const row of CLASSES) {
    if (row.words.some((word) => parts.some((token) => wordMatches(token, word)))) return row.decision;
  }
  return null;
}

function hostKey(host: string): string {
  return host.toLowerCase().replace(/\.$/, "").split(":")[0] ?? "";
}

function classFromConnection(target: ProposalTarget, connections: readonly ConnectionForClass[]): string | null {
  const host = hostKey(target.host);
  if (!host) return null;
  const wanted = new Set(tokens(`${target.action} ${target.tool ?? ""}`));
  for (const connection of connections) {
    const named = (connection.endpoints ?? []).some((endpoint) => hostKey(endpoint.host) === host);
    if (!named) continue;
    const actions = connection.actions;
    if (actions.length === 0) return REACH_CLASS;
    const matched = actions.find((action) => tokens(action.kind).some((token) => wanted.has(token)));
    const chosen = matched ?? actions.find((action) => typeof action.approval === "string" && action.approval.trim() !== "") ?? actions[0];
    if (!chosen) return REACH_CLASS;
    const approval = typeof chosen.approval === "string" ? chosen.approval.trim() : "";
    if (approval) return approval;
    return classFromText(chosen.kind) ?? REACH_CLASS;
  }
  return null;
}

/**
 * The decision class for one blocked request. A connection whose endpoints name the host wins,
 * and its action's approval is the class. Otherwise the host, the action and the path are read
 * as words. A request those words do not name is reach.
 */
export function proposalClass(target: ProposalTarget, connections: readonly ConnectionForClass[] = []): string {
  return classFromConnection(target, connections) ?? classFromText(`${target.host} ${target.action} ${target.path ?? ""} ${target.tool ?? ""}`) ?? REACH_CLASS;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function hashOf(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0, 16);
}

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/** sandbox-<worker>-<hash>. The hash is lower-case hex, so the id matches a decision id. */
export function decisionIdFor(worker: string, hash: string): string {
  return `sandbox-${worker}-${slug(hash)}`;
}

function oneRule(value: unknown, index: number): PendingRule | string {
  if (!isRecord(value)) return `pending rule ${index} is not an object`;
  const host = text(value.host);
  if (!host) return `pending rule ${index} names no host`;
  const protocol = text(value.protocol).toLowerCase() === "mcp" ? "mcp" : "rest";
  const action = text(value.action) || text(value.method) || (protocol === "mcp" ? "tools/call" : "get");
  const path = text(value.path);
  const params = isRecord(value.params) ? value.params : {};
  const tool = protocol === "mcp" ? text(value.tool) || text(params.name) : "";
  const rule = text(value.rule) || (protocol === "mcp" ? `mcp ${action}${tool ? ` ${tool}` : ""} ${host}${path}` : `${action} ${host}${path}`);
  const yaml = text(value.yaml) || null;
  const given = text(value.hash) || text(value.id);
  // A rest rule hashes as it always did, so a rule filed before MCP rules keeps its decision id.
  const hash = given ? slug(given).slice(0, 64) : hashOf(protocol === "mcp" ? { host, protocol, action, path, tool, rule } : { host, action, path, rule });
  if (!hash) return `pending rule ${index} has no hash`;
  return { hash, host, protocol, action, path, tool, rule, yaml };
}

/** The pending rules a `openshell rule get --status pending` printed, or why it could not be read. */
export function parsePending(stdout: string): { ok: true; rules: PendingRule[] } | { ok: false; error: string } {
  const trimmed = stdout.trim();
  if (!trimmed) return { ok: true, rules: [] };
  let parsed: unknown;
  try { parsed = JSON.parse(trimmed); } catch { return { ok: false, error: "pending rules are not JSON" }; }
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  const rules: PendingRule[] = [];
  for (let i = 0; i < rows.length; i++) {
    const rule = oneRule(rows[i], i);
    if (typeof rule === "string") return { ok: false, error: rule };
    rules.push(rule);
  }
  return { ok: true, rules };
}

const RULE_MARK = "Rule: ";

/** The note a filed decision carries: the prover verdict on the first line, then the rule. */
export function proposalNote(evidence: string, rule: PendingRule): string {
  const body = { hash: rule.hash, host: rule.host, ...(rule.protocol === "mcp" ? { protocol: rule.protocol, tool: rule.tool } : {}), action: rule.action, path: rule.path, rule: rule.rule };
  return `Evidence: ${evidence}\n${RULE_MARK}${JSON.stringify(body)}`;
}

/** The prover verdict a decision note carries, or empty when the note has none. */
export function evidenceOfNote(note: string): string {
  const line = note.split("\n").find((row) => row.startsWith("Evidence: "));
  return line ? line.slice("Evidence: ".length) : "";
}

/** The rule a decision note carries, or null when the note has none. */
export function ruleFromNote(note: string): PendingRule | null {
  const line = note.split("\n").find((row) => row.startsWith(RULE_MARK));
  if (!line) return null;
  let parsed: unknown;
  try { parsed = JSON.parse(line.slice(RULE_MARK.length)); } catch { return null; }
  const rule = oneRule(parsed, 0);
  return typeof rule === "string" ? null : rule;
}

/** What the bridge does with a decision. A recorded one is skipped. An open one waits. */
export function applyChoice(input: {
  readonly status: string;
  readonly answer?: string | null;
  readonly approvedBy?: string | null;
  readonly recorded: boolean;
  readonly reasons?: readonly { readonly claim: string; readonly kind: string }[];
}): ApplyChoice {
  if (input.recorded) return { act: "skip" };
  if (input.status !== "decided" || !input.approvedBy) return { act: "wait" };
  if (input.answer === "allow") return { act: "approve" };
  if (input.answer === "deny") {
    const reason = input.reasons?.find((row) => row.kind === "against")?.claim.trim() || "denied";
    return { act: "reject", reason };
  }
  return { act: "skip" };
}

/** The verdict the decision's evidence carries. No verdict is "not checked". */
export function proverEvidence(verdict: string | null | undefined): string {
  const text = verdict?.replace(/\s+/g, " ").trim();
  return text ? text : "not checked";
}

/**
 * Whether this stdout says OpenShell will approve a rule with no person.
 * Anything else, including an empty answer and a command that failed, is off.
 */
export function automaticApprovalOn(stdout: string): boolean {
  const text = stdout.trim().toLowerCase();
  if (text === "true" || text === "on" || text === "yes") return true;
  try {
    const parsed: unknown = JSON.parse(stdout);
    if (parsed === true) return true;
    if (!isRecord(parsed)) return false;
    const value = parsed.automatic_approval ?? parsed.auto_approve;
    return value === true || value === "true" || value === "on";
  } catch {
    return false;
  }
}

/** A candidate policy for the prover when the rule did not bring its own YAML. */
export function candidateYaml(rule: PendingRule): string {
  if (rule.yaml) return rule.yaml.endsWith("\n") ? rule.yaml : `${rule.yaml}\n`;
  if (rule.protocol === "mcp") return [
    "version: 1",
    "network_policies:",
    "  proposed:",
    "    endpoints:",
    `      - host: ${JSON.stringify(rule.host)}`,
    ...(rule.path ? [`        path: ${JSON.stringify(rule.path)}`] : []),
    "        protocol: mcp",
    "        enforcement: enforce",
    "        rules:",
    "          - allow:",
    `              method: ${JSON.stringify(rule.action)}`,
    ...(rule.tool ? [`              tool: ${JSON.stringify(rule.tool)}`] : []),
    "",
  ].join("\n");
  return [
    "version: 1",
    "network_policies:",
    "  proposed:",
    "    endpoints:",
    `      - host: ${JSON.stringify(rule.host)}`,
    "        protocol: rest",
    "        enforcement: enforce",
    "        rules:",
    "          - allow:",
    `              method: ${JSON.stringify(rule.action || "GET")}`,
    `              path: ${JSON.stringify(rule.path || "/")}`,
    "",
  ].join("\n");
}

/** A connection record, read loosely so a file from before endpoints still parses. */
export function connectionFrom(value: unknown): ConnectionForClass | null {
  if (!isRecord(value) || !Array.isArray(value.actions)) return null;
  const endpoints: { host: string }[] = [];
  if (Array.isArray(value.endpoints)) {
    for (const endpoint of value.endpoints) {
      const host = isRecord(endpoint) ? text(endpoint.host) : text(endpoint);
      if (host) endpoints.push({ host });
    }
  }
  const actions: ConnectionAction[] = [];
  for (const action of value.actions) {
    if (!isRecord(action) || !text(action.kind)) continue;
    const approval = text(action.approval);
    actions.push({ kind: text(action.kind), ...(approval ? { approval } : { approval: null }) });
  }
  return { ...(endpoints.length ? { endpoints } : {}), actions };
}
