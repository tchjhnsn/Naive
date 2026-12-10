// Checks each venture's departments (EE-047): every id in venture.json `departments` is in the
// catalog (packages/naive/src/functions/departments.json) and has at least one folder; every department folder
// holds a department.json whose tags match the catalog, is named for its department, sits
// directly under departments/ or under the grouping folder for its place in the value chain, and
// is listed in `departments`. A venture with no departments passes: they are imported only when
// needed (EE-048).
//
//   node packages/naive/src/checks/check-departments.ts <workspace or venture dir>
//
// It reads each venture.json through VentureFs (EE-125), in name order, and the CLI runs that one Effect at the
// edge. The department folders themselves are still read by packages/naive/src/engine/departments.ts.

import { Effect } from "effect";
import { join } from "node:path";
import type { IoError, NotFound, ParseError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { catalog, foldersOf } from "../engine/departments.ts";
import type { DepartmentCatalog, Venture } from "../records/types/records.d.ts";
import { isVentureDirEffect } from "../core/venture-paths-effect.ts";
import { ventureFile } from "../core/venture-paths.ts";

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

/** What is wrong with the departments of every venture under dir, and how many ventures and folders were read. */
export const checkDepartments = Effect.fn("checkDepartments")(function* (dir: string): Effect.fn.Return<{ errors: string[], ventures: number, folders: number }, IoError | NotFound | ParseError, "naive/VentureFs"> {
  const byId = new Map((catalog() as DepartmentCatalog["departments"]).map((d) => [d.id, d]));
  const errors: string[] = [];
  let ventures = 0, folders = 0;
  for (const v of yield* venturesUnder(dir)) {
    const venture = (yield* readJson(ventureFile(v, "venture.json"))) as Venture;
    const listed = venture.departments ?? [];
    const found = foldersOf(v);
    if (!listed.length && !found.length) continue;
    ventures++;
    for (const id of listed) {
      if (!byId.has(id)) errors.push(`${venture.id}: departments lists ${id}, which is not in packages/naive/src/functions/departments.json`);
      else if (!found.some((f) => f.tag?.department === id)) errors.push(`${venture.id}: ${id} is listed but has no folder (node packages/naive/src/engine/add-department.ts ${v} ${id})`);
    }
    for (const f of found) {
      folders++;
      const where = `${venture.id}: ${f.path}`;
      if (!f.tag) { errors.push(`${where} has no department.json`); continue; }
      const d = byId.get(f.tag.department);
      if (!d) { errors.push(`${where}: unknown department ${f.tag.department}`); continue; }
      if (f.folder !== d.id) errors.push(`${where}: folder is named ${f.folder} but holds ${d.id}`);
      if (f.tag.value_chain !== d.value_chain) errors.push(`${where}: value_chain ${f.tag.value_chain}, the catalog says ${d.value_chain}`);
      if (f.tag.apqc !== d.apqc.id) errors.push(`${where}: apqc ${f.tag.apqc}, the catalog says ${d.apqc.id}`);
      if (f.group && f.group !== d.value_chain) errors.push(`${where}: grouped under ${f.group}/ but ${d.id} is a ${d.value_chain} activity`);
      if (!listed.includes(d.id)) errors.push(`${where}: ${d.id} is not in venture.json departments`);
    }
  }
  return { errors, ventures, folders };
});

const dir = process.argv[2];
if (!dir) { console.error("usage: node packages/naive/src/checks/check-departments.ts <workspace or venture dir>"); process.exit(2); }
await runMain(Effect.map(checkDepartments(dir), ({ errors, ventures, folders }) => {
  if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; return; }
  console.log(`departments: ${ventures} venture(s), ${folders} folder(s), all match the catalog`);
}));
