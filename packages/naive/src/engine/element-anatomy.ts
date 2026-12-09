// The element anatomy record (EE-302): one record per APQC element for the seven parts no other record holds.
// Purpose, outcome, practices, service offered and external links live here. Skills stay on each SKILL.md
// (process_group is the membership); this record holds the skill facts that file does not. Controls that
// the router, the harness and the operating system sandbox enforce are named here, and the catalog below
// says which of them are built. A cell is a grade of one part: built when what the record names exists,
// absent otherwise. The grade is pure. The files are read through VentureFs.
//
//   node packages/naive/src/engine/element-anatomy.ts [--element <hierarchy id>] [--json]
//
// The route system/element-anatomy runs the same program. The router passes the venture directory and,
// when a value is given, the hierarchy id. The records are the framework's, so the venture directory is
// not read. Strategy's category and process groups are filled. The other functions are not built.
import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import type { ElementAnatomy } from "../records/types/records.d.ts";

export const PART_IDS = ["purpose", "outcome", "practices", "service-offered", "external-links", "skills", "controls"] as const;
export type PartId = (typeof PART_IDS)[number];
export type CellState = "built" | "absent";
export type Cell = { part: PartId; state: CellState };

/** Which controls are enforced in code today. A record's state is checked against this, and only a built one grades the cell built. */
export const CONTROL_STATE = {
  router: "built",
  harness: "not-built",
  "os-sandbox": "not-built",
} as const;
export type ControlId = keyof typeof CONTROL_STATE;

/** What a cell's grade is allowed to ask. Each answer is a fact some other file owns; this module does not read workflows, roles or record types. */
export type CellWorld = {
  skillExists: (functionId: string, skillId: string) => boolean;
  linkResolves: (framework: ElementAnatomy["external_links"][number]["framework"], code: string) => boolean;
  practiceResolves: (ref: string) => boolean;
  controlBuilt: (id: ControlId) => boolean;
};

const filled = (s: string) => s.trim().length > 0;
const grade = (ok: boolean): CellState => (ok ? "built" : "absent");

/** The seven cells of one element. Pure. */
export function cellsOf(record: ElementAnatomy, world: CellWorld): Cell[] {
  return [
    { part: "purpose", state: grade(filled(record.purpose)) },
    { part: "outcome", state: grade(filled(record.outcome)) },
    { part: "practices", state: grade(record.practices.length > 0 && record.practices.every((p) => filled(p.name) && world.practiceResolves(p.ref))) },
    { part: "service-offered", state: grade(filled(record.service_offered)) },
    { part: "external-links", state: grade(record.external_links.length > 0 && record.external_links.every((l) => world.linkResolves(l.framework, l.code))) },
    { part: "skills", state: grade(record.skills.length > 0 && record.skills.every((s) => filled(s.fact) && world.skillExists(record.function, s.id))) },
    { part: "controls", state: grade(record.controls.some((c) => c.state === "built" && world.controlBuilt(c.id))) },
  ];
}

/** The department whose APQC category is the element's, or null when none is. */
export function owningFunction(element: string, departments: readonly { id: string; apqc: { id: string } }[]): string | null {
  const category = element.split(".")[0];
  return departments.find((d) => d.apqc.id.split(".")[0] === category)?.id ?? null;
}

export type AnatomyRow = { path: string; record: ElementAnatomy };

const fileElement = (path: string) => path.split("/").pop()?.replace(/\.json$/, "") ?? "";
const fileFunction = (path: string) => path.match(/functions\/([^/]+)\/anatomy\//)?.[1] ?? "";

/** Findings for records that already match the schema. A shipped record's seven cells must read built. */
export function recordErrors(
  rows: readonly AnatomyRow[],
  pcf: ReadonlyMap<string, string>,
  departments: readonly { id: string; apqc: { id: string } }[],
  world: CellWorld,
): string[] {
  const out: string[] = [];
  const seen = new Map<string, string>();
  for (const { path, record } of rows) {
    const file = fileElement(path), folder = fileFunction(path);
    if (record.element !== file) out.push(`${path}: element ${record.element} does not match its file name ${file}`);
    const name = pcf.get(record.element);
    if (name === undefined) out.push(`${path}: element ${record.element} is not in pcf.json`);
    else if (record.name !== name) out.push(`${path}: name is not the PCF name ${name}`);
    if (record.function !== folder) out.push(`${path}: function ${record.function} is not the folder ${folder}`);
    const owner = owningFunction(record.element, departments);
    if (owner === null) out.push(`${path}: no function owns category ${record.element.split(".")[0]}`);
    else if (record.function !== owner) out.push(`${path}: function ${record.function} does not own the element; ${owner} does`);
    const prior = seen.get(record.element);
    if (prior) out.push(`${path}: element ${record.element} is also in ${prior}`);
    seen.set(record.element, path);
    if (record.provenance.drafted_by.kind !== "agent") out.push(`${path}: provenance is not an agent draft`);
    if (record.provenance.decision !== "EE-302") out.push(`${path}: provenance cites ${record.provenance.decision}, not EE-302`);
    for (const s of record.skills) if (!world.skillExists(record.function, s.id)) out.push(`${path}: skill ${s.id} has no SKILL.md under ${record.function}`);
    for (const p of record.practices) if (!world.practiceResolves(p.ref)) out.push(`${path}: practice ${p.name} names ${p.ref}, which is not a file`);
    for (const l of record.external_links) if (!world.linkResolves(l.framework, l.code)) out.push(`${path}: external link ${l.framework} ${l.code} does not resolve`);
    const listed = new Set<ControlId>();
    for (const c of record.controls) {
      if (listed.has(c.id)) out.push(`${path}: control ${c.id} is listed twice`);
      listed.add(c.id);
      if (c.state !== CONTROL_STATE[c.id]) out.push(`${path}: control ${c.id} says ${c.state}, and the catalog says ${CONTROL_STATE[c.id]}`);
    }
    for (const cell of cellsOf(record, world)) if (cell.state !== "built") out.push(`${path}: ${cell.part} reads ${cell.state}`);
  }
  return out;
}

/**
 * The elements every function must carry a record for: its APQC category and each process group under it.
 * Returns one finding per element with no record, so a function that ships none is named element by element.
 */
export const missingRecords = (
  rows: readonly AnatomyRow[],
  pcf: ReadonlyMap<string, string>,
  departments: readonly { id: string; apqc: { id: string } }[],
): string[] => {
  const have = new Set(rows.map((r) => r.record.element));
  const out: string[] = [];
  for (const d of departments) {
    const n = d.apqc.id.split(".")[0];
    const wanted = [d.apqc.id, ...[...pcf.keys()].filter((id) => new RegExp(`^${n}\\.[1-9]\\d*$`).test(id))];
    for (const id of wanted) if (!have.has(id)) out.push(`packages/naive/src/functions/${d.id}/anatomy/${id}.json: ${d.id} has no element-anatomy record for ${id} ${pcf.get(id) ?? ""}`.trimEnd());
  }
  return out;
};

const root = () => process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;

type PcfFile = { elements: { id: string; name: string }[] };
type DepartmentFile = { departments: { id: string; apqc: { id: string } }[] };
type OnetFile = { occupations: { code: string }[] };

/** The world a set of present files grades against. A skill or a practice resolves when its path is in the set. Only O*NET codes resolve, because that is the catalog Naive ships. */
export const worldFrom = (repo: string, onetCodes: ReadonlySet<string>, present: ReadonlySet<string>): CellWorld => ({
  skillExists: (functionId, skillId) => present.has(join(repo, "packages/naive/src/functions", functionId, "skills", skillId, "SKILL.md")),
  linkResolves: (framework, code) => framework === "onet" && onetCodes.has(code),
  practiceResolves: (ref) => present.has(join(repo, ref)),
  controlBuilt: (id) => CONTROL_STATE[id] === "built",
});

const loadRows = Effect.gen(function* () {
  const fs = yield* VentureFs;
  const repo = root();
  const base = join(repo, "packages/naive/src/functions");
  const names = yield* fs.list(base);
  const rows: AnatomyRow[] = [];
  for (const name of names) {
    const dir = join(base, name, "anatomy");
    if (!(yield* fs.isDirectory(dir))) continue;
    for (const file of yield* fs.list(dir)) {
      if (!file.endsWith(".json")) continue;
      const rel = `packages/naive/src/functions/${name}/anatomy/${file}`;
      const record = (yield* readJson(join(repo, rel))) as ElementAnatomy;
      rows.push({ path: rel, record });
    }
  }
  rows.sort((a, b) => a.path.localeCompare(b.path));
  return rows;
});

export type AnatomyLoad = {
  rows: AnatomyRow[];
  pcf: Map<string, string>;
  departments: { id: string; apqc: { id: string } }[];
  world: CellWorld;
};

/** Reads the framework's element-anatomy records and the catalogs a cell is graded against. */
export const loadAnatomy = Effect.gen(function* () {
  const repo = root();
  const read = (file: string) => readJson(join(repo, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));
  const pcf = (yield* read("packages/naive/src/functions/pcf.json")) as PcfFile;
  const departments = (yield* read("packages/naive/src/functions/departments.json")) as DepartmentFile;
  const onet = (yield* read("packages/naive/src/functions/onet.json")) as OnetFile;
  const fs = yield* VentureFs;
  const rows = yield* loadRows.pipe(Effect.mapError((e) => new CannotRun({ message: describe(e), cause: e })));
  const wanted = new Set<string>();
  for (const { record } of rows) {
    for (const s of record.skills ?? []) wanted.add(join(repo, "packages/naive/src/functions", record.function, "skills", s.id, "SKILL.md"));
    for (const p of record.practices ?? []) wanted.add(join(repo, p.ref));
  }
  const present = new Set<string>();
  for (const path of wanted) if (yield* fs.exists(path)) present.add(path);
  const world = worldFrom(repo, new Set(onet.occupations.map((o) => o.code)), present);
  return { rows, pcf: new Map(pcf.elements.map((e) => [e.id, e.name])), departments: departments.departments, world } satisfies AnatomyLoad;
});

const elementArg = (argv: readonly string[]): string | undefined => {
  const flag = argv.indexOf("--element");
  if (flag >= 0) return argv[flag + 1];
  return argv.filter((a) => !a.startsWith("--")).find((a) => /^\d+(\.\d+)*$/.test(a));
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const json = process.argv.includes("--json");
  const element = elementArg(process.argv.slice(2));
  await runMain(Effect.gen(function* () {
    const { rows, world } = yield* loadAnatomy;
    const shown = element ? rows.filter((r) => r.record.element === element) : rows;
    if (element && !shown.length) yield* Effect.fail(new CannotRun({ message: `no element-anatomy record for ${element}` }));
    const elements = shown.map(({ record }) => ({ element: record.element, function: record.function, cells: cellsOf(record, world) }));
    const body = element ? elements[0] : { elements };
    if (json) console.log(JSON.stringify(body, null, 2));
    else for (const row of elements) console.log(`${row.function} ${row.element}: ${row.cells.map((c) => `${c.part} ${c.state}`).join(", ")}`);
  }));
}
