// Research programs (autoresearch design, everything-ecosystem docs/design/AUTORESEARCH_RECORDS_2026-11-06.md, "program.md
// per function"). A function's research program is programs/<function>.md in the venture: the person-edited
// instructions its researcher (the <function>-researcher role) reads, one section per pattern it works. Only a person
// writes it (writer person in the data model; writerRule in packages/naive/src/engine/gate.ts).
//
// Each function module ships a starter at packages/naive/src/functions/<function>/templates/research-program.md. It is
// copied into a venture once, when the venture lists the function in venture.json departments (EE-047) and the
// venture has no programs/<function>.md yet: packages/naive/src/engine/add-department.ts copies it when a function is
// imported (init-venture.ts imports a typed venture's functions through it), and naive upgrade copies any that are
// missing. A file that exists is never touched, so the venture's copy is the founder's from then on.
//
// This module is plain JavaScript because naive upgrade and init run it from an installed copy, where Node does
// not strip types under node_modules.

import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { ventureFile } from "../core/venture-paths.ts";
import { catalog } from "./departments.ts";
import { Effect } from "effect";
import type { IoError, NotFound, ParseError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { RESEARCH_METHODS } from "../records/research-methods.ts";
import type { ResearchMethod } from "../records/research-methods.ts";
import { frontmatter } from "./frontmatter.ts";

const root = new URL("../../../..", import.meta.url).pathname;

/** The folder a venture keeps its research programs in, relative to the venture. */
export const PROGRAMS = "programs";

/** The venture-relative path of one function's research program. */
export const programPath = (fn: string) => `${PROGRAMS}/${fn}.md`;

/**
 * The research methods a program lets its researcher use: `methods: [...]` in its front matter, each a value of
 * packages/naive/src/records/research-method.schema.json (EE-233). They come back in the order the methods are worked,
 * whatever order the program lists them in. A program that names no methods gives null, and its researcher works every
 * method in that order. A value that is not a method, a method named twice, an empty list or a value that is not a list
 * is a problem, and the methods are then null.
 */
export function programMethods(text: string): { methods: ResearchMethod[] | null; problems: string[] } {
  const { meta } = frontmatter(text);
  if (!("methods" in meta)) return { methods: null, problems: [] };
  const listed = meta.methods;
  const known = `one or more of ${RESEARCH_METHODS.join(", ")}`;
  if (!Array.isArray(listed)) return { methods: null, problems: [`methods is a list in the front matter, such as methods: [organizational, stakeholder], of ${known}`] };
  if (!listed.length) return { methods: null, problems: [`methods names no method: list ${known}, or leave the field out to work every method`] };
  const problems = [
    ...listed.filter((m) => !(RESEARCH_METHODS as readonly string[]).includes(m)).map((m) => `methods names ${JSON.stringify(m)}, which is not a research method: use ${known}`),
    ...[...new Set(listed.filter((m, i) => listed.indexOf(m) !== i))].map((m) => `methods names ${m} twice`),
  ];
  return problems.length ? { methods: null, problems } : { methods: RESEARCH_METHODS.filter((m) => listed.includes(m)), problems: [] };
}

/** The repository path of one function's starter research program. */
export const templateOf = (fn: string) => `packages/naive/src/functions/${fn}/templates/research-program.md`;

/** Whether an id names one of the functions in packages/naive/src/functions/departments.json. */
export const isFunction = (fn: string) => catalog().some((d: { id: string }) => d.id === fn);

/** The functions a venture lists in venture.json departments, in the catalog's order. Unknown ids are left out. */
export function functionsOf(dir: string): string[] {
  const f = ventureFile(dir, "venture.json");
  if (!existsSync(f)) return [];
  const listed = new Set<unknown>(JSON.parse(readFileSync(f, "utf8")).departments ?? []);
  return catalog().map((d: { id: string }) => d.id).filter((id: string) => listed.has(id));
}

/** functionsOf as an Effect: venture.json read through VentureFs. The catalog is the package's own departments.json. */
export const functionsOfEffect = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<string[], IoError | NotFound | ParseError, "naive/VentureFs"> {
  const f = ventureFile(dir, "venture.json");
  if (!(yield* (yield* VentureFs).exists(f))) return [];
  const venture = (yield* readJson(f)) as { departments?: unknown[] };
  const listed = new Set<unknown>(venture.departments ?? []);
  return catalog().map((d: { id: string }) => d.id).filter((id: string) => listed.has(id));
});

/**
 * Copies the starter research program of each listed function whose programs/<function>.md is missing. With dry, it
 * only says what it would copy. Never writes over a file. Returns what was (or would be) copied.
 * @param dir the venture folder
 * @param opts only: limit to these functions (add-department passes the one it imports)
 */
export function seedPrograms(dir: string, { dry = false, only }: { dry?: boolean, only?: string[] } = {}): { function: string, path: string, template: string }[] {
  const out = [];
  for (const fn of functionsOf(dir).filter((x) => !only || only.includes(x))) {
    const path = programPath(fn), template = templateOf(fn);
    if (existsSync(ventureFile(dir, path)) || !existsSync(join(root, template))) continue;
    if (!dry) {
      mkdirSync(dirname(ventureFile(dir, path)), { recursive: true });
      copyFileSync(join(root, template), ventureFile(dir, path));
    }
    out.push({ function: fn, path, template });
  }
  return out;
}
