#!/usr/bin/env node
// The target architecture (EE-266, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md): what the maker means the
// business, or one of its products, to be. foundation/target/business.json is the business target and
// foundation/target/products/<product>.json each product's, record type target-architecture
// (packages/naive/src/records/target-architecture.schema.json).
//
//   naive target show [--product <id>] [--json]                         the target, its parts and the proposals waiting
//   naive target propose --part <file.json> [--product <id>] [--by <person>] [--json]
//   naive target accept <part> --by <person> [--product <id>] [--json]  a person's
//
//   node packages/naive/src/engine/target.ts <venture dir> show|propose|accept ...
//
// propose files the part as an EE-211 candidate on one open decision for the target, target-business or
// target-product-<product> (a decided one is followed by -2, -3 and so on), as the acting agent, or as a person with
// --by. The candidate's patch adds the part, so mentura merge after a person decides it writes the part stamped
// accepted by the person who merges (applyTargetPatch in packages/naive/src/engine/target-parts.ts). A rerun of the
// same part adds nothing. accept is that decision and merge in one step for a person, and it also accepts a part an
// agent wrote into the target through the router without acceptance. It refuses an acting agent.
//
// A part is refused when its slot does not exist (a sub-matrix of the Venture Anatomy Matrix on the business target,
// a column of the Product Anatomy Matrix on a product target, or a linked telos, goal, requirement or bet that the
// venture holds), when it adopts a block the pattern library lacks or a block whose slot is another sub-matrix, and
// when it already carries accepted_by or accepted_at. A product target needs the product's card and the business
// target first, because it nests under it.
//
// The baseline and the gap are gap.ts (naive target gap, EE-267, EE-269), and a gap the phase gate reads holds the phase
// change (lifecycle.ts). Borrowed parts recommended for an empty slot are borrowed-parts.ts (naive target recommend,
// EE-268): each is a candidate on its own open decision, target-borrow-<slot>, and accept also takes a part proposed
// there, deciding and merging that decision in the person's name.
//
// Reading files is an Effect through VentureFs (EE-125). The decision doors in packages/naive/src/engine/decisions.ts
// write the decisions and the merge, and a part already in the target is accepted through writeRecordEffect.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun, NotFound, Refused, SchemaInvalid, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { actingAgent, agentFromEnv } from "../core/provenance.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { validateValue } from "../records/validate.ts";
import { writeRecordEffect } from "../store/record-write.ts";
import { addCandidate, approve, decisionFile, decisionFiles, merge, notVenturePerson, propose, refusedPerson } from "./decisions.ts";
import { BORROW_PREFIX, BUSINESS_FILE, BUSINESS_ROUTE, CONOPS_FIELD, CONOPS_ID, isAccepted, partsById, productFile, productRoute, samePart, slotKind, slotText, unaccepted, type Part } from "./target-parts.ts";
import type { DecisionRecord, PatternCatalog, TargetArchitecture } from "../records/types/records.d.ts";
import { now as clockNow } from "../platform/clock.ts";

// EE_ROOT points the module at another copy of the repository (used by the checks' tests).
const root = (): string => process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
const ANATOMY = "packages/naive/src/functions/strategy/venture-anatomy.json";
const PRODUCT_ANATOMY = "packages/naive/src/functions/products/frameworks/product-anatomy/phases.json";
const LIBRARY = "packages/naive/library/patterns";
/** The decision class a target's decisions carry: the target says what the venture is for. */
const CLASS = "strategy-or-constitution";
/** Who files a proposal when no agent says it is acting and no person is named. */
const DEFAULT_AGENT = "strategy-agent";

/** What a part is checked against: the slots that exist and the blocks the pattern library has. */
export type Known = { submatrices: Set<string>; columns: Set<string>; blocks: Map<string, { name: string; submatrix: string }> };
/** Which target: the business's, or one product's. */
export type Level = { product?: string };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const now = (): string => clockNow().toISOString().replace(/\.\d+Z$/, "Z");
const schemaErrors = (value: unknown): string[] => {
  const v = validateValue("target-architecture.schema.json", value);
  return v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l));
};

/** The target's file and route, and the decision ids its proposals go on. */
export const where = ({ product }: Level) => product
  ? { file: productFile(product), route: productRoute(product), base: `target-product-${product}`, at: "foundation/target/products", name: product, what: `the target for product ${product}` }
  : { file: BUSINESS_FILE, route: BUSINESS_ROUTE, base: "target-business", at: "foundation/target", name: "business", what: "the business target" };

/** Every catalog of the pattern library, in file name order, each with its blocks in the catalog's own order. */
export const catalogsEffect = Effect.fnUntraced(function* (): Effect.fn.Return<Partial<PatternCatalog>[], NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const base = root();
  const out: Partial<PatternCatalog>[] = [];
  for (const f of (yield* fs.list(join(base, LIBRARY))).filter((x) => x.endsWith(".json")).sort()) out.push((yield* readJson(join(base, LIBRARY, f))) as Partial<PatternCatalog>);
  return out;
});

/** The sub-matrices of the Venture Anatomy Matrix, the columns of the Product Anatomy Matrix and the library's blocks. */
export const knownEffect = Effect.fn("knownEffect")(function* (): Effect.fn.Return<Known, NaiveError, "naive/VentureFs"> {
  const base = root();
  const anatomy = yield* readJson(join(base, ANATOMY));
  const submatrices = new Set<string>(isObject(anatomy) && Array.isArray(anatomy.submatrices) ? anatomy.submatrices.flatMap((s: unknown) => (isObject(s) && typeof s.id === "string" ? [s.id] : [])) : []);
  const phases = yield* readJson(join(base, PRODUCT_ANATOMY));
  const weights = isObject(phases) && isObject(phases.weights) ? Object.values(phases.weights) : [];
  const columns = new Set<string>(weights.flatMap((w) => (isObject(w) ? Object.keys(w) : [])));
  const blocks = new Map<string, { name: string; submatrix: string }>();
  for (const cat of yield* catalogsEffect()) for (const b of Array.isArray(cat.blocks) ? cat.blocks : []) blocks.set(`${cat.id}/${b.id}`, { name: b.name, submatrix: b.slot.submatrix });
  return { submatrices, columns, blocks };
});

/**
 * Every finding for one part on a target of the given level, from the slots and blocks alone. Pure, so the check and
 * the tests call it on copies. A business target's slots are Venture Anatomy sub-matrices and linked records; a
 * product target's are Product Anatomy columns and linked records. An adopted block names a block the library has,
 * on the sub-matrix the block fills. The concept of operations links the telos.
 */
export function partErrors(p: Part, level: "business" | "product", known: Known, { conops = false }: { conops?: boolean } = {}): string[] {
  const out: string[] = [];
  const kind = slotKind(p.slot);
  const s = p.slot;
  if (conops) {
    if (!("record" in s) || s.record !== "foundation/telos") out.push(`the concept of operations links the telos: its slot is { "record": "foundation/telos" }, not ${slotText(s)}`);
    if (p.id !== CONOPS_ID) out.push(`the concept of operations has the id ${CONOPS_ID}, not ${p.id}`);
  } else if (p.id === CONOPS_ID) out.push(`${CONOPS_ID} is the concept of operations' id: give the part another id`);
  if ("anatomy" in s) {
    if (level !== "business") out.push(`part ${p.id} fills ${slotText(s)}, a Venture Anatomy Matrix slot, which only the business target has: a product target's slots are Product Anatomy columns`);
    else if (!known.submatrices.has(s.anatomy)) out.push(`part ${p.id} fills ${slotText(s)}, but ${s.anatomy} is not a sub-matrix of the Venture Anatomy Matrix (${[...known.submatrices].join(", ")})`);
  }
  if ("product_anatomy" in s) {
    if (level !== "product") out.push(`part ${p.id} fills ${slotText(s)}, a Product Anatomy column, which only a product target has: the business target's slots are Venture Anatomy sub-matrices`);
    else if (!known.columns.has(s.product_anatomy)) out.push(`part ${p.id} fills ${slotText(s)}, but ${s.product_anatomy} is not a column of the Product Anatomy Matrix (${[...known.columns].join(", ")})`);
  }
  if (kind === "record" && p.value !== undefined) out.push(`part ${p.id} links ${slotText(s)}, whose words stay in that record: a linked part carries no value`);
  if (kind !== "record" && p.value === undefined && p.origin?.kind !== "adopted") out.push(`part ${p.id} fills ${slotText(s)} with no value: say what the maker means for the slot`);
  if (p.origin?.kind === "adopted") {
    const b = known.blocks.get(p.origin.block);
    if (!b) out.push(`part ${p.id} adopts ${p.origin.block}, which is not a block of the pattern library (${LIBRARY}/<catalog>.json, <catalog>/<block>)`);
    else if (!("anatomy" in s) || s.anatomy !== b.submatrix) out.push(`part ${p.id} adopts ${p.origin.block}, which fills the ${b.submatrix} sub-matrix, but the part's slot is ${slotText(s)}: put it in { "anatomy": "${b.submatrix}" }`);
  }
  return out;
}

/** The route a linked part names for the telos. */
export const TELOS_ROUTE = "foundation/telos";

/**
 * Where a venture holds its telos: an unmigrated foundation/telos.json, which keeps no status (status null), else the
 * goal of kind venture that the telos framework renders the foundation/telos route from (frameworks/telos/adapter.ts),
 * the first by file name as the adapter reads it, whose status a person sets (EE-210; a goal with none is proposed).
 * null when the venture holds neither.
 */
export const telosRecord = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<{ file: string; status: string | null } | null, never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  if (yield* fs.exists(ventureFile(dir, `${TELOS_ROUTE}.json`))) return { file: `${TELOS_ROUTE}.json`, status: null };
  const names = (yield* Effect.orElseSucceed(fs.list(ventureFile(dir, "foundation/goals")), (): string[] => [])).filter((f) => f.endsWith(".json")).sort();
  for (const name of names) {
    const file = `foundation/goals/${name}`;
    const goal = yield* Effect.orElseSucceed(readJson(ventureFile(dir, file)), (): unknown => null);
    if (isObject(goal) && goal.kind === "venture") return { file, status: typeof goal.status === "string" ? goal.status : "proposed" };
  }
  return null;
});

/** Why a linked part's record is missing, or null: the telos, goal, requirement or bet its route names. */
export const linkError = Effect.fnUntraced(function* (dir: string, p: Part): Effect.fn.Return<string | null, never, "naive/VentureFs"> {
  if (!("record" in p.slot)) return null;
  const fs = yield* VentureFs;
  const route = p.slot.record;
  if (route === TELOS_ROUTE) return (yield* telosRecord(dir)) ? null : `part ${p.id} links ${route}, which the venture does not hold (no ${route}.json and no goal of kind venture): write the telos first, since a target links a record and never copies it`;
  return (yield* fs.exists(ventureFile(dir, `${route}.json`))) ? null : `part ${p.id} links ${route}, which the venture does not hold (${route}.json): write it first, since a target links a record and never copies it`;
});

/** The stored target of a level, or null when the file does not exist. */
export const readTarget = Effect.fnUntraced(function* (dir: string, level: Level): Effect.fn.Return<Partial<TargetArchitecture> | null, NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const f = ventureFile(dir, where(level).file);
  if (!(yield* fs.exists(f))) return null;
  const v = yield* readJson(f);
  return isObject(v) ? (v as Partial<TargetArchitecture>) : null;
});

/** The products that have a target, by file name. */
export const productTargets = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<string[], NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const d = ventureFile(dir, "foundation/target/products");
  if (!(yield* fs.isDirectory(d))) return [];
  return (yield* fs.list(d)).filter((x) => x.endsWith(".json")).map((x) => x.slice(0, -5)).sort();
});

/** One decision of a target with the parts its candidates propose. */
type Filed = { id: string; record: DecisionRecord; parts: { part: Part; candidate: string; withdrawn: boolean; proposed_by: string }[] };

/** The part a candidate's patch adds, or null when it adds none. */
const partOf = (c: NonNullable<DecisionRecord["candidates"]>[number]): Part | null => {
  for (const t of c.patch ?? []) {
    if (t.field === "parts" && Array.isArray(t.value) && isObject(t.value[0])) return t.value[0] as Part;
    if (t.field === CONOPS_FIELD && isObject(t.value)) return t.value as Part;
  }
  return null;
};

/** One filed decision with the parts its candidates propose. */
const filedAt = Effect.fnUntraced(function* (dir: string, file: string): Effect.fn.Return<Filed, NaiveError, "naive/VentureFs"> {
  const record = (yield* readJson(ventureFile(dir, file))) as DecisionRecord;
  const parts = (record.candidates ?? []).flatMap((c) => {
    const part = partOf(c);
    return part ? [{ part, candidate: c.id, withdrawn: !!c.withdrawn_at, proposed_by: c.proposed_by?.id ?? c.proposed_by?.kind ?? "unknown" }] : [];
  });
  return { id: record.id, record, parts };
});

/** Every decision filed for a target, oldest first: base, base-2, base-3 and so on, while one exists. */
const filedFor = Effect.fnUntraced(function* (dir: string, level: Level): Effect.fn.Return<Filed[], NaiveError, "naive/VentureFs"> {
  const { base } = where(level);
  const out: Filed[] = [];
  for (let n = 1; ; n++) {
    const file = decisionFile(dir, n === 1 ? base : `${base}-${n}`);
    if (!file) break;
    out.push(yield* filedAt(dir, file));
  }
  return out;
});

/** The open borrow decisions of the business target (target-borrow-<slot>, borrowed-parts.ts), whose candidates a person accepts too. */
const openBorrowed = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<Filed[], NaiveError, "naive/VentureFs"> {
  const out: Filed[] = [];
  for (const file of decisionFiles(dir).filter((f) => /(^|\/)foundation\/target\/decisions\/business\.borrow-[a-z0-9-]+\.decision\.json$/.test(f)).sort()) {
    const f = yield* filedAt(dir, file);
    if (f.id.startsWith(BORROW_PREFIX) && (f.record.status === "open" || f.record.status === "deferred")) out.push(f);
  }
  return out;
});

/** The open decision of a target, or the id the next one takes. */
const openOf = (filed: Filed[], base: string): { open: Filed | null; next: string; n: number } => {
  const open = filed.find((f) => f.record.status === "open" || f.record.status === "deferred") ?? null;
  const n = filed.length + 1;
  return { open, next: n === 1 ? base : `${base}-${n}`, n };
};

/** Why a product target cannot be written yet, or null: the product's card and the business target come first. */
const nestingError = Effect.fnUntraced(function* (dir: string, level: Level): Effect.fn.Return<string | null, never, "naive/VentureFs"> {
  if (!level.product) return null;
  const fs = yield* VentureFs;
  if (!(yield* fs.exists(ventureFile(dir, `products/${level.product}.json`)))) return `the venture has no product ${level.product} (products/${level.product}.json): a product target is for a product card the venture holds`;
  if (!(yield* fs.exists(ventureFile(dir, BUSINESS_FILE)))) return `${level.product}'s target nests under the business target, which is not written yet (${BUSINESS_FILE}): accept a part of the business target first`;
  return null;
});

/** Every finding for a part someone means to put in a target: its shape, its slot, its block and its link. */
const proposalErrors = Effect.fnUntraced(function* (dir: string, part: unknown, level: Level): Effect.fn.Return<{ part: Part | null; errors: string[] }, NaiveError, "naive/VentureFs"> {
  if (!isObject(part)) return { part: null, errors: ["a part is a JSON object with an id, a slot and an origin"] };
  const p = { origin: { kind: "original" }, ...part } as Part;
  const conops = p.id === CONOPS_ID;
  const wrapper = { level: level.product ? "product" : "business", ...(level.product ? { product: level.product, parent: BUSINESS_ROUTE } : {}), parts: conops ? [] : [p], ...(conops ? { [CONOPS_FIELD]: p } : {}) };
  const shape = schemaErrors(wrapper);
  if (shape.length) return { part: null, errors: shape.map((l) => `the part does not match target-architecture.schema.json: ${l}`) };
  const errors = partErrors(p, level.product ? "product" : "business", yield* knownEffect(), { conops });
  const link = yield* linkError(dir, p);
  if (link) errors.push(link);
  const nest = yield* nestingError(dir, level);
  if (nest) errors.push(nest);
  return { part: p, errors };
});

/** The patch that adds a part to a target, with the target's own fields, so merging it can create the file. */
export const patchFor = (p: Part, level: Level) => [
  { field: "level", value: level.product ? "product" : "business" },
  ...(level.product ? [{ field: "product", value: level.product }, { field: "parent", value: BUSINESS_ROUTE }] : []),
  p.id === CONOPS_ID ? { field: CONOPS_FIELD, value: unaccepted(p) } : { field: "parts", value: [unaccepted(p)] },
];

const doorFailed = (rule: string, r: { ok: boolean; error?: string }) => new Refused({ rule, message: r.error ?? "refused" });

export type Proposed = { decision: string; part: string; added: boolean; why?: string; target: string; decide?: string };

/**
 * File a part as a candidate on the target's open decision. As a person when by is given, else as the acting agent.
 * A part already in the target as it is, or already proposed on the open decision as it is, adds nothing. A different
 * proposal under an id the open decision already has is refused, so two ideas never share one id.
 */
export const proposePart = Effect.fn("proposePart")(function* (dir: string, input: unknown, opts: Level & { by?: string; via?: string } = {}): Effect.fn.Return<Proposed, NaiveError, "naive/VentureFs"> {
  const level: Level = { product: opts.product };
  const w = where(level);
  if (isObject(input) && ("accepted_by" in input || "accepted_at" in input)) return yield* new Refused({ rule: "target-acceptance", message: `only a person accepts a part of the target, so a proposal carries no accepted_by or accepted_at: propose it without them, and a person runs naive target accept ${String(input.id ?? "<part>")} --by <person>` });
  const checked = yield* proposalErrors(dir, input, level);
  if (!checked.part || checked.errors.length) return yield* new Refused({ rule: "target-part", message: checked.errors.join("\n") });
  const p = checked.part;
  const by = opts.by;
  if (by !== undefined) {
    const refused = yield* Effect.sync(() => refusedPerson(dir, by));
    if (refused) return yield* new Refused({ rule: "person-only", message: `proposing as a person: ${refused}` });
  }
  const agentId = actingAgent(by) ?? DEFAULT_AGENT;
  const stored = yield* readTarget(dir, level);
  const there = partsById(stored).get(p.id);
  if (there && samePart(there, p)) return { decision: "", part: p.id, added: false, why: `${p.id} is already in ${w.what} as proposed${isAccepted(there) ? `, accepted by ${there.accepted_by}` : ""}`, target: w.file };
  const filed = yield* filedFor(dir, level);
  const { open, next } = openOf(filed, w.base);
  const had = open?.parts.find((x) => x.candidate === p.id);
  if (open && had && !had.withdrawn) {
    if (samePart(had.part, p)) return { decision: open.id, part: p.id, added: false, why: `${p.id} is already proposed on ${open.id} as it is`, target: w.file, decide: `naive target accept ${p.id} --by <person>${level.product ? ` --product ${level.product}` : ""}` };
    return yield* new Refused({ rule: "target-part", message: `${open.id} already has a different proposal for part ${p.id}: give the part another id, or a person withdraws the old one (mentura withdraw ${open.id} --by <person> --option ${p.id})` });
  }
  let decision = open?.id;
  if (!decision) {
    const n = Number(next.match(/-(\d+)$/)?.[1] ?? 1);
    const filedNew = yield* Effect.sync(() => propose(dir, {
      id: next, at: w.at, name: n === 1 ? w.name : `${w.name}.${n}`, class: CLASS,
      question: `Which parts belong in ${w.what}?`,
      decides: { record: "target-architecture", path: w.file },
      note: "Each candidate adds one part (EE-266). A person decides with a candidate's id and merges, which accepts the part in their name: naive target accept <part> --by <person> does both.",
    }, { agentId, via: opts.via ?? "cli" }));
    if (!filedNew.ok) return yield* doorFailed("target-decision", filedNew);
    decision = next;
  }
  const label = `${slotText(p.slot)}: ${p.value ?? (p.origin.kind === "adopted" ? p.origin.block : "linked")}`.slice(0, 200);
  const added = yield* Effect.sync(() => addCandidate(dir, decision, { id: p.id, label, ...(p.why ? { why: p.why } : {}), file: w.file, patch: patchFor(p, level) },
    by !== undefined ? { by, via: opts.via ?? "cli" } : { agentId, via: opts.via ?? "cli" }));
  if (!added.ok) return yield* doorFailed("target-decision", added);
  return { decision, part: p.id, added: true, target: w.file, decide: `naive target accept ${p.id} --by <person>${level.product ? ` --product ${level.product}` : ""}` };
});

export type Accepted = { part: string; target: string; accepted_by: string; accepted_at: string; decision?: string; provenance?: string };

/**
 * A person accepts a part. The part proposed on the target's open decision is decided and merged in their name; a
 * part an agent wrote into the target without acceptance is stamped and written; a part proposed on an earlier
 * decision a person decided otherwise is put on the open decision first, in the person's name. Refuses an acting
 * agent, anyone who is not a person of the venture and a part already accepted as it is.
 */
export const acceptPart = Effect.fn("acceptPart")(function* (dir: string, id: string, opts: Level & { by?: string; via?: string } = {}): Effect.fn.Return<Accepted, NaiveError, "naive/VentureFs"> {
  const level: Level = { product: opts.product };
  const w = where(level);
  const by = opts.by;
  if (!by) return yield* new Refused({ rule: "person-only", message: "accepting a part of the target needs the person's name (--by)" });
  const refused = yield* Effect.sync(() => refusedPerson(dir, by));
  if (refused) return yield* new Refused({ rule: "person-only", message: `only a person accepts a part of the target: ${refused}` });
  const via = opts.via ?? "cli";
  const filed = yield* filedFor(dir, level);
  const { open } = openOf(filed, w.base);
  let pending = open?.parts.find((x) => x.candidate === id && !x.withdrawn);
  let decision = pending ? open?.id : undefined;
  if (!pending && !level.product) {
    // A borrowed part recommended for an empty slot waits on its own decision, target-borrow-<slot>.
    for (const b of yield* openBorrowed(dir)) {
      const hit = b.parts.find((x) => x.candidate === id && !x.withdrawn);
      if (hit) { pending = hit; decision = b.id; break; }
    }
  }
  const stored = yield* readTarget(dir, level);
  const there = partsById(stored).get(id);
  if (!pending && there && !isAccepted(there)) {
    // An agent wrote the part through the router without acceptance: the person stamps it, and nothing else changes.
    const checked = yield* proposalErrors(dir, there, level);
    if (checked.errors.length) return yield* new Refused({ rule: "target-part", message: checked.errors.join("\n") });
    const at = now();
    const stamped: Part = { ...there, accepted_by: by, accepted_at: at };
    const next: Partial<TargetArchitecture> = id === CONOPS_ID && stored?.concept_of_operations ? { ...stored, [CONOPS_FIELD]: stamped }
      : { ...stored, parts: (stored?.parts ?? []).map((x) => (x.id === id ? stamped : x)) };
    const bad = schemaErrors(next);
    if (bad.length) return yield* new SchemaInvalid({ schema: "target-architecture.schema.json", errors: bad });
    const entry = yield* writeRecordEffect(dir, w.file, next, { route: w.route, activity: "write", agent: agentFromEnv("person", via, { id: by }), note: `accepted part ${id} of ${w.what} (accepted by ${by})` });
    return { part: id, target: w.file, accepted_by: by, accepted_at: at, provenance: entry.hash };
  }
  if (!pending) {
    // A proposal an earlier decision did not choose goes back on the table, in the person's name, before it is decided.
    const older = [...filed].reverse().flatMap((f) => f.parts.filter((x) => x.candidate === id && !x.withdrawn)).at(0);
    if (!older) {
      if (there) return yield* new Refused({ rule: "target-acceptance", message: `part ${id} of ${w.what} is already accepted by ${there.accepted_by ?? "a person"}${there.accepted_at ? ` at ${there.accepted_at}` : ""}` });
      return yield* new NotFound({ what: `part ${id} in ${w.what} or a proposal of it`, path: w.file });
    }
    if (there && samePart(there, older.part)) return yield* new Refused({ rule: "target-acceptance", message: `part ${id} of ${w.what} is already accepted as proposed, by ${there.accepted_by ?? "a person"}` });
    const put = yield* proposePart(dir, older.part, { product: level.product, by, via });
    decision = put.decision;
    pending = { part: older.part, candidate: id, withdrawn: false, proposed_by: by };
  }
  const checked = yield* proposalErrors(dir, pending.part, level);
  if (checked.errors.length) return yield* new Refused({ rule: "target-part", message: checked.errors.join("\n") });
  const d = String(decision);
  const decided = yield* Effect.sync(() => approve(dir, d, { by, answer: id, via, note: `accepted part ${id} of ${w.what}` }));
  if (!decided.ok) return yield* doorFailed("target-decision", decided);
  const merged = yield* Effect.sync(() => merge(dir, d, { by, via }));
  if (!merged.ok) return yield* doorFailed("target-decision", merged);
  const after = partsById(yield* readTarget(dir, level)).get(id);
  return { part: id, target: w.file, accepted_by: after?.accepted_by ?? by, accepted_at: after?.accepted_at ?? now(), decision: d, provenance: merged.result.provenance };
});

export type Shown = {
  level: "business" | "product"; product: string | null; target: string; exists: boolean;
  concept_of_operations: Part | null; parts: (Part & { slot_text: string; accepted: boolean })[];
  proposals: { decision: string; part: Part; slot_text: string; proposed_by: string }[];
  products: string[];
};

/** A target as it stands, the parts waiting on its open decision, and on the business target the products with one. */
export const show = Effect.fn("show")(function* (dir: string, level: Level = {}): Effect.fn.Return<Shown, NaiveError, "naive/VentureFs"> {
  const w = where(level);
  const stored = yield* readTarget(dir, level);
  const filed = yield* filedFor(dir, level);
  const { open } = openOf(filed, w.base);
  return {
    level: level.product ? "product" : "business", product: level.product ?? null, target: w.file, exists: stored !== null,
    concept_of_operations: stored?.concept_of_operations ?? null,
    parts: (stored?.parts ?? []).map((p) => ({ ...p, slot_text: slotText(p.slot), accepted: isAccepted(p) })),
    proposals: (open?.parts ?? []).filter((x) => !x.withdrawn).map((x) => ({ decision: open?.id ?? "", part: x.part, slot_text: slotText(x.part.slot), proposed_by: x.proposed_by })),
    products: level.product ? [] : yield* productTargets(dir),
  };
});

/** Every finding for one venture's targets at rest. The check (packages/naive/src/checks/check-target.ts) prints them. */
export const targetErrors = Effect.fn("targetErrors")(function* (dir: string): Effect.fn.Return<{ errors: string[]; checked: number }, NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const known = yield* knownEffect();
  const errors: string[] = [];
  const levels: Level[] = [...((yield* fs.exists(ventureFile(dir, BUSINESS_FILE))) ? [{}] : []), ...(yield* productTargets(dir)).map((product) => ({ product }))];
  for (const level of levels) {
    const w = where(level);
    const value = yield* readJson(ventureFile(dir, w.file)).pipe(Effect.catchTag("ParseError", () => Effect.succeed(null)));
    if (!isObject(value)) { errors.push(`${w.file}: does not parse as a JSON object`); continue; }
    const shape = schemaErrors(value);
    if (shape.length) { errors.push(...shape.map((l) => `${w.file}: ${l}`)); continue; }
    const t = value as TargetArchitecture;
    const want = level.product ? "product" : "business";
    if (t.level !== want) errors.push(`${w.file}: its level is ${t.level}, but the file is ${want === "business" ? "the business target" : "a product target"}`);
    if (level.product && t.product !== level.product) errors.push(`${w.file}: it names product ${t.product}, not ${level.product}, its file name`);
    const nest = yield* nestingError(dir, level);
    if (nest) errors.push(`${w.file}: ${nest}`);
    const seen = new Set<string>();
    const all: { p: Part; conops: boolean }[] = [...t.parts.map((p) => ({ p, conops: false })), ...(t.concept_of_operations ? [{ p: t.concept_of_operations, conops: true }] : [])];
    for (const { p, conops } of all) {
      if (seen.has(p.id)) errors.push(`${w.file}: part id ${p.id} is used twice`);
      seen.add(p.id);
      for (const e of partErrors(p, want, known, { conops })) errors.push(`${w.file}: ${e}`);
      const link = yield* linkError(dir, p);
      if (link) errors.push(`${w.file}: ${link}`);
      if (p.accepted_by !== undefined) {
        const who = yield* Effect.sync(() => notVenturePerson(dir, p.accepted_by ?? ""));
        if (who) errors.push(`${w.file}: part ${p.id} is accepted by ${p.accepted_by}, but only a person accepts a part: ${who}`);
      }
    }
  }
  return { errors, checked: levels.length };
});

const partLine = (p: Part, extra = ""): string => {
  const origin = p.origin?.kind === "adopted" ? `adopted ${p.origin.block}` : "original";
  const state = isAccepted(p) ? `accepted by ${p.accepted_by}${p.accepted_at ? ` at ${p.accepted_at}` : ""}` : "not accepted";
  return `  ${p.id}  ${slotText(p.slot)}  ${origin}  ${extra || state}${p.value ? `\n      ${p.value}` : ""}`;
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const valued = ["--by", "--product", "--part"];
  const flag = (name: string): string | undefined => { const i = argv.indexOf(name); return i < 0 ? undefined : argv[i + 1]; };
  const [dir, cmd = "show", id] = argv.filter((a, i) => !a.startsWith("--") && !valued.includes(argv[i - 1]));
  const json = argv.includes("--json");
  const product = flag("--product");
  const usage = "usage: node packages/naive/src/engine/target.ts <venture dir> show [--product <id>] [--json]\n"
    + "       node packages/naive/src/engine/target.ts <venture dir> propose --part <file.json> [--product <id>] [--by <person>] [--json]\n"
    + "       node packages/naive/src/engine/target.ts <venture dir> accept <part> --by <person> [--product <id>] [--json]";
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (!dir || !["show", "propose", "accept"].includes(cmd) || (cmd === "accept" && !id) || (cmd === "propose" && !flag("--part"))) return yield* new CannotRun({ message: usage });
    if (cmd === "show") {
      const s = yield* show(dir, { product });
      if (json) { console.log(JSON.stringify(s, null, 2)); return; }
      console.log(`${s.target} (${s.product ? `the target for product ${s.product}` : "the business target"})${s.exists ? "" : ": not written yet"}`);
      if (s.concept_of_operations) console.log(`concept of operations:\n${partLine(s.concept_of_operations)}`);
      console.log(s.parts.length ? `parts:\n${s.parts.map((p) => partLine(p)).join("\n")}` : "no parts yet");
      if (s.proposals.length) console.log(`proposed on ${s.proposals[0].decision}, waiting for a person:\n${s.proposals.map((x) => partLine(x.part, `proposed by ${x.proposed_by}`)).join("\n")}`);
      if (s.products.length) console.log(`product targets: ${s.products.join(", ")} (naive target show --product <id>)`);
      console.log(`\nOnly a person accepts a part: naive target accept <part> --by <person>. Nothing written. The gap is naive target gap, and a gap the phase gate reads holds naive phase; borrowed parts for an empty slot are naive target recommend.`);
      return;
    }
    if (cmd === "propose") {
      const file = String(flag("--part"));
      const part = yield* readJson(file);
      const out = yield* proposePart(dir, part, { product, by: flag("--by") });
      console.log(json ? JSON.stringify(out, null, 2) : out.added ? `proposed part ${out.part} on ${out.decision}. A person accepts it: ${out.decide}` : `nothing added: ${out.why}`);
      return;
    }
    const out = yield* acceptPart(dir, String(id), { product, by: flag("--by") ?? process.env.MENTURA_PERSON });
    console.log(json ? JSON.stringify(out, null, 2) : `part ${out.part} of ${out.target} accepted by ${out.accepted_by} at ${out.accepted_at}${out.decision ? ` (decided and merged ${out.decision})` : ""}`);
  });
  await runMain(program);
}
