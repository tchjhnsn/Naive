// Writes every file a catalog record type needs from the function catalogs
// (packages/naive/src/functions/<function>/record-types.json, packages/naive/src/records/record-catalog.ts):
// its schema, its record generator, its data-model entry with its route, its need-now priors and its place in the
// package that owns its folder. A generated file is never edited by hand; change the catalog and run this again.
//
//   node scripts/record-catalog.ts           write every generated file
//   node scripts/record-catalog.ts --check   fail when one is stale, a catalog has a problem, or nothing would change
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { VentureFs } from "../packages/naive/src/core/effect/fs.ts";
import { CannotRun } from "../packages/naive/src/core/effect/errors.ts";
import { runPromise } from "../packages/naive/src/core/effect/run.ts";
import { PACKAGE_FUNCTION } from "../packages/naive/src/core/venture-paths.ts";
import { catalogProblems, functionLayer, dataModelEntryOf, generatorOf, mergeDataModel, schemaOf, type Catalog, type Shapes } from "../packages/naive/src/records/record-catalog.ts";
import { recordsIn } from "../packages/naive/src/records/index.ts";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));
const json = (v: unknown): string => `${JSON.stringify(v, null, 2)}\n`;

type Manifest = { layer?: string; records?: string[]; schemas?: string[] } & Record<string, unknown>;
type DataModelFile = { records: { id: string; catalog?: string }[] } & Record<string, unknown>;
type NeedNow = { records: Record<string, unknown> } & Record<string, unknown>;

const readJson = Effect.fnUntraced(function* <T>(path: string) {
  const fs = yield* VentureFs;
  const text = yield* fs.readText(path);
  return yield* Effect.try({ try: () => JSON.parse(text) as T, catch: (cause) => new CannotRun({ message: `${path} is not JSON`, cause }) });
});

/** Every function catalog under the repository, in function order. */
export const catalogs = Effect.fn("catalogs")(function* (root: string) {
  const fs = yield* VentureFs;
  const dir = join(root, "packages/naive/src/functions");
  const out: Catalog[] = [];
  for (const fn of (yield* fs.list(dir)).toSorted()) {
    const p = join(dir, fn, "record-types.json");
    if (yield* fs.exists(p)) out.push(yield* readJson<Catalog>(p));
  }
  return out;
});

/** Every file the catalogs generate, as path and text, after checking each catalog. */
export const plan = Effect.fn("plan")(function* (root: string) {
  const fs = yield* VentureFs;
  const recs = recordsIn(root);
  const shapes = (yield* readJson<{ shapes: Shapes }>(join(recs.RECORDS, "lifecycle-shapes.json"))).shapes;
  const dmPath = recs.dataModelFile();
  const nnPath = join(root, "packages/naive/src/engine/need-now.json");
  const dm = yield* readJson<DataModelFile>(dmPath);
  const nn = yield* readJson<NeedNow>(nnPath);
  const cs = yield* catalogs(root);
  const generatedIds = new Set(cs.flatMap((c) => c.types.map((t) => t.id)));
  const known = new Set(dm.records.map((r) => r.id).filter((id) => !generatedIds.has(id)));
  const owner = (folder: string) => PACKAGE_FUNCTION[folder.split("/")[0] ?? ""] ?? null;
  const problems = cs.flatMap((c) => catalogProblems(c, shapes, known, owner));
  for (const id of generatedIds) if (dm.records.some((r) => r.id === id && !r.catalog)) problems.push(`${id}: a record type by that name already exists`);
  if (problems.length) return { problems, files: [] as { path: string; text: string }[] };

  const files: { path: string; text: string }[] = [];
  const entries: { id: string; catalog?: string }[] = [];
  const manifests = new Map<string, Manifest>();
  for (const c of cs) {
    for (const e of c.types) {
      const pkg = e.folder.split("/")[0] ?? "";
      const mPath = join(root, "packages/naive/library/packages", pkg, "package.json");
      if (!manifests.has(mPath)) manifests.set(mPath, (yield* fs.exists(mPath)) ? yield* readJson<Manifest>(mPath) : {});
      const m = manifests.get(mPath) ?? {};
      m.layer ??= functionLayer(dm.records, c.function);
      files.push({ path: recs.schemaFile(e.id), text: json(schemaOf(e, shapes)) });
      files.push({ path: join(root, `packages/naive/src/engine/generators/${e.id}.ts`), text: generatorOf(e, c.function) });
      entries.push(dataModelEntryOf(e, c.function === "shared" ? null : c.function, m.layer) as { id: string; catalog: string });
      nn.records[e.id] = { base: e.need_now, why: e.why };
      m.records = [...new Set([...(m.records ?? []), e.id])];
      m.schemas = [...new Set([...(m.schemas ?? []), relative(root, recs.schemaFile(e.id))])];
    }
  }
  files.push({ path: dmPath, text: json({ ...dm, records: mergeDataModel(dm.records, entries) }) });
  files.push({ path: nnPath, text: json(nn) });
  for (const [p, m] of manifests) if (Object.keys(m).length) files.push({ path: p, text: json(m) });
  return { problems, files };
});

/** Writes each planned file that differs, or with check names each one and writes nothing. */
export const generate = Effect.fn("generate")(function* (root: string, check: boolean) {
  const fs = yield* VentureFs;
  const { problems, files } = yield* plan(root);
  const stale: string[] = [];
  for (const f of files) {
    const current = (yield* fs.exists(f.path)) ? yield* fs.readText(f.path) : null;
    if (current === f.text) continue;
    stale.push(f.path);
    if (!check) yield* fs.writeText(f.path, f.text);
  }
  return { problems, stale, files: files.length };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const check = process.argv.includes("--check");
  const r = await runPromise(generate(ROOT, check));
  for (const p of r.problems) console.error(`FAIL  ${p}`);
  if (check) for (const s of r.stale) console.error(`FAIL  ${s} is stale; run node scripts/record-catalog.ts`);
  if (r.problems.length || (check && r.stale.length)) process.exit(1);
  console.log(`${check ? "pass" : `wrote ${r.stale.length} of`}  ${r.files} files generated from the record type catalogs`);
}
