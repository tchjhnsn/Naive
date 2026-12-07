#!/usr/bin/env node
// The venture development lifecycle (VDL): where a venture is, what its phase's gate asks, and whether
// it may move on. Phases and gates are defined once, in the phase modules (packages/naive/src/phases/<id>/phase.json, EE-126);
// each venture states its own exit criteria per phase (foundation/exit-criteria/<phase>.json, or its telos before migration). A criterion is met when a person
// says so, with evidence; a phase change is a person's decision, and the gate refuses it while the
// current phase has unmet criteria, unless the person overrides it with a reason (logged).
//
//   node packages/naive/src/engine/lifecycle.ts <venture dir>                                  where the venture is, as text (--json)
//   node packages/naive/src/engine/lifecycle.ts <venture dir> meet <criterion> [--evidence <text>] [--by <person>]
//   node packages/naive/src/engine/lifecycle.ts <venture dir> advance <phase> [--reason <text>] [--override <why>] [--by <person>]
//   node packages/naive/src/engine/lifecycle.ts <venture dir> recycle <phase> --by <person> --why <text> [--items <a,b>]
//
// advance goes one phase forward, and skipping a phase needs --override. Going back is recycle, after
// Cooper's Stage-Gate recycle outcome (EE-264): a person moves the venture to an earlier phase to redo
// the work that phase proves, and the move is recorded as a decided decision (packages/naive/src/engine/decisions.ts) with the
// phases, the reason and the gate items that motivated it. advance refuses an earlier phase and names it,
// so no venture ever goes back with nothing recorded. The phase is a node kind on the venture graph's one machine
// (packages/naive/src/engine/kinds/phase.ts): advance and recycle ask its table, and the change itself, with its
// staleness, is packages/naive/src/engine/freshness.ts's changePhase, which asks the table again at the write.
// advance and recycle are Effects; the CLI below runs them.
//
// The gate and the evidence that clears it come from the venture's lifecycle playbook (venture.json
// lifecycle_playbook; packages/naive/src/functions/products/frameworks/product-anatomy/playbooks/). With none named, product-first is
// read and its evidence is reported only, so a venture that never chose keeps today's behavior. A venture
// that names a playbook cannot pass a gate until a met exit criterion supplies each piece of its evidence.
//
// Gate strength (EE-156): lifecycle also reports the phase gate's items on their evidence ladders
// (packages/naive/src/engine/phase-gate.ts) as phase_gate. With naive.config.json phase_gates.enforce true, each
// fail-closed shortfall joins blocking, so advance refuses without --override; otherwise it is reported only.
//
// Gaps (EE-269): every gap between an accepted part of the venture's target architecture and its baseline that the
// current phase's gate reads (phase_gate.gaps, from packages/naive/src/engine/gap.ts) joins blocking whatever enforce
// says, naming the part, its decision gap-business-<part> or gap-product-<product>-<part> (or that none is filed yet
// and naive target gap --propose files it) and what clears it: a person's decided change-the-target with a reason,
// or a decided change-the-thing once the evidence matches. As with proof, a person passes it only with --override and
// a reason, which the phase change keeps. A venture with no target, or no accepted part, is never held by a gap.

import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { type EntryAgent } from "../core/provenance.ts";
import { authorFromProcess } from "../terms/authorship.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { writeRecord } from "../store/record-write.ts";
import { changePhase, type PhaseChanged } from "./freshness.ts";
import { Effect } from "effect";
import { IoError, Refused, type NaiveError, type NotFound, type ParseError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import type { VentureServices } from "../core/effect/runtime.ts";
import { transition, type PhaseId, type PhasePayload } from "./kinds/phase.ts";
import { approve, propose, refusedPerson } from "./decisions.ts";
import { exitCriteria } from "./canonical.ts";
import { validateValue } from "../records/validate.ts";
import { runSync } from "../core/effect/run.ts";
import { loadPhases } from "../phases/phases.ts";
import { meter, phaseGateEffect } from "./phase-gate.ts";
import { phaseProof } from "./phase-proof.ts";
import type { DecisionRecord, ExitCriteria, LifecyclePlaybook, Telos, Venture } from "../records/types/records.d.ts";
import { now as clockNow } from "../platform/clock.ts";

type Criterion = ExitCriteria["criteria"][number];
type Agent = EntryAgent;

/**
 * The person a phase change or a met criterion is recorded as. An agent process is refused.
 * MENTURA_ACTOR=person is that person. With the process unset, an explicit person id is the
 * caller naming who decided. A command that only claims person, with no id and no process, is refused.
 */
function phaseAuthor(by: Agent | undefined, error: string): { ok: true; agent: Agent } | { ok: false; error: string } {
  const env = process.env.MENTURA_ACTOR?.trim().toLowerCase();
  if (env === "agent" || by?.kind === "agent") return { ok: false, error };
  if (env === "person") {
    const fromProcess = authorFromProcess({
      via: typeof by?.via === "string" ? by.via : "cli",
      by: typeof by?.id === "string" ? by.id : undefined,
      account: typeof by?.account === "string" ? by.account : undefined,
    });
    if (fromProcess.kind !== "person") return { ok: false, error };
    return { ok: true, agent: fromProcess };
  }
  if (by?.kind === "person" && typeof by.id === "string" && by.id.length > 0) return { ok: true, agent: by };
  return { ok: false, error };
}

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
const load = (f: string) => JSON.parse(readFileSync(f, "utf8"));
export const PHASES = runSync(loadPhases()).map(({ id, name, question, gate, binding_constraint }) => ({ id, name, question, gate: gate.name, binding_constraint }));
export const DEFAULT_PLAYBOOK = "product-first";
const playbookDir = join(root, "packages/naive/src/functions/products/frameworks/product-anatomy/playbooks");
/** Every lifecycle playbook Naive ships, read through VentureFs. */
export const playbooks = Effect.fnUntraced(function* (): Effect.fn.Return<LifecyclePlaybook[], IoError | NotFound | ParseError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: LifecyclePlaybook[] = [];
  for (const f of (yield* fs.list(playbookDir)).filter((f) => f.endsWith(".json"))) out.push((yield* readJson(join(playbookDir, f))) as LifecyclePlaybook);
  return out;
});
/** One lifecycle playbook by id, or null. */
export const playbookOf = Effect.fnUntraced(function* (id: string): Effect.fn.Return<LifecyclePlaybook | null, IoError | NotFound | ParseError, "naive/VentureFs"> {
  return (yield* playbooks()).find((p) => p.id === id) ?? null;
});
// Exit criteria are canonical records (foundation/exit-criteria/<phase>.json), read through packages/naive/src/engine/canonical.ts;
// a venture not yet migrated by telos-to-goals falls back to its telos's phases.

/**
 * Where the venture is in the lifecycle and what stands between it and the next phase.
 * @param opts.decidedBy the person deciding the phase change, for the gate's authority item
 */
export const lifecycle = Effect.fn("lifecycle")(function* (dir: string, { decidedBy }: { decidedBy?: string | null } = {}) {
  const v = (yield* readJson(join(dir, "venture.json"))) as { id: string; phase: Venture["phase"]; lifecycle_playbook?: string };
  const i = PHASES.findIndex((p) => p.id === v.phase);
  // canonical.ts and the telos adapter it falls back to read their records synchronously; they have no Effect path yet.
  const ec = yield* Effect.try({ try: () => exitCriteria(dir, v.phase), catch: (cause) => new IoError({ path: dir, op: `read the ${v.phase} exit criteria of`, cause }) });
  const criteria: { id: string; statement: string; evidence: string | null; met: NonNullable<Criterion["met"]> | null }[] = ec.criteria.map((c: Criterion) => ({ id: c.id, statement: c.statement, evidence: c.evidence ?? null, met: c.met ?? null }));
  const unmet = criteria.filter((c) => !c.met).map((c) => c.id);
  const chosen = !!v.lifecycle_playbook;
  const pb = yield* playbookOf(v.lifecycle_playbook ?? DEFAULT_PLAYBOOK);
  const ph = pb?.phases.find((x) => x.phase === v.phase);
  // Each piece of the playbook's gate evidence, and the met criteria that supply it.
  const evidence = (ph?.evidence ?? []).map((e) => {
    const re = new RegExp(e.match, "i");
    const by = criteria.filter((c) => c.met && (re.test(c.id) || re.test(c.statement ?? "") || re.test(c.met.evidence ?? "") || re.test(c.evidence ?? ""))).map((c) => c.id);
    return { id: e.id, statement: e.statement, met_by: by, met: by.length > 0 };
  });
  const missing = chosen ? evidence.filter((e) => !e.met) : [];
  const blocking = [
    ...(!criteria.length ? [`no exit criteria for ${v.phase}: state what must be true to leave it (foundation/exit-criteria/${v.phase}.json)`] : unmet.map((id) => `exit criterion ${id} is not met`)),
    ...(!pb && chosen ? [`no lifecycle playbook ${v.lifecycle_playbook}`] : []),
    ...missing.map((e) => `the ${pb?.id} playbook clears ${v.phase} on ${e.statement}; no met exit criterion supplies it`),
  ];
  const gate = yield* phaseGateEffect(dir, { decidedBy });
  if (gate.enforce) blocking.push(...gate.blocking.map((b) => `gate strength: ${b}`));
  // Proof of work (EE-227): the gate's records are the ones the venture recorded, and the phase's runs check out.
  // Always blocking: a person passes it only with --override and a reason.
  const proof = yield* phaseProof(dir, v.phase);
  blocking.push(...proof.blocking.map((b) => `proof: ${b}`));
  // Gaps on parts the gate reads (EE-269): always blocking, like proof.
  blocking.push(...gate.gaps.map((g) => `gap: ${g.sentence}`));
  const cur = PHASES[i] ? { ...PHASES[i], gate: ph?.gate ?? PHASES[i].gate } : null;
  return {
    venture: v.id, phase: v.phase, step: i + 1, of: PHASES.length,
    current: cur, next: PHASES[i + 1] ?? null,
    playbook: pb ? { id: pb.id, version: pb.version, chosen } : null,
    gate_evidence: evidence,
    source: ec.source, file: ec.file,
    telos: ec.source === "telos" ? ec.file : null,
    exit_criteria: criteria,
    phase_gate: gate,
    proof,
    ready: criteria.length > 0 && blocking.length === 0,
    blocking,
  };
});

/** Where the venture is: what lifecycle succeeds with. */
export type Lifecycle = Effect.Success<ReturnType<typeof lifecycle>>;

/**
 * A person marks one of the current phase's exit criteria met, with the evidence for it.
 *
 * Still sync, and debt: meet is the exit criterion's flow, not the phase kind's. It reads the criteria through
 * canonical.ts's exitCriteria, which has no Effect path, and writes through the sync writeRecord. Converting it to
 * VentureFs and writeRecordEffect belongs with the exit criterion's own kind (not built).
 */
export function meet(dir: string, id: string, { evidence, by }: { evidence?: string; by?: Agent } = {}) {
  const resolved = phaseAuthor(by, "only a person can say an exit criterion is met; an agent can propose it");
  if (resolved.ok === false) return { ok: false, error: resolved.error };
  const agent = resolved.agent;
  const v: { phase: string } = load(join(dir, "venture.json"));
  const ec = exitCriteria(dir, v.phase);
  if (!ec.file) return { ok: false, error: `the venture has no exit criteria for ${v.phase} yet, so none to meet` };
  const rec: unknown = ec.record;
  const list: Criterion[] | undefined = ec.source === "telos" ? (rec as Telos).phases?.find((p) => p.phase === v.phase)?.exit_criteria : (rec as ExitCriteria).criteria;
  const c = list?.find((x) => x.id === id);
  if (!c) return { ok: false, error: `${v.phase} has no exit criterion ${id}` };
  c.met = { at: clockNow().toISOString(), by: String(agent.id ?? "person"), ...(evidence ? { evidence } : {}) };
  // Checked against its schema first, so a bad record never lands.
  const ok = validateValue(ec.source === "telos" ? "telos.schema.json" : "exit-criteria.schema.json", rec);
  if (ok.status !== 0) return { ok: false, error: `the record would not match its schema:\n${(ok.stdout + ok.stderr).trim()}` };
  writeRecord(dir, ec.file, rec, { route: ec.source === "telos" ? "foundation/telos" : `foundation/exit-criteria/${v.phase}`, activity: "confirm", agent, note: `exit criterion ${v.phase}/${id} met${evidence ? `: ${evidence}` : ""}` });
  return { ok: true, result: { phase: v.phase, criterion: id, met: c.met } };
}

const listed = (): string => PHASES.map((p) => p.id).join(", ");
/** A refused phase change. The rules are the phase kind's (packages/naive/src/engine/kinds/phase.ts); the lifecycle only
 *  words them with what it knows, such as the gate's blocking items. */
const refusal = (rule: string, message: string): Refused => new Refused({ rule: `phase-${rule}`, message });

/** What a person's advance returns: the move, and the gate it went through. */
export type Advanced = PhaseChanged & { gate: { phase: string; gate: string | undefined; passed: boolean; overridden: string | null; strength: { preset: unknown; enforced: boolean; ready: boolean; passed: unknown; risks: unknown } | null } };

/**
 * A person moves the venture to another phase, through the gate. The phase kind's table decides (one phase on through
 * a passed gate, or further with an override), and freshness.ts's changePhase asks it again at the write.
 */
export const advance = Effect.fn("advance")(function* (dir: string, to: string, { reason, override, by, now }: { reason?: string; override?: string; by?: Agent; now?: string } = {}):
  Effect.fn.Return<Advanced, NaiveError, "naive/VentureFs"> {
  const resolved = phaseAuthor(by, "a phase change is a person's decision; an agent can suggest it, never make it");
  if (resolved.ok === false) return yield* refusal("authority", resolved.error);
  const agent = resolved.agent;
  const l = yield* lifecycle(dir, { decidedBy: String(agent.id ?? "person") });
  const from = l.phase as PhaseId;
  const asked: PhasePayload = { to, read: from, gate: l.ready, ...(override ? { override } : {}) };
  const t = transition(from, "advance", "person", asked);
  if (t.refused) {
    const at = PHASES.findIndex((p) => p.id === from), target = PHASES.findIndex((p) => p.id === to);
    if (t.refused.guard === "skip") return yield* refusal("skip", `${to} skips ${PHASES.slice(at + 1, target).map((p) => p.id).join(", ")}; pass --override "<why>" to skip`);
    if (t.refused.guard === "gate") return yield* refusal("gate", `the ${l.current?.gate} gate is not passed: ${l.blocking.join("; ")}. Meet them with naive phase --meet <id>, or pass --override "<why>"`);
    if (t.refused.guard !== null) return yield* refusal(t.refused.guard, t.refused.why);
    if (target < 0) return yield* refusal("not-a-phase", `${to} is not a phase (${listed()})`);
    if (target === at) return yield* refusal("same", `${l.venture} is already in ${to}`);
    // Going back is the gate's recycle outcome, not an advance: one door records it, so no venture moves
    // back with nothing on the record (EE-264).
    if (target < at) return yield* refusal("earlier", `${to} is earlier than ${l.phase}: moving a venture back is a recycle, which is a person's recorded decision. Run naive phase recycle ${to} --by <your name> --why "<text>"`);
    return yield* refusal(t.refused.rule, t.refused.why);
  }
  const why = [reason, override && `gate overridden: ${override}`].filter(Boolean).join("; ");
  const r = yield* changePhase(dir, "advance", asked, { reason: why || `${l.current?.gate} passed`, by: agent, now });
  return { ...r, gate: { phase: l.phase, gate: l.current?.gate, passed: l.ready, overridden: override ?? null, strength: l.phase_gate.strictness ? { preset: l.phase_gate.preset, enforced: l.phase_gate.enforce, ready: l.phase_gate.ready, passed: l.phase_gate.passed, risks: l.phase_gate.risks } : null } };
});

/** The decision class a phase change belongs to: the founder's call on whether to go on, in
 *  governance/decision-rights.json. A recycle needs no class of its own. */
export const RECYCLE_CLASS = "continue-or-stop";
/** Who words the recycle question: Naive's own lifecycle, as a convention, so the decision is drafted by
 *  the framework and not by an agent. A person answers it. */
const RECYCLE_DRAFTER = "lifecycle";

/** The ids a recycle may name as what motivated it: the gate items and exit criteria of the phase the
 *  venture is leaving, which are what the gate asks there. */
const motivators = (l: Lifecycle): string[] => [...l.phase_gate.items.map((i) => i.id), ...l.exit_criteria.map((c) => c.id)];

/** Every phase change the venture has already recorded, so each one keeps its own decision. */
const recorded = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<DecisionRecord[], IoError | NotFound | ParseError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: DecisionRecord[] = [];
  for (const f of (yield* fs.list(ventureFile(dir, "decisions"))).filter((f) => f.endsWith(".decision.json"))) {
    const d = (yield* readJson(ventureFile(dir, `decisions/${f}`))) as DecisionRecord;
    if (d.phase_change !== undefined) out.push(d);
  }
  return out;
});

/**
 * A person moves the venture back to an earlier phase, the gate's recycle outcome (EE-264, after
 * Cooper's Stage-Gate go, kill, hold and recycle): the work a phase proves did not hold, so the venture
 * goes back and does it again. It is the person's call and no one else's, and it is never silent. The
 * decision is recorded first, as a decided decision carrying the phases, the reason and the gate items
 * that motivated it, because a decision door can refuse and a refused recycle must leave the phase where
 * it was; the phase then changes, which marks every per-phase record stale. The phase kind's table
 * (packages/naive/src/engine/kinds/phase.ts) is asked before the decision is filed, naming the decision it will
 * file, and again at the write, where only that decision, decided, lets the move through.
 *
 * @param why why the venture goes back, required: a recycle with no reason is refused
 * @param items the gate items or exit criteria of the phase being left that motivated it, if any
 */
export const recycle = Effect.fn("recycle")(function* (dir: string, to: string, { why, items, by, now }: { why?: string; items?: string[]; by?: Agent; now?: string } = {}):
  Effect.fn.Return<Recycled, NaiveError, "naive/VentureFs"> {
  const resolved = phaseAuthor(by, "moving a venture back a phase is a person's decision; an agent can suggest it, never make it");
  if (resolved.ok === false) return yield* refusal("authority", resolved.error);
  const agent = resolved.agent;
  const l = yield* lifecycle(dir);
  const from = l.phase as PhaseId;
  const id = `recycle-${(yield* recorded(dir)).length + 1}`;
  // Who decided, and what motivated it, are read here and judged by the kind's `named` and `items` guards.
  const name = agent.id ? String(agent.id) : "";
  const known = motivators(l);
  const asked: PhasePayload = { to, read: from, why: why ?? "", decision: id, by: name, by_refused: name ? refusedPerson(dir, name) ?? null : null, items: items ?? [], known_items: known };
  const t = transition(from, "recycle", "person", asked);
  if (t.refused) {
    if (t.refused.guard === "reason") return yield* refusal("reason", `going back to ${to} is recorded as a decision, so it needs its reason: --why "<text>"`);
    if (t.refused.guard === "named") return yield* refusal("person", t.refused.why);
    if (t.refused.guard === "items") return yield* refusal("items", `${l.phase}${t.refused.why.replace(/^the phase being left/, "")}`);
    if (t.refused.guard !== null) return yield* refusal(t.refused.guard, t.refused.why);
    if (PHASES.findIndex((p) => p.id === to) < 0) return yield* refusal("not-a-phase", `${to} is not a phase (${listed()})`);
    if (to === from) return yield* refusal("same", `${l.venture} is already in ${to}`);
    if (PHASES.findIndex((p) => p.id === to) > PHASES.findIndex((p) => p.id === from)) return yield* refusal("forward", `a recycle goes back: ${to} is not earlier than ${l.phase}. Moving on is naive phase ${to}, through the ${l.current?.gate ?? l.phase} gate`);
    return yield* refusal(t.refused.rule, t.refused.why);
  }
  const note = [
    `${l.venture} was in ${l.phase}, whose gate is ${l.current?.gate ?? "unnamed"}. A recycle moves it back to ${to}: the work ${to} proves is done again, and the ${l.phase} gate is answered again afterwards.`,
    items?.length ? `What motivated it: ${items.join(", ")}.` : "No gate item was named.",
    `Every record with a per-phase freshness profile goes stale in ${to}, and the phases between are walked again.`,
  ].join(" ");
  const filed = propose(dir, { id, question: `Keep ${l.venture} in ${l.phase}, or move it back to ${to}?`, note, class: RECYCLE_CLASS,
    options: [`stay in ${l.phase}`, `recycle to ${to}`], decides: { record: "venture", path: "venture.json" },
    phase_change: { kind: "recycle", from: l.phase, to: t.to, ...(items?.length ? { gate_items: items } : {}) } }, { agentId: RECYCLE_DRAFTER, framework: true, via: "cli" });
  if (!filed.ok) return yield* refusal("decision", filed.error ?? `decision ${id} could not be filed`);
  const decided = approve(dir, id, { by: name, answer: `recycle to ${to}`, reasons: [{ claim: why ?? "", kind: "for" }],
    note: `${name} moved ${l.venture} back from ${l.phase} to ${to}: ${why}`, via: "cli" });
  if (!decided.ok) return yield* refusal("decision", decided.error ?? `decision ${id} could not be decided`);
  // The decision stands even when the move itself fails: it says what the person decided, which is true.
  const r = yield* changePhase(dir, "recycle", asked, { reason: `recycled to ${to}: ${why} (decision ${id})`, by: agent, now }).pipe(
    Effect.mapError((e) => refusal(e._tag === "Refused" ? e.rule.replace(/^phase-/, "") : e._tag, `${e.message}. Decision ${id} is recorded; ${l.venture} is still in ${l.phase}`)));
  return { ...r, recycle: { decision: id, from: l.phase, to, why: why ?? "", gate_items: items ?? [], gate: l.current?.gate ?? null, class: RECYCLE_CLASS } };
});

/** What a person's recycle returns: the move, and the decided decision it was recorded as. */
export type Recycled = PhaseChanged & { recycle: { decision: string; from: string; to: string; why: string; gate_items: string[]; gate: string | null; class: string } };

const text = (l: Lifecycle) => [
  `${l.venture}: ${l.current?.name ?? l.phase} (phase ${l.step} of ${l.of})`,
  l.current ? `  ${l.current.question}` : "",
  l.current ? `  Gate: ${l.current.gate}${l.playbook ? ` (${l.playbook.id} playbook${l.playbook.chosen ? "" : ", the default"})` : ""}` : "",
  ...l.gate_evidence.map((e) => `  ${e.met ? "✓" : "○"} evidence ${e.id}: ${e.statement}${e.met ? `  (from ${e.met_by.join(", ")})` : ""}`),
  ...(l.exit_criteria.length ? l.exit_criteria.map((c) => `  ${c.met ? "✓" : "○"} ${c.id}: ${c.statement}${c.met ? `  (met ${c.met.at.slice(0, 10)} by ${c.met.by})` : ""}`) : [`  ○ ${l.blocking[0]}`]),
  ...(l.phase_gate?.strictness ? [`  Gate strength (${l.phase_gate.preset} policy, ${l.phase_gate.enforce ? "enforced" : "reported only"}):`,
    ...l.phase_gate.items.map((r) => `    ${r.passed ? "✓" : "○"} ${meter(r.level)} ${r.label}: ${r.level} / needs ${r.min}, ${r.boundary}`)] : []),
  ...(l.phase_gate?.gaps.length ? [`  Gaps on the target that the gate reads (${l.phase_gate.gaps.length}):`, ...l.phase_gate.gaps.map((g) => `    ○ ${g.sentence}`)] : []),
  ...(l.proof ? [`  Proof (${l.proof.proven ? "proven" : "not proven"}):`, ...l.proof.records.map((r) => `    ${r.state === "proven" || r.state === "adopted" ? "✓" : "○"} ${r.type}: ${r.why}`), ...l.proof.work.map((w) => `    ${w.ok ? "✓" : "○"} ${w.workflow}${w.subject ? ` for ${w.subject}` : ""}: ${w.why}`)] : []),
  l.next ? `Next: ${l.next.name}, ${l.next.question}${l.ready ? "  Ready: naive phase " + l.next.id : ""}` : "This is the last phase.",
].filter(Boolean).join("\n");

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, cmd, arg, ...rest] = process.argv.slice(2);
  const all = process.argv.slice(2);
  const opt = (k: string) => { const i = all.indexOf(`--${k}`); return i < 0 ? undefined : all[i + 1]; };
  if (!dir || !existsSync(join(dir, "venture.json"))) { console.error("usage: node packages/naive/src/engine/lifecycle.ts <venture dir> [meet <criterion> | advance <phase> | recycle <phase> --by <person> --why <text>]"); process.exit(2); }
  const named = opt("by");
  const by = named ? authorFromProcess({ via: "cli", by: named }) : undefined;
  const out = <R,>(r: { ok: boolean; error?: string; result?: R }): R => { if (!r.ok || r.result === undefined) { console.error(r.error); process.exit(1); } return r.result; };
  // The entry point runs a phase change's Effect: a refusal prints its sentence and exits 1, as before.
  const run = <R,>(effect: Effect.Effect<R, NaiveError, VentureServices>): R => { try { return runSync(effect); } catch (e) { console.error(e instanceof Error ? e.message : String(e)); return process.exit(1); } };
  if (!cmd || cmd.startsWith("--")) { const l = run(lifecycle(dir)); console.log(all.includes("--json") ? JSON.stringify(l, null, 2) : text(l)); }
  else if (cmd === "meet") { out(meet(dir, arg, { evidence: opt("evidence"), by })); console.log(text(run(lifecycle(dir)))); }
  else if (cmd === "advance") { const r = run(advance(dir, arg, { reason: opt("reason"), override: opt("override"), by })); console.log(`${r.venture}: ${r.from} -> ${r.to}. ${r.note}`); }
  else if (cmd === "recycle") {
    const items = opt("items")?.split(",").map((s) => s.trim()).filter(Boolean);
    const r = run(recycle(dir, arg, { why: opt("why") ?? opt("reason"), items, by }));
    console.log(`${r.venture}: ${r.from} -> ${r.to}, recycled (decision ${r.recycle.decision}). ${r.note}`);
  }
  else { console.error(`unknown command ${cmd}`); process.exit(2); }
  void rest;
}
