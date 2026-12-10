// Tests the recipe types naive typegen writes into a venture (packages/naive/src/engine/recipes/types.ts): both files
// land under .naive/types/, every projected pattern maps to its record type, the example venture's recipe rewritten
// to `import type` them lints and renders exactly as it did, the TypeScript compiler accepts it against the
// generated files in strict mode, and the generated RecipeInput and SignalView have the fields outcomes.ts gives a
// recipe. Any import that is not erased with the types is still refused.
//
//   node packages/naive/src/engine/recipes/types-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { NodeFs } from "../../core/effect/fs.ts";
import { projectedPatterns } from "./render.ts";
import { lintRecipe, runRecipe } from "./sandbox.ts";
import { patternTypes, recipeTypes, TYPES_DIR, writeRecipeTypes } from "./types.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); if (!ok) failed++; };
const repo = new URL("../../../../../", import.meta.url).pathname;
const venture = mkdtempSync(join(tmpdir(), "recipe-types-test-"));

try {
  // The pure half: each projected pattern names its record type, and a pattern with none is reported.
  const records = readFileSync(join(repo, "packages/naive/src/records/types/records.d.ts"), "utf8");
  const found = patternTypes(projectedPatterns(), records);
  expect("every projected pattern has a record type in records.d.ts", !found.missing.length && found.types.some((t) => t.pattern === "competitors/[id]/signals" && t.typeName === "CompetitorSignals" && t.recordType === "competitor-signals"), JSON.stringify(found));
  const missing = patternTypes(["competitors/[id]/signals"], "// no declarations\n");
  expect("a pattern whose type records.d.ts lacks is reported, not guessed", missing.types.length === 0 && missing.missing[0] === "competitors/[id]/signals");
  const text = recipeTypes(found.types);
  expect("recipes.d.ts maps the pattern to its record type", text.includes(`readonly "competitors/[id]/signals": CompetitorSignals;`));

  // The Effect writes both files into the venture.
  const wrote = await Effect.runPromise(writeRecipeTypes(venture).pipe(Effect.provide(NodeFs)));
  expect("typegen writes records.d.ts and recipes.d.ts under .naive/types/", JSON.stringify(wrote) === JSON.stringify([`${TYPES_DIR}/records.d.ts`, `${TYPES_DIR}/recipes.d.ts`])
    && readFileSync(join(venture, TYPES_DIR, "records.d.ts"), "utf8") === records && readFileSync(join(venture, TYPES_DIR, "recipes.d.ts"), "utf8") === text, JSON.stringify(wrote));
  const again = await Effect.runPromise(writeRecipeTypes(venture).pipe(Effect.provide(NodeFs)));
  expect("a second run writes the same bytes", JSON.stringify(again) === JSON.stringify(wrote) && readFileSync(join(venture, TYPES_DIR, "recipes.d.ts"), "utf8") === text);

  // The example venture's recipe, with its own types replaced by the generated ones.
  const original = readFileSync(join(repo, "packages/naive/src/records/examples/signals/competitors/[id]/signals.recipe.ts"), "utf8");
  const signature = "render(input: Input, k: typeof knobs): { record: CompetitorSignals | null; receptions: Reception[] }";
  const typed = [
    `import type { CompetitorSignals, Json, RecipeInput, RecipeOutput, Reception, SignalView } from "../../.naive/types/recipes.d.ts";`,
    "type JsonObject = { readonly [k: string]: Json };",
    `type Rating = SignalView["rating"];`,
    `type Entry = { series: string; amount: number | null; currency: string | null; signal: string; support: "supported" | "withdrawn" };`,
    "",
    original.slice(original.indexOf("export const hears")).replace(signature, "render(input: RecipeInput, k: typeof knobs): RecipeOutput<CompetitorSignals>"),
  ].join("\n");
  expect("the rewrite replaced the example's signature", original.includes(signature) && !typed.includes(signature));
  const file = join(venture, "competitors/[id]/signals.recipe.ts");
  mkdirSync(join(venture, "competitors/[id]"), { recursive: true });
  writeFileSync(file, typed);

  const DAY = 86_400_000, t0 = Date.parse("2026-03-01T00:00:00Z");
  const sig = (id: string, rating: [string, number], days: number, round: Record<string, unknown>, withdrawn = false) =>
    ({ id, type: "competitor-funding@1.0", producer: "mentura/research", subject: "acme", time: t0 + days * DAY, observed: t0 + days * DAY + DAY, rating: { reliability: rating[0], credibility: rating[1] }, props: { round }, withdrawn });
  const input = { route: "competitors/[id]/signals", id: "acme", asOf: t0 + 120 * DAY, facts: {}, signals: [
    sig("0a4c6e8f1b3d5a7c9e2f4b6d", ["B", 2], 10, { series: "seed", amount: 3000000, currency: "USD" }),
    sig("9e8d7c6b5a4f3e2d1c0b9a8f", ["D", 4], 20, { series: "a", amount: 9000000 }),
    sig("3c4d5e6f7a8b9c0d1e2f3a4b", ["A", 1], 30, { series: "b" }, true),
  ] };
  const lint = { subjects: ["acme"], signals: input.signals.map((s) => s.id) };
  expect("the typed recipe passes the sandbox's lint: its import type is erased first", lintRecipe(typed, lint).length === 0, lintRecipe(typed, lint).join("; "));
  const before = await runRecipe(original, input, null, { callMs: 1000, wallMs: 20000 });
  const after = await runRecipe(typed, input, null, { callMs: 1000, wallMs: 20000 });
  expect("it renders the same record and receptions as the example", before.ok && after.ok && JSON.stringify(before.output) === JSON.stringify(after.output), JSON.stringify([before, after]).slice(0, 400));

  // Any import that is not erased is still refused.
  const valueImport = typed.replace("import type {", "import {");
  expect("a value import of the same file is refused", lintRecipe(valueImport, lint).some((p) => /imports nothing/.test(p)));
  const inlineType = typed.replace("import type { CompetitorSignals,", "import { type CompetitorSignals, type");
  expect("an import of inline type names is refused, since an import statement is left behind", lintRecipe(inlineType, lint).some((p) => /imports nothing/.test(p)), lintRecipe(inlineType, lint).join("; "));

  // The compiler: the recipe type-checks against the generated files, and the generated input has outcomes.ts's fields.
  const outcomes = join(repo, "packages/naive/src/engine/recipes/outcomes.ts");
  writeFileSync(join(venture, "probe.ts"), [
    `import type { RecipeInput as Given, SignalView as GivenSignal } from "${outcomes}";`,
    `import type { RecipeInput, SignalView, RecordOf, CompetitorSignals } from "./.naive/types/recipes.d.ts";`,
    "type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;",
    "const fields: Same<keyof Given, keyof RecipeInput> = true;",
    "const signalFields: Same<keyof GivenSignal, keyof SignalView> = true;",
    `const record: Same<RecordOf<"competitors/[id]/signals">, CompetitorSignals> = true;`,
    "export const probes = [fields, signalFields, record];",
    "",
  ].join("\n"));
  writeFileSync(join(venture, "package.json"), JSON.stringify({ type: "module" }));
  writeFileSync(join(venture, "tsconfig.json"), JSON.stringify({
    compilerOptions: { strict: true, noEmit: true, target: "es2023", lib: ["es2023"], module: "nodenext", moduleResolution: "nodenext", allowImportingTsExtensions: true,
      verbatimModuleSyntax: true, skipLibCheck: true, types: ["node"], typeRoots: [join(repo, "node_modules/@types")] },
    files: [file, join(venture, "probe.ts")],
  }));
  const tsc = spawnSync(process.execPath, [join(repo, "node_modules/typescript/bin/tsc"), "-p", join(venture, "tsconfig.json")], { encoding: "utf8" });
  expect("tsc accepts the typed recipe and the probe in strict mode", tsc.status === 0, (tsc.stdout + tsc.stderr).slice(0, 1200));
  writeFileSync(file, typed.replace("p_raise_90d: Math.round(p * 1000) / 1000", "p_raise_90d: String(p)"));
  const wrong = spawnSync(process.execPath, [join(repo, "node_modules/typescript/bin/tsc"), "-p", join(venture, "tsconfig.json")], { encoding: "utf8" });
  expect("and refuses a recipe whose record does not fit its record type", wrong.status !== 0 && /'string' is not assignable to type 'number'/.test(wrong.stdout), wrong.stdout.slice(0, 400));
} catch (e) {
  expect("the test ran", false, String((e as Error).stack ?? e));
} finally {
  rmSync(venture, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "recipe types: all pass");
process.exit(failed ? 1 : 0);
