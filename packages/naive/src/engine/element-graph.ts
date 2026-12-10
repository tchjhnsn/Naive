#!/usr/bin/env node
// The element graph (EE-188, step 6 of docs/design/HOOKS_AND_LOOPS_2026-11-26.md). An element is one node of APQC's
// Process Classification Framework as Naive carries it (packages/naive/src/functions/pcf.json): a category (level 1,
// which Naive calls a function), a process group, a process, an activity or a task. A catalog activity
// (packages/naive/src/functions/activities.json) is an element too, under its process or process group.
//
// The graph is built from the 13 function modules' workflows (packages/naive/src/functions/<id>/workflows/*.json).
// Its nodes are elements, workflows, the route patterns workflows name and the record types those routes resolve to
// (packages/naive/src/records/routes/routes.ts). Its edges:
//
//   contains    element -> element      the PCF hierarchy, a catalog activity under its process or process group
//   belongs-to  workflow -> element     a workflow to its function's category
//   performs    workflow -> element     a step's activity, naming the step
//   writes      workflow -> route       a step's writes, naming the step
//   reads       workflow -> route       the workflow's reads
//   listens     workflow -> route       an event trigger's route
//   resolves    route -> record type    the record types a route pattern names
//   feeds       element -> element      derived: A feeds B when a route a step attached to A writes resolves to a record
//                                       type that a workflow attached to B reads or is triggered by
//
// Roles (EE-234, step 6 of docs/design/ROLES_AS_AGENTS_2026-11-28.md) join the graph from the role library
// (packages/naive/src/roles/<id>/role.json). A role is a node, and so is each document kind a role produces:
//
//   raci        role -> element         a role's pcf links, naming the RACI part; the element and its ancestors join
//   runs        role -> workflow        the `<function>-agent` role that naive due names as the workflow's runner
//   produces    role -> record type     a record_type artifact
//   produces    role -> document kind   a document_kind artifact (packages/naive/src/functions/documents.json)
//   reads       role -> record type     a role's reads
//   reads       document -> record type the record types a document kind's sections read
//   binds       document -> record type the same record types, as the document rung's node kind reads them: a record
//                                       a section binds moving under a rung makes it stale (EE-312). Resolved through
//                                       document-sources.ts, the one resolver, so reads and binds cannot disagree
//   depends-on  role -> role            derived: A depends on B when A reads a record type B produces, or produces a
//                                       document kind rendered from one; never typed by hand
//
// Each depends-on names its evidence: the record type, and the document kind when A needs it as a document's source.
// A role reading what it produces itself is not a dependency. A cycle of depends-on is reported, never refused.
//
// The element anatomy (EE-302) adds the node kinds the parts name and the graph lacked. An element points at what it
// uses, what measures it, the decision classes it raises, the practices it follows and the controls that govern it.
// A worker points at the element it is deployed for. Practices and controls come from the element-anatomy records, so
// only an element that has one follows a practice or is governed by a control.
//
//   uses           element -> skill          a SKILL.md whose process_group names the element, and a step's skill on
//                                            each element that step is attached to
//   uses           element -> tool           a tool in tools.json whose process_groups name the element
//   measures       element -> measure        a measure in the function's function.json, on its category, and a
//                                            workflow's measures, on each element its steps are attached to
//   raises         element -> decision-class a class in the function's decisions.json, on its category, and a class
//                                            a step raises, on each element that step is attached to
//   follows        element -> practice       the element-anatomy record's practices, keyed by the file each names
//   governed-by    element -> control        the element-anatomy record's controls, each built or not as the control catalog says
//   deployed-for   worker -> element         an active worker of a business (--venture) whose element names it
//
// A step is attached to its activity and every ancestor of it, and always to its function's category. A workflow is
// attached to every element one of its steps is attached to. Feeds join elements of the same level only, and each
// names its evidence: the writing workflow, step and route, the reading workflow and route, and the record type. A
// workflow reading what it wrote itself is a loop, not a feed, so it is left out. A route that resolves to no record
// type matches only the same pattern.
//
// buildGraph() and every query are pure and deterministic: the same workflows and roles in any order give the same
// graph. Reading the shipped modules is an Effect through VentureFs (EE-125); the role library and the document catalog
// are read from the repository. State, quality and effects are element-effects.ts (EE-190), which leaves roles out.
//
//   node packages/naive/src/engine/element-graph.ts [--function <id>] [--element <id>] [--role <id>] [--json] [--mermaid]
//   naive graph [...]

import { Effect, Graph, Option } from "effect";
import type { Predicate } from "effect";
import { join } from "node:path";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { CannotRun } from "../core/effect/errors.ts";
import type { NaiveError } from "../core/effect/errors.ts";
import { runMain } from "../core/effect/run.ts";
import { routes } from "../records/routes/routes.ts";
import type { ActivityCatalog, ElementAnatomy, FunctionWorkflow, Pcf, Role } from "../records/types/records.d.ts";
import { readDataModel } from "../records/index.ts";
import { readCatalog, readPcf } from "./activity-proposals.ts";
import { functionAgent, functionIds, naivePath } from "./agents/function-spec.ts";
import { loadRoles } from "../roles/roles.ts";
import { artifactKind } from "./artifact-kind.ts";
import type { ArtifactRef } from "./artifact-kind.ts";
import { catalog as documentCatalog } from "./documents.ts";
import { kindRecordTypes, recordPaths } from "./document-sources.ts";
import { routeMatches } from "./due.ts";
import { functionsOf } from "./research-programs.ts";
import { CONTROL_STATE, loadAnatomy } from "./element-anatomy.ts";
import type { ControlId } from "./element-anatomy.ts";

/** The part of a function workflow the graph reads. `measures` is optional so a fixture that names none still builds. */
export type GraphWorkflow = Pick<FunctionWorkflow, "id" | "function" | "title" | "trigger" | "reads" | "steps"> & {
  readonly measures?: readonly string[],
};
/** One anatomy fact and the elements it attaches to. The element ids are hierarchy ids or catalog activity ids. */
export type GraphLink = { readonly id: string, readonly elements: readonly string[] };
/** A control and the elements it governs. `built` is false for a control the catalog says is not enforced yet; absent means built. */
export type GraphControl = GraphLink & { readonly built?: boolean };
/** A skill and the function module it comes from. */
export type GraphSkill = GraphLink & { readonly function: string };
/** A worker of one business. `element` is the hierarchy id it is deployed for, or null when it names none. */
export type GraphWorker = { readonly id: string, readonly role: string, readonly status: string, readonly element: string | null };
/** One element as input: a PCF element or a catalog activity, with its parent. */
export type ElementIn = { readonly id: string, readonly name: string, readonly level: number, readonly parent: string | null };
export interface GraphInput {
  /** Every element the graph may use. Only the functions, the activities steps name and their ancestors become nodes. */
  readonly elements: readonly ElementIn[],
  /** Each function id and its APQC category's hierarchy id, such as strategy and 1.0. */
  readonly functions: readonly { readonly id: string, readonly category: string }[],
  readonly workflows: readonly GraphWorkflow[],
  /** The record types each route pattern resolves to. A pattern missing here resolves to none. */
  readonly records: Readonly<Record<string, readonly string[]>>,
  /** The roles (EE-234). None leaves the graph as the workflows alone make it. */
  readonly roles?: readonly GraphRole[],
  /** Each document kind a role may produce and the record types its sections read. A kind missing here reads none. */
  readonly documents?: Readonly<Record<string, readonly string[]>>,
  /** Skills (EE-302). None leaves the graph without skill nodes. */
  readonly skills?: readonly GraphSkill[],
  /** Measures, by telos kind (EE-302). */
  readonly measures?: readonly GraphLink[],
  /** Decision classes (EE-302). */
  readonly decisionClasses?: readonly GraphLink[],
  /** Tools from tools.json (EE-302). A tool with no elements is universal. */
  readonly tools?: readonly GraphLink[],
  /** Workers of one business (EE-302). The shipped graph has none. A venture passes its own. */
  readonly workers?: readonly GraphWorker[],
  /** Practices (EE-302), from the element-anatomy records: one per file a practice names, with the elements that follow it. */
  readonly practices?: readonly GraphLink[],
  /** Controls (EE-302), from the element-anatomy records, with whether the control catalog says each is built. */
  readonly controls?: readonly GraphControl[],
}
/** The part of a role the graph reads. */
export type GraphRole = Pick<Role, "id" | "name" | "kind"> & {
  readonly pcf: readonly NonNullable<Role["pcf"]>[number][],
  readonly reads: readonly string[],
  readonly artifacts: readonly ArtifactRef[],
};
export type Raci = NonNullable<Role["pcf"]>[number]["raci"];

export type ElementNode = { readonly kind: "element", readonly id: string, readonly name: string, readonly level: number, readonly function: string | null };
export type WorkflowNode = { readonly kind: "workflow", readonly id: string, readonly function: string, readonly title: string, readonly trigger: GraphWorkflow["trigger"] };
export type RouteNode = { readonly kind: "route", readonly id: string };
export type RecordNode = { readonly kind: "record", readonly id: string };
export type DocumentNode = { readonly kind: "document", readonly id: string };
export type RoleNode = { readonly kind: "role", readonly id: string, readonly name: string, readonly role_kind: Role["kind"] };
export type SkillNode = { readonly kind: "skill", readonly id: string, readonly function: string };
export type MeasureNode = { readonly kind: "measure", readonly id: string };
export type DecisionClassNode = { readonly kind: "decision-class", readonly id: string };
export type ToolNode = { readonly kind: "tool", readonly id: string };
export type WorkerNode = { readonly kind: "worker", readonly id: string, readonly role: string, readonly status: string };
export type PracticeNode = { readonly kind: "practice", readonly id: string };
/** `built` false marks a control that is declared and not enforced in code yet, which grades its cell declared. */
export type ControlNode = { readonly kind: "control", readonly id: string, readonly built: boolean };
export type GraphNode = ElementNode | WorkflowNode | RouteNode | RecordNode | DocumentNode | RoleNode | SkillNode | MeasureNode | DecisionClassNode | ToolNode | WorkerNode | PracticeNode | ControlNode;
/** Every node kind of the element graph, which checks/check-graph-coverage.ts holds to the venture graph's kinds. */
export const NODE_KINDS = ["element", "workflow", "route", "record", "document", "role", "skill", "measure", "decision-class", "tool", "worker", "practice", "control"] as const satisfies readonly GraphNode["kind"][];
/** Fails to compile when a node kind is added to GraphNode and not to NODE_KINDS. */
export const NODE_KINDS_COMPLETE: Exclude<GraphNode["kind"], typeof NODE_KINDS[number]> extends never ? true : never = true;
/** Why role A depends on role B: a record type B produces that A reads, or that a document kind A produces is rendered from. */
export interface Dependency {
  readonly record: string,
  /** The document kind A produces from the record, or null when A reads it itself. */
  readonly document: string | null,
}
/** Why A feeds B: one route A's step writes and one route B's workflow reads, sharing a record type. */
export interface Feed {
  /** `<function>/<workflow>` that writes. */
  readonly writer: string,
  readonly step: string,
  readonly wrote: string,
  /** `<function>/<workflow>` that reads or is triggered. */
  readonly reader: string,
  readonly read: string,
  readonly via: "read" | "trigger",
  /** The record type both routes resolve to, or null when they are the same pattern resolving to none. */
  readonly record: string | null,
}
export type GraphEdge =
  | { readonly kind: "contains" | "belongs-to" | "reads" | "binds" | "listens" | "resolves" }
  | { readonly kind: "performs" | "writes", readonly step: string }
  | { readonly kind: "feeds", readonly evidence: readonly Feed[] }
  | { readonly kind: "raci", readonly raci: Raci }
  | { readonly kind: "produces" }
  | { readonly kind: "depends-on", readonly evidence: readonly Dependency[] }
  | { readonly kind: "uses" | "measures" | "raises" | "follows" | "governed-by" | "deployed-for" | "runs" };
/**
 * What an element's steps do, from the same attachment the feeds use (EE-302): the routes they write, the skills they
 * name and the decision classes they raise.
 */
export interface ElementWork {
  readonly routes: readonly string[],
  readonly skills: readonly string[],
  readonly classes: readonly string[],
}
export interface ElementGraph {
  readonly graph: Graph.DirectedGraph<GraphNode, GraphEdge>,
  /** Each node's key, `<kind>:<id>`, to its index. */
  readonly index: ReadonlyMap<string, Graph.NodeIndex>,
  /** Per element, the facts of the steps attached to it. An element with none is absent. */
  readonly work: ReadonlyMap<string, ElementWork>,
}
/** A neighbour in the feeds graph and the evidence for the edge. */
export interface Neighbour { readonly element: ElementNode, readonly evidence: readonly Feed[] }
/** A route read that no workflow writes, or written that no workflow reads. */
export interface LooseRoute {
  readonly route: string,
  readonly records: readonly string[],
  /** The workflows that read it (with " (trigger)" for an event trigger), or the `<workflow>#<step>` that write it. */
  readonly by: readonly string[],
}

export const keyOf = (n: Pick<GraphNode, "kind" | "id">): string => `${n.kind}:${n.id}`;

/** Hierarchy ids in numeric order (1.2 before 1.10), then catalog ids by name. */
const byElement = (a: string, b: string): number => {
  const na = /^\d/.test(a), nb = /^\d/.test(b);
  if (na !== nb) return na ? -1 : 1;
  if (!na) return a < b ? -1 : a > b ? 1 : 0;
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] ?? -1) !== (pb[i] ?? -1)) return (pa[i] ?? -1) - (pb[i] ?? -1);
  return 0;
};
const byString = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const feedKey = (f: Feed): string => [f.writer, f.step, f.wrote, f.reader, f.read, f.via, f.record ?? ""].join("\u0000");

/** Builds the element graph. Pure: the order of the input does not change the result. */
export function buildGraph(input: GraphInput): ElementGraph {
  const all = new Map(input.elements.map((e) => [e.id, e]));
  const categoryOf = new Map(input.functions.map((f) => [f.id, f.category]));
  const functionOfCategory = new Map(input.functions.map((f) => [f.category, f.id]));
  const workflows = [...input.workflows].sort((a, b) => byString(`${a.function}/${a.id}`, `${b.function}/${b.id}`));
  const chain = (id: string): string[] => {
    const out: string[] = [];
    for (let e = all.get(id); e && !out.includes(e.id); e = e.parent === null ? undefined : all.get(e.parent)) out.push(e.id);
    return out;
  };
  // The elements each step is attached to: its activity's chain and its function's category.
  const attached = (w: GraphWorkflow, s: GraphWorkflow["steps"][number]): string[] => {
    const category = categoryOf.get(w.function);
    return [...new Set([...(s.activity ? chain(s.activity) : []), ...(category && all.has(category) ? [category] : [])])];
  };

  const used = new Set<string>();
  for (const f of input.functions) for (const id of chain(f.category)) used.add(id);
  for (const w of workflows) for (const s of w.steps) for (const id of attached(w, s)) used.add(id);
  const roles = [...(input.roles ?? [])].sort((a, b) => byString(a.id, b.id));
  const documentsOf = (kind: string): string[] => [...new Set(input.documents?.[kind] ?? [])].sort(byString);
  for (const r of roles) for (const p of r.pcf) for (const id of chain(p.id)) used.add(id);
  const top = (id: string): string | null => functionOfCategory.get(chain(id).at(-1) ?? "") ?? null;
  const elements = [...used].sort(byElement).map((id): ElementNode => {
    const e = all.get(id)!;
    return { kind: "element", id, name: e.name, level: e.level, function: top(id) };
  });
  const records = (pattern: string): string[] => [...new Set(input.records[pattern] ?? [])].sort(byString);
  const patterns = [...new Set(workflows.flatMap((w) => [...(w.reads ?? []), ...(w.trigger.route ? [w.trigger.route] : []), ...w.steps.flatMap((s) => s.writes ?? [])]))].sort(byString);
  const produced = (r: GraphRole) => ({
    records: [...new Set(r.artifacts.flatMap((a) => (a.record_type !== undefined ? [a.record_type] : [])))].sort(byString),
    documents: [...new Set(r.artifacts.flatMap((a) => (a.document_kind !== undefined ? [a.document_kind] : [])))].sort(byString),
  });
  const documents = [...new Set(roles.flatMap((r) => produced(r).documents))].sort(byString);
  const recordTypes = [...new Set([...patterns.flatMap(records), ...roles.flatMap((r) => [...r.reads, ...produced(r).records]), ...documents.flatMap(documentsOf)])].sort(byString);

  // Depends-on: what each role needs (its reads, and the sources of the documents it produces) against what others produce.
  const dependsOn: { from: string, to: string, evidence: Dependency[] }[] = [];
  for (const a of roles) {
    const needs: Dependency[] = [...a.reads.map((record) => ({ record, document: null })), ...produced(a).documents.flatMap((document) => documentsOf(document).map((record) => ({ record, document })))];
    for (const b of roles) {
      if (a.id === b.id) continue;
      const makes = new Set(produced(b).records);
      const evidence = new Map(needs.filter((n) => makes.has(n.record)).map((n) => [`${n.record}\u0000${n.document ?? ""}`, n]));
      if (evidence.size) dependsOn.push({ from: a.id, to: b.id, evidence: [...evidence.entries()].sort(([x], [y]) => byString(x, y)).map(([, n]) => n) });
    }
  }

  // Writes and reads per element, for feeds.
  type Write = { writer: string, step: string, wrote: string };
  type Read = { reader: string, read: string, via: Feed["via"] };
  const writesOf = new Map<string, Write[]>(), readsOf = new Map<string, Read[]>();
  const push = <T>(m: Map<string, T[]>, k: string, v: T) => { const l = m.get(k); if (l) l.push(v); else m.set(k, [v]); };
  // The same attachment the feeds use, kept so a caller can ask what an element's steps write, name and raise (EE-302)
  // without reading the workflows again. No new node kind: skill and decision-class nodes are not built.
  type Fact = { routes: Set<string>, skills: Set<string>, classes: Set<string> };
  const facts = new Map<string, Fact>();
  const note = (id: string, s: GraphWorkflow["steps"][number]): void => {
    let f = facts.get(id);
    if (!f) { f = { routes: new Set(), skills: new Set(), classes: new Set() }; facts.set(id, f); }
    for (const r of s.writes ?? []) f.routes.add(r);
    if (s.skill) f.skills.add(s.skill);
    for (const c of s.raises ?? []) f.classes.add(c);
  };
  for (const w of workflows) {
    const key = `${w.function}/${w.id}`;
    const mine = new Set<string>();
    for (const s of w.steps) for (const e of attached(w, s)) { mine.add(e); note(e, s); for (const r of s.writes ?? []) push(writesOf, e, { writer: key, step: s.id, wrote: r }); }
    const reads: Read[] = [...(w.reads ?? []).map((r): Read => ({ reader: key, read: r, via: "read" })), ...(w.trigger.kind === "event" && w.trigger.route ? [{ reader: key, read: w.trigger.route, via: "trigger" as const }] : [])];
    for (const e of mine) for (const r of reads) push(readsOf, e, r);
  }
  const shared = (wrote: string, read: string): (string | null)[] => {
    const a = records(wrote), b = new Set(records(read));
    if (!a.length && !b.size) return wrote === read ? [null] : [];
    return a.filter((r) => b.has(r));
  };
  const feeds: { from: string, to: string, evidence: Feed[] }[] = [];
  for (const a of elements) for (const b of elements) {
    if (a.id === b.id || a.level !== b.level) continue;
    const evidence = new Map<string, Feed>();
    for (const w of writesOf.get(a.id) ?? []) for (const r of readsOf.get(b.id) ?? []) {
      if (w.writer === r.reader) continue;
      for (const record of shared(w.wrote, r.read)) { const f: Feed = { ...w, ...r, record }; evidence.set(feedKey(f), f); }
    }
    if (evidence.size) feeds.push({ from: a.id, to: b.id, evidence: [...evidence.entries()].sort(([x], [y]) => byString(x, y)).map(([, f]) => f) });
  }

  const byId = <T extends { readonly id: string }>(rows: readonly T[] | undefined): T[] => {
    const seen = new Set<string>();
    const out: T[] = [];
    for (const row of [...(rows ?? [])].sort((a, b) => byString(a.id, b.id))) if (!seen.has(row.id)) { seen.add(row.id); out.push(row); }
    return out;
  };
  const skills = byId(input.skills);
  const measures = byId(input.measures);
  const decisionClasses = byId(input.decisionClasses);
  const tools = byId(input.tools);
  const workers = byId(input.workers);
  const practices = byId(input.practices);
  const controls = byId(input.controls);

  const index = new Map<string, Graph.NodeIndex>();
  const graph = Graph.directed<GraphNode, GraphEdge>((m) => {
    const add = (n: GraphNode) => { index.set(keyOf(n), Graph.addNode(m, n)); };
    const at = (kind: GraphNode["kind"], id: string): Graph.NodeIndex => index.get(`${kind}:${id}`)!;
    const seen = new Set<string>();
    const edge = (from: Graph.NodeIndex, to: Graph.NodeIndex, data: GraphEdge) => {
      const k = `${from} ${to} ${JSON.stringify(data)}`;
      if (!seen.has(k)) { seen.add(k); Graph.addEdge(m, from, to, data); }
    };
    for (const e of elements) add(e);
    for (const w of workflows) add({ kind: "workflow", id: `${w.function}/${w.id}`, function: w.function, title: w.title, trigger: w.trigger });
    for (const p of patterns) add({ kind: "route", id: p });
    for (const r of recordTypes) add({ kind: "record", id: r });
    for (const d of documents) add({ kind: "document", id: d });
    for (const r of roles) add({ kind: "role", id: r.id, name: r.name, role_kind: r.kind });
    for (const s of skills) add({ kind: "skill", id: s.id, function: s.function });
    for (const m of measures) add({ kind: "measure", id: m.id });
    for (const c of decisionClasses) add({ kind: "decision-class", id: c.id });
    for (const t of tools) add({ kind: "tool", id: t.id });
    for (const w of workers) add({ kind: "worker", id: w.id, role: w.role, status: w.status });
    for (const p of practices) add({ kind: "practice", id: p.id });
    for (const c of controls) add({ kind: "control", id: c.id, built: c.built !== false });
    for (const e of elements) { const parent = all.get(e.id)?.parent; if (parent && used.has(parent)) edge(at("element", parent), at("element", e.id), { kind: "contains" }); }
    for (const w of workflows) {
      const wi = at("workflow", `${w.function}/${w.id}`);
      const category = categoryOf.get(w.function);
      if (category && used.has(category)) edge(wi, at("element", category), { kind: "belongs-to" });
      for (const s of w.steps) {
        if (s.activity && used.has(s.activity)) edge(wi, at("element", s.activity), { kind: "performs", step: s.id });
        for (const r of s.writes ?? []) edge(wi, at("route", r), { kind: "writes", step: s.id });
      }
      for (const r of w.reads ?? []) edge(wi, at("route", r), { kind: "reads" });
      if (w.trigger.kind === "event" && w.trigger.route) edge(wi, at("route", w.trigger.route), { kind: "listens" });
    }
    for (const p of patterns) for (const r of records(p)) edge(at("route", p), at("record", r), { kind: "resolves" });
    for (const f of feeds) edge(at("element", f.from), at("element", f.to), { kind: "feeds", evidence: f.evidence });
    for (const d of documents) for (const r of documentsOf(d)) {
      edge(at("document", d), at("record", r), { kind: "reads" });
      edge(at("document", d), at("record", r), { kind: "binds" });
    }
    for (const r of roles) {
      const ri = at("role", r.id);
      for (const p of [...r.pcf].sort((x, y) => byElement(x.id, y.id) || byString(x.raci, y.raci))) if (used.has(p.id)) edge(ri, at("element", p.id), { kind: "raci", raci: p.raci });
      const mine = produced(r);
      for (const x of mine.records) edge(ri, at("record", x), { kind: "produces" });
      for (const x of mine.documents) edge(ri, at("document", x), { kind: "produces" });
      for (const x of [...new Set(r.reads)].sort(byString)) edge(ri, at("record", x), { kind: "reads" });
    }
    // A function agent runs its function's workflows: the role naive due names as each one's runner (engine/due.ts).
    const byId = new Set(roles.map((r) => r.id));
    for (const w of workflows) if (byId.has(`${w.function}-agent`)) edge(at("role", `${w.function}-agent`), at("workflow", `${w.function}/${w.id}`), { kind: "runs" });
    for (const d of dependsOn) edge(at("role", d.from), at("role", d.to), { kind: "depends-on", evidence: d.evidence });
    const on = (rows: readonly GraphLink[], kind: GraphNode["kind"], edgeKind: "uses" | "measures" | "raises" | "follows" | "governed-by") => {
      for (const row of rows) for (const id of [...row.elements].sort(byElement)) if (used.has(id)) edge(at("element", id), at(kind, row.id), { kind: edgeKind });
    };
    on(skills, "skill", "uses");
    on(tools, "tool", "uses");
    on(measures, "measure", "measures");
    on(decisionClasses, "decision-class", "raises");
    on(practices, "practice", "follows");
    on(controls, "control", "governed-by");
    for (const w of workers) if (w.status === "active" && w.element !== null && used.has(w.element)) edge(at("worker", w.id), at("element", w.element), { kind: "deployed-for" });
  });
  const work = new Map<string, ElementWork>();
  for (const [id, f] of facts) work.set(id, { routes: [...f.routes].sort(byString), skills: [...f.skills].sort(byString), classes: [...f.classes].sort(byString) });
  return { graph, index, work };
}

const nodeAt = (g: ElementGraph, i: Graph.NodeIndex): GraphNode => Option.getOrThrow(Graph.getNode(g.graph, i));
const edgeAt = (g: ElementGraph, i: Graph.EdgeIndex): Graph.Edge<GraphEdge> => Option.getOrThrow(Graph.getEdge(g.graph, i));

/**
 * The routes, skills and decision classes of the steps attached to one element (EE-302): its activity and every
 * ancestor, and a function's category for every step of that function. Null when the graph has no such element.
 * The empty work is an element whose steps write, name and raise nothing. Pure.
 */
export function elementWork(g: ElementGraph, ref: string): ElementWork | null {
  const e = elementOf(g, ref);
  if (!e) return null;
  return g.work.get(e.id) ?? { routes: [], skills: [], classes: [] };
}

/** The element an id names: a hierarchy id, a catalog activity id, or a function id for its category. */
export function elementOf(g: ElementGraph, ref: string): ElementNode | undefined {
  const direct = g.index.get(`element:${ref}`);
  if (direct !== undefined) return nodeAt(g, direct) as ElementNode;
  for (const [, n] of Graph.entries(Graph.nodes(g.graph))) if (n.kind === "element" && n.level === 1 && n.function === ref) return n;
  return undefined;
}

const neighbours = (g: ElementGraph, ref: string, direction: "incoming" | "outgoing"): Neighbour[] => {
  const e = elementOf(g, ref);
  if (!e) return [];
  const i = g.index.get(keyOf(e))!;
  return (direction === "incoming" ? Graph.incomingEdges(g.graph, i) : Graph.outgoingEdges(g.graph, i)).map((x) => edgeAt(g, x))
    .flatMap((x): Neighbour[] => (x.data.kind === "feeds" ? [{ element: nodeAt(g, direction === "incoming" ? x.source : x.target) as ElementNode, evidence: x.data.evidence }] : []))
    .sort((a, b) => byElement(a.element.id, b.element.id));
};
/** The elements that feed this one, each with its evidence. */
export const upstream = (g: ElementGraph, ref: string): Neighbour[] => neighbours(g, ref, "incoming");
/** The elements this one feeds, each with its evidence. */
export const downstream = (g: ElementGraph, ref: string): Neighbour[] => neighbours(g, ref, "outgoing");

/** The anatomy neighbours of one element (EE-302): the nodes on its part edges, each list sorted by id. */
export interface ElementNeighbours {
  readonly skills: readonly SkillNode[],
  readonly measures: readonly MeasureNode[],
  readonly decision_classes: readonly DecisionClassNode[],
  readonly tools: readonly ToolNode[],
  readonly workers: readonly WorkerNode[],
  readonly controls: readonly ControlNode[],
  readonly practices: readonly PracticeNode[],
}

/** The skills, measures, decision classes, tools, workers, controls and practices one element reaches along its part edges. */
export function elementNeighbours(g: ElementGraph, ref: string): ElementNeighbours {
  const none = (): ElementNeighbours => ({ skills: [], measures: [], decision_classes: [], tools: [], workers: [], controls: [], practices: [] });
  const element = elementOf(g, ref);
  if (!element) return none();
  const i = g.index.get(keyOf(element));
  if (i === undefined) return none();
  const skills: SkillNode[] = [], measures: MeasureNode[] = [], decisionClasses: DecisionClassNode[] = [], tools: ToolNode[] = [], controls: ControlNode[] = [], practices: PracticeNode[] = [];
  for (const x of Graph.outgoingEdges(g.graph, i).map((e) => edgeAt(g, e))) {
    const n = nodeAt(g, x.target);
    if (x.data.kind === "uses" && n.kind === "skill") skills.push(n);
    else if (x.data.kind === "uses" && n.kind === "tool") tools.push(n);
    else if (x.data.kind === "measures" && n.kind === "measure") measures.push(n);
    else if (x.data.kind === "raises" && n.kind === "decision-class") decisionClasses.push(n);
    else if (x.data.kind === "follows" && n.kind === "practice") practices.push(n);
    else if (x.data.kind === "governed-by" && n.kind === "control") controls.push(n);
  }
  const workers: WorkerNode[] = [];
  for (const x of Graph.incomingEdges(g.graph, i).map((e) => edgeAt(g, e))) {
    if (x.data.kind !== "deployed-for") continue;
    const n = nodeAt(g, x.source);
    if (n.kind === "worker") workers.push(n);
  }
  const byId = <T extends { readonly id: string }>(rows: T[]): T[] => rows.sort((a, b) => byString(a.id, b.id));
  return { skills: byId(skills), measures: byId(measures), decision_classes: byId(decisionClasses), tools: byId(tools), workers: byId(workers), controls: byId(controls), practices: byId(practices) };
}

/** Each route node's record types, or the route itself when it resolves to none, and who reads and writes it. */
const routeUse = (g: ElementGraph) => {
  const out: { route: string, keys: string[], records: string[], readers: string[], writers: string[] }[] = [];
  for (const [i, n] of Graph.entries(Graph.nodes(g.graph))) {
    if (n.kind !== "route") continue;
    const records = Graph.outgoingEdges(g.graph, i).map((x) => edgeAt(g, x)).filter((x) => x.data.kind === "resolves").map((x) => nodeAt(g, x.target).id);
    const readers: string[] = [], writers: string[] = [];
    for (const x of Graph.incomingEdges(g.graph, i).map((y) => edgeAt(g, y))) {
      const w = nodeAt(g, x.source).id;
      if (x.data.kind === "reads") readers.push(w);
      else if (x.data.kind === "listens") readers.push(`${w} (trigger)`);
      else if (x.data.kind === "writes") writers.push(`${w}#${x.data.step}`);
    }
    out.push({ route: n.id, keys: records.length ? records : [`route:${n.id}`], records, readers: [...new Set(readers)].sort(byString), writers: [...new Set(writers)].sort(byString) });
  }
  return out;
};
/** Routes some workflow reads or is triggered by that no workflow writes: inputs a person, an intake or an outside source must give. */
export function unfed(g: ElementGraph): LooseRoute[] {
  const use = routeUse(g);
  const written = new Set(use.filter((u) => u.writers.length).flatMap((u) => u.keys));
  return use.filter((u) => u.readers.length && !u.keys.some((k) => written.has(k))).map((u) => ({ route: u.route, records: u.records, by: u.readers }));
}
/** Routes some workflow writes that no workflow reads or is triggered by. */
export function unread(g: ElementGraph): LooseRoute[] {
  const use = routeUse(g);
  const read = new Set(use.filter((u) => u.readers.length).flatMap((u) => u.keys));
  return use.filter((u) => u.writers.length && !u.keys.some((k) => read.has(k))).map((u) => ({ route: u.route, records: u.records, by: u.writers }));
}

/** Every node and edge, by key, in index order: the graph as JSON. */
export function toJson(g: ElementGraph): { nodes: (GraphNode & { key: string })[], edges: ({ from: string, to: string } & GraphEdge)[] } {
  return {
    nodes: [...Graph.values(Graph.nodes(g.graph))].map((n) => ({ key: keyOf(n), ...n })),
    edges: [...Graph.values(Graph.edges(g.graph))].map((e) => ({ from: keyOf(nodeAt(g, e.source)), to: keyOf(nodeAt(g, e.target)), ...e.data })),
  };
}

/** The subgraph of the nodes that pass, as Mermaid, or only the edges into and out of one of them. */
const mermaidOf = (g: ElementGraph, pass: Predicate.Predicate<GraphNode>, focus: GraphNode | undefined, label: NonNullable<Graph.MermaidOptions<GraphNode, GraphEdge>["nodeLabel"]>): string => {
  const nodes = [...Graph.entries(Graph.nodes(g.graph))].filter(([, n]) => pass(n)).map(([i]) => i);
  const keep = focus === undefined ? undefined : g.index.get(keyOf(focus));
  const sub = Graph.inducedSubgraph(g.graph, nodes);
  const near = keep === undefined ? sub : Graph.mutate(sub, (m) => {
    for (const [i, e] of Graph.entries(Graph.edges(m))) if (e.source !== keep && e.target !== keep) Graph.removeEdge(m, i);
    for (const [i] of [...Graph.entries(Graph.nodes(m))]) if (i !== keep && Graph.incomingEdges(m, i).length === 0 && Graph.outgoingEdges(m, i).length === 0) Graph.removeNode(m, i);
  });
  return Graph.toMermaid(near, {
    direction: "LR",
    nodeLabel: label,
    edgeLabel: (e) => (e.kind === "feeds" ? [...new Set(e.evidence.map((f) => f.record ?? f.wrote))].sort(byString).join(", ")
      : e.kind === "depends-on" ? [...new Set(e.evidence.map((d) => d.record))].sort(byString).join(", ") : e.kind),
  });
};

/** The feeds graph between functions as Mermaid, or only the edges into and out of one function. */
export function functionMermaid(g: ElementGraph, only?: string): string {
  return mermaidOf(g, (n) => n.kind === "element" && n.level === 1, only === undefined ? undefined : elementOf(g, only), (n) => (n.kind === "element" ? n.function ?? n.id : n.id));
}

/** The role a role id names, or undefined. */
export function roleOf(g: ElementGraph, id: string): RoleNode | undefined {
  const i = g.index.get(`role:${id}`);
  return i === undefined ? undefined : (nodeAt(g, i) as RoleNode);
}

/** A role it depends on, or that depends on it, with the evidence. */
export interface RoleNeighbour { readonly role: RoleNode, readonly evidence: readonly Dependency[] }
/** One role in the graph: what it depends on, what depends on it, the workflows it runs, its elements by RACI part and its artifacts. */
export interface RoleView {
  readonly role: RoleNode,
  readonly depends_on: readonly RoleNeighbour[],
  readonly depended_on_by: readonly RoleNeighbour[],
  /** The workflows it runs, `<function>/<workflow>`, in order. Empty for every role but a function agent. */
  readonly runs: readonly WorkflowNode[],
  readonly elements: Readonly<Record<Raci, readonly ElementNode[]>>,
  readonly artifacts: readonly ({ readonly kind: "record", readonly id: string } | { readonly kind: "document", readonly id: string, readonly records: readonly string[] })[],
  readonly reads: readonly string[],
}

/** What the graph holds about one role, or undefined when it has no such role. */
export function roleView(g: ElementGraph, id: string): RoleView | undefined {
  const role = roleOf(g, id);
  if (!role) return undefined;
  const i = g.index.get(keyOf(role))!;
  const out = Graph.outgoingEdges(g.graph, i).map((x) => edgeAt(g, x));
  const near = (edges: Graph.Edge<GraphEdge>[], end: "source" | "target"): RoleNeighbour[] => edges
    .flatMap((x): RoleNeighbour[] => (x.data.kind === "depends-on" ? [{ role: nodeAt(g, x[end]) as RoleNode, evidence: x.data.evidence }] : []))
    .sort((a, b) => byString(a.role.id, b.role.id));
  const elements: Record<Raci, ElementNode[]> = { responsible: [], accountable: [], consulted: [], informed: [] };
  for (const x of out) if (x.data.kind === "raci") elements[x.data.raci].push(nodeAt(g, x.target) as ElementNode);
  const records = (d: Graph.NodeIndex) => Graph.outgoingEdges(g.graph, d).map((x) => edgeAt(g, x)).filter((x) => x.data.kind === "reads").map((x) => nodeAt(g, x.target).id).sort(byString);
  return {
    role,
    depends_on: near(out, "target"),
    depended_on_by: near(Graph.incomingEdges(g.graph, i).map((x) => edgeAt(g, x)), "source"),
    runs: out.filter((x) => x.data.kind === "runs").map((x) => nodeAt(g, x.target) as WorkflowNode).sort((a, b) => byString(a.id, b.id)),
    elements,
    artifacts: out.filter((x) => x.data.kind === "produces").map((x) => {
      const n = nodeAt(g, x.target);
      return n.kind === "document" ? { kind: "document" as const, id: n.id, records: records(x.target) } : { kind: "record" as const, id: n.id };
    }),
    reads: out.filter((x) => x.data.kind === "reads").map((x) => nodeAt(g, x.target).id).sort(byString),
  };
}

/** Each cycle of depends-on between roles, as its role ids sorted, the cycles sorted. A cycle is reported, never refused. */
export function roleCycles(g: ElementGraph): string[][] {
  const roles = [...Graph.entries(Graph.nodes(g.graph))].filter(([, n]) => n.kind === "role").map(([i]) => i);
  const sub = Graph.inducedSubgraph(g.graph, roles);
  return Graph.stronglyConnectedComponents(sub).filter((c) => c.length > 1)
    .map((c) => c.map((i) => Option.getOrThrow(Graph.getNode(sub, i)).id).sort(byString))
    .sort((a, b) => byString(a.join(), b.join()));
}

/** The depends-on graph between roles as Mermaid, or only the edges into and out of one role. */
export function roleMermaid(g: ElementGraph, only?: string): string {
  return mermaidOf(g, (n) => n.kind === "role", only === undefined ? undefined : roleOf(g, only), (n) => n.id);
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const FUNCTIONS = "packages/naive/src/functions";
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** The `process_group` a SKILL.md's frontmatter names, or null. The same read as `processGroupOf` in
 *  check-pcf-coverage.ts. The engine does not import checks, so the frontmatter read lives here too. */
export const skillProcessGroup = (text: string): string | null => {
  const front = /^---\n([\s\S]*?)\n---/.exec(text)?.[1] ?? "";
  const found = /^process_group:\s*["']?([0-9.]+)["']?\s*$/m.exec(front);
  return found ? found[1] : null;
};

/** The facts the anatomy links are derived from. Workflows, skills, function measures, decision rows and tools. */
export interface FrameworkFacts {
  readonly elements: readonly ElementIn[],
  readonly functions: readonly { readonly id: string, readonly category: string }[],
  readonly workflows: readonly GraphWorkflow[],
  readonly skills: readonly { readonly id: string, readonly function: string, readonly processGroup: string | null }[],
  readonly functionMeasures: readonly { readonly function: string, readonly measures: readonly string[] }[],
  readonly decisionRows: readonly { readonly function: string, readonly classes: readonly string[] }[],
  readonly tools: readonly GraphLink[],
}

/** The skill, measure, decision-class and tool links (EE-302). Pure. A step's skill, measures and raised classes
 *  attach to every element that step is attached to. A skill's process group and a tool's process groups attach to
 *  that element only. A function's measures and decision classes attach to its category. */
export function frameworkLinks(facts: FrameworkFacts): Pick<GraphInput, "skills" | "measures" | "decisionClasses" | "tools"> {
  const parent = new Map(facts.elements.map((e) => [e.id, e.parent]));
  const chain = (id: string): string[] => {
    const out: string[] = [];
    for (let cur: string | null | undefined = id; cur && !out.includes(cur); cur = parent.get(cur) ?? null) out.push(cur);
    return out;
  };
  const categoryOf = new Map(facts.functions.map((f) => [f.id, f.category]));
  const attached = (w: GraphWorkflow, s: GraphWorkflow["steps"][number]): string[] => {
    const category = categoryOf.get(w.function);
    return [...new Set([...(s.activity ? chain(s.activity) : []), ...(category ? [category] : [])])];
  };
  const skills = new Map<string, { function: string, elements: Set<string> }>();
  const touch = (id: string, fn: string, element?: string) => {
    const cur = skills.get(id) ?? { function: fn, elements: new Set<string>() };
    if (element) cur.elements.add(element);
    skills.set(id, cur);
  };
  const bag = () => new Map<string, Set<string>>();
  const measures = bag(), classes = bag();
  const add = (m: Map<string, Set<string>>, id: string, element: string) => { const set = m.get(id) ?? new Set<string>(); set.add(element); m.set(id, set); };
  for (const s of facts.skills) { touch(s.id, s.function); if (s.processGroup) touch(s.id, s.function, s.processGroup); }
  for (const row of facts.functionMeasures) { const category = categoryOf.get(row.function); if (category) for (const id of row.measures) add(measures, id, category); }
  for (const row of facts.decisionRows) { const category = categoryOf.get(row.function); if (category) for (const id of row.classes) add(classes, id, category); }
  for (const w of facts.workflows) {
    const mine = new Set<string>();
    for (const s of w.steps) for (const e of attached(w, s)) mine.add(e);
    for (const id of w.measures ?? []) for (const e of mine) add(measures, id, e);
    for (const s of w.steps) {
      const at = attached(w, s);
      if (s.skill) for (const e of at) touch(s.skill, w.function, e);
      for (const id of s.raises ?? []) for (const e of at) add(classes, id, e);
    }
  }
  const links = (m: Map<string, Set<string>>): GraphLink[] => [...m.entries()].sort(([a], [b]) => byString(a, b)).map(([id, set]) => ({ id, elements: [...set].sort(byElement) }));
  return {
    skills: [...skills.entries()].sort(([a], [b]) => byString(a, b)).map(([id, s]) => ({ id, function: s.function, elements: [...s.elements].sort(byElement) })),
    measures: links(measures),
    decisionClasses: links(classes),
    tools: [...facts.tools].sort((a, b) => byString(a.id, b.id)).map((t) => ({ id: t.id, elements: [...new Set(t.elements)].sort(byElement) })),
  };
}

/** The workers of one business, from operations/workers/*.json. A file that is not an object is skipped. `element`
 *  is read when the record names one. The worker schema does not have the field yet (not built). */
export const readWorkers = Effect.fn("readWorkers")(function* (dir: string): Effect.fn.Return<GraphWorker[], NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const folder = join(dir, "operations/workers");
  if (!(yield* fs.isDirectory(folder))) return [];
  const out: GraphWorker[] = [];
  for (const name of yield* fs.list(folder)) {
    if (!name.endsWith(".json")) continue;
    const value = yield* readJson(join(folder, name)).pipe(Effect.orElseSucceed(() => null));
    if (!isObject(value) || typeof value.id !== "string") continue;
    out.push({ id: value.id, role: typeof value.role === "string" ? value.role : "", status: typeof value.status === "string" ? value.status : "", element: typeof value.element === "string" ? value.element : null });
  }
  return out.sort((a, b) => byString(a.id, b.id));
});

/** The input for the shipped function modules: PCF 8.0, the activity catalog, every workflow, the route table, the role
 *  library, the document catalog, the anatomy links and the element-anatomy records' practices and controls (EE-302).
 *  Workers stay empty here: they belong to one business. */
export const shippedInput = Effect.fn("shippedInput")(function* (): Effect.fn.Return<GraphInput, NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const pcf: Pcf = yield* readPcf();
  const catalog: ActivityCatalog = yield* readCatalog();
  const departments = yield* readJson(naivePath(`${FUNCTIONS}/departments.json`));
  const functions = (isObject(departments) && Array.isArray(departments.departments) ? departments.departments.filter(isObject) : [])
    .flatMap((d) => (typeof d.id === "string" && isObject(d.apqc) && typeof d.apqc.id === "string" ? [{ id: d.id, category: d.apqc.id }] : []));
  const parentOf = (id: string): string | null => { const p = id.split("."); return p.length === 2 ? (p[1] === "0" ? null : `${p[0]}.0`) : p.slice(0, -1).join("."); };
  const levels = new Map(pcf.elements.map((e) => [e.id, e.level]));
  const elements: ElementIn[] = [
    ...pcf.elements.map((e) => ({ id: e.id, name: e.name, level: e.level, parent: parentOf(e.id) })),
    ...catalog.activities.map((a) => { const parent = a.process ?? a.process_group; return { id: a.id, name: a.statement, level: (levels.get(parent) ?? 2) + 1, parent }; }),
  ];
  const workflows: GraphWorkflow[] = [];
  const skillFacts: FrameworkFacts["skills"][number][] = [];
  const functionMeasures: FrameworkFacts["functionMeasures"][number][] = [];
  const decisionRows: FrameworkFacts["decisionRows"][number][] = [];
  for (const f of functionIds()) {
    const spec = functionAgent(f);
    const manifest = yield* readJson(join(spec.module, "function.json"));
    functionMeasures.push({ function: f, measures: strings(isObject(manifest) ? manifest.measures : null) });
    const decisions = yield* readJson(join(spec.module, "decisions.json")).pipe(Effect.orElseSucceed(() => null));
    const classes = isObject(decisions) ? (Array.isArray(decisions.rows) ? decisions.rows : []).flatMap((row) => (isObject(row) && typeof row.class === "string" ? [row.class] : [])) : [];
    decisionRows.push({ function: f, classes });
    for (const skill of spec.skills) {
      const rel = skill.path.replace(/^\/function\//, "").replace(/\/$/, "");
      skillFacts.push({ id: skill.name, function: f, processGroup: skillProcessGroup(yield* fs.readText(join(spec.module, rel, "SKILL.md"))) });
    }
    for (const w of spec.workflows) workflows.push((yield* readJson(join(spec.module, "workflows", `${w}.json`))) as GraphWorkflow);
  }
  const toolsJson = yield* readJson(naivePath(`${FUNCTIONS}/tools.json`));
  const toolFacts: GraphLink[] = isObject(toolsJson) && Array.isArray(toolsJson.tools)
    ? toolsJson.tools.flatMap((t) => (isObject(t) && typeof t.id === "string" ? [{ id: t.id, elements: strings(t.process_groups) }] : []))
    : [];
  return {
    elements, functions, workflows, records: resolveRecords(workflows), ...shippedRoles(),
    ...frameworkLinks({ elements, functions, workflows, skills: skillFacts, functionMeasures, decisionRows, tools: toolFacts }),
    workers: [], ...anatomyLinks((yield* loadAnatomy).rows.map((r) => r.record)),
  };
});

/** The practices and controls the element-anatomy records name, each with the elements that name it. A practice is keyed
 *  by the file it names, so two elements following one framework share one node. A control is built when the control
 *  catalog says so. Pure. */
export function anatomyLinks(records: readonly Pick<ElementAnatomy, "element" | "practices" | "controls">[]): { practices: GraphLink[], controls: GraphControl[] } {
  const practices = new Map<string, Set<string>>(), controls = new Map<string, Set<string>>();
  const put = (m: Map<string, Set<string>>, id: string, element: string) => { const set = m.get(id) ?? new Set<string>(); set.add(element); m.set(id, set); };
  for (const r of records) {
    for (const p of r.practices) put(practices, p.ref, r.element);
    for (const c of r.controls) put(controls, c.id, r.element);
  }
  const rows = (m: Map<string, Set<string>>) => [...m.entries()].sort(([a], [b]) => byString(a, b)).map(([id, set]) => ({ id, elements: [...set].sort(byElement) }));
  return { practices: rows(practices), controls: rows(controls).map((c) => ({ ...c, built: CONTROL_STATE[c.id as ControlId] === "built" })) };
}

let cachedGraph: ElementGraph | undefined;
/** The shipped element graph, built once per process. The read is an Effect; the graph after it is pure. */
export const shippedGraph = Effect.fnUntraced(function* (): Effect.fn.Return<ElementGraph, NaiveError, "naive/VentureFs"> {
  if (cachedGraph) return cachedGraph;
  cachedGraph = buildGraph(yield* shippedInput());
  return cachedGraph;
});

/** The input narrowed to the functions a business lists: their categories, their workflows and the routes those name,
 *  and the roles linked to an element under one of them, each keeping only those links. A role the library links to no
 *  element is kept. Pure. */
export function narrowTo(input: GraphInput, listed: readonly string[]): GraphInput {
  const keep = new Set(listed);
  const functions = input.functions.filter((f) => keep.has(f.id));
  const categories = new Set(functions.map((f) => f.category));
  const parent = new Map(input.elements.map((e) => [e.id, e.parent]));
  const categoryOf = (id: string): string => { let at = id; for (let p = parent.get(at); p; p = parent.get(at)) at = p; return at; };
  const workflows = input.workflows.filter((w) => keep.has(w.function));
  const patterns = new Set(workflows.flatMap((w) => [...(w.reads ?? []), ...(w.trigger.route ? [w.trigger.route] : []), ...w.steps.flatMap((s) => s.writes ?? [])]));
  const roles = input.roles?.flatMap((r) => {
    const pcf = r.pcf.filter((p) => categories.has(categoryOf(p.id)));
    return r.pcf.length && !pcf.length ? [] : [{ ...r, pcf }];
  });
  const under = (id: string) => categories.has(categoryOf(id));
  const links = <T extends GraphLink>(rows: readonly T[] | undefined): T[] => (rows ?? []).flatMap((row) => {
    if (!row.elements.length) return [row];
    const elements = row.elements.filter(under);
    return elements.length ? [{ ...row, elements }] : [];
  });
  const skills = (input.skills ?? []).flatMap((row) => {
    if (!keep.has(row.function)) return [];
    if (!row.elements.length) return [row];
    const elements = row.elements.filter(under);
    return elements.length ? [{ ...row, elements }] : [];
  });
  const workers = (input.workers ?? []).filter((w) => w.element === null || under(w.element));
  return {
    ...input, functions, workflows, records: Object.fromEntries(Object.entries(input.records).filter(([k]) => patterns.has(k))),
    skills, measures: links(input.measures), decisionClasses: links(input.decisionClasses), tools: links(input.tools),
    workers, practices: links(input.practices), controls: links(input.controls), ...(roles ? { roles } : {}),
  };
}

/** The role library as graph roles, each artifact resolved through artifactKind (an unknown one is left out, and
 *  check-roles.ts reports it), and each document kind's sources. */
export function shippedRoles(): Pick<GraphInput, "roles" | "documents"> {
  const model = readDataModel(), c = documentCatalog();
  const roles = [...loadRoles().values()].map((r): GraphRole => ({
    id: r.id, name: r.name, kind: r.kind, pcf: r.pcf ?? [], reads: r.reads ?? [],
    artifacts: (r.artifacts ?? []).filter((a) => artifactKind(a as ArtifactRef, { model, catalog: c }).kind !== "unknown") as ArtifactRef[],
  }));
  return { roles, documents: kindRecordTypes(c, recordPaths(model.records)) };
}

/** The record types each route pattern the workflows name resolves to in the route table. `*` and `[id]` stand for one segment. */
export function resolveRecords(workflows: readonly GraphWorkflow[]): Record<string, string[]> {
  const table = routes().flatMap((r) => (r.kind === "record" && r.record ? [{ route: r.route, record: r.record }] : []));
  const out: Record<string, string[]> = {};
  const patterns = new Set(workflows.flatMap((w) => [...(w.reads ?? []), ...(w.trigger.route ? [w.trigger.route] : []), ...w.steps.flatMap((s) => s.writes ?? [])]));
  for (const p of patterns) {
    const exact = table.filter((r) => r.route === p);
    const hits = exact.length ? exact : table.filter((r) => routeMatches(p, r.route) || routeMatches(r.route, p));
    out[p] = [...new Set(hits.map((r) => r.record))].sort(byString);
  }
  return out;
}

const evidenceLine = (f: Feed): string => `${f.writer}#${f.step} writes ${f.wrote}, ${f.via === "trigger" ? "which starts" : "read by"} ${f.reader}${f.via === "trigger" ? ` (on ${f.read})` : ` as ${f.read}`}${f.record ? ` [${f.record}]` : ""}`;
const label = (e: ElementNode): string => `${e.id}${e.level === 1 && e.function ? ` (${e.function})` : ""} ${e.level === 1 ? "" : e.name}`.trim();

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const flag = (name: string): string | undefined => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
  const usage = "usage: node packages/naive/src/engine/element-graph.ts [--venture <dir>] [--function <id> | --element <id> | --role <id>] [--json] [--mermaid]";
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const valued = ["--function", "--element", "--role", "--venture"];
    const known = new Set([...valued, "--json", "--mermaid"]);
    const stray = args.filter((a, i) => !known.has(a) && !valued.includes(args[i - 1]));
    const fn = flag("--function"), el = flag("--element"), ro = flag("--role");
    if (stray.length || valued.some((v) => args.includes(v) && !flag(v)) || (ro !== undefined && (fn !== undefined || el !== undefined))) return yield* new CannotRun({ message: usage });
    if (fn && !functionIds().includes(fn as never)) return yield* new CannotRun({ message: `no function ${fn}: one of ${functionIds().join(", ")}` });
    const venture = flag("--venture");
    const listed = venture === undefined ? null : functionsOf(venture);
    if (listed !== null && !listed.length) return yield* new CannotRun({ message: `${venture}/venture.json lists no function in departments` });
    if (listed !== null && fn && !listed.includes(fn)) return yield* new CannotRun({ message: `the business does not list ${fn} in venture.json departments: it lists ${listed.join(", ")}` });
    const shipped = yield* shippedInput();
    const withWorkers = { ...shipped, workers: venture === undefined ? shipped.workers ?? [] : yield* readWorkers(venture) };
    const g = buildGraph(listed === null ? withWorkers : narrowTo(withWorkers, listed));
    if (ro !== undefined) {
      const v = roleView(g, ro);
      if (!v) return yield* new CannotRun({ message: `no role ${ro} in the role library (packages/naive/src/roles/)` });
      if (args.includes("--mermaid")) { console.log(roleMermaid(g, ro)); return; }
      const cycles = roleCycles(g);
      if (args.includes("--json")) { console.log(JSON.stringify({ ...v, cycles }, null, 2)); return; }
      const because = (d: Dependency) => `${d.record}${d.document ? ` (source of ${d.document})` : ""}`;
      console.log(`${v.role.id} (${v.role.role_kind}) ${v.role.name}`);
      for (const [title, list] of [["Depends on", v.depends_on], ["Depended on by", v.depended_on_by]] as const) {
        console.log(`\n${title} (${list.length}):`);
        for (const n of list) console.log(`  ${n.role.id}  ${n.evidence.map(because).join(", ")}`);
      }
      console.log(`\nRuns (${v.runs.length}):`);
      for (const w of v.runs) console.log(`  ${w.id}  ${w.title}`);
      console.log("\nElements:");
      for (const [raci, list] of Object.entries(v.elements)) if (list.length) console.log(`  ${raci}: ${list.map(label).join("; ")}`);
      console.log(`\nArtifacts (${v.artifacts.length}):`);
      for (const a of v.artifacts) console.log(a.kind === "record" ? `  record type ${a.id}` : `  document kind ${a.id}, from ${a.records.join(", ") || "no record"}`);
      console.log(`\nReads (${v.reads.length}):${v.reads.length ? ` ${v.reads.join(", ")}` : ""}`);
      console.log(`\nCycles of depends-on across the library (${cycles.length}):`);
      for (const c of cycles) console.log(`  ${c.join(", ")}`);
      return;
    }
    if (args.includes("--mermaid")) { console.log(functionMermaid(g, fn)); return; }
    const ref = el ?? fn;
    if (ref !== undefined) {
      const e = elementOf(g, ref);
      if (!e) return yield* new CannotRun({ message: `no element ${ref} in the graph: name a function, an APQC hierarchy id a workflow reaches, or a catalog activity a step performs` });
      const up = upstream(g, ref), down = downstream(g, ref), near = elementNeighbours(g, ref);
      const routesOf = (w: string) => w.split(/[#\s]/)[0];
      const mine = (l: LooseRoute[]) => (fn ? l.filter((r) => r.by.some((b) => routesOf(b).startsWith(`${fn}/`))) : []);
      if (args.includes("--json")) { console.log(JSON.stringify({ element: e, upstream: up, downstream: down, neighbours: near, ...(fn ? { unfed: mine(unfed(g)), unread: mine(unread(g)) } : {}) }, null, 2)); return; }
      console.log(label(e));
      for (const [title, list] of [["Fed by", up], ["Feeds", down]] as const) {
        console.log(`\n${title} (${list.length}):`);
        for (const n of list) { console.log(`  ${label(n.element)}`); for (const f of n.evidence) console.log(`    ${evidenceLine(f)}`); }
      }
      const line = (title: string, rows: readonly { readonly id: string }[]) => console.log(`  ${title} (${rows.length}):${rows.length ? ` ${rows.map((r) => r.id).join(", ")}` : ""}`);
      console.log("\nNeighbours:");
      line("skills", near.skills);
      line("measures", near.measures);
      line("decision classes", near.decision_classes);
      line("tools", near.tools);
      line("workers", near.workers);
      line("controls", near.controls);
      line("practices", near.practices);
      if (fn) {
        for (const [title, list] of [["Reads that no workflow writes", mine(unfed(g))], ["Writes that no workflow reads", mine(unread(g))]] as const) {
          console.log(`\n${title} (${list.length}):`);
          for (const r of list) console.log(`  ${r.route}  ${r.by.filter((b) => routesOf(b).startsWith(`${fn}/`)).join(", ")}`);
        }
      }
      return;
    }
    if (args.includes("--json")) { console.log(JSON.stringify({ ...toJson(g), unfed: unfed(g), unread: unread(g) }, null, 2)); return; }
    console.log("Feeds between functions (A feeds B when a route A's workflows write is read by, or starts, a workflow of B):");
    for (const f of toJson(g).edges.filter((x) => x.kind === "feeds" && x.from.match(/^element:\d+\.0$/))) {
      const records = f.kind === "feeds" ? [...new Set(f.evidence.map((x) => x.record ?? x.wrote))].join(", ") : "";
      const name = (k: string) => elementOf(g, k.slice("element:".length))?.function ?? k;
      console.log(`  ${name(f.from)} -> ${name(f.to)}  ${records}`);
    }
    for (const [title, list] of [["Routes read that no workflow writes", unfed(g)], ["Routes written that no workflow reads", unread(g)]] as const) {
      console.log(`\n${title} (${list.length}):`);
      for (const r of list) console.log(`  ${r.route}  ${r.by.join(", ")}`);
    }
  });
  await runMain(program);
}
