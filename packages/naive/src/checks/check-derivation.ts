#!/usr/bin/env node
// Checks that every spec-level record traces to the record above it (EE-264), after the bidirectional traceability
// of ISO/IEC/IEEE 29148: the chain goals to requirements to product capabilities, with the bets and the
// pre-registrations beside it. A child names its parent, the parent is there, and the two do not contradict.
//
//   node packages/naive/src/checks/check-derivation.ts <workspace or venture dir> [--json]
//
// The chain is declared once, as data. DERIVATION below is the table of links: the child record type, the field
// that names its parents, the parent record type, how a reference resolves, and the rules the link is held to.
// SPEC_TYPES reads each record type's own status words as one of four stages, so no rule below names a record type
// or a status, and a new link is a row in the table. The reading names one type: goals are the only spec records
// with held drafts, and a goal reference may name a measure, which the goal ledger's own goalOfRef resolves.
//
// Errors (exit 1):
//   missing   a child that names a parent this venture does not have
//   gone      a child that is not itself gone standing on a parent that was dropped, superseded, refuted,
//             withdrawn or retired: there is nothing left for it to serve
//   cycle     a derivation that runs in a circle
// Warnings:
//   ahead     a child past proposed whose every parent is still only proposed: nobody has adopted what it serves
//   orphan    a record that should derive from something and names nothing
//
// The requirement-to-goal link is check-goals' own rule (requirementProblems), called from here, so that rule is
// written once. Where another checker reports the same broken reference both say so, and the table names it in
// `elsewhere`: check-ventures for a capability's parent, goals and requirements, check-bets for premises and the
// bets a plan tests, check-telos for an exit criterion's measures.
//
// The telos is the goal of kind venture (frameworks/telos renders the foundation/telos route from it), so the chain
// starts there and a product or function goal's parent is the telos-to-goal link. Not built: no field of a goal
// names the mission or the vision (EE-283 record types) it serves, so neither is a link here; nothing reads the
// chain downward (a met goal whose requirements are unfinished), and a goal nothing derives from is not reported.
//
// It writes nothing. Reading is an Effect through VentureFs (EE-125) and the rules are pure (derivationProblems),
// so the test runs them on records with no venture on disk.

import { Effect } from "effect";
import { join } from "node:path";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { allGoals } from "../engine/goals.ts";
import { readDataModel, venturePaths } from "../records/index.ts";
import type { Goal, Requirement } from "../records/types/records.d.ts";
import { goalOfRef, requirementProblems, venturesIn, type Problems } from "./check-goals.ts";

/** Where a record stands, in words every spec-level type can be read into. */
export type Stage = "proposed" | "open" | "done" | "gone";

/** One record type in the chain: its status words as stages, the stage of a record that has none, and its noun. */
export interface SpecTypeRule {
  readonly stages: Readonly<Record<string, Stage>>,
  readonly unset: Stage,
  readonly noun: string,
}

/**
 * The spec-level record types, each with its own status words read as stages. A held draft counts as proposed
 * whatever it says, because no person has adopted it. A requirement carries no status: it holds or it does not.
 */
export const SPEC_TYPES = Object.freeze({
  goal: {
    noun: "goal",
    unset: "proposed",
    stages: { proposed: "proposed", active: "open", met: "done", missed: "done", dropped: "gone", superseded: "gone" },
  },
  requirement: { noun: "requirement", unset: "open", stages: {} },
  "product-capability": {
    noun: "capability",
    unset: "open",
    stages: { building: "open", live: "done", retired: "gone" },
  },
  bet: {
    noun: "bet",
    unset: "proposed",
    stages: { proposed: "proposed", registered: "open", supported: "done", weakened: "open", refuted: "gone", superseded: "gone", withdrawn: "gone" },
  },
  "pre-registration": {
    noun: "plan",
    unset: "proposed",
    stages: { draft: "proposed", registered: "open", judged: "done", superseded: "gone", withdrawn: "gone" },
  },
  "exit-criteria": { noun: "exit criteria", unset: "open", stages: {} },
}) satisfies Readonly<Record<string, SpecTypeRule>>;

/** A record type the table names. A link may only name one of these, which the compiler holds it to. */
export type SpecType = keyof typeof SPEC_TYPES;

/** The rules a link can be held to. A cycle is a property of the whole graph, so it is not one of these. */
export type Rule = "missing" | "gone" | "ahead" | "orphan";

/** One derivation link: which record type derives from which, through which field, and what is checked here. */
export interface Link {
  readonly child: SpecType,
  readonly field: string,
  readonly parent: SpecType,
  /** id: the field holds parent ids. goal-or-measure: a goal id, goal/measure, or a bare measure id (goalOfRef). */
  readonly refs: "id" | "goal-or-measure",
  readonly rules: readonly Rule[],
  /** The words for a message: "a requirement derives from a goal". */
  readonly verb: string,
  /** When the orphan rule applies: a child whose field holds one of these values should name a parent. */
  readonly expected_when?: { readonly field: string, readonly in: readonly string[], readonly why: string },
  /** The checker, or the function called from here, that reports what this link's rules leave out. */
  readonly elsewhere?: string,
  /** Reported by that checker's own code, called from here instead of by the rules below. */
  readonly delegate?: "requirementProblems",
}

/**
 * The chain, declared once. Every spec-level link is a row, the ones another checker owns included, so a reader
 * sees the whole chain and where each link is checked.
 */
export const DERIVATION: readonly Link[] = Object.freeze([
  {
    child: "goal", field: "parent", parent: "goal", refs: "id", verb: "serves",
    rules: ["gone", "ahead", "orphan"],
    expected_when: { field: "kind", in: ["product", "function"], why: "a product or a function goal serves a venture goal" },
    elsewhere: "packages/naive/src/checks/check-goals.ts reports a parent that is missing, is itself or cycles",
  },
  {
    child: "requirement", field: "derives_from", parent: "goal", refs: "goal-or-measure", verb: "derives from",
    rules: ["ahead"], delegate: "requirementProblems",
    elsewhere: "packages/naive/src/checks/check-goals.ts requirementProblems, called from here, reports a goal that is missing, held as a draft, dropped or superseded",
  },
  {
    child: "product-capability", field: "parent", parent: "product-capability", refs: "id", verb: "sits under",
    rules: ["missing"],
    elsewhere: "packages/naive/src/checks/check-ventures.ts reports a parent that is no category, belongs to another product, loops, or is retired over a capability that is not",
  },
  {
    child: "product-capability", field: "goals", parent: "goal", refs: "goal-or-measure", verb: "serves",
    rules: ["missing", "gone", "ahead", "orphan"],
    expected_when: { field: "kind", in: ["capability"], why: "a capability serves at least one goal (EE-228)" },
    elsewhere: "packages/naive/src/checks/check-ventures.ts reports a goal or a measure the venture does not have",
  },
  {
    child: "product-capability", field: "requirements", parent: "requirement", refs: "id", verb: "meets",
    rules: ["missing"],
    elsewhere: "packages/naive/src/checks/check-ventures.ts reports a requirement the venture does not have; a requirement carries no status, so there is no stage to contradict",
  },
  {
    child: "bet", field: "premises", parent: "bet", refs: "id", verb: "rests on",
    rules: ["ahead"],
    elsewhere: "packages/naive/src/checks/check-bets.ts reports a premise that is missing or cycles, and a bet reported supported while a premise of it is weakened or refuted",
  },
  {
    child: "pre-registration", field: "tests", parent: "bet", refs: "id", verb: "tests",
    rules: [],
    elsewhere: "packages/naive/src/checks/check-bets.ts reports a bet a plan names in tests and does not have; a plan that refuted its bet is the method working, so a gone parent is no error here",
  },
  {
    child: "exit-criteria", field: "criteria.serves", parent: "goal", refs: "goal-or-measure", verb: "serves",
    rules: [],
    elsewhere: "packages/naive/src/checks/check-telos.ts reports an exit criterion that serves an unknown measure",
  },
]);

/** One record read for the rules: what it is, where it is, and whether it is still waiting as a held draft. */
export interface SpecRecord {
  readonly type: SpecType,
  readonly id: string,
  readonly file: string,
  readonly draft: boolean,
  readonly record: Readonly<Record<string, unknown>>,
}
/** What the rules read for one venture. */
export interface DerivationInputs { readonly venture: string, readonly records: readonly SpecRecord[] }

/**
 * The stage a record stands at: a held draft is proposed, a type with no status words of its own is always at its
 * `unset` stage, and a status its type does not know is read as proposed.
 */
export function stageOf(r: SpecRecord): Stage {
  if (r.draft) return "proposed";
  const rule: SpecTypeRule = SPEC_TYPES[r.type];
  const words: Readonly<Record<string, Stage>> = rule.stages;
  if (!Object.keys(words).length) return rule.unset;
  const status = r.record.status;
  if (typeof status !== "string") return rule.unset;
  return words[status] ?? "proposed";
}

const descend = (values: readonly unknown[], segment: string): unknown[] => {
  const out: unknown[] = [];
  for (const v of values) {
    if (Array.isArray(v)) out.push(...descend(v, segment));
    else if (typeof v === "object" && v !== null) {
      const next = (v as Record<string, unknown>)[segment];
      if (next !== undefined && next !== null) out.push(next);
    }
  }
  return out;
};

/**
 * The references a record holds at a link's field: a string, an array of strings, or the same field inside an array
 * of objects (criteria.serves). A field a record does not hold gives none.
 */
export function refsAt(record: unknown, field: string): string[] {
  let values: unknown[] = [record];
  for (const segment of field.split(".")) values = descend(values, segment);
  return values.flatMap((v) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : typeof v === "string" ? [v] : []));
}

/** The goals as the goal ledger's rules read them, so this check and check-goals resolve a reference the same way. */
const goalRecords = (records: readonly SpecRecord[]) =>
  records.filter((r) => r.type === "goal").map((r) => ({ goal: r.record as unknown as Goal, file: r.file, draft: r.draft }));

/** Everything wrong with one venture's derivations. Pure. */
export function derivationProblems(i: DerivationInputs): Problems {
  const errors: string[] = [], warnings: string[] = [];
  const goals = goalRecords(i.records);
  const byType = (type: SpecType) => i.records.filter((r) => r.type === type);
  const at = (r: SpecRecord) => `${i.venture}/${r.file}`;

  /** The record a reference names, or null when this venture does not have it. */
  const resolve = (link: Link, ref: string): SpecRecord | null => {
    if (link.refs === "goal-or-measure") {
      const found = goalOfRef(ref, goals);
      return found ? byType("goal").find((r) => r.id === found.goal.id) ?? null : null;
    }
    return byType(link.parent).find((r) => r.id === ref) ?? null;
  };

  const edges: { from: string, to: string }[] = [];
  for (const link of DERIVATION) {
    const parentNoun = SPEC_TYPES[link.parent].noun, childNoun = SPEC_TYPES[link.child].noun;
    for (const child of byType(link.child)) {
      const refs = refsAt(child.record, link.field);
      const expected = link.expected_when;
      if (link.rules.includes("orphan") && !refs.length && expected && expected.in.includes(String(child.record[expected.field])))
        warnings.push(`${at(child)}: ${childNoun} ${child.id} ${link.verb} no ${parentNoun}: ${expected.why}`);
      const found: SpecRecord[] = [];
      for (const ref of refs) {
        const parent = resolve(link, ref);
        if (!parent) {
          if (link.rules.includes("missing")) errors.push(`${at(child)}: ${link.verb} ${ref}, which is no ${parentNoun} of this venture`);
          continue;
        }
        found.push(parent);
        edges.push({ from: `${link.child}:${child.id}`, to: `${link.parent}:${parent.id}` });
        if (link.rules.includes("gone") && stageOf(parent) === "gone" && stageOf(child) !== "gone") {
          const replaced = parent.record.superseded_by;
          const next = typeof replaced === "string" ? `: point it at ${replaced} or drop it` : ": nothing is left for it to serve";
          errors.push(`${at(child)}: ${link.verb} the ${parentNoun} ${parent.id}, which is ${String(parent.record.status)}${next}`);
        }
      }
      if (link.rules.includes("ahead") && found.length && found.every((p) => stageOf(p) === "proposed") && !["proposed", "gone"].includes(stageOf(child)))
        warnings.push(`${at(child)}: ${childNoun} ${child.id} ${link.verb} ${found.map((p) => p.id).join(", ")}, which nobody has adopted yet`);
    }
  }

  // A derivation that runs in a circle, over every link in the table: the graph is the only place a cycle shows.
  const out = new Map<string, string[]>();
  for (const e of edges) out.set(e.from, [...(out.get(e.from) ?? []), e.to]);
  const seen = new Set<string>(), reported = new Set<string>();
  const walk = (node: string, path: string[]): void => {
    const here = path.indexOf(node);
    if (here !== -1) {
      const ring = path.slice(here);
      const key = [...ring].sort().join("|");
      if (!reported.has(key)) { reported.add(key); errors.push(`${i.venture}: the derivation of ${node} runs in a circle: ${[...ring, node].join(" -> ")}`); }
      return;
    }
    if (seen.has(node)) return;
    seen.add(node);
    for (const next of out.get(node) ?? []) walk(next, [...path, node]);
  };
  for (const node of out.keys()) walk(node, []);

  // The link another checker's own rule owns: check-goals' requirementProblems, called here so it is written once.
  // Its derives_from is read through refsAt, so a file that is missing the field is reported and never throws.
  const delegated: Problems = DERIVATION.some((l) => l.delegate === "requirementProblems")
    ? requirementProblems({
      venture: i.venture,
      goals,
      requirements: byType("requirement").map((r) => ({ rec: { ...r.record, derives_from: refsAt(r.record, "derives_from") } as unknown as Requirement, file: r.file })),
    })
    : { errors: [], warnings: [] };
  return { errors: [...errors, ...delegated.errors], warnings: [...warnings, ...delegated.warnings] };
}

/** A record type's folders inside a venture, from the data model, so no path is spelled out here. */
export function foldersOf(type: SpecType): string[] {
  const record = readDataModel().records.find((r) => r.id === type);
  return venturePaths(record).filter((p) => p.endsWith("/*.json")).map((p) => p.slice(0, -"/*.json".length));
}

const hasId = (v: unknown): v is Record<string, unknown> & { id: string } =>
  typeof v === "object" && v !== null && typeof (v as { id?: unknown }).id === "string";

/** Every spec-level record one venture holds. Goals are the only type with held drafts, which count as proposed. */
export const recordsOf = Effect.fn("recordsOf")(function* (dir: string, venture: string): Effect.fn.Return<DerivationInputs, NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const records: SpecRecord[] = [];
  for (const type of Object.keys(SPEC_TYPES) as SpecType[]) {
    if (type === "goal") {
      for (const g of yield* allGoals(dir)) records.push({ type, id: g.goal.id, file: g.file, draft: g.draft, record: g.goal as unknown as Record<string, unknown> });
      continue;
    }
    for (const rel of foldersOf(type)) {
      const folder = ventureFile(dir, rel);
      if (!(yield* fs.isDirectory(folder))) continue;
      for (const name of (yield* fs.list(folder)).filter((f) => f.endsWith(".json")).sort()) {
        const rec = yield* readJson(join(folder, name));
        if (hasId(rec)) records.push({ type, id: rec.id, file: `${rel}/${name}`, draft: false, record: rec });
      }
    }
  }
  return { venture, records };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const [dir] = args.filter((a) => !a.startsWith("--"));
  const json = args.includes("--json");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (!dir) return yield* new CannotRun({ message: "usage: node packages/naive/src/checks/check-derivation.ts <workspace or venture dir> [--json]" });
    const roots = yield* venturesIn(dir);
    if (!roots.length) return yield* new CannotRun({ message: `no venture.json in ${dir} or below it` });
    const errors: string[] = [], warnings: string[] = [];
    let records = 0;
    for (const root of roots) {
      const name = root.slice(dir.length).replace(/^\/+/, "") || ".";
      const inputs = yield* recordsOf(root, name);
      const found = derivationProblems(inputs);
      errors.push(...found.errors);
      warnings.push(...found.warnings);
      records += inputs.records.length;
    }
    if (json) {
      console.log(JSON.stringify({ ok: errors.length === 0, errors, warnings, records, links: DERIVATION.length, ventures: roots.length }, null, 2));
      if (errors.length) process.exitCode = 1;
      return;
    }
    for (const w of warnings) console.warn(`warning: ${w}`);
    if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; return; }
    console.log(`ok  ${records} spec ${records === 1 ? "record" : "records"} in ${roots.length} ${roots.length === 1 ? "venture" : "ventures"}: every one of the ${DERIVATION.length} links holds.`);
  });
  await runMain(program);
}
