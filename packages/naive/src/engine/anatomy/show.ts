#!/usr/bin/env node
// One element's framework cells (EE-302, A3b).
//
//   node packages/naive/src/engine/anatomy/show.ts show <element> [--performer agent|person] [--json]
//   naive anatomy show <element> [--performer agent|person] [--json]
//
// The members come from the element graph (query.ts) and cellOf grades them. The performer chooses
// the profile rule: the activity kind's performer when the element's name meets one (activity-kinds.ts),
// otherwise agent. --performer names one instead. It writes nothing. The business layer is not built.

import { Effect } from "effect";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readJson } from "../../core/effect/fs.ts";
import { CannotRun } from "../../core/effect/errors.ts";
import type { NaiveError } from "../../core/effect/errors.ts";
import { runMain } from "../../core/effect/run.ts";
import type { AnatomyParts, AnatomyProfiles, AnatomyProfilesPerformer } from "../../records/types/records.d.ts";
import { readCatalog } from "../activity-proposals.ts";
import { kindOf } from "../activity-kinds.ts";
import { buildGraph, elementOf, shippedInput } from "../element-graph.ts";
import type { Cell } from "./cells.ts";
import { frameworkShow, type FrameworkShow } from "./query.ts";

const repo = fileURLToPath(new URL("../../../../../", import.meta.url));
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isPerformer = (v: string): v is AnatomyProfilesPerformer => v === "agent" || v === "person";

const detail = (cell: Cell): string => {
  if (cell.state === "not-applicable") {
    const reason = cell.reason;
    if (reason.kind === "switched-off") return reason.by === "decision" ? `switched-off decision ${reason.decision}` : "switched-off departments";
    return `${reason.kind} ${reason.rule}`;
  }
  return cell.members.map((m) => m.id).join(", ");
};

const text = (shown: FrameworkShow): string => {
  const e = shown.element;
  const lines = [
    `${e.id}  ${e.name}  level ${e.level}${e.function ? `  ${e.function}` : ""}`,
    `framework  performer ${shown.performer}  grade ${shown.grade}`,
    shown.note,
    ...shown.cells.map((cell) => `${cell.part}  ${cell.state}  ${detail(cell)}`.trimEnd()),
  ];
  return lines.join("\n");
};

const program = (args: readonly string[]): Effect.Effect<void, NaiveError, "naive/VentureFs"> => Effect.gen(function* () {
  const flag = (name: string): string | undefined => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
  const valued = ["--performer"];
  const known = new Set([...valued, "--json"]);
  const positional = args.filter((a, i) => !known.has(a) && !valued.includes(args[i - 1] ?? ""));
  const [what, element, ...extra] = positional;
  const usage = "usage: naive anatomy show <element> [--performer agent|person] [--json]";
  if (what !== "show" || !element || extra.length || args.some((a, i) => valued.includes(a) && (args[i + 1] === undefined || known.has(args[i + 1] ?? "")))) {
    return yield* new CannotRun({ message: usage });
  }
  const named = flag("--performer");
  if (named !== undefined && !isPerformer(named)) return yield* new CannotRun({ message: "--performer is agent or person" });
  const partsValue = yield* readJson(join(repo, "packages/naive/src/functions/anatomy-parts.json"));
  const profilesValue = yield* readJson(join(repo, "packages/naive/src/functions/anatomy-profiles.json"));
  if (!isObject(partsValue) || !Array.isArray(partsValue.parts) || !isObject(profilesValue) || !Array.isArray(profilesValue.rules)) {
    return yield* new CannotRun({ message: "anatomy-parts.json or anatomy-profiles.json is not the catalog" });
  }
  const parts = partsValue as AnatomyParts;
  const profiles = profilesValue as AnatomyProfiles;
  const graph = buildGraph(yield* shippedInput());
  const node = elementOf(graph, element);
  if (!node) return yield* new CannotRun({ message: `no element ${element} in the graph: name a function, an APQC hierarchy id a workflow reaches, or a catalog activity a step performs` });
  const fromKind = named === undefined ? kindOf((yield* readCatalog()).kinds ?? [], node.name)?.performer : undefined;
  const performer: AnatomyProfilesPerformer = named === "agent" || named === "person" ? named : fromKind === "person" ? "person" : "agent";
  const shown = frameworkShow(graph, parts, profiles, element, performer);
  if (shown === undefined) return yield* new CannotRun({ message: `no element ${element} in the graph` });
  if ("_tag" in shown) {
    const message = shown._tag === "BadLevel"
      ? `element ${shown.id} is level ${shown.level}, and a cell's level is 1 to 5`
      : `part ${shown.part}, level ${shown.level}, performer ${shown.performer}: ${shown.found} rules`;
    return yield* new CannotRun({ message });
  }
  console.log(args.includes("--json") ? JSON.stringify(shown, null, 2) : text(shown));
});

if (import.meta.url === `file://${process.argv[1]}`) await runMain(program(process.argv.slice(2)));
