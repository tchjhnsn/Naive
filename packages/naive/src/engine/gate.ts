// The gate (EE-073, P-5, X-1 to X-6): what happens to a write before it lands. One gate per venture
// (X-5). Its rules come from three places: the venture's naive.config.json (fail_closed routes and
// rules), each package's gate_rules in its package definition (imported, unless the config leaves a
// package out), and two the framework always applies: pinned package versions (U-4) and the acting
// role's write access (P-27). A rule names the routes it covers in the router's own path patterns
// (X-6) and says what happens: hold the write as a draft, send it as a draft to the function owner
// (X-2), or refuse it.
//
// The gate is fast and never calls a model (X-4). Confidence routing reads a score the write already
// carries; a write without a score is never held for confidence. Access is checked here and again
// at the record by the router, on every read and write (F-5). The gate decides; storing a held
// write, and keeping differing drafts side by side, is packages/naive/src/engine/gate-drafts.ts.

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { may } from "../platform/access.ts";
import { configFor, functionOf, packageDefs, packagesOf, pinsBlocking, threshold } from "./naive-config.ts";
import type { NaiveConfig, NaiveConfigRule } from "../records/types/records.d.ts";

/** A rule the gate applies, with where it came from. */
export type GateRule = NaiveConfigRule & { source: string; package?: string; fail_closed?: boolean };
type Then = "pass" | NaiveConfigRule["then"];
/** A refusal by the data model's writer rule. */
export type WriterRefusal = { then: "refuse"; rule: string; source: string; matched: string[]; why: string; fix?: { command: string; built: boolean; then: string } };
/** The gate's confidence call on one write. */
export type ConfidenceCall = { call: "yes" | "no"; score: number; limit: number; rule: string };

const repo = new URL("../../../..", import.meta.url).pathname;

/** Package gates, imported from packages/naive/library/packages/<name>/package.json: the completion gates, as written. No model, no network. */
export function packageGates() {
  const dir = join(repo, "packages/naive/library", "packages");
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name, "package.json");
    if (!existsSync(p)) return [];
    const pkg: { name: string; gates?: unknown[] } = JSON.parse(readFileSync(p, "utf8"));
    return (pkg.gates ?? []).map((rule) => ({ package: pkg.name, rule }));
  });
}

/**
 * Whether an agent write is held as a draft by fail_closed alone. fail_closed names path prefixes
 * (foundation, or foundation/problem). A person is not held. Kept for callers of the first gate.
 */
export function hold(config: { fail_closed?: string[] } | null | undefined, route: string, actor: string) {
  if (actor === "person") return null;
  const closed = config?.fail_closed ?? [];
  const hit = closed.find((g) => route === g || route.startsWith(`${g}/`));
  return hit ? { hold: "draft" as const, rule: hit } : null;
}

/** The gate section of the venture's naive.config.json, with its defaults. */
export function configOf(dir: string | undefined) {
  return configFor(dir).gate;
}

/**
 * A route pattern as a regular expression, in the router's own path syntax (X-6): a plain route
 * matches itself; an [id] (any [name]) segment or * is one segment; ** is any depth, and a trailing
 * /** covers the route above it too (validation/** covers validation).
 */
export function patternRe(pattern: string): RegExp {
  const segs = pattern.split("/").filter(Boolean);
  let re = "", sep = false;
  segs.forEach((s, i) => {
    if (s === "**") {
      if (i === segs.length - 1) re += sep ? "(?:/.*)?" : ".*";
      else { re += sep ? "(?:/[^/]+)*/" : "(?:[^/]+/)*"; sep = false; }
      return;
    }
    re += (sep ? "/" : "") + (/^\[[a-z.]+\]$/.test(s) || s === "*" ? "[^/]+" : s.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]*"));
    sep = true;
  });
  return new RegExp(`^${re}$`);
}

/** Whether a rule's pattern covers a write: the concrete route (product/kettle) or its table route (product/[id]). */
export function matches(pattern: string, route: string, tableRoute?: string): boolean {
  const re = patternRe(pattern);
  return re.test(route) || (!!tableRoute && (pattern === tableRoute || re.test(tableRoute)));
}

/** Gate rules imported from the package definitions (X-5): each package's gate_rules, tagged with the package. */
export function packageRules(config: NaiveConfig | null | undefined): GateRule[] {
  const sel = config?.gate?.packages ?? true;
  if (sel === false) return [];
  return packageDefs().filter((p) => sel === true || sel[p.name] !== false)
    .flatMap((p) => (p.gate_rules ?? []).map((r) => ({ ...r, source: `package ${p.name}`, package: p.name })));
}

/** Every rule the venture's gate applies, in order: fail_closed, the config's rules, then the packages'. */
export function rulesFor(config: NaiveConfig | null | undefined): GateRule[] {
  const g: NonNullable<NaiveConfig["gate"]> = config?.gate ?? {};
  return [
    ...(g.fail_closed ?? []).map((p): GateRule => ({ id: p, routes: [p, `${p}/**`], then: "draft", actors: ["agent"], source: "naive.config.json", fail_closed: true })),
    ...(g.rules ?? []).map((r) => ({ ...r, source: "naive.config.json" })),
    ...packageRules(config),
  ];
}

/**
 * The gate's confidence call on one write, for the detection ledger (docs/design/SIGNAL_DETECTION_2026-11-07.md): the
 * question is "does this write need a person?". It is asked only when the write carries a score and a rule with
 * confidence_below covers the write. yes: the score is below that rule's line, so the write is held. no: it is not.
 * Returns { call, score, limit, rule } or null when no confidence rule asked. It decides nothing evaluate does not.
 */
export function confidenceCall({ config, route, table, actor = "agent", role, confidence, exists }: {
  config: NaiveConfig | null | undefined; route: string; table?: string; actor?: string; role?: string; confidence?: number; exists?: boolean;
}): ConfidenceCall | null {
  if (typeof confidence !== "number" || Number.isNaN(confidence)) return null;
  let asked: ConfidenceCall | null = null;
  for (const r of rulesFor(config)) {
    const w = r.when ?? {};
    if (w.confidence_below === undefined || !(r.actors ?? ["agent"]).some((a) => a === actor)) continue;
    if (r.roles?.length && !(role !== undefined && r.roles.includes(role))) continue;
    if (!r.routes.some((p) => matches(p, route, table))) continue;
    if (w.exists !== undefined && w.exists !== !!exists) continue;
    const limit = typeof w.confidence_below === "number" ? w.confidence_below : threshold(config, w.confidence_below, threshold(config, "confidence", 0.7));
    if (confidence < limit) return { call: "yes", score: confidence, limit, rule: r.id };
    asked ??= { call: "no", score: confidence, limit, rule: r.id };
  }
  return asked;
}

const SEVERITY: Record<Then, number> = { pass: 0, draft: 1, owner: 2, refuse: 3 };

/** The command a person runs to correct what a signal says, named in the refusal (packages/naive/src/router/orchestration/signals.ts emit). */
export const EMIT_HINT = "naive signals emit <type> --subject <id> --supersedes <signal address>";

/**
 * One writer per file (signal library design, "Records people own and records the projector owns"), a rule the
 * framework always applies, before any naive.config.json or package rule. A record type with writer projection in the
 * data model is written only by the signal projector; every other actor, a person included, is refused and told to
 * emit a superseding signal. The projector writes nothing else, except that it may create a record a person owns
 * when it is missing (competitors/<id>.json from a signal's organization part) and never writes it again. Reads are
 * not gated.
 *
 * A record type with writer person (a function's research program, programs/<function>.md; autoresearch design,
 * everything-ecosystem docs/design/AUTORESEARCH_RECORDS_2026-11-06.md) is written only by a person: an agent, whatever its
 * role (a <function>-researcher included), is refused, and so is a person's call made while the process says an agent
 * is acting (acting, from actingAgent in packages/naive/src/core/provenance.ts) and the projector.
 *
 * A record type with writer function (the spend register; docs/design/LEAD_AGENTS_2026-11-08.md) is written only by
 * its function's agent, the team-plan role <fn>-agent (EE-123; fn is the record type's function in the data model),
 * or by a person. An agent acting in any other role, or in none, is refused before the team plan is read, so a role
 * the team plan does not list cannot reach it either; so is the projector. A person's call made while the process
 * says an agent is acting counts as the agent's. Returns a refusal or null.
 */
export function writerRule({ route, writer, projector = false, exists = false, actor = "agent", acting = false, role, fn }: {
  route: string; writer?: string; projector?: boolean; exists?: boolean; actor?: string; acting?: boolean; role?: string; fn?: string | null;
}): WriterRefusal | null {
  if (writer === "function") {
    const own = `${fn}-agent`;
    const person = actor === "person" && !acting;
    if (projector || !fn || (!person && role !== own)) return { then: "refuse", rule: "function-only", source: "data model", matched: ["function-only"],
      why: `${route} is written only by the ${fn ?? "(no function)"} function's agent, the role ${own}, or a person (writer function in the data model): ${projector ? "the signal projector" : role ? `the role ${role}` : "an agent acting in no role"} may read it but never write it; hand the change to ${own} through a handoff, or a person writes it` };
    return null;
  }
  if (writer === "person" && (projector || actor !== "person" || acting)) return { then: "refuse", rule: "person-only", source: "data model", matched: ["person-only"],
    why: `${route} is written only by a person (writer person in the data model): an agent, a researcher included, may read it but never write it; a person writes it with mentura ${route} write --as person${acting ? ", with no MENTURA_ACTOR, MENTURA_MODEL or other MENTURA_ACTOR_ID in the environment saying an agent is acting" : ""}`,
    fix: { command: `mentura ${route} write --as person --input <file.json>`, built: true, then: "a person writes the whole text as { \"text\": \"...\" }" } };
  if (writer === "projection" && !projector) return { then: "refuse", rule: "projector-only", source: "data model", matched: ["projector-only"],
    why: `${route} is written only by the signal projector (writer projection in the data model): to correct what a signal says, emit a superseding signal with ${EMIT_HINT}, and change anything else in the record a person owns beside it`,
    fix: { command: EMIT_HINT, built: true, then: "naive signals pull renders the record again" } };
  if (projector && writer !== "projection" && exists) return { then: "refuse", rule: "projector-only", source: "data model", matched: ["projector-only"],
    why: `${route} is a record a person owns: the signal projector creates one only when it is missing and never writes it again` };
  return null;
}

/**
 * The gate's verdict on one write. Input: config (resolved, from configFor), dir (for access),
 * route (concrete), table (its route-table pattern), record (type), actor (person or agent), role
 * (team-plan id), confidence (a score the write carries, or undefined), exists (the record exists
 * now), decisionOwner (the owner of the record's decision class, if any), writer (the record type's writer in the
 * data model), writerFunction (the record type's function, for writer function) and projector (the call is the signal
 * projector's; see writerRule).
 * Returns { then: pass | draft | owner | refuse, rule, source, owner, variants, why, matched }.
 */
export function evaluate({ config, dir, route, table, requested, record, actor = "agent", role, confidence, exists, decisionOwner, writer, writerFunction, projector = false }: {
  config: NaiveConfig | null | undefined; dir?: string; route: string; table?: string; requested?: string; record?: string; actor?: string; role?: string;
  confidence?: number; exists?: boolean; decisionOwner?: string; writer?: string; writerFunction?: string | null; projector?: boolean;
}) {
  const owned = writerRule({ route, writer, projector, exists, actor, role, fn: writerFunction });
  if (owned) return owned;
  const pins = pinsBlocking(config, record);
  if (pins.length) return { then: "refuse", rule: "pinned-version", source: "naive.config.json packages", matched: ["pinned-version"],
    why: pins.map((p) => `${p.package} is pinned to ${p.pinned} but ${p.installed ?? "nothing"} is installed`).join("; ") + ": change the pin or the install first" };
  if (dir && role && ![route, table, requested].some((x) => x && may(dir, role, "write", x)))
    return { then: "refuse", rule: "access", source: "team plan", matched: ["access"], why: `${role} may not write ${route} (team plan routes)` };
  const hits: GateRule[] = [];
  for (const r of rulesFor(config)) {
    if (!(r.actors ?? ["agent"]).some((a) => a === actor)) continue;
    if (r.roles?.length && !(role !== undefined && r.roles.includes(role))) continue;
    if (!r.routes.some((p) => matches(p, route, table))) continue;
    const w = r.when ?? {};
    if (w.exists !== undefined && w.exists !== !!exists) continue;
    if (w.confidence_below !== undefined) {
      const limit = typeof w.confidence_below === "number" ? w.confidence_below : threshold(config, w.confidence_below, threshold(config, "confidence", 0.7));
      if (typeof confidence !== "number" || confidence >= limit) continue;
    }
    hits.push(r);
  }
  if (!hits.length) return { then: "pass" as const, rule: null, source: null, matched: [] };
  const top = hits.reduce((a, b) => (SEVERITY[b.then] > SEVERITY[a.then] ? b : a));
  const fn = functionOf(record);
  // The owner: the rule's, else naive.config.json owners by function or by package, else the record's decision-class owner, else the founder.
  const keys = [fn, top.package, ...packagesOf(record).map((p) => p.name)].filter((k): k is string => !!k);
  const owner = top.then === "owner" ? top.owner ?? keys.map((k) => config?.owners?.[k]).find(Boolean) ?? decisionOwner ?? "founder" : undefined;
  const variants = !!(top.variants ?? config?.gate?.variants);
  const where = top.fail_closed ? `${top.id} fails closed in naive.config.json` : `rule ${top.id} (${top.source})`;
  const why = top.then === "refuse" ? `${where} refuses this write${top.note ? `: ${top.note}` : ""}`
    : top.then === "owner" ? `${where} sends this write to its function owner, ${owner}: written as a draft for them to accept`
    : `${where}: written as a draft for a person to accept`;
  return { then: top.then, rule: top.id, source: top.source, ...(owner ? { owner, function: fn } : {}), variants, why, matched: hits.map((h) => h.id) };
}
