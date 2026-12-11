// Migration strategy-elements (foundation package 0.6.0, EE-283, docs/design/STRATEGY_BUILDING_BLOCKS_2026-12-01.md):
// the telos, the exit criteria, the constraints and venture.json's core fields are folded into the strategy records
// that are now each element's one home.
//
//   mission.json            statement from core.promise, serves from core.promised_to
//   vision.json             statement, end_state and horizon from the telos: the goal of kind venture, else an
//                           unmigrated foundation/telos.json
//   values.json             will_not from constraints.must_not[].statement and core.must_not
//   value-proposition.json  advantage from core.competence and core.unfair_advantage
//   initiatives/<phase>-exit.json  one proposed initiative per phase whose exit criteria are written: each criterion a
//                           milestone (reached when it is met), serving the goals whose measures the criteria serve
//
// It folds and never moves: the sources stay as they are, because the phase gate, the telos check and the documents
// still read them (the archives come after the gates read the new records). A record that already exists is never
// overwritten, and a field it already holds is never changed, so a rerun writes nothing. A values record needs at least
// one value and a value proposition needs a statement, which only a person names, so when either record is missing the
// words that would fold into it are escalated, and stay where they are. A record that would fail its schema is escalated,
// never written.
//
// Every read and every change goes through ctx (packages/naive/src/engine/upgrades.ts), so this module holds no file I/O
// of its own: fold() is a pure function of the records ctx hands it.

import { validateValue } from "../../records/validate.ts";

/** One record as ctx reads it: its logical path, and its value or why it does not parse. */
type Got = { path: string; value?: unknown; error?: string };
/** The part of the upgrade context (packages/naive/src/engine/upgrades.ts) this migration uses. */
type Ctx = {
  records(folder: string): Got[];
  record(rel: string): Got | null;
  write(rel: string, text: string, opts?: { activity?: string; note?: string; derived_from?: string[]; log?: boolean }): void;
  escalate(msg: string): void;
  note(msg: string): void;
};
type Obj = Record<string, unknown>;

/** What the fold reads: each source and each record it may write or fill, as it stands. */
export type Sources = {
  venture: Obj | null;
  goals: { path: string; value: Obj }[];
  telos: Obj | null;
  constraints: Obj | null;
  exits: { path: string; value: Obj }[];
  mission: Obj | null;
  vision: Obj | null;
  values: Obj | null;
  valueProposition: Obj | null;
  initiatives: readonly string[];
};
/** One record to write: its path, schema, body, where it came from and the provenance note. */
export type Fold = { path: string; schema: string; body: Obj; from: string[]; note: string };

export const id = "strategy-elements";
export const describe = "Folds the telos, exit criteria, constraints and venture.json's core fields into the mission, vision, values, value proposition and strategic initiatives (EE-283), leaving the sources as they are";

const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() !== "" ? v.trim() : null);
const json = (x: unknown): string => JSON.stringify(x, null, 2) + "\n";
const blank = (v: unknown): boolean => v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0);
const sentence = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`);
const PHASE_TITLE: Readonly<Record<string, string>> = { discovery: "Discovery", validation: "Validation", beachhead: "Beachhead", scale: "Scale", platform: "Platform" };

/** The goal ids a list of measure ids serves: a goal/measure id names its goal, a bare id every goal holding that measure. Pure. */
export function goalsServed(serves: readonly string[], goals: Sources["goals"]): string[] {
  const out = new Set<string>();
  for (const m of serves) {
    const [g, measure] = m.includes("/") ? m.split("/", 2) : [null, m];
    for (const { value } of goals) {
      const gid = text(value.id);
      if (!gid || (g !== null && g !== gid)) continue;
      if ((Array.isArray(value.measures) ? value.measures : []).some((x) => isObj(x) && x.id === measure)) out.add(gid);
    }
  }
  return [...out].sort();
}

/** What the fold writes, and what it cannot fold and escalates. Pure. */
export function fold(s: Sources): { writes: Fold[]; escalations: string[] } {
  const writes: Fold[] = [], escalations: string[] = [];
  const venture = s.venture ? text(s.venture.id) : null;
  const base: Obj = venture ? { venture } : {};
  const core = s.venture && isObj(s.venture.core) ? s.venture.core : {};

  const promise = text(core.promise);
  if (!s.mission && promise) {
    const serves = text(core.promised_to);
    writes.push({ path: "foundation/mission.json", schema: "mission", body: { ...base, statement: promise, ...(serves ? { serves } : {}) }, from: ["venture.json"], note: "mission from venture.json core.promise and core.promised_to" });
  }

  const end = s.goals.find((g) => g.value.kind === "venture");
  const telos = end ? { path: end.path, value: end.value } : s.telos ? { path: "foundation/telos.json", value: s.telos } : null;
  const statement = telos ? text(telos.value.statement) : null;
  if (!s.vision && telos && statement) {
    const endState = text(telos.value.end_state), horizon = telos.value.horizon;
    writes.push({ path: "foundation/vision.json", schema: "vision", body: { ...base, statement, ...(endState ? { end_state: endState } : {}), ...(typeof horizon === "number" || typeof horizon === "string" ? { horizon } : {}) },
      from: [telos.path], note: `vision from the telos's statement, end state and horizon (${telos.path})` });
  }

  const mustNot = s.constraints && Array.isArray(s.constraints.must_not) ? s.constraints.must_not : [];
  const willNot = [...new Set([...mustNot.map((c) => (isObj(c) ? text(c.statement) : null)), text(core.must_not)].filter((x): x is string => x !== null))];
  const willFrom = [...(mustNot.length ? ["foundation/constraints.json"] : []), ...(text(core.must_not) ? ["venture.json"] : [])];
  if (willNot.length && s.values && blank(s.values.will_not))
    writes.push({ path: "foundation/values.json", schema: "values", body: { ...s.values, will_not: willNot }, from: willFrom, note: "will_not from constraints.must_not and core.must_not" });
  else if (willNot.length && !s.values)
    escalations.push(`foundation/values.json does not exist and needs at least one value a person names, so what the business will not do (${willNot.join("; ")}) stays in ${willFrom.join(" and ")}: write the values, then add those lines to will_not`);

  const advantage = [text(core.competence), text(core.unfair_advantage)].filter((x): x is string => x !== null).map(sentence).join(" ");
  if (advantage && s.valueProposition && blank(s.valueProposition.advantage))
    writes.push({ path: "foundation/value-proposition.json", schema: "value-proposition", body: { ...s.valueProposition, advantage }, from: ["venture.json"], note: "advantage from venture.json core.competence and core.unfair_advantage" });
  else if (advantage && !s.valueProposition)
    escalations.push(`foundation/value-proposition.json does not exist and needs a statement a person writes, so the competitive advantage (${advantage}) stays in venture.json core: write the value proposition, then set its advantage`);

  const fallback = end ? text(end.value.id) : null;
  for (const { path, value } of s.exits) {
    const phase = text(value.phase);
    const criteria = (Array.isArray(value.criteria) ? value.criteria : []).filter(isObj).filter((c) => text(c.statement));
    if (!phase || !criteria.length) continue;
    const initiative = `${phase}-exit`, file = `foundation/initiatives/${initiative}.json`;
    if (s.initiatives.includes(file)) continue;
    const served = goalsServed(criteria.flatMap((c) => (Array.isArray(c.serves) ? c.serves.filter((x): x is string => typeof x === "string") : [])), s.goals);
    const serves = served.length ? served : fallback ? [fallback] : [];
    if (!serves.length) { escalations.push(`${path}: its criteria serve no goal this venture holds and there is no goal of kind venture, so no initiative is drafted from them`); continue; }
    writes.push({ path: file, schema: "strategic-initiative", from: [path], note: `initiative from the ${phase} exit criteria, each criterion a milestone`, body: {
      ...base, id: initiative, name: `Leave ${PHASE_TITLE[phase] ?? phase}`, why: `What must be true to leave ${PHASE_TITLE[phase] ?? phase}, from its exit criteria (${path})`, serves,
      milestones: criteria.map((c) => ({ name: String(text(c.statement)), status: isObj(c.met) ? "reached" : "planned" })), status: "proposed" } });
  }
  return { writes, escalations };
}

const objOf = (g: Got | null): Obj | null => (g && isObj(g.value) ? g.value : null);
const objsIn = (got: Got[]): { path: string; value: Obj }[] => got.flatMap((g) => (isObj(g.value) ? [{ path: g.path, value: g.value }] : []));

export function apply(_dir: string, ctx: Ctx) {
  const sources: Sources = {
    venture: objOf(ctx.record("venture.json")),
    goals: objsIn(ctx.records("foundation/goals")),
    telos: objOf(ctx.record("foundation/telos.json")),
    constraints: objOf(ctx.record("foundation/constraints.json")),
    exits: objsIn(ctx.records("foundation/exit-criteria")),
    mission: objOf(ctx.record("foundation/mission.json")),
    vision: objOf(ctx.record("foundation/vision.json")),
    values: objOf(ctx.record("foundation/values.json")),
    valueProposition: objOf(ctx.record("foundation/value-proposition.json")),
    initiatives: ctx.records("foundation/initiatives").map((g) => g.path),
  };
  const { writes, escalations } = fold(sources);
  let wrote = 0;
  for (const w of writes) {
    const checked = validateValue(`${w.schema}.schema.json`, w.body);
    if (checked.status !== 0) { ctx.escalate(`${w.path} would fail its schema (${(checked.stderr || checked.stdout).trim()}), so it was not written: ${w.note}`); continue; }
    ctx.write(w.path, json(w.body), { activity: "write", derived_from: w.from, note: `${w.note} (EE-283)` });
    wrote++;
  }
  for (const e of escalations) ctx.escalate(e);
  if (wrote) ctx.note(`${wrote} strategy record${wrote === 1 ? "" : "s"} written from the telos, exit criteria, constraints and core fields, which stay as they are until the gates read the new records`);
}
