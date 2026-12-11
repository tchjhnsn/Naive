#!/usr/bin/env node
// The rule map: every rule Naive enforces about itself, listed once and marked by how far it has been checked. It
// extends `naive authority` (engine/authority.ts, one row per event of a kind) and reads the venture graph coverage
// list (checks/graph-coverage.json, EE-305), so the three agree. It reads the code, never a hand-written list, so the
// map cannot call a rule proved when it is not. Files are read through VentureFs, so this module holds no synchronous
// file call of its own.
//
// Six sources, each read the same way on every run:
//   1. The node kinds on the one machine (engine/kinds/index.ts): each event only some actor may fire, each absorbing
//      state and each field rule. Proved: Naive/Graph/Machine.lean holds for every table, and scripts/graph-lean.ts
//      checks the TypeScript step against it case by case. Frozen and person-only fields are enforced at the door,
//      and counted as tested when a test of that kind names the field.
//   2. The Lean theorems outside the graph machine (packages/naive/lean/Naive/*.lean). Proved on a model. A model with
//      generated cases (Elements, Subphases) is checked against the TypeScript; the rest are linked by name only.
//   3. The TLA+ models (docs/design/models/<model>/): each invariant a configuration checks. Model-checked, on a model
//      of the code as built; a second configuration of the same model is the fix that made it hold.
//   4. The refusal rules the code names (`rule: "<id>"` in packages/naive/src, tests left out). Tested when a test
//      file names the rule id, else enforced with no test that names it. That colour means unconfirmed, not untested.
//   5. The checkers (packages/naive/src/checks/check-*.ts and packages/naive/src/platform/check-*.ts). Checked on
//      records at rest; tested when a test file runs them.
//   6. What the coverage list says is not on the machine yet (graph-coverage.json, exceptions of class not-built).
//
// What it cannot see: a rule stated only in prose (a README, a design doc, a skill) and enforced nowhere. Finding
// those is reading, not this module. It reads this repository's files, so it is repository tooling and reads no
// venture.
//
//   naive authority --map [--json] [--md] [--check]
//   node packages/naive/src/checks/rule-map.ts [--json] [--md] [--check]
//
// --md prints docs/reference/RULE_MAP.md; --check fails when that page differs from a fresh run.

import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import type { IoError, NotFound, ParseError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { KINDS } from "../engine/kinds/index.ts";
import { describe } from "../platform/graph/machine.ts";

export type Colour = "proved" | "model-checked" | "tested" | "enforced" | "checked" | "not-on-machine";
export interface Rule {
  readonly source: "kind" | "lean" | "tla" | "refusal" | "check" | "coverage";
  readonly id: string;
  readonly rule: string;
  readonly colour: Colour;
  readonly where: string;
  readonly evidence: string;
}

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const SRC = join(ROOT, "packages/naive/src");
const LEAN = join(ROOT, "packages/naive/lean/Naive");
export const PAGE = "docs/reference/RULE_MAP.md";
const OUT = join(ROOT, PAGE);
const MODELS = join(ROOT, "docs/design/models");
const COVERAGE = join(SRC, "checks/graph-coverage.json");
const rel = (p: string): string => relative(ROOT, p);

export interface TextFile { readonly path: string; readonly text: string }
export interface ModelDir { readonly model: string; readonly about: string; readonly cfgs: readonly TextFile[] }
export interface CheckFile { readonly path: string; readonly text: string; readonly ownTest: boolean }
/** The repository texts the six sources read, loaded once so the rules themselves stay pure. */
export interface Corpus {
  readonly sources: readonly TextFile[];
  readonly tests: readonly TextFile[];
  readonly lean: readonly TextFile[];
  readonly models: readonly ModelDir[];
  readonly checks: readonly CheckFile[];
  readonly coverage: Readonly<Record<string, string>> | null;
}

const isTest = (p: string): boolean => /-test\.(ts|mjs)$|\/tests?\//.test(p) || /\/test\.ts$/.test(p);
const testsNaming = (tests: readonly TextFile[], needle: string): string[] => tests.filter((t) => t.text.includes(needle)).map((t) => t.path);

/** Every TypeScript and mjs file under `dir`, depth first, skipping node_modules and fixtures. */
const sourceFiles = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<string[], IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: string[] = [];
  for (const e of yield* fs.listEntries(dir)) {
    const p = join(dir, e.name);
    if (e.isDirectory) {
      if (e.name !== "node_modules" && e.name !== "fixtures") out.push(...yield* sourceFiles(p));
    } else if (/\.(ts|mjs)$/.test(p) && !p.endsWith(".d.ts")) out.push(p);
  }
  return out;
});

const readNamed = Effect.fnUntraced(function* (dir: string, name: string): Effect.fn.Return<TextFile, IoError | NotFound, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  return { path: rel(join(dir, name)), text: yield* fs.readText(join(dir, name)) };
});

/** One read of the repository texts the map is built from. */
export const loadCorpus = Effect.fnUntraced(function* (): Effect.fn.Return<Corpus, IoError | NotFound | ParseError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const files: TextFile[] = [];
  for (const p of yield* sourceFiles(SRC)) files.push({ path: rel(p), text: yield* fs.readText(p) });
  const lean: TextFile[] = [];
  for (const name of (yield* fs.list(LEAN)).filter((n) => n.endsWith(".lean"))) lean.push(yield* readNamed(LEAN, name));
  const models: ModelDir[] = [];
  if (yield* fs.exists(MODELS)) {
    for (const e of yield* fs.listEntries(MODELS)) {
      if (!e.isDirectory) continue;
      const dir = join(MODELS, e.name);
      const names = yield* fs.list(dir);
      const tla = names.filter((n) => n.endsWith(".tla"));
      const head = tla.length ? (yield* fs.readText(join(dir, tla[0]!))).split("\n").find((l) => l.startsWith("\\*")) ?? "" : "";
      const cfgs: TextFile[] = [];
      for (const name of names.filter((n) => n.endsWith(".cfg"))) cfgs.push(yield* readNamed(dir, name));
      models.push({ model: e.name, about: head.replace(/^\\\*\s*/, "").trim(), cfgs });
    }
  }
  const checks: CheckFile[] = [];
  for (const dir of [join(SRC, "checks"), join(SRC, "platform")]) {
    for (const name of (yield* fs.list(dir)).filter((n) => /^check-.*\.ts$/.test(n) && !n.endsWith("-test.ts"))) {
      const base = name.replace(/\.ts$/, "");
      checks.push({ path: rel(join(dir, name)), text: yield* fs.readText(join(dir, name)), ownTest: yield* fs.exists(join(dir, `${base}-test.ts`)) });
    }
  }
  const coverage = (yield* fs.exists(COVERAGE))
    ? ((yield* readJson(COVERAGE)) as { exceptions?: Record<string, string> }).exceptions ?? {}
    : null;
  return { sources: files.filter((f) => !isTest(f.path)), tests: files.filter((f) => isTest(f.path)), lean, models, checks, coverage };
});

const principal = (by: unknown): string => {
  const b = by as { who?: string; field?: string; id?: string } | string;
  if (typeof b === "string") return b;
  if (b.who === "party") return `the party named in ${b.field}`;
  if (b.who === "system") return `the system (${b.id})`;
  if (b.who === "person") return "a person";
  return b.who ?? JSON.stringify(b);
};

/** Source 1: the node kinds. */
export function kindRules(corpus: Corpus): Rule[] {
  const out: Rule[] = [];
  for (const k of KINDS) {
    const d = describe(k as Parameters<typeof describe>[0]);
    const where = `packages/naive/src/engine/kinds/${k.id}.ts`;
    const proof = "Naive/Graph/Machine.lean for every table; Generated/GraphCases.lean checks the code against it";
    for (const e of d.table.events) {
      if (principal(e.by) === "anyone") continue;
      out.push({ source: "kind", id: `${k.id}.${e.kind}`, rule: `Only ${principal(e.by)} fires ${e.kind} on a ${k.id}: ${e.why}`, colour: "proved", where, evidence: proof });
    }
    for (const s of d.table.states) {
      if (!s.absorbing) continue;
      out.push({ source: "kind", id: `${k.id}.${s.s}`, rule: `A ${k.id} that is ${s.s} never leaves it.`, colour: "proved", where, evidence: proof });
    }
    if (k.source !== "events") continue;
    const fields = (k as { fields?: Record<string, { frozen?: readonly string[]; never_widens?: readonly string[]; person_only?: { fields: readonly string[] } } | undefined> }).fields ?? {};
    const seen = new Set<string>();
    for (const rules of Object.values(fields)) {
      if (!rules) continue;
      for (const f of rules.never_widens ?? []) {
        if (seen.has(`w:${f}`)) continue; seen.add(`w:${f}`);
        out.push({ source: "kind", id: `${k.id}.${f}.never-widens`, rule: `A ${k.id}'s ${f} never widens.`, colour: "proved", where, evidence: "Naive/Graph/Machine.lean: a field that never widens in one step never widens along a trace" });
      }
      for (const f of rules.frozen ?? []) {
        if (seen.has(`f:${f}`)) continue; seen.add(`f:${f}`);
        const t = testsNaming(corpus.tests, `"${String(f)}"`).filter((p) => p.includes(k.id));
        out.push({ source: "kind", id: `${k.id}.${f}.frozen`, rule: `A ${k.id}'s ${f} never changes once set.`, colour: t.length ? "tested" : "enforced", where, evidence: t.length ? t.join(", ") : "no test names the field" });
      }
      for (const f of rules.person_only?.fields ?? []) {
        if (seen.has(`p:${f}`)) continue; seen.add(`p:${f}`);
        const t = testsNaming(corpus.tests, `"${String(f)}"`).filter((p) => p.includes(k.id));
        out.push({ source: "kind", id: `${k.id}.${f}.person-only`, rule: `Only a person moves a ${k.id}'s ${f}.`, colour: t.length ? "tested" : "enforced", where, evidence: t.length ? t.join(", ") : "no test names the field" });
      }
    }
  }
  return out;
}

/** Source 2: Lean theorems outside the graph machine and its generated files. */
export function leanRules(corpus: Corpus): Rule[] {
  const cased: Record<string, string> = { "Elements.lean": "Generated/ElementCases.lean", "Subphases.lean": "Generated/SubphaseCases.lean" };
  const out: Rule[] = [];
  for (const file of corpus.lean) {
    const name = file.path.slice(file.path.lastIndexOf("/") + 1);
    for (const m of file.text.matchAll(/^(?:@\[[^\]]*\]\s*)?theorem\s+([A-Za-z0-9_.']+)/gm)) {
      const before = file.text.slice(0, m.index).trimEnd();
      let doc = "";
      if (before.endsWith("-/")) {
        const open = before.lastIndexOf("/--");
        if (open >= 0) doc = before.slice(open + 3, before.length - 2).replace(/\s+/g, " ").replace(/^\s*\[[DSP]\]\s*/, "").trim();
      }
      out.push({
        source: "lean", id: `${name.replace(/\.lean$/, "")}.${m[1]}`, rule: doc || `(no docstring) ${m[1]}`, colour: "proved",
        where: file.path,
        evidence: cased[name] ? `proved on a model; ${cased[name]} checks the code against it` : "proved on a model; linked to the code by name only",
      });
    }
  }
  return out;
}

/** Source 3: refusal rules the code names. */
export function refusalRules(corpus: Corpus): Rule[] {
  const found = new Map<string, Set<string>>();
  const said = new Map<string, string>();
  for (const file of corpus.sources) {
    for (const m of file.text.matchAll(/rule:\s*["']([a-z0-9-]+)["']/g)) {
      const s = found.get(m[1]!) ?? new Set<string>(); s.add(file.path); found.set(m[1]!, s);
      if (said.has(m[1]!)) continue;
      const near = file.text.slice(Math.max(0, m.index - 300), m.index + 400);
      const w = near.match(/\b(?:why|message|reason|hint)\s*:\s*(?:"([^"]{12,})"|'([^']{12,})'|`([^`]{12,})`)/);
      const t = (w?.[1] ?? w?.[2] ?? w?.[3] ?? "").replace(/\$\{[^}]*\}/g, "...").replace(/\s+/g, " ").trim();
      if (t) said.set(m[1]!, t);
    }
  }
  return [...found.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, files]) => {
    const t = testsNaming(corpus.tests, `"${id}"`).concat(testsNaming(corpus.tests, `'${id}'`));
    return {
      source: "refusal" as const, id, rule: said.get(id) ?? `Refused with rule ${id} (no sentence beside it in the code).`, colour: (t.length ? "tested" : "enforced") as Colour,
      where: [...files].join(", "), evidence: t.length ? `${new Set(t).size} test file(s), e.g. ${t[0]}` : "no test names the rule id",
    };
  });
}

/** Source 4: the checkers. */
export function checkRules(corpus: Corpus): Rule[] {
  return corpus.checks.map((file) => {
    const lines = file.text.split("\n").filter((l) => l.startsWith("//") && !l.startsWith("//!") && !l.startsWith("// @"));
    const first = (lines[0] ?? "").replace(/^\/\/\s*/, "").trim();
    const base = file.path.slice(file.path.lastIndexOf("/") + 1).replace(/\.ts$/, "");
    const own = file.ownTest ? [file.path.replace(/\.ts$/, "-test.ts")] : testsNaming(corpus.tests, base);
    return { source: "check" as const, id: base, rule: first || base, colour: (own.length ? "tested" : "checked") as Colour, where: file.path, evidence: own.length ? `checked at rest; tested by ${own[0]}` : "checked at rest; no test runs it" };
  });
}

/** Source 3: the TLA+ models and the invariants their configurations check. */
export function tlaRules(corpus: Corpus): Rule[] {
  const out: Rule[] = [];
  for (const model of corpus.models) {
    const checks = new Map<string, string[]>();
    for (const cfg of model.cfgs) {
      for (const m of cfg.text.matchAll(/^\s*(?:INVARIANTS?|PROPERTY|PROPERTIES)\s+(.+)$/gm)) {
        for (const name of m[1]!.trim().split(/\s+/)) {
          if (name === "TypeOK") continue;
          const s = checks.get(name) ?? []; s.push(cfg.path.slice(cfg.path.lastIndexOf("/") + 1)); checks.set(name, s);
        }
      }
    }
    for (const [name, cs] of [...checks.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      out.push({
        source: "tla", id: `${model.model}.${name}`, rule: `${model.about ? `${model.about} ` : ""}Invariant ${name}.`, colour: "model-checked",
        where: `docs/design/models/${model.model}/`, evidence: `TLC checks it in ${cs.join(", ")}; a model of the code, not the code`,
      });
    }
  }
  return out;
}

/** Source 6: what the coverage list says has a state and is not a node kind yet. */
export function coverageRules(corpus: Corpus): Rule[] {
  if (!corpus.coverage) return [];
  return Object.entries(corpus.coverage).filter(([, why]) => why.startsWith("not-built")).sort(([a], [b]) => a.localeCompare(b)).map(([key, why]) => ({
    source: "coverage" as const, id: key, rule: why.replace(/^not-built:\s*/, ""), colour: "not-on-machine" as Colour,
    where: "packages/naive/src/checks/graph-coverage.json", evidence: "its lifecycle is not a node kind on the machine, so no Lean proof covers it",
  }));
}

export function ruleMap(corpus: Corpus): Rule[] {
  return [...kindRules(corpus), ...leanRules(corpus), ...tlaRules(corpus), ...refusalRules(corpus), ...checkRules(corpus), ...coverageRules(corpus)];
}

const cell = (s: string): string => s.replace(/\|/g, "\\|").replace(/\n/g, " ");

const TITLES: Record<Rule["source"], string> = {
  kind: "Node kinds on the machine", lean: "Lean theorems on other models", tla: "TLA+ models", refusal: "Refusal rules in code",
  check: "Checkers", coverage: "Stateful, not on the machine yet",
};
const ORDER: readonly Rule["source"][] = ["kind", "lean", "tla", "refusal", "check", "coverage"];
const COLOURS: readonly Colour[] = ["proved", "model-checked", "tested", "enforced", "checked", "not-on-machine"];

export function markdown(rules: readonly Rule[]): string {
  const count = (src: Rule["source"], c?: Colour): number => rules.filter((r) => r.source === src && (!c || r.colour === c)).length;
  const lines = [
    "# Rule map",
    "",
    "Generated by `naive authority --map --md`. Never edited by hand: `--check` fails when this file differs from a fresh run.",
    "",
    "Every rule Naive enforces about itself that the code names, marked by how far it has been checked. It extends [AUTHORITY.md](AUTHORITY.md), which lists one row per event of a kind, and reads the venture graph coverage list.",
    "",
    "- **proved**: proved in Lean on a model of the rule. The code is checked against the model case by case only where the evidence says so.",
    "- **model-checked**: an invariant TLC checks on a TLA+ model of the code as built.",
    "- **tested**: enforced in code, and a test names the rule.",
    "- **enforced**: enforced in code, and no test names the rule id. Unconfirmed, not untested: a test may cover it under another name.",
    "- **checked**: a checker reads records at rest, and no test runs it.",
    "- **not-on-machine**: it has a state, and its lifecycle is not yet a node kind, so no proof covers it.",
    "",
    `| Source | Rules | ${COLOURS.join(" | ")} |`,
    `| --- | --- | ${COLOURS.map(() => "---").join(" | ")} |`,
    ...ORDER.map((s) => `| ${TITLES[s]} | ${count(s)} | ${COLOURS.map((c) => count(s, c)).join(" | ")} |`),
    "",
  ];
  for (const src of ORDER) {
    lines.push(`## ${TITLES[src]}`, "", "| Id | Rule | Colour | Where | Evidence |", "| --- | --- | --- | --- | --- |");
    for (const r of rules.filter((x) => x.source === src)) lines.push(`| ${cell(r.id)} | ${cell(r.rule)} | ${r.colour} | ${cell(r.where)} | ${cell(r.evidence)} |`);
    lines.push("");
  }
  return lines.join("\n");
}

/** Prints the map, or fails the check when the committed page is not this run. 1 means the page is stale. */
export const report = Effect.fnUntraced(function* (args: readonly string[]): Effect.fn.Return<0 | 1, IoError | NotFound | ParseError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const rules = ruleMap(yield* loadCorpus());
  const page = markdown(rules);
  const write = (text: string) => Effect.sync(() => { process.stdout.write(text); });
  if (args.includes("--json")) { yield* write(JSON.stringify(rules, null, 2) + "\n"); return 0; }
  if (args.includes("--check")) {
    const have = (yield* fs.exists(OUT)) ? yield* fs.readText(OUT) : "";
    if (have !== page) {
      yield* Effect.sync(() => { process.stderr.write(`${PAGE} is stale. Regenerate it with naive authority --map --md > ${PAGE}\n`); });
      return 1;
    }
    yield* write(`pass  ${PAGE} matches the code (${rules.length} rules)\n`);
    return 0;
  }
  if (args.includes("--md")) { yield* write(page); return 0; }
  for (const c of COLOURS) yield* write(`${c.padEnd(15)} ${rules.filter((r) => r.colour === c).length}\n`);
  return 0;
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const status = await runMain(report(process.argv.slice(2)));
  if (status === 1) process.exitCode = 1;
}
