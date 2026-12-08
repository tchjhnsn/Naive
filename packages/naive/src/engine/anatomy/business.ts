#!/usr/bin/env node
// Business cells of the element anatomy (EE-302, A6).
//
// The element graph owns which workflows, roles, skills, tools, routes and record types an element has.
// This file does not read those files again. frameworkCells is that query. A business cell then reads the
// venture's own records: assignments, workers, runs, connections and provenance. cellOf grades the cell.
// grade, complete and enumerate are not reimplemented.
//
// A required part is switched off, through cellOf's off, when the element's function is not in venture.json
// departments, or a person's decided decision says so. That decision has status decided, decided_by a person,
// answer "off", and applies_to { file: "anatomy", field: "<part>" } for every element, or "<element>#<part>"
// for one. A profile rule that is not required still cites itself. The decision wins over departments.
//
//   businessCells(graph, "2.1", parts, profiles, facts)
//   node packages/naive/src/engine/anatomy/business.ts <venture dir> count [--json]
//   node packages/naive/src/engine/anatomy/business.ts <venture dir> gaps [--json]
//   node packages/naive/src/engine/anatomy/business.ts <venture dir> read [--element <id>] [--json]
//   naive anatomy count [--json]
//   naive anatomy gaps [--json]
//
// Goals, element owners, role overlays, decision rights, artifacts and element effects are not read (not built).
// A done run is built. The run prover is not called (not built). A line that says verified is verified.

import { Effect, Graph, Option } from "effect";
import { join } from "node:path";
import { readJson, VentureFs } from "../../core/effect/fs.ts";
import { CannotRun, ParseError } from "../../core/effect/errors.ts";
import type { NaiveError } from "../../core/effect/errors.ts";
import { runMain } from "../../core/effect/run.ts";
import type { AnatomyParts, AnatomyProfiles, AnatomyProfilesPerformer } from "../../records/types/records.d.ts";
import { buildGraph, keyOf, readWorkers, shippedInput, type ElementGraph, type ElementNode, type GraphWorker } from "../element-graph.ts";
import { routeMatches } from "../due.ts";
import { readParts, readProfiles } from "./function-cells.ts";
import { frameworkCells } from "./framework.ts";
import { complete, grade, cellOf, type Cell, type CellState, type Grade, type Level, type Member, type MemberState, type RuleDefect, type SwitchedOff } from "./cells.ts";
import { count, selected, type Selector } from "./count.ts";

const RUNS = ".naive/workflow-runs.jsonl";
const CLUSTERS = new URL("../../functions/it/capability-clusters.json", import.meta.url).pathname;

export type AssignmentFact = { readonly element: string; readonly performer: "agent" | "person" };
export type RunFact = { readonly workflow: string; readonly outcome: string; readonly verified: boolean };
export type ConnectionFact = { readonly id: string; readonly status: string; readonly functions: readonly string[] };
export type ProvenanceFact = { readonly route: string; readonly entity: string; readonly person: boolean };
/** A person's decided decision that turns one part off. element null means every element. */
export type DecisionOff = { readonly id: string; readonly part: string; readonly element: string | null };

export type BusinessFacts = {
  readonly venture: string;
  readonly departments: readonly string[];
  readonly ventureByPerson: boolean;
  readonly assignments: readonly AssignmentFact[];
  readonly assignmentsByPerson: boolean;
  readonly workers: readonly GraphWorker[];
  readonly runs: readonly RunFact[];
  readonly connections: readonly ConnectionFact[];
  readonly provenance: readonly ProvenanceFact[];
  readonly decisions: readonly DecisionOff[];
};

export type BusinessReport = {
  readonly element: { readonly id: string; readonly name: string; readonly level: Level; readonly function: string | null };
  readonly layer: "business";
  readonly performer: AnatomyProfilesPerformer;
  readonly grade: Grade;
  readonly cells: readonly Cell[];
  readonly defects: readonly RuleDefect[];
};

export type CountReport = {
  readonly venture: string;
  readonly elements: number;
  readonly count: number;
  readonly states: Record<CellState, number>;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const byElement = (a: string, b: string): number => {
  const na = /^\d/.test(a), nb = /^\d/.test(b);
  if (na !== nb) return na ? -1 : 1;
  if (!na) return a < b ? -1 : a > b ? 1 : 0;
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] ?? -1) !== (pb[i] ?? -1)) return (pa[i] ?? -1) - (pb[i] ?? -1);
  return 0;
};

const byId = (a: Member, b: Member): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];
const isLevel = (n: number): n is Level => LEVELS.some((level) => level === n);

const STATES: readonly CellState[] = ["absent", "declared", "built", "verified", "not-applicable"];

const RANK: Record<MemberState, number> = { declared: 0, built: 1, verified: 2 };
const better = (a: MemberState | null, b: MemberState): MemberState => (a === null || RANK[b] > RANK[a] ? b : a);

const roleFunction = (role: string): string | null => {
  if (role.endsWith("-agent")) return role.slice(0, -"-agent".length);
  if (role.endsWith("-lead")) return role.slice(0, -"-lead".length);
  return null;
};

const workerState = (status: string): MemberState | null => {
  if (status === "proposed") return "declared";
  if (status === "active") return "verified";
  if (status === "suspended" || status === "ended") return "built";
  return null;
};

const runState = (outcome: string, verified: boolean): MemberState | null => {
  if (outcome === "failed" || outcome === "skipped") return "declared";
  if (outcome === "done") return verified ? "verified" : "built";
  return null;
};

const connectionState = (status: string, person: boolean): MemberState | null => {
  if (status === "planned") return "declared";
  if (status === "connected") return person ? "verified" : "built";
  if (status === "disconnected") return "built";
  return null;
};

/**
 * The off cellOf should cite. A decision that names the part wins. Otherwise a function the venture
 * does not list switches every required part off. A profile rule still comes first, inside cellOf.
 */
export function offFor(element: string, functionId: string | null, part: string, facts: BusinessFacts): SwitchedOff | undefined {
  const hits = facts.decisions.filter((d) => d.part === part && (d.element === null || d.element === element)).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const decision = hits[0];
  if (decision) return { by: "decision", decision: decision.id };
  if (functionId !== null && !facts.departments.includes(functionId)) return { by: "departments" };
  return undefined;
}

const personWrote = (facts: BusinessFacts, entity: string): boolean => facts.provenance.some((line) => line.person && line.entity === entity);

const covers = (worker: GraphWorker, element: ElementNode): boolean => {
  if (worker.element === element.id) return true;
  const fn = roleFunction(worker.role);
  return worker.element === null && element.level === 1 && fn !== null && fn === element.function;
};

const functionWorker = (worker: GraphWorker, functionId: string | null): boolean => functionId !== null && roleFunction(worker.role) === functionId;

const recordsOfRoute = (graph: ElementGraph, routeId: string): string[] => {
  const index = graph.index.get(keyOf({ kind: "route", id: routeId }));
  if (index === undefined) return [];
  const out: string[] = [];
  const take = (e: Graph.EdgeIndex) => {
    const edge = Option.getOrThrow(Graph.getEdge(graph.graph, e));
    if (edge.data.kind !== "resolves") return;
    const other = edge.source === index ? edge.target : edge.source;
    const node = Option.getOrThrow(Graph.getNode(graph.graph, other));
    if (node.kind === "record") out.push(node.id);
  };
  for (const e of Graph.outgoingEdges(graph.graph, index)) take(e);
  for (const e of Graph.incomingEdges(graph.graph, index)) take(e);
  return out;
};

const routeState = (pattern: string, facts: BusinessFacts): MemberState | null => {
  let state: MemberState | null = null;
  for (const line of facts.provenance) {
    if (line.route !== pattern && !routeMatches(pattern, line.route)) continue;
    state = better(state, line.person ? "verified" : "built");
  }
  return state;
};

const membersOf = (graph: ElementGraph, element: ElementNode, part: string, graphMembers: readonly Member[], facts: BusinessFacts, routeMembers: readonly string[]): Member[] => {
  const fn = element.function;
  const ids = graphMembers.map((m) => m.id);
  if (part === "identity") {
    if (fn !== null && facts.departments.includes(fn)) return [{ id: element.id, state: facts.ventureByPerson ? "verified" : "built" }];
    return [];
  }
  if (part === "performer") {
    const hit = facts.assignments.find((a) => a.element === element.id);
    if (!hit) return [];
    return [{ id: element.id, state: facts.assignmentsByPerson ? "verified" : "built" }];
  }
  if (part === "workers" || part === "orchestrating-agent") {
    const rows = facts.workers.flatMap((worker) => {
      const on = part === "orchestrating-agent"
        ? element.level === 1 && functionWorker(worker, fn) && (worker.element === null || worker.element === element.id)
        : covers(worker, element);
      const state = on ? workerState(worker.status) : null;
      return state ? [{ id: worker.id, state }] : [];
    });
    return rows.sort(byId);
  }
  if (part === "workflows") {
    const rows = ids.flatMap((id) => {
      let state: MemberState | null = null;
      for (const run of facts.runs) {
        if (run.workflow !== id) continue;
        const next = runState(run.outcome, run.verified);
        if (next) state = better(state, next);
      }
      return state ? [{ id, state }] : [];
    });
    return rows.sort(byId);
  }
  if (part === "skills") {
    let state: MemberState | null = null;
    for (const worker of facts.workers) {
      if (!functionWorker(worker, fn)) continue;
      const next = workerState(worker.status);
      if (next) state = better(state, next);
    }
    return state ? ids.map((id) => ({ id, state })).sort(byId) : [];
  }
  if (part === "applications-and-tools") {
    let state: MemberState | null = null;
    for (const connection of facts.connections) {
      if (fn === null || !connection.functions.includes(fn)) continue;
      const next = connectionState(connection.status, personWrote(facts, `it/connections/${connection.id}.json`));
      if (next) state = better(state, next);
    }
    return state ? ids.map((id) => ({ id, state })).sort(byId) : [];
  }
  if (part === "inputs-and-outputs" || part === "interfaces") {
    return ids.flatMap((id) => {
      const state = routeState(id, facts);
      return state ? [{ id, state }] : [];
    }).sort(byId);
  }
  if (part === "record-types") {
    const want = new Set(ids);
    const found = new Map<string, MemberState>();
    for (const route of routeMembers) {
      const state = routeState(route, facts);
      if (!state) continue;
      for (const id of recordsOfRoute(graph, route)) {
        if (!want.has(id)) continue;
        found.set(id, better(found.get(id) ?? null, state));
      }
    }
    return [...found.entries()].map(([id, state]) => ({ id, state })).sort(byId);
  }
  return [];
};

/**
 * One element's business cells, one per part, in catalog order. Null when the graph has no such element
 * or its level is outside 1 to 5. A coverage defect is returned on the report, not thrown.
 */
export function businessCells(graph: ElementGraph, ref: string, parts: AnatomyParts, profiles: AnatomyProfiles, facts: BusinessFacts, performer: AnatomyProfilesPerformer = "agent"): BusinessReport | null {
  const framework = frameworkCells(graph, ref, parts, profiles, performer);
  if (!framework) return null;
  const element = framework.element;
  const node: ElementNode = { kind: "element", id: element.id, name: element.name, level: element.level, function: element.function };
  const routeMembers = [...new Set(framework.cells.filter((cell) => cell.part === "inputs-and-outputs" || cell.part === "interfaces").flatMap((cell) => cell.members.map((m) => m.id)))];
  const cells: Cell[] = [];
  const defects: RuleDefect[] = [];
  for (const part of parts.parts) {
    const graphMembers = framework.cells.find((cell) => cell.part === part.id)?.members ?? [];
    const members = membersOf(graph, node, part.id, graphMembers, facts, routeMembers);
    const cell = cellOf({
      element: element.id,
      level: element.level,
      performer,
      part: part.id,
      layer: "business",
      members,
      profiles,
      off: offFor(element.id, element.function, part.id, facts),
    });
    if ("_tag" in cell) defects.push(cell);
    else cells.push(cell);
  }
  return { element, layer: "business", performer, grade: grade(cells), cells, defects };
}

/** Every element's business cells, in hierarchy order. */
export function businessLayer(graph: ElementGraph, parts: AnatomyParts, profiles: AnatomyProfiles, facts: BusinessFacts, performer: AnatomyProfilesPerformer = "agent"): BusinessReport[] {
  const out: BusinessReport[] = [];
  for (const [, node] of Graph.entries(Graph.nodes(graph.graph))) {
    if (node.kind !== "element" || !isLevel(node.level)) continue;
    const report = businessCells(graph, node.id, parts, profiles, facts, performer);
    if (report) out.push(report);
  }
  return out.sort((a, b) => byElement(a.element.id, b.element.id));
}

export const flatCells = (reports: readonly BusinessReport[]): Cell[] => reports.flatMap((report) => [...report.cells]);

/** Cells a selector names that keep the element from being complete. Uses complete, and enumerate's selector. */
export function gapCells(cells: readonly Cell[], selector: Selector = {}): Cell[] {
  return cells.filter((cell) => selected(cell, selector) && !complete([cell]));
}

/** enumerate's count, plus a count for each state. The state counts are enumerate's too. */
export function countReport(venture: string, elements: number, cells: readonly Cell[], selector: Selector = {}): CountReport {
  const states = {} as Record<CellState, number>;
  for (const state of STATES) states[state] = count(cells, { ...selector, state });
  return { venture, elements, count: count(cells, selector), states };
}

const strings = (v: unknown): string[] => Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];

const readLines = Effect.fnUntraced(function* (path: string): Effect.fn.Return<unknown[], NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  if (!(yield* fs.exists(path))) return [];
  const text = yield* fs.readText(path);
  return yield* Effect.try({
    try: (): unknown[] => text.split("\n").flatMap((line) => (line.trim() ? [JSON.parse(line) as unknown] : [])),
    catch: (cause) => new ParseError({ path, cause }),
  });
});

const decisionFiles = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<string[], NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: string[] = [];
  const stack = [dir];
  const seen = new Set<string>();
  while (stack.length) {
    const cur = stack.pop();
    if (!cur || seen.has(cur) || !(yield* fs.isDirectory(cur))) continue;
    seen.add(cur);
    for (const name of yield* fs.list(cur)) {
      if (name.startsWith(".") || name.startsWith("_") || name === "node_modules") continue;
      const path = join(cur, name);
      if (yield* fs.isDirectory(path)) stack.push(path);
      else if (name.endsWith(".decision.json")) out.push(path);
    }
  }
  return out.sort();
});

const readDecisions = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<DecisionOff[], NaiveError, "naive/VentureFs"> {
  const out: DecisionOff[] = [];
  for (const path of yield* decisionFiles(dir)) {
    const value = yield* readJson(path);
    if (!isRecord(value) || value.status !== "decided" || value.answer !== "off" || typeof value.decided_by !== "string" || !value.decided_by.trim()) continue;
    if (typeof value.id !== "string" || !Array.isArray(value.applies_to)) continue;
    for (const row of value.applies_to) {
      if (!isRecord(row) || row.file !== "anatomy" || typeof row.field !== "string") continue;
      const hash = row.field.indexOf("#");
      if (hash < 0) out.push({ id: value.id, part: row.field, element: null });
      else out.push({ id: value.id, part: row.field.slice(hash + 1), element: row.field.slice(0, hash) });
    }
  }
  return out;
});

const readClusters = Effect.fnUntraced(function* (): Effect.fn.Return<Map<string, readonly string[]>, NaiveError, "naive/VentureFs"> {
  const value = yield* readJson(CLUSTERS);
  const map = new Map<string, readonly string[]>();
  if (!isRecord(value) || !Array.isArray(value.clusters)) return map;
  for (const cluster of value.clusters) {
    if (isRecord(cluster) && typeof cluster.id === "string") map.set(cluster.id, strings(cluster.functions));
  }
  return map;
});

const readConnections = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<ConnectionFact[], NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const folder = join(dir, "it/connections");
  if (!(yield* fs.isDirectory(folder))) return [];
  const clusters = yield* readClusters();
  const out: ConnectionFact[] = [];
  for (const name of yield* fs.list(folder)) {
    if (!name.endsWith(".json")) continue;
    const value = yield* readJson(join(folder, name));
    if (!isRecord(value) || typeof value.id !== "string" || typeof value.status !== "string") continue;
    const functions = typeof value.cluster === "string" ? clusters.get(value.cluster) ?? [] : [];
    out.push({ id: value.id, status: value.status, functions });
  }
  return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
});

/** The venture's business facts, through VentureFs. Workers are readWorkers, the graph's own reader. */
export const readFacts = Effect.fn("readFacts")(function* (dir: string): Effect.fn.Return<BusinessFacts, NaiveError, "naive/VentureFs"> {
  const venture = yield* readJson(join(dir, "venture.json"));
  if (!isRecord(venture) || typeof venture.id !== "string") return yield* new CannotRun({ message: `${dir}/venture.json has no id` });
  if (venture.departments !== undefined && !Array.isArray(venture.departments)) return yield* new CannotRun({ message: `${dir}/venture.json departments is not a list` });
  const departments = strings(venture.departments);
  const assignmentsFile = join(dir, "operations/activity-assignments.json");
  const fs = yield* VentureFs;
  const assignments: AssignmentFact[] = [];
  if (yield* fs.exists(assignmentsFile)) {
    const value = yield* readJson(assignmentsFile);
    const activities = isRecord(value) && isRecord(value.activities) ? value.activities : {};
    for (const [element, row] of Object.entries(activities)) {
      if (!isRecord(row) || (row.performer !== "agent" && row.performer !== "person")) continue;
      assignments.push({ element, performer: row.performer });
    }
  }
  const runs: RunFact[] = [];
  for (const line of yield* readLines(join(dir, RUNS))) {
    if (!isRecord(line) || typeof line.workflow !== "string" || typeof line.outcome !== "string") continue;
    runs.push({ workflow: line.workflow, outcome: line.outcome, verified: line.verified === true });
  }
  const provenance: ProvenanceFact[] = [];
  for (const line of yield* readLines(join(dir, "provenance.jsonl"))) {
    if (!isRecord(line)) continue;
    const route = typeof line.route === "string" ? line.route : "";
    const entity = typeof line.entity === "string" ? line.entity : "";
    if (!route && !entity) continue;
    const person = isRecord(line.agent) && line.agent.kind === "person";
    provenance.push({ route, entity, person });
  }
  return {
    venture: venture.id,
    departments,
    ventureByPerson: provenance.some((line) => line.person && (line.entity === "venture.json" || line.route === "venture.json")),
    assignments: assignments.sort((a, b) => byElement(a.element, b.element)),
    assignmentsByPerson: provenance.some((line) => line.person && line.entity === "operations/activity-assignments.json"),
    workers: yield* readWorkers(dir),
    runs,
    connections: yield* readConnections(dir),
    provenance,
    decisions: yield* readDecisions(dir),
  };
});

/** The shipped graph, with this venture's workers on it, and every element's business cells. */
export const loadBusiness = Effect.fn("loadBusiness")(function* (dir: string): Effect.fn.Return<{ facts: BusinessFacts; reports: BusinessReport[] }, NaiveError, "naive/VentureFs"> {
  const facts = yield* readFacts(dir);
  const parts = yield* readParts();
  const profiles = yield* readProfiles();
  const shipped = yield* shippedInput();
  const graph = buildGraph({ ...shipped, workers: facts.workers });
  return { facts, reports: businessLayer(graph, parts, profiles, facts) };
});

const parseSelector = (args: readonly string[]): Selector | "bad" => {
  const selector: Selector = {};
  const valued = new Set(["--element", "--category", "--level", "--part", "--layer", "--state"]);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--json") continue;
    if (!arg || !valued.has(arg)) return "bad";
    const value = args[++i];
    if (!value || value.startsWith("--")) return "bad";
    if (arg === "--element") selector.element = value;
    else if (arg === "--category") selector.category = value;
    else if (arg === "--part") selector.part = value;
    else if (arg === "--layer") {
      if (value !== "framework" && value !== "business") return "bad";
      selector.layer = value;
    } else if (arg === "--state") {
      if (!STATES.includes(value as CellState)) return "bad";
      selector.state = value as CellState;
    } else {
      const level = Number(value);
      if (!isLevel(level)) return "bad";
      selector.level = level;
    }
  }
  return selector;
};

const formatCount = (report: CountReport): string => {
  const c = report.states;
  return [
    report.venture,
    `${report.elements} elements`,
    `count ${report.count}`,
    `absent ${c.absent}, declared ${c.declared}, built ${c.built}, verified ${c.verified}, not-applicable ${c["not-applicable"]}`,
  ].join("\n");
};

const formatGaps = (venture: string, gaps: readonly Cell[]): string => {
  const lines = [`${venture}`, `${gaps.length} gaps`];
  for (const cell of gaps) lines.push(`${cell.element}  ${cell.part}  ${cell.state}`);
  return lines.join("\n");
};

const formatElement = (report: BusinessReport): string => {
  const lines = [`${report.element.id} ${report.element.name}`, `business`, `grade ${report.grade.grade}`];
  for (const cell of report.cells) {
    const reason = cell.state === "not-applicable"
      ? `  ${cell.reason.kind}${"rule" in cell.reason ? ` ${cell.reason.rule}` : ""}${"by" in cell.reason ? ` ${cell.reason.by}` : ""}${"decision" in cell.reason ? ` ${cell.reason.decision}` : ""}`
      : "";
    lines.push(`${cell.part}  ${cell.state}${reason}`);
  }
  return lines.join("\n");
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const usage = "usage: node packages/naive/src/engine/anatomy/business.ts <venture dir> count [--element <id>] [--category <id>] [--level <n>] [--part <id>] [--layer business|framework] [--state <state>] [--json]\n       node packages/naive/src/engine/anatomy/business.ts <venture dir> gaps [the same selectors] [--json]\n       node packages/naive/src/engine/anatomy/business.ts <venture dir> read [--element <id>] [--json]";
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const [dir, what, ...rest] = args;
    if (!dir || dir.startsWith("--") || (what !== "count" && what !== "gaps" && what !== "read")) return yield* new CannotRun({ message: usage });
    const json = rest.includes("--json");
    if (what === "read") {
      const restArgs = rest.filter((arg) => arg !== "--json");
      let element: string | undefined;
      if (restArgs.length === 0) element = undefined;
      else if (restArgs.length === 2 && restArgs[0] === "--element" && restArgs[1] && !restArgs[1].startsWith("--")) element = restArgs[1];
      else return yield* new CannotRun({ message: usage });
      const loaded = yield* loadBusiness(dir);
      if (!element) {
        const report = countReport(loaded.facts.venture, loaded.reports.length, flatCells(loaded.reports));
        console.log(json ? JSON.stringify(report, null, 2) : formatCount(report));
        return;
      }
      const one = loaded.reports.find((report) => report.element.id === element);
      if (!one) return yield* new CannotRun({ message: `no element ${element} in the element graph` });
      console.log(json ? JSON.stringify(one, null, 2) : formatElement(one));
      return;
    }
    const selector = parseSelector(rest);
    if (selector === "bad") return yield* new CannotRun({ message: usage });
    const loaded = yield* loadBusiness(dir);
    const cells = flatCells(loaded.reports);
    if (what === "count") {
      const report = countReport(loaded.facts.venture, loaded.reports.length, cells, selector);
      console.log(json ? JSON.stringify(report, null, 2) : formatCount(report));
      return;
    }
    const gaps = gapCells(cells, selector);
    console.log(json ? JSON.stringify({ venture: loaded.facts.venture, gaps: gaps.map((cell) => ({ element: cell.element, part: cell.part, level: cell.level, state: cell.state })) }, null, 2) : formatGaps(loaded.facts.venture, gaps));
  });
  await runMain(program);
}
