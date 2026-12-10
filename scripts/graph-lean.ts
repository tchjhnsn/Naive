// Ties the Lean model of the venture graph's machine (packages/naive/lean/Naive/Graph/Machine.lean) to the
// TypeScript interpreter (packages/naive/src/platform/graph/machine.ts), EE-300. It writes each registered kind's
// table as a Lean term, runs every state, event, guard reading and actor of that table through the TypeScript
// `step`, and writes each result as a Lean `example` proved by `decide`, so `lake build` checks that the Lean model
// gives the same answer.
//
//   node scripts/graph-lean.ts            write the two files below
//   node scripts/graph-lean.ts --check    exit 1 when a committed file differs from a fresh run
//
// A change to a kind's table changes the files, so --check fails until they are regenerated, and the regenerated
// files fail `lake build` unless the Lean model agrees. A kind whose table breaks a rule of `kindProblems` is
// refused and nothing is written.
//
// What a case drives. The Lean model reads a guard by name alone (`g : String -> Bool`) and models the control, not
// the data, so each case runs `stepByGuards`, which is the kind's own table and the real `step` with the guards
// driven by name and with `reduce`, `raises` and `clears` left out. One generator then covers every kind whatever
// its real guards read, and a kind's own guards and reduce are tested by machine-test.ts instead.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { KINDS as LAYER_B } from "../packages/naive/src/engine/kinds/index.ts";
import { REGISTERED as CONFORMANCE } from "../packages/naive/src/platform/graph/conformance.ts";
import { describe, kindProblems } from "../packages/naive/src/platform/graph/machine.ts";
import type { Actor, Authority, Instant, KindId, RegisteredKind, StepCtx, SystemId } from "../packages/naive/src/platform/graph/machine.ts";

export const TABLES = "packages/naive/lean/Naive/Generated/GraphTables.lean";
export const CASES = "packages/naive/lean/Naive/Generated/GraphCases.lean";

/**
 * Every kind with events, from the one list in engine/kinds/index.ts and the conformance fixture. A derived kind (the
 * route) has no events and no rows, so it has no table for the Lean model of the control to check and is left out.
 */
export const KINDS: readonly RegisteredKind[] = [...CONFORMANCE, ...LAYER_B.map((k) => describe(k as Parameters<typeof describe>[0]))]
  .filter((k) => k.source === "events")
  .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

/** How many guards one state and event may name before the cases drive only none of them and all of them. */
const GUARD_BOUND = 3;
/** The instant every case runs at. The machine reads it only through the guards, which the cases drive by name. */
const AT = "2026-01-01T00:00:00Z" as Instant;

/** The part of an actor the Lean `Act` holds. The door answers `party`, and `overriding` is a person's reason. */
interface ActCase {
  readonly principal: "person" | "agent" | "system";
  readonly system: string;
  readonly party: boolean;
  readonly overriding: boolean;
}

const actorOf = (a: ActCase): Actor => {
  switch (a.principal) {
    case "person": return { kind: "person", id: "a-person", verified: true };
    case "agent": return { kind: "agent", id: "an-agent", session: null };
    case "system": return { kind: "system", id: a.system as SystemId };
  }
};
const ctxOf = (a: ActCase): StepCtx => ({
  actor: actorOf(a), at: AT, depends: () => [], override: a.overriding ? "a person's reason" : null,
  party: () => a.party, admitted: false,
});

/**
 * The actors one event is tried by: a person, an agent, the party a field names, the system the event names and
 * another system, and, where the event is overridable, a person and an agent who each give a reason.
 */
function actsFor(by: Authority, overridable: boolean): readonly ActCase[] {
  const plain = { system: "", party: false, overriding: false };
  const out: ActCase[] = [
    { principal: "person", ...plain },
    { principal: "agent", ...plain },
    { principal: "agent", system: "", party: true, overriding: false },
  ];
  const named: SystemId = by.who === "system" ? by.id : "clock";
  out.push({ principal: "system", system: named, party: false, overriding: false });
  if (by.who === "system") out.push({ principal: "system", system: named === "clock" ? "judge" : "clock", party: false, overriding: false });
  if (overridable) {
    out.push({ principal: "person", system: "", party: false, overriding: true });
    out.push({ principal: "agent", system: "", party: false, overriding: true });
  }
  const seen = new Set<string>();
  return out.filter((a) => { const k = JSON.stringify(a); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Every reading of the guards one state and event names, bounded: none of them and all of them past the bound. */
function guardReadings(names: readonly string[]): readonly (readonly string[])[] {
  if (!names.length) return [[]];
  if (names.length > GUARD_BOUND) return [[], names];
  const out: string[][] = [[]];
  for (const n of names) for (const sub of [...out]) out.push([...sub, n]);
  return out;
}

const lit = (s: string): string => JSON.stringify(s);
const LEAN_KEYWORD = new Set(["admit", "axiom", "by", "calc", "case", "class", "def", "do", "done", "else", "end", "example", "export", "false", "from", "fun", "have", "if", "import", "in", "inductive", "let", "local", "match", "mutual", "namespace", "open", "private", "protected", "recall", "return", "section", "set", "show", "skip", "sorry", "start", "structure", "theorem", "then", "true", "variable", "where", "with"]);
const leanName = (id: KindId): string => {
  const name = id.replace(/[^A-Za-z0-9]/g, "_");
  return LEAN_KEYWORD.has(name) ? `\u00ab${name}\u00bb` : name;
};
const STAGE: Readonly<Record<string, string>> = { absent: ".absent", proposed: ".proposed", open: ".«open»", done: ".done", gone: ".gone" };
const authority = (by: Authority): string => (by.who === "system" ? `.system ${lit(by.id)}` : `.${by.who}`);
const actLean = (a: ActCase): string =>
  `{ principal := .${a.principal}, system := ${lit(a.system)}, party := ${a.party}, overriding := ${a.overriding} }`;
const guardLean = (holds: readonly string[]): string =>
  holds.length ? `(fun n => ([${holds.map(lit).join(", ")}] : List String).contains n)` : "(fun _ => false)";

/** One kind's table as a Lean `Table`, the same rows `describe` gives the authority table. */
function tableLean(k: RegisteredKind): string {
  const states = k.table.states.map((s) => `    { name := ${lit(s.s)}, stage := ${STAGE[s.stage]}, absorbing := ${s.absorbing} }`);
  const events = k.table.events.map((e) =>
    `    { kind := ${lit(e.kind)}, cls := .${e.class}, fire := ${authority(e.by)}, agent := .${e.agent}, overridable := ${e.overridable} }`);
  const moves = k.table.moves.map((m) =>
    `    { src := ${lit(m.from)}, event := ${lit(m.on)}, to := ${m.to === "same" ? "none" : `some ${lit(m.to)}`}, guards := [${m.when.map(lit).join(", ")}] }`);
  return [
    `/-- The ${k.id} kind's table, as describe in machine.ts gives it. -/`,
    `def ${leanName(k.id)} : Table := {`,
    `  states := [\n${states.join(",\n")}\n  ],`,
    `  events := [\n${events.join(",\n")}\n  ],`,
    `  moves := [\n${moves.join(",\n")}\n  ]\n}`,
  ].join("\n");
}

/** The Lean file holding one table per kind. */
export function renderTables(): string {
  return [
    "/-",
    "  Generated by `node scripts/graph-lean.ts` from the kinds registered in",
    "  `packages/naive/src/platform/graph/`. Never edited by hand: `--check` fails when this file differs from a",
    "  fresh run. Each table is one kind's rows as `describe` gives them, and `Naive/Generated/GraphCases.lean`",
    "  runs the Lean machine over them.",
    "-/",
    "import Naive.Graph.Machine",
    "",
    "namespace Graph.Generated",
    "",
    "open Graph",
    "",
    ...KINDS.map(tableLean),
    "",
    "end Graph.Generated",
    "",
  ].join("\n");
}

/** One case: the TypeScript's own answer, which `decide` checks the Lean model against. */
function caseLean(k: RegisteredKind, s: string, event: string, holds: readonly string[], a: ActCase): string {
  const out = k.stepByGuards(holds)({ s, data: null, causes: [] }, event, {}, ctxOf(a));
  const verdict = out.moved ? ".moved" : out.held ? ".held" : `.refused .${out.refused?.rule === "no-event" ? "noEvent" : out.refused?.rule === "no-row" ? "noRow" : out.refused?.rule}`;
  const expect = `{ to := ${lit(out.to.s)}, verdict := ${verdict} }`;
  return `example : step ${leanName(k.id)} ${lit(s)} ${lit(event)} ${actLean(a)} ${guardLean(holds)} = ${expect} := by decide`;
}

/** The Lean file holding every case: each kind by state, event, guard reading and actor. */
export function renderCases(): string {
  const out = [
    "/-",
    "  Generated by `node scripts/graph-lean.ts` from `packages/naive/src/platform/graph/machine.ts` and the kinds",
    "  registered beside it. Never edited by hand: `--check` fails when this file differs from a fresh run. Each",
    "  example is a result of the TypeScript `step`, with the guards driven by name and the data left out, and",
    "  `decide` checks that the Lean model in `Naive/Graph/Machine.lean` gives the same one.",
    "-/",
    "import Naive.Generated.GraphTables",
    "",
    "namespace Graph.Cases",
    "",
    "open Graph",
    "open Graph.Generated",
    "",
  ];
  for (const k of KINDS) {
    const lines: string[] = [];
    for (const s of k.table.states) {
      for (const e of k.table.events) {
        const named = [...new Set(k.table.moves.filter((m) => m.from === s.s && m.on === e.kind).flatMap((m) => m.when))];
        for (const holds of guardReadings(named)) {
          for (const a of actsFor(e.by, e.overridable)) lines.push(caseLean(k, s.s, e.kind, holds, a));
        }
      }
    }
    // An event the kind does not have at all, which no state has a row for: the first of the door's three rules.
    for (const a of actsFor({ who: "anyone" }, false)) lines.push(caseLean(k, k.table.states[0]!.s, "no-such-event", [], a));
    out.push(`/-! ## ${k.id}: ${lines.length} cases over ${k.table.states.length} states and ${k.table.events.length} events -/`, "", ...lines, "");
  }
  out.push("end Graph.Cases", "");
  return out.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = new URL("..", import.meta.url).pathname;
  const problems = kindProblems(new Map(KINDS.map((k) => [k.id, k])));
  if (problems.length) { for (const p of problems) console.error(p); process.exit(1); }
  const files: readonly (readonly [string, string])[] = [[TABLES, renderTables()], [CASES, renderCases()]];
  if (process.argv.includes("--check")) {
    let stale = false;
    for (const [name, text] of files) {
      let committed = "";
      try { committed = readFileSync(join(root, name), "utf8"); } catch { committed = ""; }
      if (committed !== text) { console.error(`${name} is stale: run node scripts/graph-lean.ts`); stale = true; }
    }
    if (stale) process.exit(1);
    console.log(`${TABLES} and ${CASES} match the kinds`);
  } else {
    for (const [name, text] of files) writeFileSync(join(root, name), text);
    console.log(`wrote ${TABLES} and ${CASES}`);
  }
}
