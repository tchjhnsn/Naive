// Naive's operating rules, as a module a venture can override.
//
// The default module is packages/naive/src/terms/operating-rules.json. A venture supplies its own
// operating-rules.json, merged over the default. On a structured venture that file is
// meta/operating-rules.json. Scalars and arrays in the overlay replace the default.
// Objects merge key by key. The merged module is checked by packages/naive/src/records/validate.ts, the
// same checker the handoff schema uses. Three checks the schema does not express stay
// here: jev.yes above jev.no, loss.p0 below loss.p1, alpha + beta below 1,
// standing.costly at least standing.low, and a routing rule id is unique.
//
// The membership gate reads rejection.retry (packages/naive/src/terms/ontology-gate.ts). Question
// routing, impact tiers, standing rules, SPRT loss, signals, time to detect,
// suspension, notifications and the Lean requirement are declared for later
// pull requests. This module validates them and does not enforce them.
//
//   node packages/naive/src/terms/operating-rules-test.ts

import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { ventureFile } from "../core/venture-paths.ts";
import { validateFile } from "../records/validate.ts";
import type { OperatingRules } from "../records/types/records.d.ts";
import { Effect } from "effect";
import { VentureFs } from "../core/effect/fs.ts";
import { IoError, NotFound } from "../core/effect/errors.ts";

export const DEFAULT_MODULE = "packages/naive/src/terms/operating-rules.json";
export const VENTURE_MODULE = "operating-rules.json";

export class OperatingRulesError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OperatingRulesError";
  }
}

const isRecord = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);

/** Schema problems from packages/naive/src/records/validate.ts. Empty when the document matches. A checker that cannot run throws. */
const schemaProblems = Effect.fnUntraced(function* (value: unknown): Effect.fn.Return<string[], IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const dir = mkdtempSync(join(tmpdir(), "operating-rules-"));
  const file = join(dir, "module.json");
  try {
    yield* fs.writeText(file, JSON.stringify(value));
    const ran = validateFile("operating-rules.schema.json", file);
    const text = `${ran.stdout}\n${ran.stderr}`.split("\n").map((line) => line.trim()).filter(Boolean);
    if (ran.status === 0) return [];
    // Exit 1 is the checker reporting that this module failed its schema. Every other exit is the tool.
    if (ran.status === 1) return text.length ? text : ["the module is not valid"];
    throw new OperatingRulesError(text.join("\n") || "the schema checker could not run");
  } finally {
    yield* fs.remove(dir);
  }
});

/** Schema problems for one module document, plus the checks the schema does not express. */
export const moduleProblems = Effect.fnUntraced(function* (value: unknown): Effect.fn.Return<string[], IoError, "naive/VentureFs"> {
  const errors = yield* schemaProblems(value);
  if (isRecord(value) && isRecord(value.jev) && typeof value.jev.yes === "number" && typeof value.jev.no === "number" && value.jev.yes <= value.jev.no) {
    errors.push("jev.yes must be above jev.no");
  }
  const loss = isRecord(value) && isRecord(value.questions) ? value.questions.loss : undefined;
  if (isRecord(loss) && typeof loss.p0 === "number" && typeof loss.p1 === "number" && loss.p0 >= loss.p1) {
    errors.push("questions.loss.p0 must be below questions.loss.p1");
  }
  if (isRecord(loss) && typeof loss.alpha === "number" && typeof loss.beta === "number" && loss.alpha + loss.beta >= 1) {
    errors.push("questions.loss.alpha + questions.loss.beta must be below 1");
  }
  const standing = isRecord(value) && isRecord(value.questions) ? value.questions.standing : undefined;
  if (isRecord(standing) && typeof standing.low === "number" && typeof standing.costly === "number" && standing.costly < standing.low) {
    errors.push("questions.standing.costly must be at least questions.standing.low");
  }
  const rules = isRecord(value) && isRecord(value.questions) && isRecord(value.questions.routing) ? value.questions.routing.rules : undefined;
  if (Array.isArray(rules)) {
    const seen = new Set<string>();
    for (const rule of rules) {
      if (!isRecord(rule) || typeof rule.id !== "string") continue;
      if (seen.has(rule.id)) errors.push(`questions.routing.rules: duplicate id ${rule.id}`);
      seen.add(rule.id);
    }
  }
  return errors;
});

const readJson = Effect.fnUntraced(function* (file: string): Effect.fn.Return<unknown, IoError | NotFound, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  let text: string;
  try { text = yield* fs.readText(file); }
  catch (e) { throw new OperatingRulesError(`${file}: ${e instanceof Error ? e.message : "could not be read"}`); }
  try { return JSON.parse(text) as unknown; }
  catch { throw new OperatingRulesError(`${file}: not valid JSON`); }
});

function merge(base: unknown, over: unknown): unknown {
  if (!isRecord(base) || !isRecord(over)) return structuredClone(over);
  const out: Record<string, unknown> = structuredClone(base);
  for (const [key, value] of Object.entries(over)) {
    const next = Object.hasOwn(base, key) ? merge(base[key], value) : structuredClone(value);
    Object.defineProperty(out, key, { value: next, enumerable: true, writable: true, configurable: true });
  }
  return out;
}

const parseModule = Effect.fnUntraced(function* (value: unknown, label: string): Effect.fn.Return<OperatingRules, IoError, "naive/VentureFs"> {
  const problems = yield* moduleProblems(value);
  if (problems.length) throw new OperatingRulesError(`${label}: ${problems.join("; ")}`);
  return value as OperatingRules;
});

/** The module at `file`, checked against the schema. Throws OperatingRulesError when it is invalid. */
export const readOperatingRules = Effect.fnUntraced(function* (file: string): Effect.fn.Return<OperatingRules, IoError | NotFound, "naive/VentureFs"> {
  return yield* parseModule(yield* readJson(file), file);
});

/** The default module with a venture overlay merged on top. The overlay is not a full module. */
export const applyOverlay = Effect.fnUntraced(function* (base: OperatingRules, overlay: unknown, label: string): Effect.fn.Return<OperatingRules, IoError, "naive/VentureFs"> {
  if (!isRecord(overlay)) throw new OperatingRulesError(`${label}: a venture module is a JSON object`);
  return yield* parseModule(merge(base, overlay), label);
});

const ventureDir = Effect.fnUntraced(function* (file: string): Effect.fn.Return<string | null, never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  let dir = dirname(file);
  for (;;) {
    if ((yield* fs.exists(join(dir, "venture.json")))) return dir;
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
});

/**
 * The operating rules for a gate run. The default module lives in the framework root.
 * When the package sits inside a venture, that venture's operating-rules.json is merged over it.
 */
export const operatingRulesFor = Effect.fnUntraced(function* (root: string, packageFile?: string): Effect.fn.Return<OperatingRules, IoError | NotFound, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const base = yield* readOperatingRules(join(root, DEFAULT_MODULE));
  const venture = packageFile ? (yield* ventureDir(resolve(packageFile))) : null;
  if (!venture) return base;
  const file = ventureFile(venture, VENTURE_MODULE);
  if (!(yield* fs.exists(file))) return base;
  return yield* applyOverlay(base, yield* readJson(file), file);
});

/** The rejection disposition the membership gate copies onto a rejected package. */
export function dispositionOf(rules: OperatingRules) {
  const retry = rules.rejection.retry;
  return {
    on_reject: retry.on_reject,
    retry_by: retry.retry_by,
    retries: retry.retries,
    then: retry.then,
    escalate_to: retry.escalate_to,
  };
}
