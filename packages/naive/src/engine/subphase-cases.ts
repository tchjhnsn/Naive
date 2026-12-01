// Ties the Lean model of subphase position (packages/naive/lean/Naive/Subphases.lean) to the TypeScript
// (position.ts), P3 of docs/design/PHASES_SUBPHASES_BUILD_PLAN_2026-11-30.md. It runs a fixed set of cases through
// the real `walk` and `unlockedBy` and writes each result as a Lean `example` proved by `decide`, so `lake build`
// checks that the Lean model gives the same answer.
//
//   node packages/naive/src/engine/subphase-cases.ts           write packages/naive/lean/Naive/Generated/SubphaseCases.lean
//   node packages/naive/src/engine/subphase-cases.ts --check   exit 1 when the committed file differs from a fresh run
//
// A change to the walk, or to a shipped phase module's subphases, changes the file, so --check fails until it is
// regenerated, and the regenerated file fails `lake build` unless the Lean model agrees. A change to the Lean model
// fails `lake build` against the file.
//
// The cases are the five shipped phase modules under the verdicts that put a venture at each interesting place in
// them (nothing met, a parallel group open, a join waiting on one region, a region blocked on its own entry, a
// checkpoint nothing judged, every subphase exited so the venture stands at its gate), each with the phases it
// would have passed, plus phases written here for the shapes no shipped module has: an exit met before the entry
// that was to grade it, a subphase with no exit checkpoint that is not the gate, two parallel groups in a row, and
// a phase with no subphases.
//
// Ids. Lean ids are natural numbers. Within each case the subphase ids, the parallel group ids and the capability
// ids are each numbered in the order they first appear, scanning the current phase's subphases and then each passed
// phase's, so the current phase's subphases are 0 to n - 1 in the order the walk reads them. A checkpoint the
// verdicts map does not hold is left out of the rows, which is what the Lean model reads as unjudged.

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runSync } from "../core/effect/run.ts";
import { loadPhases } from "../phases/phases.ts";
import { checkpointKey, checkpointsOf, groupOf, unlockedBy, walk } from "./position.ts";
import type { CheckpointKind, Subphase, SubphaseState } from "./position.ts";
import type { Prerequisites } from "./prerequisites.ts";
import type { PhaseModule } from "../records/types/records.d.ts";

export const OUTPUT = "packages/naive/lean/Naive/Generated/SubphaseCases.lean";

const LEAN_STATE: Record<SubphaseState, string> = {
  "not-started": ".notStarted", blocked: ".blocked", active: ".active", exited: ".exited",
};

const MET: Prerequisites = { met: true, missing: [] };
const unmet = (key: string): Prerequisites => ({ met: false, missing: [{ kind: "record", ref: key, why: `nothing is live for ${key}`, state: "missing" }] });

/**
 * The verdicts on one phase's own checkpoints: every key in `met` is met, every other key is unmet, and every key
 * in `absent` is left out of the map altogether, which is the checkpoint nothing judged.
 */
const verdictsFor = (phase: PhaseModule, met: readonly string[], absent: readonly string[] = []): Map<string, Prerequisites> =>
  new Map(checkpointsOf(phase).filter((c) => !absent.includes(c.key))
    .map((c) => [c.key, met.includes(c.key) ? MET : unmet(c.key)]));

/** Every entry checkpoint of a phase, and the exits of the subphases named. */
const through = (phase: PhaseModule, exited: readonly string[]): string[] =>
  checkpointsOf(phase).filter((c) => c.kind === "entry" || exited.includes(c.subphase.id)).map((c) => c.key);

/** Every subphase of a phase but its gate, which has no exit of its own. */
const upToGate = (phase: PhaseModule): string[] => phase.subphases.filter((s) => s.gate !== true).map((s) => s.id);

/** A subphase written here: `g` makes it a region of that parallel group, and the rest is what a module carries. */
const sub = (id: string, over: Partial<Subphase> & { g?: string } = {}): Subphase => {
  const { g, ...rest } = over;
  return {
    id, title: id, runs: g ? { parallel: g } : "in-order", unlocks: [],
    ...(rest.gate === true ? {} : { exit: { requires: { records: [`r/${id}`] } } }), ...rest,
  } as Subphase;
};

/** A phase written here, with the fields the walk never reads filled in. */
const phaseOf = (id: string, step: number, subphases: Subphase[]): PhaseModule => ({
  id, step, name: id, question: "Where is it?", references: [], subphases,
  gate: { name: "The gate", asks: [], evidence: [] }, workflows: [], weights: { version: "0.1", note: "", functions: {} },
} as unknown as PhaseModule);

/** One case: the phases the venture passed, the phase it stands in, and the verdicts on that phase's checkpoints. */
export type Case = {
  readonly name: string;
  readonly passed: readonly PhaseModule[];
  readonly phase: PhaseModule;
  readonly verdicts: ReadonlyMap<string, Prerequisites>;
};

/** The cases: the shipped modules at each interesting place, then the shapes no shipped module has. */
export function cases(): Case[] {
  const all = runSync(loadPhases());
  const of = (id: string): PhaseModule => {
    const p = all.find((x) => x.id === id);
    if (!p) throw new Error(`no phase module ${id}`);
    return p;
  };
  const before = (p: PhaseModule): PhaseModule[] => all.filter((x) => x.step < p.step);
  const at = (name: string, p: PhaseModule, met: readonly string[], absent: readonly string[] = []): Case =>
    ({ name, passed: before(p), phase: p, verdicts: verdictsFor(p, met, absent) });

  const discovery = of("discovery");
  const validation = of("validation");
  const beachhead = of("beachhead");

  const out: Case[] = [
    at("Discovery with nothing met: D1 is active and nothing else has started", discovery, through(discovery, [])),
    at("D1 exiting opens all three regions of D2 at once", discovery, through(discovery, ["d1-frame"])),
    at("two of D2's regions exited leaves the third running and the join waiting", discovery,
      through(discovery, ["d1-frame", "d2-customer", "d2-problem"])),
    at("every region exited opens the join", discovery,
      through(discovery, ["d1-frame", "d2-customer", "d2-problem", "d2-alternatives"])),
    at("D4's own entry unmet blocks it, and the gate still waits", discovery,
      through(discovery, ["d1-frame", "d2-customer", "d2-problem", "d2-alternatives", "d3-talk"])
        .filter((k) => k !== checkpointKey("d4-test-interest", "entry"))),
    at("D4's exit met before the entry that was to grade it does not exit it", discovery,
      through(discovery, upToGate(discovery)).filter((k) => k !== checkpointKey("d4-test-interest", "entry"))),
    at("D4's entry left out of the map blocks it, because nothing judged it", discovery,
      through(discovery, upToGate(discovery)), [checkpointKey("d4-test-interest", "entry")]),
    at("every subphase exited puts the venture at Discovery's gate", discovery, through(discovery, upToGate(discovery))),
    at("a venture in Validation holds every capability Discovery unlocks, and none of its own", validation,
      through(validation, [])),
    at("Validation's parallel group open, with its second region's own entry met", validation,
      through(validation, ["v1-offer"])),
    at("Validation at its gate", validation, through(validation, upToGate(validation))),
    at("Beachhead's two regions, one exited and one running", beachhead, through(beachhead, ["b1-segment", "b2-acquisition"])),
    at("Scale at its gate, with three phases passed", of("scale"), through(of("scale"), upToGate(of("scale")))),
    at("Platform with nothing met, and four phases passed", of("platform"), through(of("platform"), [])),
  ];

  // Shapes no shipped module has.
  const noExit = phaseOf("no-exit", 1, [
    sub("s1", { unlocks: ["first"] }), sub("structural", { exit: undefined, unlocks: ["never"] }),
    sub("after", { unlocks: ["after"] }), sub("ne-decide", { gate: true }),
  ]);
  out.push({
    name: "a subphase with no exit checkpoint but the gate exits on the structure alone, and unlocks nothing",
    passed: [], phase: noExit, verdicts: verdictsFor(noExit, through(noExit, ["s1"])),
  });

  const twoGroups = phaseOf("two-groups", 2, [
    sub("a1", { g: "a", unlocks: ["a-one"] }), sub("a2", { g: "a" }),
    sub("b1", { g: "b", unlocks: ["b-one"] }), sub("b2", { g: "b" }),
    sub("tg-decide", { gate: true }),
  ]);
  out.push({
    name: "two parallel groups in a row: the second opens only when both regions of the first have exited",
    passed: [], phase: twoGroups, verdicts: verdictsFor(twoGroups, through(twoGroups, ["a1"])),
  });
  out.push({
    name: "and both regions of the first exiting opens both regions of the second",
    passed: [], phase: twoGroups, verdicts: verdictsFor(twoGroups, through(twoGroups, ["a1", "a2"])),
  });

  const empty = phaseOf("empty", 1, []);
  out.push({ name: "a phase with no subphases has no walk and stands at no gate", passed: [], phase: empty, verdicts: new Map() });

  return out;
}

/** Subphase ids, parallel group ids and capability ids as natural numbers, in first-appearance order. */
type Ids = { sub: (_id: string) => number; group: (_g: string) => number; cap: (_c: string) => number };

/** One numbering for the whole file, taken over the phases in the order they are written out. */
const numberOf = (phases: readonly PhaseModule[]): Ids => {
  const subs: string[] = [];
  const groups: string[] = [];
  const caps: string[] = [];
  const take = (into: string[], v: string): void => { if (!into.includes(v)) into.push(v); };
  for (const p of phases) for (const s of p.subphases) {
    take(subs, s.id);
    const g = groupOf(s);
    if (g !== null) take(groups, g);
    for (const cap of s.unlocks) take(caps, cap);
  }
  const index = (into: string[], what: string) => (v: string): number => {
    const i = into.indexOf(v);
    if (i < 0) throw new Error(`no ${what} ${v}`);
    return i;
  };
  return { sub: index(subs, "subphase"), group: index(groups, "group"), cap: index(caps, "capability") };
};

/** The Lean name of a phase's subphase list: the module id in lower camel case. */
const leanName = (id: string): string => id.split("-").map((w, i) => (i === 0 ? w : w[0].toUpperCase() + w.slice(1))).join("");

const leanSub = (s: Subphase, ids: Ids): string => {
  const g = groupOf(s);
  return `subL ${ids.sub(s.id)} ${g === null ? "none" : `(some ${ids.group(g)})`} ${s.entry !== undefined} ${s.exit !== undefined} ${s.gate === true} [${s.unlocks.map((c) => ids.cap(c)).join(", ")}]`;
};
const leanRow = (id: number, kind: CheckpointKind, met: boolean): string => `(${id}, .${kind}, ${met})`;

/** One phase as its subphase list, and as a phase when some case has passed it. */
function leanPhase(p: PhaseModule, ids: Ids, asPassed: boolean, shipped: boolean): string[] {
  const name = leanName(p.id);
  const out = [
    `/-- The subphases of ${shipped ? `the shipped \`${p.id}\` phase module` : `\`${p.id}\`, a phase the generator writes`}, in the order the walk reads them. -/`,
    `def ${name}Subs : List Sub :=`,
    `  [${p.subphases.map((s) => leanSub(s, ids)).join(",\n   ")}]`,
    "",
  ];
  if (asPassed) out.push(
    `/-- \`${p.id}\` as a phase a venture has passed, at step ${p.step}. -/`,
    `def ${name}Phase : Phase := phaseL ${p.step} ${name}Subs`,
    "",
  );
  return out;
}

/** One case as a Lean example: the TypeScript's own answers, which `decide` checks the model against. */
export function leanCase(c: Case, ids: Ids): string[] {
  const w = walk(c.phase, c.verdicts);
  const rows = checkpointsOf(c.phase).filter((cp) => c.verdicts.has(cp.key))
    .map((cp) => leanRow(ids.sub(cp.subphase.id), cp.kind, c.verdicts.get(cp.key)!.met));
  const states = w.subphases.map((p) => `(${ids.sub(p.id)}, ${LEAN_STATE[p.state]})`);
  const next = w.next.map((n) => `(${ids.sub(n.subphase)}, .${n.kind})`);
  const unlocked = unlockedBy(c.passed, c.phase, c.verdicts).map((cap) => ids.cap(cap));
  return [
    `/-- ${c.name} -/`,
    `example : answers [${c.passed.map((p) => `${leanName(p.id)}Phase`).join(", ")}] ${leanName(c.phase.id)}Subs`,
    `    (verdictsOf [${rows.join(", ")}]) =`,
    `    ([${states.join(", ")}],`,
    `     [${w.active.map((id) => ids.sub(id)).join(", ")}],`,
    `     [${next.join(", ")}],`,
    `     ${w.at_gate},`,
    `     [${unlocked.join(", ")}]) := by decide`,
    "",
  ];
}

/** The Lean file: the phases, then one example per case. */
export function render(): string {
  const all = cases();
  const phases: PhaseModule[] = [];
  const passed = new Set<string>();
  for (const c of all) {
    for (const p of [c.phase, ...c.passed]) if (!phases.some((x) => x.id === p.id)) phases.push(p);
    for (const p of c.passed) passed.add(p.id);
  }
  const ids = numberOf(phases);
  const out = [
    "/-",
    "  Generated by `node packages/naive/src/engine/subphase-cases.ts` from `packages/naive/src/engine/position.ts`",
    "  and the shipped phase modules. Never edited by hand: `--check` fails when this file differs from a fresh run.",
    "  Each example is a result of the TypeScript, and `decide` checks that the Lean model in `Naive/Subphases.lean`",
    "  gives the same one: where each subphase stands, which are running now, the checkpoints in the way, whether",
    "  the venture stands at its gate, and the capability ids open.",
    "",
    "  The subphase ids, the parallel group ids and the capability ids are each numbered once for the whole file, in",
    "  the order they first appear in the phases below. A checkpoint a case's verdicts leave out is one nothing",
    "  judged, which blocks.",
    "-/",
    "import Naive.Subphases",
    "",
    "namespace Subphases.Cases",
    "",
    "open Subphases",
    "",
    `/-! ## The ${phases.length} phases the cases walk -/`,
    "",
  ];
  const shipped = new Set(runSync(loadPhases()).map((p) => p.id));
  for (const p of phases) out.push(...leanPhase(p, ids, passed.has(p.id), shipped.has(p.id)));
  out.push(`/-! ## ${all.length} cases: the shipped phase modules, and the shapes no shipped module has -/`, "");
  for (const c of all) out.push(...leanCase(c, ids));
  out.push("end Subphases.Cases", "");
  return out.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = join(new URL(".", import.meta.url).pathname, "../../../..", OUTPUT);
  const text = render();
  if (process.argv.includes("--check")) {
    let committed = "";
    try { committed = readFileSync(out, "utf8"); } catch { committed = ""; }
    if (committed !== text) { console.error(`${OUTPUT} is stale: run node packages/naive/src/engine/subphase-cases.ts`); process.exit(1); }
    console.log(`${OUTPUT} matches position.ts and the phase modules`);
  } else {
    writeFileSync(out, text);
    console.log(`wrote ${OUTPUT}`);
  }
}
