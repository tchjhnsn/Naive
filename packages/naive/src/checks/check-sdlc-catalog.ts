// Checks the SDLC catalog (packages/naive/src/functions/products/sdlc/catalog.json, R-26) for what its schema cannot state:
// process ids are unique and their clauses follow their group; every task's decision classes
// are classes in the venture template's decision rights, and every owner role is a role
// template; a technical process names a MAD module unless it is the product function's or
// listed for completeness; task references (<mad_module>/<activity>/<task>) are unique, so
// MAD's method-request can name a task by them; every process names one of the venture
// functions in packages/naive/src/functions/departments.json. It prints the references with --refs.
//
// --phase <id> [--processes a,b] (process ids) prints what a method-request's `open` and `enumeration`
// carry for that phase: the catalog file's sha256, the count, and each task a MAD module
// routes that is needed by then (needed_from at or before the phase), so `open` is a
// projection of the catalog, never a hand-made list (R-63, MAD contract 0.2.0). --venture <dir> takes the phase from
// that business's own record instead, so the projection is the one its phase calls for; naming both is refused.
//
//   node packages/naive/src/checks/check-sdlc-catalog.ts [--refs] [--phase <id> | --venture <dir>] [--processes a,b]
//
// The catalog, the departments, the decision rights and the bytes the sha256 is taken over are read through
// VentureFs (EE-125), and the CLI runs that one Effect at the edge.

import { Effect } from "effect";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { IoError, NotFound, ParseError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import type { SdlcCatalog } from "../records/types/records.d.ts";
import { loadRoles } from "../roles/roles.ts";

const CATALOG = "packages/naive/src/functions/products/sdlc/catalog.json";
const PHASES = ["discovery", "validation", "beachhead", "scale", "platform"];
const CLAUSE: Record<string, string> = { agreement: "6.1.", "organizational-project-enabling": "6.2.", "technical-management": "6.3.", technical: "6.4." };
// Technical processes that MAD does not route: whether and why to build is the product function's (R-21).
const NOT_MAD = new Set(["business-or-mission-analysis", "disposal"]);

/** What one run found: the problems, the process ids, the task references and the phase projection asked for. */
export type SdlcFound = {
  readonly errors: string[],
  readonly processes: number,
  readonly references: string[],
  readonly enumeration: unknown | null,
};

/** The catalog's cross-file rules, and the phase projection when --phase names one. */
export const checkSdlcCatalog = Effect.fn("checkSdlcCatalog")(function* (root: string, argv: readonly string[]): Effect.fn.Return<SdlcFound, IoError | NotFound | ParseError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const read = (rel: string) => readJson(join(root, rel));
  const catalog = (yield* read(CATALOG)) as SdlcCatalog;
  const functions = new Set(((yield* read("packages/naive/src/functions/departments.json")) as { departments: { id: string }[] }).departments.map((d) => d.id));
  const rights = (yield* read("packages/naive/template/governance/decision-rights.json")) as { classes: { id: string }[] };
  const classes = new Set(rights.classes.map((c) => c.id));
  const library = loadRoles(undefined, root);
  const isRole = (id: string): boolean => library.has(id);

  const errors: string[] = [];
  const ids = new Set<string>();
  const refs = new Map<string, string>();
  const neededFrom = new Map<string, string>();
  const processOf = new Map<string, string>();

  for (const group of catalog.groups) {
    for (const p of group.processes) {
      if (ids.has(p.id)) errors.push(`${p.id}: duplicate process id`);
      ids.add(p.id);
      if (!p.clause.startsWith(CLAUSE[group.id])) errors.push(`${p.id}: clause ${p.clause} is not in group ${group.id} (${CLAUSE[group.id]}x)`);
      if (!isRole(p.owner_role)) errors.push(`${p.id}: owner role ${p.owner_role} is not a role in the role library`);
      if (!functions.has(p.function)) errors.push(`${p.id}: function ${p.function} is not a department in packages/naive/src/functions/departments.json`);
      if (group.id === "technical") {
        if (p.mad_layer) errors.push(`${p.id}: a technical process names a MAD module, not a layer`);
        if (!p.mad_module && !NOT_MAD.has(p.id)) errors.push(`${p.id}: technical process with no MAD module`);
      } else if (p.mad_module !== undefined || p.activities) {
        errors.push(`${p.id}: only technical processes carry a MAD module and activities`);
      }
      for (const a of p.activities ?? []) {
        for (const t of a.tasks) {
          const where = `${p.id}/${a.id}/${t.id}`;
          for (const c of t.decision_classes) if (!classes.has(c)) errors.push(`${where}: decision class ${c} is not in the decision rights template`);
          if (!isRole(t.owner_role)) errors.push(`${where}: owner role ${t.owner_role} is not a role in the role library`);
          if (!p.mad_module) continue;
          const ref = `${p.mad_module}/${a.id}/${t.id}`;
          if (refs.has(ref)) errors.push(`${where}: reference ${ref} is also ${refs.get(ref)}`);
          refs.set(ref, where);
          neededFrom.set(ref, t.needed_from);
          processOf.set(ref, p.id);
        }
      }
    }
  }

  const arg = (name: string): string | undefined => {
    const i = argv.indexOf(name);
    if (i < 0) return undefined;
    const value = argv[i + 1];
    if (value === undefined || value.startsWith("--")) errors.push(`${name} needs a value`);
    else return value;
    return undefined;
  };
  const asked = arg("--phase");
  const dir = arg("--venture");
  if (asked && dir) errors.push("--phase and --venture both name a phase; give one");
  let phase = asked && dir ? undefined : asked;
  if (dir && !asked) {
    const venture = yield* readJson(ventureFile(dir, "venture.json"));
    const value = typeof venture === "object" && venture !== null ? (venture as { phase?: unknown }).phase : undefined;
    if (typeof value === "string") phase = value;
    else errors.push(`--venture ${dir}: its record names no phase`);
  }
  let enumeration: unknown | null = null;
  if (phase) {
    if (!PHASES.includes(phase)) errors.push(`--phase ${phase} is not one of ${PHASES.join(", ")}`);
    const only = arg("--processes")?.split(",");
    for (const id of only ?? []) if (!ids.has(id)) errors.push(`--processes ${id} is not a process id in the catalog`);
    const open = [...neededFrom]
      .filter(([ref, from]) => PHASES.indexOf(from) <= PHASES.indexOf(phase) && (!only || only.includes(processOf.get(ref) ?? "")))
      .map(([ref]) => ref)
      .sort();
    const catalog_sha256 = createHash("sha256").update(yield* fs.readBytes(join(root, CATALOG))).digest("hex");
    enumeration = { catalog_version: catalog.version, enumeration: { catalog_sha256, phase, ...(only ? { processes: only } : {}), needed: open.length }, open };
  }
  return { errors, processes: ids.size, references: [...refs.keys()].sort(), enumeration };
});

const root = fileURLToPath(new URL("../../../..", import.meta.url));
if (import.meta.url === `file://${process.argv[1]}`) await runMain(Effect.map(checkSdlcCatalog(root, process.argv), ({ errors, processes, references, enumeration }) => {
  if (enumeration !== null) console.log(JSON.stringify(enumeration, null, 2));
  if (process.argv.includes("--refs")) for (const ref of references) console.log(ref);
  for (const e of errors) console.error(e);
  console.log(errors.length ? `sdlc catalog: ${errors.length} problem${errors.length === 1 ? "" : "s"}` : `sdlc catalog: ok, ${processes} processes, ${references.length} task references`);
  if (errors.length) process.exitCode = 1;
}));
