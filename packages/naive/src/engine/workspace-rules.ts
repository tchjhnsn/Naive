// Workspace decisions that flow down (EE-264). The workspace is the global scope level (packages/naive/src/core/scope.ts),
// and it keeps its own decision records in decisions/<id>.decision.json beside naive-workspace.json, with the schema
// a venture's decisions use (packages/naive/src/records/decision-record.schema.json). A decided workspace decision whose
// answer sets fields of naive.config.json sets them for every venture in the workspace: the chosen candidate's patch or
// body (EE-211), else its answer at each applies_to field. A venture inherits each one and may tighten it, never loosen it.
//
// Tighter is defined only where Naive has an order (ORDERS): a lint rule's level, off < warn < error, under
// premise_lint, artifact_lint, role_lint and publish_lint; and gate.fail_closed, where a list holding more routes is tighter. A
// venture's looser value is refused: the inherited value stands in the resolved config, check-config.ts fails on it and
// the router refuses a write of system/naive-config that would make it. A setting with no order (a threshold, a mode
// without a level) fills in where the venture sets nothing, and the venture's own value stands where it sets one,
// which is reported and not enforced. Not built: the fail-open and fail-closed modes of the other lints, gate rules,
// delegation and decision rights flowing down, and a venture that holds ventures passing its own decisions down.
//
// Pure but for reading the workspace's decision files, which is why it stays plain like scope.ts: the config is read
// on every write, outside any Effect.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { scopeOf } from "../core/scope.ts";
import { candidateFor, writeOf } from "./decision-candidates.ts";
import type { DecisionRecord, NaiveConfig } from "../records/types/records.d.ts";

/** The record a workspace decision sets settings in. */
export const SETTINGS_FILE = "naive.config.json";

/** One leaf of naive.config.json a decided workspace decision set: its dotted path, its value and the decision. */
export type Inherited = { path: string; value: unknown; decision: string };
/** A venture value looser than the workspace's, which the workspace's value replaces. */
export type Loosening = { path: string; inherited: unknown; venture: unknown; decision: string };
/** A venture value that differs from an inherited setting Naive has no order for, so the venture's value stands. */
export type Unordered = { path: string; inherited: unknown; venture: unknown; decision: string };
/** How Naive compares two values at a path: by rank in a list of levels, or by holding every inherited item. */
type Order = { kind: "rank"; levels: readonly string[] } | { kind: "superset" };

const LEVELS = ["off", "warn", "error"] as const;
/** Where tighter has a meaning, by dotted path. A path no entry matches has no order. */
export const ORDERS: readonly { match: RegExp; order: Order }[] = Object.freeze([
  { match: /^(premise_lint|artifact_lint|role_lint|publish_lint)\.rules\.[^.]+$/, order: { kind: "rank", levels: LEVELS } },
  { match: /^gate\.fail_closed$/, order: { kind: "superset" } },
]);

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const orderOf = (path: string): Order | null => ORDERS.find((o) => o.match.test(path))?.order ?? null;
const read = (f: string): unknown => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };

/** The leaves under a value set at a path: an object is walked, anything else is one leaf. */
const leaves = (path: string, value: unknown): { path: string; value: unknown }[] =>
  isObj(value) && Object.keys(value).length ? Object.entries(value).flatMap(([k, v]) => leaves(path ? `${path}.${k}` : k, v)) : [{ path, value }];
const getAt = (o: unknown, path: string): unknown => path.split(".").reduce<unknown>((x, k) => (isObj(x) ? x[k] : undefined), o);
function setAt(o: Record<string, unknown>, path: string, value: unknown): void {
  const keys = path.split(".");
  let at = o;
  for (const k of keys.slice(0, -1)) { if (!isObj(at[k])) at[k] = {}; at = at[k] as Record<string, unknown>; }
  at[keys[keys.length - 1]] = structuredClone(value);
}

/** The nearest workspace folder at or above dir (scopeOf global), or null. A venture at the root of its workspace is its own. */
export function workspaceOf(dir: string): string | null {
  for (let d = resolve(dir); ; d = dirname(d)) {
    if (scopeOf(d) === "global") return d;
    if (dirname(d) === d) return null;
  }
}

/** The naive.config.json leaves one decided decision sets, or none. Pure. */
export function settingsOf(d: DecisionRecord): Inherited[] {
  if (d.status !== "decided" || d.answer == null) return [];
  const c = candidateFor(d, d.answer);
  const w = c ? writeOf(c, d.decides?.path) : null;
  if (w && !w.ok) return []; // a candidate that cannot be merged sets nothing
  const atApplies = (value: unknown) => (d.applies_to ?? []).filter((a) => a.file === SETTINGS_FILE).map((a) => ({ path: a.field, value }));
  const set = !w ? atApplies(d.answer)
    : w.write.kind === "body" ? (w.write.file === SETTINGS_FILE ? leaves("", w.write.body) : [])
    : w.write.kind === "patch" ? w.write.targets.filter((t) => t.file === SETTINGS_FILE).flatMap((t) => leaves(t.field, t.value))
    : atApplies(w.write.label);
  return set.map((s) => ({ ...s, decision: d.id }));
}

/** The workspace's decided decisions, oldest decision first, from decisions/*.decision.json beside its file. */
export function workspaceDecisions(workspace: string): DecisionRecord[] {
  const d = join(workspace, "decisions");
  if (!existsSync(d)) return [];
  return readdirSync(d).filter((f) => f.endsWith(".decision.json")).sort()
    .map((f) => read(join(d, f))).filter((x): x is DecisionRecord => isObj(x) && typeof x.id === "string")
    .sort((a, b) => String(a.decided_at ?? "").localeCompare(String(b.decided_at ?? "")));
}

/** Every setting the workspace sets, one per path: a later decision on the same path replaces an earlier one. */
export function inheritedSettings(workspace: string | null): Inherited[] {
  if (!workspace) return [];
  const byPath = new Map<string, Inherited>();
  for (const s of workspaceDecisions(workspace).flatMap(settingsOf)) byPath.set(s.path, s);
  return [...byPath.values()];
}

/** Whether a venture value is looser than the inherited one under an order. A value it cannot rank is looser. */
function looser(order: Order, inherited: unknown, venture: unknown): boolean {
  if (order.kind === "superset") return Array.isArray(inherited) && (!Array.isArray(venture) || inherited.some((i) => !venture.includes(i)));
  const at = (v: unknown) => typeof v === "string" ? order.levels.indexOf(v) : -1;
  return at(venture) < at(inherited);
}

/**
 * The workspace's settings over a venture's config as written. Pure. Where the venture sets nothing the inherited value
 * fills in; where an order applies and the venture's value is looser it is refused and the inherited value stands (a
 * superset list keeps the venture's extra routes); where no order applies the venture's own value stands.
 */
export function applyInherited(raw: NaiveConfig, inherited: readonly Inherited[]): { config: NaiveConfig; loosened: Loosening[]; unordered: Unordered[] } {
  const config = structuredClone(raw) as Record<string, unknown>;
  const loosened: Loosening[] = [], unordered: Unordered[] = [];
  for (const s of inherited) {
    const own = getAt(raw, s.path), order = orderOf(s.path);
    if (own === undefined) { setAt(config, s.path, s.value); continue; }
    if (!order) { if (JSON.stringify(own) !== JSON.stringify(s.value)) unordered.push({ path: s.path, inherited: s.value, venture: own, decision: s.decision }); continue; }
    if (!looser(order, s.value, own)) continue;
    loosened.push({ path: s.path, inherited: s.value, venture: own, decision: s.decision });
    setAt(config, s.path, order.kind === "superset" && Array.isArray(own) && Array.isArray(s.value) ? [...new Set([...s.value, ...own])] : s.value);
  }
  return { config: config as NaiveConfig, loosened, unordered };
}

/** A venture's config with its workspace's decided settings applied, and what it tried to loosen. */
export const withWorkspace = (dir: string, raw: NaiveConfig) => applyInherited(raw, inheritedSettings(workspaceOf(dir)));

/** One loosening, in a sentence for an error. */
export const looseningMessage = (l: Loosening): string =>
  `${l.path} is ${JSON.stringify(l.venture)} here, looser than ${JSON.stringify(l.inherited)}, which workspace decision ${l.decision} set: a venture may tighten an inherited rule but never loosen it (EE-264)`;

/** Why a write of a venture's naive.config.json is refused, or null: it loosens a rule its workspace set. */
export function looseningRefusal(dir: string, input: NaiveConfig): string | null {
  const { loosened } = withWorkspace(dir, input);
  return loosened.length ? loosened.map(looseningMessage).join("; ") : null;
}
