// Checks each venture's telos (EE-023): start with the end. The telos is the venture goal in
// foundation/goals with its exit criteria, read as the telos view (frameworks/telos/adapter.ts), and
// before telos-to-goals it is foundation/telos.json (or purpose/telos.json). Canonical records with no
// venture goal are no telos yet. Every path resolves through venture-paths.mjs. Rules:
//   measures: ids unique, exactly one primary. A venture goal with no measures yet is a warning.
//   phases: each phase listed once; every exit criterion serves at least one known measure,
//     so each phase's exit traces back to the end; the venture's current phase has exit
//     criteria (warning when it has none).
//   owner outcome: the path exit.json prefers is the telos path, and the telos path is not
//     ruled out there; an ambition that cannot fit the path is a warning (aggressive growth
//     that intends to hold, or a hobby that intends an IPO).
//   presence: a venture past Discovery, with an ambition beyond hobby, and no telos is a
//     warning: the method starts with the end, but only the owner can write it.
//
//   node packages/naive/src/checks/check-telos.ts <workspace or venture dir>
//
// It reads each venture.json, telos and exit record through VentureFs (EE-125), in name order, and the CLI runs
// that one Effect at the edge. The telos view and the ambition are still read by the framework adapter and by
// packages/naive/src/engine/canonical.ts.

import { Effect } from "effect";
import { join } from "node:path";
import { telosFile, telosView } from "../../../../frameworks/telos/adapter.ts";
import type { IoError, NotFound, ParseError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { isVentureDirEffect } from "../core/venture-paths-effect.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { scale } from "../engine/canonical.ts";
import type { Exit, Telos, Venture } from "../records/types/records.d.ts";

type Read = IoError | NotFound | ParseError;

/** Every venture folder at or under d, nested ones included, skipping dot folders and node_modules. */
const venturesUnder = Effect.fnUntraced(function* (d: string): Effect.fn.Return<string[], never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: string[] = (yield* isVentureDirEffect(d)) ? [d] : [];
  for (const name of yield* fs.list(d).pipe(Effect.orElseSucceed((): string[] => []))) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    if (yield* fs.isDirectory(join(d, name))) out.push(...(yield* venturesUnder(join(d, name))));
  }
  return out;
});

/** What is wrong, what is worth saying, and how many ventures have a telos. */
export const checkTelos = Effect.fn("checkTelos")(function* (dir: string): Effect.fn.Return<{ errors: string[], warnings: string[], checked: number }, Read, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const errors: string[] = [], warnings: string[] = [];
  let checked = 0;
  for (const root of yield* venturesUnder(dir)) {
    const v = (yield* readJson(ventureFile(root, "venture.json"))) as Venture;
    const view = telosView(root) as Telos | null;
    const end = view?.statement ? view : null;
    const file = end ? null : telosFile(root);
    const t = end ?? (file ? (yield* readJson(ventureFile(root, file))) as Telos : null);
    const ambition = scale(root);
    if (!t) {
      if (v.phase !== "discovery" && ambition && ambition !== "hobby") warnings.push(`${v.id}: past Discovery with no telos (foundation/goals and foundation/exit-criteria); the owner should state the end first`);
      continue;
    }
    checked++;
    const at = `${v.id}/${file ?? "foundation/goals, foundation/exit-criteria"}`;
    const ids = t.measures.map((m) => m.id);
    if (new Set(ids).size !== ids.length) errors.push(`${at}: duplicate measure ids`);
    if (end && !ids.length) warnings.push(`${at}: the venture goal has no measures yet; the owner should say how the end is measured`);
    else if (t.measures.filter((m) => m.primary).length !== 1) errors.push(`${at}: exactly one measure is primary`);
    const seen = new Set<string>();
    for (const p of t.phases ?? []) {
      if (seen.has(p.phase)) errors.push(`${at}: phase ${p.phase} listed twice`);
      seen.add(p.phase);
      for (const c of p.exit_criteria) for (const s of c.serves) if (!ids.includes(s)) errors.push(`${at}: ${p.phase}/${c.id} serves unknown measure ${s}`);
    }
    if (!seen.has(v.phase)) warnings.push(`${at}: no exit criteria for the current phase, ${v.phase}`);

    const path = t.owner_outcome?.path;
    if (ambition === "aggressive-growth" && path === "hold") warnings.push(`${at}: aggressive growth usually means investors expecting an exit, but the owners intend to hold`);
    if (ambition === "hobby" && path && ["ipo", "acquisition"].includes(path)) warnings.push(`${at}: a hobby that intends ${path}; is the ambition still hobby?`);
    const ePath = ventureFile(root, "governance/exit.json");
    if (path && (yield* fs.exists(ePath))) {
      const paths = ((yield* readJson(ePath)) as Exit).paths;
      const preferred = paths.filter((p) => p.stance === "preferred").map((p) => p.kind);
      if (paths.some((p) => p.kind === path && p.stance === "ruled-out")) errors.push(`${v.id}/governance/exit.json: rules out ${path}, the path the telos intends`);
      if (preferred.length && !preferred.includes(path)) errors.push(`${v.id}/governance/exit.json: prefers ${preferred.join(", ")}, but the telos intends ${path}`);
    }
  }
  return { errors, warnings, checked };
});

const dir = process.argv[2];
if (!dir) { console.error("usage: node packages/naive/src/checks/check-telos.ts <workspace or venture dir>"); process.exit(2); }
await runMain(Effect.map(checkTelos(dir), ({ errors, warnings, checked }) => {
  for (const w of warnings) console.warn(`warning: ${w}`);
  if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; return; }
  console.log(`${checked} ventures with a telos: every exit criterion traces to the end.`);
}));
