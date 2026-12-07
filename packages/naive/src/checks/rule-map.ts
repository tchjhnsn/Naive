#!/usr/bin/env node
// The rule map: every rule Naive enforces about itself, listed once and marked by how far it has been checked. It
// extends `naive authority` (engine/authority.ts, one row per event of a kind) and reads the venture graph coverage
// list (checks/graph-coverage.json, EE-305), so the three agree. It reads the code, never a hand-written list, so the
// map cannot call a rule proved when it is not.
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

import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";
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

function walk(dir: string, keep: (p: string) => boolean): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (name !== "node_modules" && name !== "fixtures") out.push(...walk(p, keep)); }
    else if (keep(p)) out.push(p);
  }
  return out;
}

const isTest = (p: string): boolean => /-test\.(ts|mjs)$|\/tests?\//.test(p) || /\/test\.ts$/.test(p);
const sources = walk(SRC, (p) => /\.(ts|mjs)$/.test(p) && !p.endsWith(".d.ts"));
const tests = sources.filter(isTest).map((p) => ({ p, text: readFileSync(p, "utf8") }));
const testsNaming = (needle: string): string[] => tests.filter((t) => t.text.includes(needle)).map((t) => rel(t.p));

const principal = (by: unknown): string => {
  const b = by as { who?: string; field?: string; id?: string } | string;
  if (typeof b === "string") return b;
  if (b.who === "party") return `the party named in ${b.field}`;
  if (b.who === "system") return `the system (${b.id})`;
  if (b.who === "person") return "a person";
  return b.who ?? JSON.stringify(b);
};

/** Source 1: the node kinds. */
export function kindRules(): Rule[] {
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
        const t = testsNaming(`"${String(f)}"`).filter((p) => p.includes(k.id));
        out.push({ source: "kind", id: `${k.id}.${f}.frozen`, rule: `A ${k.id}'s ${f} never changes once set.`, colour: t.length ? "tested" : "enforced", where, evidence: t.length ? t.join(", ") : "no test names the field" });
      }
      for (const f of rules.person_only?.fields ?? []) {
        if (seen.has(`p:${f}`)) continue; seen.add(`p:${f}`);
        const t = testsNaming(`"${String(f)}"`).filter((p) => p.includes(k.id));
        out.push({ source: "kind", id: `${k.id}.${f}.person-only`, rule: `Only a person moves a ${k.id}'s ${f}.`, colour: t.length ? "tested" : "enforced", where, evidence: t.length ? t.join(", ") : "no test names the field" });
      }
    }
  }
  return out;
}

/** Source 2: Lean theorems outside the graph machine and its generated files. */
export function leanRules(): Rule[] {
  const cased: Record<string, string> = { "Elements.lean": "Generated/ElementCases.lean", "Subphases.lean": "Generated/SubphaseCases.lean" };
  const out: Rule[] = [];
  for (const name of readdirSync(LEAN).filter((n) => n.endsWith(".lean")).sort()) {
    const text = readFileSync(join(LEAN, name), "utf8");
    for (const m of text.matchAll(/^(?:@\[[^\]]*\]\s*)?theorem\s+([A-Za-z0-9_.']+)/gm)) {
      // The docstring is the comment that ends right before the theorem, with only white space between.
      const before = text.slice(0, m.index).trimEnd();
      let doc = "";
      if (before.endsWith("-/")) {
        const open = before.lastIndexOf("/--");
        if (open >= 0) doc = before.slice(open + 3, before.length - 2).replace(/\s+/g, " ").replace(/^\s*\[[DSP]\]\s*/, "").trim();
      }
      out.push({
        source: "lean", id: `${name.replace(/\.lean$/, "")}.${m[1]}`, rule: doc || `(no docstring) ${m[1]}`, colour: "proved",
        where: `packages/naive/lean/Naive/${name}`,
        evidence: cased[name] ? `proved on a model; ${cased[name]} checks the code against it` : "proved on a model; linked to the code by name only",
      });
    }
  }
  return out;
}

/** Source 3: refusal rules the code names. */
export function refusalRules(): Rule[] {
  const found = new Map<string, Set<string>>();
  const said = new Map<string, string>();
  for (const p of sources) {
    if (isTest(p)) continue;
    const text = readFileSync(p, "utf8");
    for (const m of text.matchAll(/rule:\s*["']([a-z0-9-]+)["']/g)) {
      const s = found.get(m[1]!) ?? new Set<string>(); s.add(rel(p)); found.set(m[1]!, s);
      // The sentence the refusal gives, when the same object literal carries one beside the rule.
      if (said.has(m[1]!)) continue;
      const near = text.slice(Math.max(0, m.index - 300), m.index + 400);
      const w = near.match(/\b(?:why|message|reason|hint)\s*:\s*(?:"([^"]{12,})"|'([^']{12,})'|`([^`]{12,})`)/);
      const t = (w?.[1] ?? w?.[2] ?? w?.[3] ?? "").replace(/\$\{[^}]*\}/g, "...").replace(/\s+/g, " ").trim();
      if (t) said.set(m[1]!, t);
    }
  }
  return [...found.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([id, files]) => {
    const t = testsNaming(`"${id}"`).concat(testsNaming(`'${id}'`));
    return {
      source: "refusal" as const, id, rule: said.get(id) ?? `Refused with rule ${id} (no sentence beside it in the code).`, colour: (t.length ? "tested" : "enforced") as Colour,
      where: [...files].join(", "), evidence: t.length ? `${new Set(t).size} test file(s), e.g. ${t[0]}` : "no test names the rule id",
    };
  });
}

/** Source 4: the checkers. */
export function checkRules(): Rule[] {
  const dirs = [join(SRC, "checks"), join(SRC, "platform")];
  const out: Rule[] = [];
  for (const dir of dirs) {
    for (const name of readdirSync(dir).filter((n) => /^check-.*\.ts$/.test(n) && !n.endsWith("-test.ts")).sort()) {
      const lines = readFileSync(join(dir, name), "utf8").split("\n").filter((l) => l.startsWith("//") && !l.startsWith("//!") && !l.startsWith("// @"));
      const first = (lines[0] ?? "").replace(/^\/\/\s*/, "").trim();
      const base = name.replace(/\.ts$/, "");
      const own = existsSync(join(dir, `${base}-test.ts`));
      const t = own ? [rel(join(dir, `${base}-test.ts`))] : testsNaming(base);
      out.push({ source: "check", id: base, rule: first || base, colour: t.length ? "tested" : "checked", where: rel(join(dir, name)), evidence: t.length ? `checked at rest; tested by ${t[0]}` : "checked at rest; no test runs it" });
    }
  }
  return out;
}

/** Source 3: the TLA+ models and the invariants their configurations check. */
export function tlaRules(): Rule[] {
  if (!existsSync(MODELS)) return [];
  const out: Rule[] = [];
  for (const model of readdirSync(MODELS).sort()) {
    const dir = join(MODELS, model);
    if (!statSync(dir).isDirectory()) continue;
    const tla = readdirSync(dir).filter((n) => n.endsWith(".tla")).sort();
    const cfgs = readdirSync(dir).filter((n) => n.endsWith(".cfg")).sort();
    const head = tla.length ? readFileSync(join(dir, tla[0]!), "utf8").split("\n").find((l) => l.startsWith("\\*")) ?? "" : "";
    const about = head.replace(/^\\\*\s*/, "").trim();
    const checks = new Map<string, string[]>();
    for (const c of cfgs) {
      for (const m of readFileSync(join(dir, c), "utf8").matchAll(/^\s*(?:INVARIANTS?|PROPERTY|PROPERTIES)\s+(.+)$/gm)) {
        for (const name of m[1]!.trim().split(/\s+/)) {
          if (name === "TypeOK") continue;
          const s = checks.get(name) ?? []; s.push(c); checks.set(name, s);
        }
      }
    }
    for (const [name, cs] of [...checks.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      out.push({
        source: "tla", id: `${model}.${name}`, rule: `${about ? `${about} ` : ""}Invariant ${name}.`, colour: "model-checked",
        where: `docs/design/models/${model}/`, evidence: `TLC checks it in ${cs.join(", ")}; a model of the code, not the code`,
      });
    }
  }
  return out;
}

/** Source 6: what the coverage list says has a state and is not a node kind yet. */
export function coverageRules(): Rule[] {
  if (!existsSync(COVERAGE)) return [];
  const list = JSON.parse(readFileSync(COVERAGE, "utf8")) as { exceptions?: Record<string, string> };
  return Object.entries(list.exceptions ?? {}).filter(([, why]) => why.startsWith("not-built")).sort(([a], [b]) => a.localeCompare(b)).map(([key, why]) => ({
    source: "coverage" as const, id: key, rule: why.replace(/^not-built:\s*/, ""), colour: "not-on-machine" as Colour,
    where: "packages/naive/src/checks/graph-coverage.json", evidence: "its lifecycle is not a node kind on the machine, so no Lean proof covers it",
  }));
}

export function ruleMap(): Rule[] {
  return [...kindRules(), ...leanRules(), ...tlaRules(), ...refusalRules(), ...checkRules(), ...coverageRules()];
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
    "A rule stated only in prose is not on this map, because nothing in the code names it.",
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

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const rules = ruleMap();
  const page = markdown(rules);
  if (args.includes("--json")) process.stdout.write(JSON.stringify(rules, null, 2) + "\n");
  else if (args.includes("--check")) {
    const have = existsSync(OUT) ? readFileSync(OUT, "utf8") : "";
    if (have !== page) { console.error(`${PAGE} is stale. Regenerate it with naive authority --map --md > ${PAGE}`); process.exit(1); }
    console.log(`pass  ${PAGE} matches the code (${rules.length} rules)`);
  } else if (args.includes("--md")) process.stdout.write(page);
  else for (const c of COLOURS) console.log(`${c.padEnd(15)} ${rules.filter((r) => r.colour === c).length}`);
}
