// The weekly reviews' judge sites (EE-263, docs/design/JEV_IN_NAIVE_2026-11-28.md "Weekly reviews"): the judge halves
// of six workflow steps that the observed runner asks through the judge seam (packages/naive/src/engine/step-judge.ts
// looks each up in SITES by its question file's site). Each site's code looks first: it gathers the records to judge,
// settles the step by a rule when there are none, and keeps every count, date and set difference in code.
//
//   site                 step it judges                                   what code keeps
//   bug-triage           products/weekly-product-review triage-bugs       which bugs are new or name no capability
//   pipeline-stages      marketing-and-sales/weekly-pipeline-review       the stage criteria (STAGE_CRITERIA), stage age
//                        check-stages
//   lead-screen          marketing-and-sales/campaign-daily-review        which leads have no first response
//                        screen-leads (before answer-leads)
//   compliance-duties    risk-and-compliance/weekly-compliance-check      which grants and leases are new, the duties
//                        catch-new                                        (DUTIES) and every due date
//   postmortem-trigger   capabilities/postmortem check-trigger (a screen) which handoffs are new, failed twice
//   bet-screen           strategy/bet-review screen-evidence              which evidence entries this run appended
//
// Every question asked about one item is keyed `<question>:<item>` (and `:<n>` for a criterion or a duty), so one
// request carries every item. bug-triage is staged: it walks the product tree one level per request, each a Choice over
// the children of the node picked above the line, until it reaches a capability (hierarchical classification).
// A label is proposed only at or above the yes line; anything between the lines is named as unsure for the step that
// takes the call, and a person decides every move, obligation, reply and resolution. Lines are each detector's,
// Typesafe's default 0.7 and 0.3, until a person accepts a change through the detection ledger.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { runSync } from "../core/effect/run.ts";
import { noulCall, type ChoiceAnswer, type JudgeAnswer, type JudgeQuestion, type NoulAnswer, type ScoreAnswer } from "../core/judge-protocol.ts";
import { question } from "../core/judge-questions.ts";
import { entriesEffect } from "../core/provenance.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { readAsOf } from "../store/as-of.ts";
import type { Bet, Bug, Handoff as HandoffRecord, Lease, Opportunity, Ownership, PreRegistration, ProductCapability } from "../records/types/records.d.ts";
import type { JudgeSite, Line } from "./step-judge.ts";

const LIVE = new Set(["write", "accept", "merge", "rollback"]);
/** The label of a Choice's none option. */
const NONE = "none";
type Answers = Readonly<Record<string, JudgeAnswer>>;

/** Every JSON record in a venture folder, by id (the file name), skipping what does not parse. */
function recordsIn<T>(dir: string, folder: string): { id: string; entity: string; body: T }[] {
  const at = ventureFile(dir, folder);
  if (!existsSync(at)) return [];
  return readdirSync(at).filter((f) => f.endsWith(".json")).sort().flatMap((f) => {
    try { return [{ id: f.slice(0, -5), entity: `${folder}/${f}`, body: JSON.parse(readFileSync(join(at, f), "utf8")) as T }]; } catch { return []; }
  });
}

/** The records under a folder that went live after t (all of them before the first run), from the provenance log. */
function liveSince(dir: string, folder: string, t: string | null): Set<string> {
  const out = new Set<string>();
  for (const l of runSync(entriesEffect(dir))) if (l.entity?.startsWith(`${folder}/`) && LIVE.has(l.activity) && (!t || l.at > t)) out.add(l.entity);
  return out;
}

const choice = (a: Answers, k: string) => a[k] as ChoiceAnswer | undefined;
const noul = (a: Answers, k: string) => a[k] as NoulAnswer | undefined;
const pct = (p: number | undefined) => (p === undefined ? "unanswered" : p.toFixed(2));
/** A Noul read against the line, an unanswered one as unsure. Pure. */
const call = (a: Answers, k: string, line: Line): "yes" | "no" | "unsure" => { const n = noul(a, k); return n ? noulCall(n.noul, line) : "unsure"; };
const lines = (xs: string[]) => xs.map((x) => `- ${x}`).join("\n");

// ---- bug-triage ------------------------------------------------------------------------------------------------

/** The bug scale's levels, lowest first, as the Score's levels are. */
export const SEVERITIES = ["P3", "P2", "P1", "P0"] as const;
type Node = { id: string; name: string; kind: string; parent: string | null; product: string; summary?: string };

/** The answer keys of one bug's walk down the tree, by depth. */
const areaKey = (bug: string, depth: number) => `area:${bug}:${depth}`;

/**
 * The nodes picked for one bug, in depth order, each at or above the yes line. `ask` is true when the walk reached a
 * category and the level below it has not been asked yet; `stopped` names the first level that was asked and not
 * answered above the line (none picked, unanswered, or below it). Pure.
 */
export function walk(answers: Answers, bug: string, nodes: ReadonlyMap<string, Node>, line: Line): { path: Node[]; ask: boolean; stopped: { depth: number; top: string | null; p: number } | null } {
  const path: Node[] = [];
  for (let d = 0; ; d++) {
    if (!(areaKey(bug, d) in answers) && d > 0) return { path, ask: true, stopped: null };
    const a = choice(answers, areaKey(bug, d));
    const node = a ? nodes.get(a.choice) : undefined;
    if (!a || a.choice === NONE || !node || a.confidence < line.yes) return { path, ask: false, stopped: { depth: d, top: a?.choice ?? null, p: a?.confidence ?? 0 } };
    path.push(node);
    if (node.kind === "capability") return { path, ask: false, stopped: null };
  }
}

const bugTriage: JudgeSite = {
  prepare: ({ dir, since, file }) => {
    const fresh = liveSince(dir, "product/bugs", since);
    const bugs = recordsIn<Bug>(dir, "product/bugs").filter((b) => (b.body.status === "open" || b.body.status === "in-progress") && (!b.body.capability || fresh.has(b.entity)));
    if (!bugs.length) return { rule: "no open bug is new since the review last finished or lacks a capability, so there is nothing to triage; code decided it and no judge was asked" };
    const tree = recordsIn<ProductCapability>(dir, "product/capabilities").filter((c) => c.body.status !== "retired")
      .map((c): Node => ({ id: c.body.id ?? c.id, name: c.body.name, kind: c.body.kind, parent: c.body.parent ?? null, product: c.body.product, ...(c.body.summary ? { summary: c.body.summary } : {}) }));
    const nodes = new Map(tree.map((n) => [n.id, n]));
    const children = (parent: string | null) => tree.filter((n) => n.parent === parent || (parent === null && n.parent !== null && !nodes.has(n.parent)));
    const options = (xs: Node[]) => Object.fromEntries([...xs.map((n) => [n.id, `${n.kind === "category" ? "Category" : "Capability"} ${n.name}${n.summary ? `: ${n.summary}` : ""}`]), [NONE, "None of these"]]);
    const state = {
      bugs: Object.fromEntries(bugs.map((b) => [b.id, { title: b.body.title, status: b.body.status, severity: b.body.severity, capability: b.body.capability ?? null, repro: b.body.repro ?? [] }])),
      tree: tree.map((n) => ({ id: n.id, name: n.name, kind: n.kind, parent: n.parent, product: n.product })),
    };
    const top = children(null);
    const questions: Record<string, JudgeQuestion> = {};
    for (const b of bugs) {
      questions[`severity:${b.id}`] = question(file, "severity", { bug: b.id });
      if (top.length) questions[areaKey(b.id, 0)] = question(file, "area", { bug: b.id, nodes: options(top) });
    }
    return {
      ask: { state, questions },
      next: (answers, line) => {
        const more: Record<string, JudgeQuestion> = {};
        for (const b of bugs) {
          const { path, ask } = walk(answers, b.id, nodes, line);
          const at = path.at(-1);
          if (!ask || !at) continue;
          const below = children(at.id);
          if (below.length) more[areaKey(b.id, path.length)] = question(file, "area", { bug: b.id, nodes: options(below) });
        }
        return Object.keys(more).length ? { state, questions: more } : null;
      },
      read: (answers, line) => {
        const out: string[] = [];
        let low = 1;
        for (const b of bugs) {
          const s = answers[`severity:${b.id}`] as ScoreAnswer | undefined;
          const sure = !!s && s.confidence >= line.yes;
          const sev = s ? SEVERITIES[s.score] : null;
          low = Math.min(low, s?.confidence ?? 0);
          const { path, stopped } = walk(answers, b.id, nodes, line);
          const cap = path.at(-1)?.kind === "capability" ? path.at(-1) : null;
          const route = path.map((n) => n.name).join(" > ");
          const serious = b.body.severity === "P0" || b.body.severity === "P1" || sev === "P0" || sev === "P1";
          out.push(`${b.id} (${b.body.title}): severity ${sure ? `${sev} at ${pct(s?.confidence)}` : `unsure (top ${sev ?? "unanswered"} at ${pct(s?.confidence)})`}${sure && sev !== b.body.severity ? `, the record says ${b.body.severity}` : ""}; capability ${cap ? `${cap.id} (${route})` : !tree.length ? "not asked: the venture has no product tree" : `unsure${route ? ` below ${route}` : ""}${stopped?.top ? ` (top ${stopped.top} at ${pct(stopped.p)})` : ""}`}${!sure && serious ? "; raise it to the product lead, because a P0 or P1 the judge is unsure of is the lead's" : ""}`);
        }
        const said = `the judge triaged ${bugs.length} bug${bugs.length === 1 ? "" : "s"}, the lowest severity confidence ${low.toFixed(2)}`;
        return { call: "triage", p: low, said, task: `The judge step triaged each new or untriaged open bug against the bug scale and the product tree, at the line ${line.yes}:\n${lines(out)}\nSet each sure label on its bug record with its steps to reproduce, decide each unsure one from the bug's own words, raise to the product lead what the list says to raise, and list the open P0 and P1 bugs. Counting them is code: count from the records, not from this list.` };
      },
    };
  },
};

// ---- pipeline-stages ------------------------------------------------------------------------------------------

/**
 * Each open stage's criteria, from the opportunity record's pipeline_stage description (opportunity.schema.json):
 * qualified needs the economic buyer, the decision criteria and a reason to act now known; proposal an offer sent;
 * negotiation terms being agreed. Won and lost are recorded by record-outcomes, not judged. Stage age is code.
 */
export const STAGE_CRITERIA: Readonly<Record<string, { own: readonly string[]; next: string | null; nextCriteria: readonly string[] }>> = {
  lead: { own: [], next: "qualified", nextCriteria: ["the buyer's economic buyer, the role that can say yes to the money, is known", "how the buyer will judge the options is known", "the problem that makes the buyer act now is known"] },
  qualified: { own: ["the buyer's economic buyer, the role that can say yes to the money, is known", "how the buyer will judge the options is known", "the problem that makes the buyer act now is known"], next: "proposal", nextCriteria: ["an offer was sent to the buyer"] },
  proposal: { own: ["an offer was sent to the buyer"], next: "negotiation", nextCriteria: ["terms are being agreed with the buyer"] },
  negotiation: { own: ["terms are being agreed with the buyer"], next: null, nextCriteria: [] },
};
const meetsKey = (opp: string, part: "own" | "next", i: number) => `meets:${opp}:${part}:${i}`;

const pipelineStages: JudgeSite = {
  prepare: ({ dir, file }) => {
    const open = recordsIn<Opportunity>(dir, "sales/opportunities").filter((o) => o.body.pipeline_stage in STAGE_CRITERIA);
    if (!open.length) return { rule: "the venture has no open opportunity, so no stage needs checking; code decided it and no judge was asked" };
    const questions: Record<string, JudgeQuestion> = {};
    for (const o of open) {
      const c = STAGE_CRITERIA[o.body.pipeline_stage];
      c.own.forEach((criterion, i) => { questions[meetsKey(o.id, "own", i)] = question(file, "meets", { opportunity: o.id, criterion }); });
      c.nextCriteria.forEach((criterion, i) => { questions[meetsKey(o.id, "next", i)] = question(file, "meets", { opportunity: o.id, criterion }); });
    }
    if (!Object.keys(questions).length) return { rule: "every open opportunity is in negotiation with no criterion to check beyond its own, which record-outcomes closes; code decided it and no judge was asked" };
    const state = { opportunities: Object.fromEntries(open.map((o) => [o.id, { title: o.body.title, stage: o.body.pipeline_stage, qualification: o.body.qualification ?? {}, next_step: o.body.next_step ?? null, note: o.body.note ?? null }])) };
    return {
      ask: { state, questions },
      read: (answers, line) => {
        const out: string[] = [];
        let moves = 0;
        for (const o of open) {
          const c = STAGE_CRITERIA[o.body.pipeline_stage];
          const own = c.own.map((x, i) => ({ x, v: call(answers, meetsKey(o.id, "own", i), line) }));
          const next = c.nextCriteria.map((x, i) => ({ x, v: call(answers, meetsKey(o.id, "next", i), line) }));
          const short = own.filter((r) => r.v === "no").map((r) => r.x);
          const unsure = [...own, ...next].filter((r) => r.v === "unsure").map((r) => r.x);
          const move = c.next && next.length > 0 && next.every((r) => r.v === "yes");
          if (move) moves++;
          out.push(`${o.id} (${o.body.title}, ${o.body.pipeline_stage}): ${move ? `every criterion of ${c.next} is met, so propose moving it there` : "stays"}${short.length ? `; it falls short of its own stage: ${short.join("; ")}` : ""}${unsure.length ? `; unsure, for the founder to look at: ${unsure.join("; ")}` : ""}`);
        }
        return { call: "stages", p: 1, said: `the judge checked ${open.length} open opportunit${open.length === 1 ? "y" : "ies"} against their stage criteria and found ${moves} ready to move`, task: `The judge step checked each open opportunity's record against the criteria of its stage and the next, at the line ${line.yes}:\n${lines(out)}\nMove an opportunity only where the list says every criterion is met, show the founder the ones that fall short or are unsure, and propose closing the ones with no next step. Stage age is code: compute it from the record's dates, not from this list.` };
      },
    };
  },
};

// ---- lead-screen ----------------------------------------------------------------------------------------------

const leadScreen: JudgeSite = {
  prepare: ({ dir, file }) => {
    const leads = recordsIn<Opportunity>(dir, "sales/opportunities").filter((o) => o.body.pipeline_stage === "lead" && !o.body.first_response);
    if (!leads.length) return { rule: "no lead is waiting for a first response, so there is nothing to screen; code decided it and no judge was asked" };
    const questions: Record<string, JudgeQuestion> = {};
    for (const l of leads) {
      questions[`real-lead:${l.id}`] = question(file, "real-lead", { lead: l.id });
      questions[`urgent:${l.id}`] = question(file, "urgent", { lead: l.id });
    }
    return {
      ask: { state: { leads: Object.fromEntries(leads.map((l) => [l.id, { title: l.body.title, source: l.body.source, channel: l.body.channel ?? null, note: l.body.note ?? null }])) }, questions },
      read: (answers, line) => {
        const real: string[] = [], look: string[] = [], out: string[] = [];
        for (const l of leads) {
          const v = call(answers, `real-lead:${l.id}`, line);
          const urgent = call(answers, `urgent:${l.id}`, line) === "yes" ? ", urgent" : "";
          const p = pct(noul(answers, `real-lead:${l.id}`)?.noul);
          if (v === "yes") real.push(`${l.id} (${l.body.title}, ${p}${urgent})`);
          else if (v === "unsure") look.push(`${l.id} (${l.body.title}, ${p}${urgent})`);
          else out.push(`${l.id} (${l.body.title}, ${p})`);
        }
        if (!real.length && !look.length) return { call: "none", p: 1, said: `the judge screened out every lead waiting for a first response (${out.join(", ")}): none is a prospective buyer`, task: "" };
        return { call: "screen", p: 1, said: `the judge screened ${leads.length} lead${leads.length === 1 ? "" : "s"}: ${real.length} real, ${look.length} unsure, ${out.length} screened out`,
          task: `The judge step screened each lead with no first response at the line ${line.yes}.\nDraft a reply for these prospective buyers, urgent ones first:\n${lines(real.length ? real : ["none"])}\nDraft one for these too, and mark each for the founder to look at first, because the judge was unsure:\n${lines(look.length ? look : ["none"])}\nDraft nothing for these, which the judge screened out; the founder may mark them lost:\n${lines(out.length ? out : ["none"])}\nThe founder sends every reply.` };
      },
    };
  },
};

// ---- compliance-duties ----------------------------------------------------------------------------------------

/** What a new grant or lease may oblige, and how code computes its due date from the record (null when it holds none). */
type Duty = { id: string; duty: string; kind: "election" | "notice" | "other"; due: (_r: Record<string, unknown>) => string | null };
const addDays = (date: unknown, days: number): string | null => {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(date)) return null;
  const t = Date.parse(`${date.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(t) ? null : new Date(t + days * 86_400_000).toISOString().slice(0, 10);
};
export const DUTIES: Readonly<Record<"grant" | "lease", readonly Duty[]>> = {
  grant: [{ id: "83b", duty: "an 83(b) election with the tax authority, because the grant is restricted stock that vests", kind: "election", due: (r) => addDays(r.granted, 30) }],
  lease: [
    { id: "notice", duty: "a notice the venture must give to end the lease or stop it renewing", kind: "notice", due: (r) => (typeof r.notice_days === "number" ? addDays(r.end, -r.notice_days) : null) },
    { id: "insurance", duty: "insurance cover the lease requires the venture to hold", kind: "other", due: (r) => addDays(r.start, 0) },
  ],
};

const complianceDuties: JudgeSite = {
  prepare: ({ dir, since, file }) => {
    const fresh = liveSince(dir, "assets/leases", since);
    const leases = recordsIn<Lease>(dir, "assets/leases").filter((l) => fresh.has(l.entity) && l.body.status !== "ended")
      .map((l) => ({ id: `lease-${l.id}`, kind: "lease" as const, body: l.body as unknown as Record<string, unknown>, shown: { kind: l.body.kind, start: l.body.start, end: l.body.end, auto_renews: l.body.auto_renews, notice_days: l.body.notice_days, break_clause: l.body.break_clause ?? null, insurance_required: l.body.insurance_required ?? null } }));
    let ownership: Ownership | null = null;
    try { const f = ventureFile(dir, "governance/ownership.json"); ownership = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) as Ownership : null; } catch { ownership = null; }
    // A grant is new when its grant date is on or after the day the check last finished; comparing dates is code.
    const day = since ? since.slice(0, 10) : null;
    const grants = (ownership?.grants ?? []).flatMap((g, i) => (!day || (g.granted && g.granted >= day))
      ? [{ id: `grant-${i + 1}`, kind: "grant" as const, body: g as unknown as Record<string, unknown>, shown: { class: g.class, amount: g.amount, granted: g.granted ?? null, vesting: g.vesting ?? null } }] : []);
    const items = [...grants, ...leases];
    if (!items.length) return { rule: "no grant or lease is new since the check last finished, so no new duty can arise; code decided it and no judge was asked" };
    const questions: Record<string, JudgeQuestion> = {};
    for (const it of items) DUTIES[it.kind].forEach((d) => { questions[`creates:${it.id}:${d.id}`] = question(file, "creates", { item: it.id, duty: d.duty }); });
    return {
      ask: { state: { items: Object.fromEntries(items.map((it) => [it.id, { kind: it.kind, ...it.shown }])) }, questions },
      read: (answers, line) => {
        const add: string[] = [], look: string[] = [];
        for (const it of items) for (const d of DUTIES[it.kind]) {
          const v = call(answers, `creates:${it.id}:${d.id}`, line);
          if (v === "no") continue;
          const due = d.due(it.body);
          const text = `${it.id}: ${d.duty} (${pct(noul(answers, `creates:${it.id}:${d.id}`)?.noul)}), due ${due ?? "on no date code can compute: the record holds none, so the founder sets it"}`;
          (v === "yes" ? add : look).push(text);
        }
        if (!add.length && !look.length) return { call: "none", p: 1, said: `the judge found no duty that the ${items.length} new grant${items.length === 1 ? "" : "s"} and leases create`, task: "" };
        return { call: "duties", p: 1, said: `the judge found ${add.length} dut${add.length === 1 ? "y" : "ies"} to add and ${look.length} to look at`,
          task: `The judge step read each new grant and lease for the duties it creates, at the line ${line.yes}; each due date was computed in code from the record.\nAdd each as an obligation:\n${lines(add.length ? add : ["none"])}\nLook at each of these, which the judge was unsure of:\n${lines(look.length ? look : ["none"])}` };
      },
    };
  },
};

// ---- postmortem-trigger ---------------------------------------------------------------------------------------

/** The triggers the record's words can show; failed twice is a count, decided in code from attempts and status. */
export const TRIGGERS = ["customer-visible", "data-loss", "reversed-door", "requested"] as const;
/** Whether a handoff failed twice: two or more attempts and not done. Pure. */
export const failedTwice = (h: Pick<HandoffRecord, "attempts" | "status">): boolean => (h.attempts ?? 0) >= 2 && h.status !== "done";

const postmortemTrigger: JudgeSite = {
  screen: true,
  prepare: ({ dir, since, file }) => {
    const fresh = liveSince(dir, "operations/handoffs", since);
    const handoffs = recordsIn<HandoffRecord>(dir, "operations/handoffs").filter((h) => fresh.has(h.entity));
    if (!handoffs.length) return { rule: "no handoff was written since the workflow last finished, so no postmortem trigger can have fired; code decided it and no judge was asked" };
    const questions: Record<string, JudgeQuestion> = {};
    for (const h of handoffs) for (const t of TRIGGERS) questions[`${t}:${h.id}`] = question(file, t, { handoff: h.id });
    return {
      ask: { state: { handoffs: Object.fromEntries(handoffs.map((h) => [h.id, { title: h.body.title, status: h.body.status, attempts: h.body.attempts, escalations: h.body.escalations ?? [], verification: h.body.verification ?? null, lesson: h.body.lesson ?? null }])) }, questions },
      read: (answers, line) => {
        const fired: string[] = [], unsure: string[] = [];
        for (const h of handoffs) {
          const yes = [...(failedTwice(h.body) ? ["failed twice (code)"] : []), ...TRIGGERS.filter((t) => call(answers, `${t}:${h.id}`, line) === "yes").map((t) => `${t} (${pct(noul(answers, `${t}:${h.id}`)?.noul)})`)];
          const band = TRIGGERS.filter((t) => call(answers, `${t}:${h.id}`, line) === "unsure");
          if (yes.length) fired.push(`${h.id} (${h.body.title}): ${yes.join(", ")}`);
          else if (band.length) unsure.push(`${h.id} (${h.body.title}): ${band.join(", ")}`);
        }
        if (!fired.length && !unsure.length) return { call: "none", p: 1, said: `no postmortem trigger fired on the ${handoffs.length} handoff${handoffs.length === 1 ? "" : "s"} written since the last run`, task: "" };
        return { call: fired.length ? "trigger" : "unsure", p: 1, said: `${fired.length} handoff${fired.length === 1 ? "" : "s"} met a postmortem trigger and ${unsure.length} were unsure`,
          task: `The judge step checked each handoff written since the last run for a postmortem trigger, at the line ${line.yes}.\nDraft a postmortem for each handoff that met one:\n${lines(fired.length ? fired : ["none"])}\nBring each of these to the strategy lead first, because the judge was unsure, and draft only when the lead says to:\n${lines(unsure.length ? unsure : ["none"])}` };
      },
    };
  },
};

// ---- bet-screen -----------------------------------------------------------------------------------------------

// The router's held draft path (packages/naive/src/router/router.ts draftPath): _drafts/<file with / as __>.draft.
const DRAFTS = "_drafts";
const draftOf = (entity: string) => `${DRAFTS}/${entity.replace(/\//g, "__")}.draft`;
const undrafted = (entity: string) => entity.slice(DRAFTS.length + 1).replace(/\.draft$/, "").replace(/__/g, "/");

const betScreen: JudgeSite = {
  prepare: ({ dir, run, file }) => {
    const mine = runSync(entriesEffect(dir)).filter((l) => l.agent?.session?.startsWith(`run:${run}/`));
    const before = mine.reduce<string | null>((t, l) => (!t || l.at < t ? l.at : t), null);
    // An agent's write of a bet waits as a held draft (a bet is strategy-or-constitution), so the screen reads what the
    // run wrote: the held draft when there is one, else the live record.
    const written = new Set(mine.filter((l) => LIVE.has(l.activity) || l.activity === "draft").map((l) => (l.entity ?? "").startsWith(`${DRAFTS}/`) ? undrafted(l.entity ?? "") : l.entity));
    const bets = recordsIn<Bet>(dir, "foundation/bets").filter((b) => written.has(b.entity)).map((b) => {
      const held = ventureFile(dir, draftOf(b.entity));
      try { return existsSync(held) ? { ...b, body: JSON.parse(readFileSync(held, "utf8")) as Bet } : b; } catch { return b; }
    });
    const items = bets.flatMap((b) => {
      const old = before ? readAsOf(dir, b.entity, Date.parse(before) - 1) : null;
      let seen = 0;
      try { seen = old ? ((JSON.parse(old.content) as Bet).evidence ?? []).length : 0; } catch { seen = 0; }
      return (b.body.evidence ?? []).slice(seen).map((e, i) => {
        const f = ventureFile(dir, e.ref.endsWith(".json") ? e.ref : `${e.ref}.json`);
        let named: unknown = null;
        try { named = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null; } catch { named = null; }
        return { id: `${b.id}-${seen + i + 1}`, bet: b.id, n: seen + i + 1, entry: e, named };
      });
    });
    if (!items.length) return { rule: "this run appended no evidence to a bet, so there is nothing to screen; code decided it and no judge was asked" };
    const plans = recordsIn<PreRegistration>(dir, "foundation/pre-registration").filter((p) => p.body.status === "registered" || !!p.body.registered_at);
    const exclusions = (bet: string) => plans.filter((p) => (p.body.tests ?? []).includes(bet)).flatMap((p) => (p.body.exclusions ?? []).map((x) => x.statement));
    const questions: Record<string, JudgeQuestion> = {};
    for (const it of items) {
      questions[`relevant:${it.id}`] = question(file, "relevant", { item: it.id });
      questions[`stance:${it.id}`] = question(file, "stance", { item: it.id });
      exclusions(it.bet).forEach((exclusion, k) => { questions[`excluded:${it.id}:${k}`] = question(file, "excluded", { item: it.id, exclusion }); });
    }
    const state = {
      bets: Object.fromEntries(bets.map((b) => [b.id, { statement: b.body.statement, claim: b.body.claim ?? null }])),
      items: Object.fromEntries(items.map((it) => [it.id, { bet: it.bet, entry: it.n, ref: it.entry.ref, recorded_as: it.entry.supports ? "supports" : "against", note: it.entry.note ?? null, record: it.named }])),
    };
    return {
      ask: { state, questions },
      read: (answers, line) => {
        const flags: string[] = [], unsure: string[] = [];
        for (const it of items) {
          const s = choice(answers, `stance:${it.id}`);
          const rel = call(answers, `relevant:${it.id}`, line);
          const ex = exclusions(it.bet).filter((_, k) => call(answers, `excluded:${it.id}:${k}`, line) === "yes");
          const sure = s && s.confidence >= line.yes ? s.choice : null;
          const why = [
            ...(rel === "no" ? [`it does not bear on the claim (${pct(noul(answers, `relevant:${it.id}`)?.noul)})`] : []),
            ...(sure === "contradicts" && it.entry.supports ? [`it was recorded as supporting, and the judge says it contradicts (${pct(s?.confidence)})`] : []),
            ...(sure === "supports" && !it.entry.supports ? [`it was recorded as against, and the judge says it supports (${pct(s?.confidence)})`] : []),
            ...(sure === "silent" ? [`the judge says it says nothing about the claim (${pct(s?.confidence)})`] : []),
            ...ex.map((x) => `the registered plan excludes it: ${x}`),
          ];
          if (why.length) flags.push(`${it.bet} entry ${it.n} (${it.entry.ref}): ${why.join("; ")}`);
          else if (!sure || rel === "unsure") unsure.push(`${it.bet} entry ${it.n} (${it.entry.ref}): stance ${s ? `${s.choice} at ${pct(s.confidence)}` : "unanswered"}`);
        }
        if (!flags.length && !unsure.length) return { call: "none", p: 1, said: `the judge found every one of the ${items.length} new evidence entries bears on its bet as it was recorded`, task: "" };
        return { call: "flags", p: 1, said: `the judge flagged ${flags.length} of ${items.length} new evidence entries and was unsure of ${unsure.length}`,
          task: `The judge step screened each evidence entry this run appended to a bet, at the line ${line.yes}.\nFor each flagged entry, append a correcting entry that records what the item shows, with the judge's probability and the entry it corrects in its note, or raise it to the founder as a decision when it is unclear:\n${lines(flags.length ? flags : ["none"])}\nRead these yourself, because the judge was unsure:\n${lines(unsure.length ? unsure : ["none"])}\nNever edit or remove an entry, never resolve a bet and never put odds on one: only the founder does (EE-221).` };
      },
    };
  },
};

/** The weekly reviews' judge sites, by their question files' sites. */
export const WEEKLY_SITES: Readonly<Record<string, JudgeSite>> = {
  "bug-triage": bugTriage,
  "pipeline-stages": pipelineStages,
  "lead-screen": leadScreen,
  "compliance-duties": complianceDuties,
  "postmortem-trigger": postmortemTrigger,
  "bet-screen": betScreen,
};

