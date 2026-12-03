#!/usr/bin/env node
// Checks the data quality model (EE-294), packages/naive/src/functions/it/data-quality.json, against the standard it
// carries and the code that measures it. The schema holds one characteristic's shape; this checks what crosses files.
//
//   node packages/naive/src/checks/check-data-quality.ts [--json]
//
// Errors (exit 1):
//   schema     the file does not validate against data-quality-model.schema.json
//   reference  standard or measures_standard is no reference id in packages/naive/src/records/layers/<layer>/references/references.json
//   model      the characteristics are not ISO/IEC 25012's 15, each once, under its own point of view
//   code       a characteristic marked built that packages/naive/src/engine/data-quality.ts does not measure, a measure
//              there the model does not mark built, or a built measure naming code that is not in the repository
//
// It reads and writes nothing else, and calls no model.

import { existsSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { runMain } from "../core/effect/run.ts";
import { validateValue } from "../records/validate.ts";
import { MEASURES, MODEL, readModel } from "../engine/data-quality.ts";
import { referenceIds } from "./check-activities.ts";
import type { DataQualityModel } from "../records/types/records.d.ts";

const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;

/** ISO/IEC 25012:2008's characteristics, by the point of view the standard puts each under. Ids and names only. */
export const ISO_25012: Readonly<Record<string, DataQualityModel["characteristics"][number]["point_of_view"]>> = Object.freeze({
  accuracy: "inherent", completeness: "inherent", consistency: "inherent", credibility: "inherent", currentness: "inherent",
  accessibility: "inherent-and-system-dependent", compliance: "inherent-and-system-dependent", confidentiality: "inherent-and-system-dependent",
  efficiency: "inherent-and-system-dependent", precision: "inherent-and-system-dependent", traceability: "inherent-and-system-dependent",
  understandability: "inherent-and-system-dependent",
  availability: "system-dependent", portability: "system-dependent", recoverability: "system-dependent",
});

/** Everything wrong with the model, given the reference ids, the measures the code builds and which paths exist. Pure. */
export function modelProblems(model: DataQualityModel, references: ReadonlySet<string>, measured: readonly string[], exists: (_path: string) => boolean): string[] {
  const errors: string[] = [];
  for (const field of ["standard", "measures_standard"] as const)
    if (!references.has(model[field])) errors.push(`${MODEL}: ${field} ${model[field]} is not a reference id in a layer's references.json`);
  const seen = new Set<string>();
  for (const c of model.characteristics) {
    if (seen.has(c.id)) errors.push(`${MODEL}: ${c.id} is listed twice`);
    seen.add(c.id);
    const view = ISO_25012[c.id];
    if (!view) errors.push(`${MODEL}: ${c.id} is not a characteristic of ISO/IEC 25012`);
    else if (view !== c.point_of_view) errors.push(`${MODEL}: ${c.id} is ${view} in ISO/IEC 25012, not ${c.point_of_view}`);
    if (c.measure.status === "built") {
      if (!measured.includes(c.id)) errors.push(`${MODEL}: ${c.id} is marked built, but packages/naive/src/engine/data-quality.ts does not measure it`);
      for (const path of c.measure.code) if (!exists(path)) errors.push(`${MODEL}: ${c.id} reads ${path}, which is not in the repository`);
    } else if (measured.includes(c.id)) errors.push(`${MODEL}: packages/naive/src/engine/data-quality.ts measures ${c.id}, but the model marks it not built`);
  }
  for (const id of Object.keys(ISO_25012)) if (!seen.has(id)) errors.push(`${MODEL}: ISO/IEC 25012's ${id} is missing`);
  return errors;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const json = process.argv.includes("--json");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const model = yield* Effect.try({ try: () => readModel(), catch: (cause) => new CannotRun({ message: `${MODEL}: ${String(cause)}`, cause }) });
    const v = validateValue("data-quality-model.schema.json", model);
    const errors = v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter(Boolean).map((l) => `${MODEL}: ${l}`);
    errors.push(...modelProblems(model, yield* referenceIds, MEASURES, (p) => existsSync(join(root, p))));
    const built = model.characteristics.filter((c) => c.measure.status === "built").length;
    if (json) console.log(JSON.stringify({ ok: errors.length === 0, errors, characteristics: model.characteristics.length, built }, null, 2));
    else if (errors.length) console.error(errors.join("\n"));
    else console.log(`ok  ${model.characteristics.length} ISO/IEC 25012 characteristics, ${built} measured after ISO/IEC 25024 and ${model.characteristics.length - built} not built.`);
    if (errors.length) process.exitCode = 1;
  });
  await runMain(program);
}
