#!/usr/bin/env node
// The site's words before the site (EE-216). A page is built from records, so every element a page shows has a
// record of its own (marketing/message/<id>.json, marketing-message.schema.json) that cites what it comes from,
// and a person approves the words element by element before anything is designed or built.
//
//   node packages/naive/src/functions/marketing-and-sales/marketing/copy.ts <venture dir> gaps [--page <id>] [--json]
//   node packages/naive/src/functions/marketing-and-sales/marketing/copy.ts <venture dir> check [--json]
//   node packages/naive/src/functions/marketing-and-sales/marketing/copy.ts <venture dir> draft [--element <id>] [--propose] [--print] [--json]
//   node packages/naive/src/functions/marketing-and-sales/marketing/copy.ts <venture dir> one-shot --by <person> [--why <text>]
//
//   naive copy gaps      what each page shows, which record holds it, or what is missing and where a draft
//                        would come from, with each upstream record's own state (missing, held, undecided, live)
//   naive copy check     the same gate the build runs: it fails while any element the sitemap plans has no
//                        record a person stands behind, so a workflow step can prove the text is approved
//   naive copy draft     one open decision per missing or undecided element, with two or three candidates
//                        (EE-211) a person picks between. Drafting words needs judgment, so the candidates come
//                        from the agent harness (NAIVE_AGENT_CMD, the same one naive agent run uses). With no
//                        harness it prints the prompt and files each decision with the gap alone, no words.
//                        Before a decision is filed, each candidate's cites are checked (EE-260,
//                        packages/naive/src/engine/citations.ts): code reads each cited record and field, and the
//                        judge is asked only whether the ones that exist support the words. What it finds is
//                        written into the candidate's why, and the person still chooses. With no judge only the
//                        code check runs, and the why says so.
//                        With a model cascade turned on (EE-263, cascade.sites.copy-draft in naive.config.json,
//                        packages/naive/src/engine/cascade.ts), the cheap model's command drafts first and the judge
//                        is asked, field by field, whether each candidate's words are wrong or unsupported. An
//                        element whose every candidate passes keeps the cheap drafts; any other element (a field the
//                        judge doubts, a draft that fails its schema, no judge, no consent or a failed judge) is
//                        drafted again by the stronger model's command. Code decides which, and each candidate's why
//                        says which model drafted it and, when it escalated, why. With no cascade nothing changes.
//   naive copy one-shot  a person's choice to skip approving the text and have the pages built in one pass. It
//                        is recorded as a decided decision (who, when, why, which elements were skipped), the
//                        build marks its output unapproved, and no agent ever chooses it.
//
// The elements come from the venture's own records, never from this file: each section the sitemap plans
// (operations/marketing/sitemap.json, planned by site/plan.ts), plus the chrome the marketing matrix names
// (site/matrix.json copy.chrome), which no section covers. The only models are the one the person's own harness
// runs for the drafts (two of them when the venture turned the cascade on) and the judge the citation check and the
// cascade's field check ask through the seam (EE-252), with the venture's consent.
//
// Every function here that reads the business folder is an Effect over VentureFs (EE-125), and an element's state is
// the copy element kind on the venture graph (packages/naive/src/engine/kinds/copy-element.ts): this file reads the
// folder as the kind's events and asks the kind which step moves an element. The decision doors it calls
// (packages/naive/src/engine/decisions.ts) are sync and are wrapped in Effect.sync where they are called. runMain is
// called only by the CLI at the end of this file, and callers outside run the Effects at their own entry point.

import { join } from "node:path";
import { Console, Effect } from "effect";
import { VentureFs } from "../../../core/effect/fs.ts";
import { HostRuntime } from "../../../core/effect/host-runtime.ts";
import { NaiveProcess } from "../../../core/effect/process.ts";
import { CannotRun, IoError, ParseError, Refused } from "../../../core/effect/errors.ts";
import { runMain } from "../../../core/effect/run.ts";
import { blocks, decisionFor, elementStatus, transition, unapproved as unapprovedOf, type CopyStatus, type ElementDecision, type ElementFacts } from "../../../engine/kinds/copy-element.ts";
import { addCandidate, approve, decidedPath, decisionFiles, propose, refusedPerson } from "../../../engine/decisions.ts";
import { liveCandidates } from "../../../engine/decision-candidates.ts";
import { agentBrief } from "../../../engine/agents/brief.ts";
import { checkCitations, problems, readerFor, type Cited, type Support } from "../../../engine/citations.ts";
import { AGENT_CMD, askFor, cascadeCheck, cascadePlan, SITE as CASCADE_SITE, type Check, type Plan } from "../../../engine/cascade.ts";
import { judge, JudgeWithheld } from "../../../engine/caching.ts";
import { inheritedConfig } from "../../../engine/naive-config.ts";
import { agentPrompt } from "../../../engine/agents/run.ts";
import { isHosted } from "../../../core/runtime.ts";
import { isVentureDirEffect } from "../../../core/venture-paths-effect.ts";
import { ventureFile } from "../../../core/venture-paths.ts";
import { elementId } from "../../../core/message-element.ts";
import { validateValue } from "../../../records/validate.ts";
import { routes } from "../../../records/routes/routes.ts";
import { MATRIX } from "./site/presence.ts";
import { SITEMAP } from "./site/plan.ts";
import type { DecisionRecord, MarketingMessage, MarketingSitemap } from "../../../records/types/records.d.ts";

/** The folder and route the message elements live at. */
export const MESSAGES = "marketing/message";
/** The decision a person decides to skip approving the text, and have the pages built in one pass. */
export const ONE_SHOT = "site-copy-one-shot";
/** The answer of that decision that skips approval. The other answer keeps it. */
export const ONE_SHOT_ANSWER = "one-shot";
/** Who the drafts are proposed by: the function's agent, through this command. */
export const DRAFTER = "marketing-and-sales-agent";
/** The role whose brief and harness draft the words. */
export const ROLE = "marketing-and-sales-agent";

/** How settled a record is: live (a person stands behind it), held (an agent's draft waits), undecided (an open decision over it), missing. */
export type State = "live" | "held" | "undecided" | "missing";
/** One record an element's words come from, and how settled it is. */
export type Source = { record: string; file: string | null; field?: string; state: State; decision?: string };
/** One element of a page's words: where it belongs, which record holds it, and what it rests on. */
export type Element = {
  element: string; kind: string; label: string; page: string | null; item: string; chrome: boolean;
  /** status is the element's state on the venture graph (engine/kinds/copy-element.ts); state is the same in the four words a source uses. */
  route: string; file: string; state: State; status: CopyStatus; text?: string; decision?: string; candidates?: number; from: Source[];
};
/** How the words get approved: element by element, or in one pass because a person chose that. */
export type Approval = { mode: "per-element" | "one-shot"; decision: string; chosen_by?: string; chosen_at?: string; why?: string; skipped?: string[] };
/** The gap report: every element a page shows, with what holds it and what it is waiting on. */
export type Report = {
  venture: string | null; phase: string | null; sitemap: { file: string; state: State } | null; approval: Approval;
  elements: Element[]; missing: string[]; unapproved: string[];
};
/** What the copy gate says before a page is built or published. */
export type GateResult = { ok: boolean; mode: Approval["mode"]; unapproved: string[]; errors: string[]; approval: Approval };
/** One candidate an agent drafted: the words as a whole record, with why it is worth a look. */
export type Drafted = { id: string; label: string; why?: string; body: MarketingMessage };
/** What the harness answers: candidates per element. */
export type Answer = { elements: { element: string; candidates: Drafted[] }[] };
/** What one element's drafting did. */
export type Proposed = { element: string; decision: string; ok: boolean; error?: string; filed?: "proposed" | "kept"; candidates?: string[]; cites?: Record<string, string[]> };

type Rec = Record<string, unknown>;
const isObject = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
// The router's draft path (packages/naive/src/router/router.ts draftPath): _drafts/<file with / as __>.draft.
const draftOf = (file: string): string => `_drafts/${file.replace(/\//g, "__")}.draft`;
const slug = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The element id of a page's section, the one name the records and the report agree on: home-what, about-team. */
export { elementId };
/** The record file of an element. */
export const elementFile = (id: string): string => `${MESSAGES}/${id}.json`;
/** The decision that settles one element's words. */
export const elementDecision = (id: string): string => `copy-${id}`;

/** A JSON file through VentureFs. A missing file is NotFound and text that is not JSON is a ParseError. */
const readJson = Effect.fnUntraced(function* (path: string) {
  const fs = yield* VentureFs;
  const text = yield* fs.readText(path);
  return yield* Effect.try({ try: (): unknown => JSON.parse(text), catch: (cause) => new ParseError({ path, cause }) });
});
/** A record that may be absent or may not parse, both of which read as no record, as they always did here. Any other failure fails. */
const readRecord = (path: string) => readJson(path).pipe(
  Effect.map((r) => (isObject(r) ? r : null)),
  Effect.catchTag("ParseError", () => Effect.succeed(null)),
  Effect.catchTag("NotFound", () => Effect.succeed(null)));

/** One decision record of the business, keyed by the record it decides. */
export type DecisionRow = { id: string; file: string; decides: string; status: string; unmerged: boolean; candidates: number; record: Rec | null };

/**
 * Every decision record of the business, read once per action through VentureFs: the one way this file finds an
 * element's decision. A decision is over the record its `decides.path` names, else the record its file decides by
 * convention (decidedPath, the rule undecidedFor in decisions.ts reads), so a decision of any id open over an element's
 * record counts. A record that does not parse reads open, as it always did; any other failure to read one fails.
 * The list of decision files is the decision door's (decisionFiles), which knows each business layout.
 */
export const decisionIndex = Effect.fnUntraced(function* (dir: string) {
  const fs = yield* VentureFs;
  if (!(yield* isVentureDirEffect(dir))) return [] as DecisionRow[];
  const files = yield* Effect.try({ try: () => decisionFiles(dir), catch: (cause) => new IoError({ path: dir, op: "list the decisions of", cause }) });
  return yield* Effect.forEach(files, (file) => readJson(ventureFile(dir, file)).pipe(
    Effect.map((r) => (isObject(r) ? r : null)),
    Effect.catchTag("ParseError", () => Effect.succeed(null)),
    Effect.map((d): DecisionRow => {
      const status = typeof d?.["status"] === "string" ? d["status"] : "open";
      const version = typeof d?.["version"] === "number" ? d["version"] : 1;
      const merged = isObject(d?.["merged"]) ? (d["merged"] as Rec)["version"] : undefined;
      const decides = isObject(d?.["decides"]) && typeof (d["decides"] as Rec)["path"] === "string" ? (d["decides"] as Rec)["path"] as string : decidedPath(file);
      return { id: typeof d?.["id"] === "string" ? d["id"] : file, file, decides, status, unmerged: status === "decided" && merged !== version,
        candidates: d ? liveCandidates(d as Pick<DecisionRecord, "candidates">).length : 0, record: d };
    })));
});

/** The decisions over one record, in the order the business holds them. */
export const decisionsOver = (index: readonly DecisionRow[], file: string): DecisionRow[] => index.filter((r) => r.decides === file);
/** The decision still asking about a record: the first open or deferred one over it. */
const askingOver = (rows: readonly DecisionRow[]): DecisionRow | undefined => rows.find((r) => r.status === "open" || r.status === "deferred");

/** The value at a dotted field of a record, or undefined. */
function fieldAt(record: unknown, field: string): unknown {
  let at: unknown = record;
  for (const key of field.split(".")) { if (!isObject(at)) return undefined; at = at[key]; }
  return at;
}

/**
 * How settled the record at a venture-relative file is: live when the file is there, held when an agent's draft
 * waits for a person, undecided when a decision over it is still open, missing when there is nothing. A field
 * makes it narrower: the record is live only when that field holds something, which is how a view of
 * venture.json (foundation/core, the mission and the tagline) says whether the tagline exists.
 */
export const stateOf = Effect.fnUntraced(function* (dir: string, file: string | null, index: readonly DecisionRow[], field?: string) {
  if (!file) return { state: "missing" as State };
  const fs = yield* VentureFs;
  const record = yield* readRecord(ventureFile(dir, file));
  const has = record !== null && (!field || fieldAt(record, field) !== undefined);
  const open = askingOver(decisionsOver(index, file));
  const decided = open ? { decision: open.id, candidates: open.candidates } : {};
  if (has) return { state: "live" as State, ...decided };
  if (yield* fs.exists(ventureFile(dir, draftOf(file)))) return { state: "held" as State, ...decided };
  if (open) return { state: "undecided" as State, decision: open.id, candidates: open.candidates };
  return { state: "missing" as State };
});

/** What the business folder says about one element, which the copy element kind reads as its events. */
export const elementFacts = Effect.fnUntraced(function* (dir: string, element: string, index: readonly DecisionRow[]) {
  const fs = yield* VentureFs;
  const file = elementFile(element);
  const decisions = decisionsOver(index, file).map((r): ElementDecision => ({ id: r.id, status: r.status, unmerged: r.unmerged }));
  return { record: yield* fs.exists(ventureFile(dir, file)), held: yield* fs.exists(ventureFile(dir, draftOf(file))), decisions } satisfies ElementFacts;
});

/** The element's decision as the copy element kind reads it (decisionFor), with how many decisions it has had. unmerged is a decision decided and not merged yet. */
export const lastDecision = Effect.fnUntraced(function* (dir: string, element: string) {
  const index = yield* decisionIndex(dir);
  const rows = decisionsOver(index, elementFile(element));
  const at = decisionFor(elementStatus(yield* elementFacts(dir, element, index)), rows);
  return at ? { id: at.id, n: rows.length, status: at.status, unmerged: at.unmerged } : null;
});

/** The id a new question about an element takes: copy-<element>, then copy-<element>-2 and on past any it had. Pure. */
export function nextDecisionId(element: string, rows: readonly DecisionRow[]): string {
  const base = elementDecision(element);
  const n = Math.max(0, ...rows.map((r) => (r.id === base ? 1 : r.id.startsWith(`${base}-`) ? Number(r.id.slice(base.length + 1)) : 0)).filter(Number.isInteger));
  return n === 0 ? base : `${base}-${n + 1}`;
}

/**
 * The venture-relative files a reference may name, most likely first, and the field it narrows to: a file as
 * written (foundation/icp.json), a route (foundation/problem), or a record type (validation-problem). A view of
 * the venture record (foundation/core, the mission and the tagline) reads venture.json, where the founder's
 * words live. A record type kept under two layouts has a file for each.
 */
export function filesOfRef(ref: string): { files: string[]; field?: string } {
  const [name, field] = ref.split("#");
  const at = field ? { field } : {};
  if (name.endsWith(".json") || name.endsWith(".mdx")) return { files: [name], ...at };
  const r = routes().find((x) => x.kind === "record" && (x.route === name || x.record === name));
  if (!r) return { files: [], ...at };
  if (r.view_of === "venture") return { files: ["venture.json"], ...at };
  return { files: (r.files ?? []).filter((f) => !f.includes("*")), ...at };
}

/** One upstream record of an element, with its own state, so a draft never rests on something that is not there. */
export const sourceOf = Effect.fnUntraced(function* (dir: string, ref: string, index: readonly DecisionRow[]) {
  const fs = yield* VentureFs;
  const { files, field } = filesOfRef(ref);
  let found: string | null = files[0] ?? null;
  for (const f of files) if (yield* fs.exists(ventureFile(dir, f))) { found = f; break; }
  return { record: ref, file: found, ...(field ? { field } : {}), ...(yield* stateOf(dir, found, index, field)) } satisfies Source;
});

/** One element a page shows, before its own record is looked up: where it belongs and what it comes from. */
type Planned = { element: string; kind: string; label: string; page: string | null; item: string; chrome: boolean; from: string[] };

/**
 * Every element the venture's own records say a page shows: the chrome the marketing matrix names, which no
 * section covers, then each section of each page the sitemap plans, in the sitemap's order. A venture with no
 * sitemap has only the chrome, and the report says the sitemap is missing.
 */
export const planned = Effect.fnUntraced(function* (dir: string, index: readonly DecisionRow[]) {
  const fs = yield* VentureFs;
  const out: Planned[] = MATRIX.copy.chrome.map((c) => ({ element: slug(c.item), kind: c.kind, label: c.label, page: null, item: c.item, chrome: true, from: c.from }));
  let file = SITEMAP;
  for (const f of [SITEMAP, "marketing/sitemap.json"]) if (yield* fs.exists(ventureFile(dir, f))) { file = f; break; }
  const map = (yield* readRecord(ventureFile(dir, file))) as MarketingSitemap | null;
  for (const page of map?.pages ?? []) {
    for (const s of page.sections) {
      const from = [s.source && isObject(s.source) && typeof s.source.file === "string" && s.source.file
        ? String(s.source.file) : isObject(s.source) && typeof s.source.record === "string" ? String(s.source.record) : ""].filter(Boolean);
      out.push({ element: elementId(page.path, s.item), kind: MATRIX.copy.kinds[s.item] ?? "body", label: s.label ?? s.item,
        page: page.path, item: s.item, chrome: false, from });
    }
  }
  return { sitemap: map ? { file, state: (yield* stateOf(dir, file, index)).state } : null, elements: out };
});

/** How the words get approved: per element, unless a person decided the one-shot decision. Pure over the index. */
export function approvalOf(index: readonly DecisionRow[]): Approval {
  const d = index.find((r) => r.id === ONE_SHOT)?.record as { status?: string; answer?: string | null;
    provenance?: { approved_by?: string; approved_at?: string; reasons?: { claim?: string; kind?: string }[] } } | null | undefined;
  if (!d || d.status !== "decided" || d.answer !== ONE_SHOT_ANSWER) return { mode: "per-element", decision: ONE_SHOT };
  // The person's own reason, frozen into the decision's provenance when they chose it.
  const why = d.provenance?.reasons?.find((x) => x.kind === "for")?.claim;
  return { mode: "one-shot", decision: ONE_SHOT, ...(d.provenance?.approved_by ? { chosen_by: d.provenance.approved_by } : {}),
    ...(d.provenance?.approved_at ? { chosen_at: d.provenance.approved_at } : {}), ...(why ? { why } : {}) };
}

/** How the words get approved, read from the business folder. */
export const approval = Effect.fnUntraced(function* (dir: string) {
  return approvalOf(yield* decisionIndex(dir));
});

/** The four words a source uses, for an element's state on the venture graph. */
const STATE_OF: Readonly<Record<CopyStatus, State>> = { missing: "missing", withdrawn: "missing", decided: "missing", held: "held", undecided: "undecided", live: "live" };

/** The gap report over one read of the decisions. */
const reportWith = Effect.fnUntraced(function* (dir: string, index: readonly DecisionRow[], opts: { page?: string }) {
  const venture = (yield* readRecord(ventureFile(dir, "venture.json"))) as { id?: string; phase?: string } | null;
  const { sitemap, elements } = yield* planned(dir, index);
  const only = opts.page ? `/${opts.page.replace(/^\//, "")}` : null;
  const want = only ? elements.filter((e) => e.chrome || e.page === only || e.page === opts.page) : elements;
  const out: Element[] = yield* Effect.forEach(want, (e) => Effect.gen(function* () {
    const file = elementFile(e.element);
    const status = elementStatus(yield* elementFacts(dir, e.element, index));
    const asking = askingOver(decisionsOver(index, file));
    const record = status === "live" ? (yield* readRecord(ventureFile(dir, file))) as MarketingMessage | null : null;
    const from = yield* Effect.forEach(record?.cites?.map((c) => c.record + (c.field ? `#${c.field}` : "")) ?? e.from, (ref) => sourceOf(dir, ref, index));
    return { element: e.element, kind: record?.kind ?? e.kind, label: record?.label ?? e.label, page: e.page, item: e.item, chrome: e.chrome,
      route: `${MESSAGES}/${e.element}`, file, state: STATE_OF[status], status, ...(asking ? { decision: asking.id, candidates: asking.candidates } : {}),
      ...(record?.text ? { text: record.text } : {}), from } satisfies Element;
  }));
  return { venture: venture?.id ?? null, phase: venture?.phase ?? null, sitemap, approval: approvalOf(index), elements: out,
    missing: out.filter((e) => e.status === "missing").map((e) => e.element), unapproved: unapprovedOf(out.map((e) => [e.element, e.status] as const)) } satisfies Report;
});

/** The gap report: every element, the record that holds it, and what each element is waiting on. */
export const report = Effect.fnUntraced(function* (dir: string, opts: { page?: string } = {}) {
  return yield* reportWith(dir, yield* decisionIndex(dir), opts);
});

/**
 * The copy gate: text before design (EE-216). A page is built and published only from elements a person stands
 * behind, so an element the sitemap plans that is not live on the venture graph refuses the build and is named in
 * the refusal with the step that moves it. A person who chose the one-shot decision passes the gate; the output is
 * marked unapproved instead, because they asked for that and know what it costs. A venture with no sitemap plans no
 * page, so there is nothing for this gate to hold and it passes; the gap report still lists the chrome.
 */
export const gate = Effect.fnUntraced(function* (dir: string) {
  const index = yield* decisionIndex(dir);
  const r = yield* reportWith(dir, index, {});
  const a = r.approval;
  if (a.mode === "one-shot") return { ok: true, mode: a.mode, unapproved: r.unapproved, errors: [], approval: a } satisfies GateResult;
  // No sitemap is no site: the gate holds the elements a page shows, and nothing here plans a page yet.
  if (!r.sitemap) return { ok: true, mode: a.mode, unapproved: r.unapproved, errors: [], approval: a } satisfies GateResult;
  // What each element waits on is its state on the venture graph, and the step named is the one that moves it
  // (engine/kinds/copy-element.ts NEXT, the model's AdviceWorks).
  const errors = r.elements.filter((e) => blocks(e.status)).map((e) => {
    const where = e.chrome ? "the site's chrome" : `${e.page} ${e.item}`;
    const at = decisionFor(e.status, decisionsOver(index, e.file));
    const waiting = e.status === "held" ? `an agent's draft waits for a person (mentura accept ${MESSAGES}/${e.element})`
      : e.status === "undecided" ? `decision ${at?.id} is open with ${at?.candidates ?? 0} option(s) (mentura decide ${at?.id} --by <your name> --answer <option>)`
      : e.status === "decided" ? `decision ${at?.id} is decided and not merged (mentura merge ${at?.id} --by <your name>)`
      : e.status === "withdrawn" ? `decision ${at?.id} was withdrawn by a person (naive copy draft --element ${e.element} --propose asks again under a new decision)`
      : `no record (naive copy draft --element ${e.element} --propose)`;
    return `${e.file} (${where}): ${waiting}`;
  });
  return { ok: errors.length === 0, mode: a.mode, unapproved: r.unapproved,
    errors: errors.length ? [`the text is not approved: ${errors.length === 1 ? "one element of this site has" : `${errors.length} elements of this site have`} no record a person stands behind. Approve the text first, or choose the one-shot path yourself (naive copy one-shot --by <your name>), which marks the pages unapproved.`, ...errors] : [],
    approval: a } satisfies GateResult;
});

/** The elements a draft moves now, as the copy element kind says: the ones it has a draft row for. Pure. */
export const toDraft = (r: Report, element?: string): Element[] =>
  r.elements.filter((e) => (!element || e.element === element) && transition(e.status, "draft", "agent", { named: element === e.element }).refused === null);

/** The records an element's words may draw on, as the prompt carries them: each source with its state and, when it is live, its content. */
const sourceText = Effect.fnUntraced(function* (dir: string, s: Source) {
  if (s.state !== "live" || !s.file) return `- ${s.record}: ${s.state}${s.state === "undecided" && s.decision ? ` (decision ${s.decision})` : ""}`;
  const fs = yield* VentureFs;
  const text = yield* fs.readText(ventureFile(dir, s.file));
  return `- ${s.record} (live, ${s.file}):\n\`\`\`json\n${text.length > 4000 ? `${text.slice(0, 4000)}\n...` : text.trim()}\n\`\`\``;
});

/** The task the harness is given: the elements to draft, what each one is, what it may draw on, and the answer's shape. */
export const promptFor = Effect.fnUntraced(function* (dir: string, elements: readonly Element[]) {
  const brief = yield* Effect.sync(() => agentBrief(ROLE, dir));
  const parts: string[] = [];
  for (const e of elements) {
    const sources: string[] = [];
    for (const s of e.from) sources.push(yield* sourceText(dir, s));
    parts.push([
      `### ${e.element} (${e.kind})`,
      `${e.label}. ${e.chrome ? "Part of the site's chrome, on every page." : `On ${e.page}, section ${e.item}.`}`,
      ...(e.status === "undecided" ? [`A decision is already open over it: ${e.decision}. Your candidates join the ones already on the table.`] : []),
      "What it may draw on:",
      ...sources,
    ].join("\n"));
  }
  const task = [
    `Draft the words for ${elements.length} element${elements.length === 1 ? "" : "s"} of this venture's public site, as options for the founder to choose between. You are not writing a page and you are not designing anything: each element becomes one record (marketing/message/<id>.json) that the founder approves on its own.`,
    "For each element give two or three candidates, each a different angle, each short enough to read at a glance. Write only what the records below support: name no customer, number or result that no record holds, and where an element's own records are missing, say so in the candidate's why and keep the words to what is still true. One candidate may be the honest one that claims nothing, such as leaving the element out until a record exists.",
    "Answer with JSON and nothing else, in this shape:",
    "```json",
    JSON.stringify({ elements: [{ element: "<element id>", candidates: [{ id: "a", label: "<the words, or a few words naming the idea>", why: "<why this angle, and what it rests on>",
      body: { version: "0.1.0", id: "<element id>", kind: "<kind>", text: "<the words as a reader sees them>", label: "<what to call this element>", page: "<page path or omit>", item: "<item>",
        cites: [{ record: "<route or file>", why: "<what it contributes>" }] } }] }] }, null, 2),
    "```",
    "Each body is a whole marketing-message record and is checked against packages/naive/src/records/marketing-message.schema.json before it is filed, so keep every field the element below names, and cite at least one record even when it is missing. A cta-primary, a cta-secondary and a contact element need a destination ({ kind: email | url | path | none, value }); use none when the venture has nowhere to send a reader yet.",
    "",
    "## The elements",
    ...parts,
  ].join("\n\n");
  return brief instanceof Error ? task : agentPrompt(brief, task, dir);
});

/**
 * Asks the person's own agent harness for the drafts: the command in NAIVE_AGENT_CMD, or the one in the variable a
 * cascade names, through the process service (core/effect/process.ts), so a hosted run is refused there and a test
 * stands in for it. Null when the variable is not set, and a harness that failed is a CannotRun.
 */
export const askHarness = Effect.fnUntraced(function* (dir: string, prompt: string, variable: string = AGENT_CMD) {
  const harness = yield* (yield* HostRuntime).envCommand(variable);
  if (!harness) return null;
  const [bin, ...args] = harness.trim().split(/\s+/);
  const p = yield* (yield* NaiveProcess).run({ feature: "drafting a page's words", command: bin, args, input: prompt, cwd: dir, env: { MENTURA_ACTOR_ID: ROLE } });
  if (p.status !== 0) return yield* new CannotRun({ message: `${variable} failed: ${(p.stderr || p.stdout || "").trim().slice(0, 400)}` });
  return p.stdout;
});

/** The candidates in a harness's answer, or an error. A model wraps its JSON in prose, so the outermost object is read. */
export function parseAnswer(text: string): { ok: true; answer: Answer; error?: undefined } | { ok: false; error: string; answer?: undefined } {
  const body = text.replace(/```(?:json)?/g, "");
  const start = body.indexOf("{"), end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return { ok: false, error: "the harness answered no JSON object" };
  let parsed: unknown;
  try { parsed = JSON.parse(body.slice(start, end + 1)); } catch (e) { return { ok: false, error: `the harness's JSON does not parse: ${(e as Error).message}` }; }
  if (!isObject(parsed) || !Array.isArray(parsed.elements)) return { ok: false, error: "the answer has no elements array" };
  const elements: Answer["elements"] = [];
  for (const e of parsed.elements) {
    if (!isObject(e) || typeof e.element !== "string" || !Array.isArray(e.candidates)) return { ok: false, error: "every entry of elements needs an element id and a candidates array" };
    const candidates: Drafted[] = [];
    for (const c of e.candidates) {
      if (!isObject(c) || typeof c.id !== "string" || typeof c.label !== "string" || !isObject(c.body)) return { ok: false, error: `a candidate of ${e.element} has no id, label or body` };
      candidates.push({ id: slug(c.id), label: c.label, ...(typeof c.why === "string" ? { why: c.why } : {}), body: c.body as MarketingMessage });
    }
    elements.push({ element: e.element, candidates });
  }
  return { ok: true, answer: { elements } };
}

/** Why a drafted record is not a message element, or null. The schema answers, so a bad draft is refused, not filed. */
export function schemaError(body: MarketingMessage): string | null {
  const v = validateValue("marketing-message.schema.json", body);
  return v.status === 0 ? null : (v.stdout + v.stderr).trim().split("\n").filter((l) => l && !/checked against/.test(l)).join("; ");
}

/** The question each element's decision asks. */
export const question = (e: Element): string => `Which words for ${e.label.toLowerCase()}${e.chrome ? "" : ` on ${e.page}`}?`;

/** The decision's note: where the element sits, what it rests on, and what is still missing under it. It says
 *  nothing about how many options are on the table, because the decision itself carries those and a note that
 *  counted them would go stale the next time one was added. */
export function note(e: Element): string {
  const missing = e.from.filter((s) => s.state !== "live");
  return [
    `${e.label}: the ${e.kind} ${e.chrome ? "the site shows on every page" : `of section ${e.item} on ${e.page}`}. Its record is ${e.file}.`,
    e.from.length ? `It comes from: ${e.from.map((s) => `${s.record} (${s.state})`).join(", ")}.` : "No record upstream of it is named yet.",
    ...(missing.length ? [`${missing.length} of those record${missing.length === 1 ? " is" : "s are"} not settled yet, so any wording here is a guess until ${missing.map((s) => s.record).join(", ")} ${missing.length === 1 ? "is" : "are"} written. Deciding this element does not settle them.`] : []),
    "Each option on this decision is a whole record: decide with its id and mentura merge writes it, and the ones you do not choose stay here. A decision with no option means no words were drafted, because no agent harness answered; set NAIVE_AGENT_CMD and run naive copy draft again, or write the words yourself.",
    "Only you choose. An agent never picks the words a page shows.",
  ].join(" ");
}

/** Which model drafted one element's candidates under a cascade, and why: kept is the cheap draft, kept by the field check. */
export type Cascaded = { element: string; by: string; kept: boolean; why: string; check?: Check };
/** What the cascade did on one draft: the plan it ran and, per element, which model's candidates were taken. */
export type CascadeResult = { plan: Extract<Plan, { kind: "cascade" }>; elements: Cascaded[] };
/** What drafting returns: the elements it drafted for, the prompt, the harness's answer and what was filed. */
export type DraftResult = { elements: Element[]; prompt: string; answer?: Answer; error?: string; proposed: Proposed[]; support?: Support; cascade?: CascadeResult };
/** How draft is asked: one element or every one, whether to file, and a harness or judge a test stands in for. */
export type DraftOptions = { element?: string; propose?: boolean; ask?: (prompt: string) => string | null; print?: boolean; judge?: { cmd?: string | string[]; send?: boolean } };

/** The fields of a drafted message the cascade's judge checks: the words and where they lead, never the record's ids. */
export const CHECKED_FIELDS = ["text", "label", "destination", "cites"] as const;

/** The judge's field check on one cheap candidate (EE-263): one field-wrong Noul per field that carries words, asked
 *  through the judge seam with the text of the records it cites. A schema error is not asked about, and no judge, no
 *  consent or a failed judge escalate with the reason, because the check passes a field only on the judge's answer. */
const checkCandidate = Effect.fnUntraced(function* (dir: string, e: Element, body: MarketingMessage, judgeOpts: DraftOptions["judge"]) {
  const fields = CHECKED_FIELDS.filter((f) => body[f] !== undefined);
  const invalid = schemaError(body);
  if (invalid) return cascadeCheck(null, fields, { schemaErrors: [invalid] });
  const read = readerFor(dir);
  const cited = Object.fromEntries((body.cites ?? []).map((c) => [c.record, read(c.record)?.body ?? null]));
  const task = `The ${e.kind} "${e.label}" of this venture's public site${e.chrome ? ", on every page" : `, on ${e.page}`}: words a reader sees, resting only on the records it cites.`;
  const asked = yield* Effect.tryPromise({
    try: () => judge(dir, askFor(task, Object.fromEntries(fields.map((f) => [f, body[f]])), cited), { ...judgeOpts, site: CASCADE_SITE }),
    catch: (cause) => new CannotRun({ message: cause instanceof JudgeWithheld ? `the judge was not asked (${cause.reason})` : `the judge failed (${cause instanceof Error ? cause.message : String(cause)})`, cause }),
  }).pipe(Effect.map((j) => ({ answers: j.answers, why: null })), Effect.catchTag("CannotRun", (c) => Effect.succeed({ answers: null, why: c.message })));
  const check = cascadeCheck(asked.answers, fields);
  return asked.why ? { ...check, why: `${asked.why}, so the stronger model drafts` } : check;
});

/** A candidate's why with the model that drafted it, so the person sees where the words came from. Pure. */
const drafterLine = (c: Drafted, line: string): Drafted => ({ ...c, why: [c.why, line].filter(Boolean).join(" ") });

/**
 * The model cascade on one draft (EE-263): the cheap model drafts every element, the judge checks each candidate field
 * by field, and only the elements with a candidate that does not pass go to the stronger model, in one prompt of
 * their own. A cheap model that fails, answers nothing or answers what does not parse escalates every element. The
 * stronger model's answer is taken as the single path takes the one agent command's: a failure fails the draft and an
 * answer that does not parse is the draft's error.
 */
const runCascade = Effect.fnUntraced(function* (dir: string, plan: CascadeResult["plan"], elements: readonly Element[], prompt: string,
  run: (variable: string, prompt: string) => Effect.Effect<string | null, CannotRun | Refused, "naive/HostRuntime" | "naive/NaiveProcess">, judgeOpts: DraftOptions["judge"]) {
  const cheapSaid = yield* run(plan.draft, prompt).pipe(Effect.catchTag("CannotRun", (c) => Effect.succeed(c)));
  const cheap = typeof cheapSaid === "string" ? parseAnswer(cheapSaid) : null;
  const allEscalate = cheapSaid instanceof CannotRun ? `the cheap model failed (${cheapSaid.message})`
    : cheapSaid === null ? `${plan.draft} answered nothing` : cheap && !cheap.ok ? `the cheap model's answer is not read (${cheap.error})` : null;
  const calls: Cascaded[] = [];
  const kept: Answer["elements"] = [];
  for (const e of elements) {
    const drafts = cheap?.ok ? cheap.answer.elements.find((x) => x.element === e.element)?.candidates ?? [] : [];
    if (allEscalate || !drafts.length) { calls.push({ element: e.element, by: plan.escalate, kept: false, why: `${allEscalate ?? "the cheap model drafted no candidate for it"}, so the stronger model drafts` }); continue; }
    const checks = yield* Effect.forEach(drafts, (c) => checkCandidate(dir, e, c.body, judgeOpts));
    const failed = checks.map((check, i) => ({ check, id: drafts[i].id })).filter((x) => !x.check.keep);
    if (!failed.length) {
      calls.push({ element: e.element, by: plan.draft, kept: true, why: "every field of every candidate passed the judge's check" });
      kept.push({ element: e.element, candidates: drafts.map((c) => drafterLine(c, `Drafted by ${plan.draft}, the cheap model: the judge passed every field.`)) });
    } else {
      const first = failed[0];
      calls.push({ element: e.element, by: plan.escalate, kept: false, why: `candidate ${first.id}: ${first.check.why}`, check: first.check });
    }
  }
  const up = calls.filter((c) => !c.kept);
  if (!up.length) return { answer: { elements: kept } satisfies Answer, calls };
  const upPrompt = yield* promptFor(dir, elements.filter((e) => up.some((c) => c.element === e.element)));
  const strongSaid = yield* run(plan.escalate, upPrompt);
  const strong = strongSaid === null ? null : parseAnswer(strongSaid);
  const why = new Map(up.map((c) => [c.element, c.why]));
  const escalated = strong?.ok ? strong.answer.elements.filter((x) => why.has(x.element))
    .map((x) => ({ element: x.element, candidates: x.candidates.map((c) => drafterLine(c, `Drafted by ${plan.escalate}, the stronger model, because ${why.get(x.element)}.`)) })) : [];
  return { answer: { elements: [...kept, ...escalated] } satisfies Answer, calls,
    ...(strongSaid === null ? { error: `${plan.escalate} answered nothing` } : strong && !strong.ok ? { error: strong.error } : {}) };
});

/**
 * One open decision per element to draft, with the candidates the harness drafted. The copy element kind says
 * which elements a draft moves: missing and undecided ones, and a withdrawn one only when it is named. A named
 * element no draft moves, and a withdrawn one in a bulk draft, is reported with the step that moves it instead,
 * so a draft never files a second question. A decision already open over the element's record, whatever its id,
 * takes the new candidates, and a person's answer is never rewritten. With no harness, the decision is filed with
 * the gap alone and the prompt is printed, because words are judgment and nothing here invents them.
 */
export const draft = Effect.fnUntraced(function* (dir: string, opts: DraftOptions = {}) {
  const index = yield* decisionIndex(dir);
  const r = yield* reportWith(dir, index, {});
  // The kind's answer for each element the call is about: every element still waiting, or the one named.
  const asked = r.elements.filter((e) => blocks(e.status) && (!opts.element || e.element === opts.element))
    .map((e) => ({ e, may: transition(e.status, "draft", "agent", { named: opts.element === e.element }) }));
  const elements = asked.filter((a) => a.may.refused === null).map((a) => a.e);
  // A refusal is reported for the element named, and for a withdrawn element in a bulk draft, so a person learns to
  // name it; a decided or held element in a bulk draft is the merge's or the accept's, and the gate names those.
  const told = asked.filter((a) => a.may.refused !== null && (opts.element === a.e.element || a.e.status === "withdrawn"));
  if (!elements.length && !told.length) return { elements, prompt: "", proposed: [] } satisfies DraftResult;
  const prompt = elements.length ? yield* promptFor(dir, elements) : "";
  const ask = opts.ask;
  // A test's stand-in answers for NAIVE_AGENT_CMD wherever that command runs; every other variable is spawned.
  const run = (variable: string, p: string) => ask && variable === AGENT_CMD
    ? Effect.try({ try: () => ask(p), catch: (cause) => new CannotRun({ message: `the harness failed: ${String(cause)}`, cause }) })
    : askHarness(dir, p, variable);
  const config = yield* Effect.try({ try: () => inheritedConfig(dir), catch: (cause) => new ParseError({ path: join(dir, "naive.config.json"), cause }) });
  const plan = cascadePlan(config, "copy-draft", isHosted() ? {} : process.env);
  const drafting = !opts.print && elements.length > 0;
  const cascaded = drafting && plan.kind === "cascade" ? yield* runCascade(dir, plan, elements, prompt, run, opts.judge) : null;
  const said = !drafting || cascaded ? null : yield* run(AGENT_CMD, prompt);
  const parsed = said === null ? null : parseAnswer(said);
  const answer = cascaded ? cascaded.answer : parsed?.ok ? parsed.answer : undefined;
  const error = cascaded ? cascaded.error : parsed && !parsed.ok ? parsed.error : undefined;
  const cascade = cascaded && plan.kind === "cascade" ? { cascade: { plan, elements: cascaded.calls } satisfies CascadeResult } : {};
  if (!opts.propose) return { elements, prompt, ...(answer ? { answer } : {}), ...(error ? { error } : {}), proposed: [], ...cascade } satisfies DraftResult;
  // The citation check (EE-260): every cite of every candidate in one pass, code first, the judge on the rest.
  const draftsOf = (element: string) => (answer?.elements.find((x) => x.element === element)?.candidates ?? []).filter((c) => !schemaError(c.body));
  const owners: { element: string; candidate: string }[] = [];
  const items: Cited[] = [];
  for (const e of elements) for (const c of draftsOf(e.element)) for (const cite of c.body.cites ?? []) {
    owners.push({ element: e.element, candidate: c.id });
    items.push({ claim: c.body.text, ref: cite.record, ...(cite.field ? { field: cite.field } : {}) });
  }
  const checked = items.length
    ? yield* Effect.tryPromise({ try: () => checkCitations(dir, items, opts.judge), catch: (cause) => new CannotRun({ message: `the citation check failed: ${String(cause)}`, cause }) })
    : null;
  const findings = (element: string, candidate: string): string[] => problems((checked?.results ?? []).filter((_, i) => owners[i]?.element === element && owners[i]?.candidate === candidate));
  const notAsked = checked && !checked.support.asked ? ` Only the code check ran: ${(checked.support.why ?? "").split(":")[0]}.` : "";
  const proposed: Proposed[] = [];
  for (const { e, may } of asked) {
    const rows = decisionsOver(index, e.file);
    if (may.refused) {
      if (!told.some((a) => a.e === e)) continue;
      const id = decisionFor(e.status, rows)?.id ?? elementDecision(e.element);
      proposed.push({ element: e.element, decision: id, ok: false, error: `${id}: ${may.refused.why.replace("<decision>", id).replace("<element>", e.element)}` });
      continue;
    }
    const drafts = draftsOf(e.element).map((c) => {
      const f = findings(e.element, c.id);
      const line = (c.body.cites ?? []).length ? `Citation check: ${f.length ? f.join("; ") : notAsked ? "every cited record and field exists" : "every cite supports these words"}.${notAsked}` : "";
      return line ? { ...c, why: [c.why, line].filter(Boolean).join(" "), cites: f } : { ...c, cites: f };
    });
    // The one way to find the element's decision: the one still asking over its record, whatever its id, else a new id.
    const open = askingOver(rows);
    const id = open?.id ?? nextDecisionId(e.element, rows);
    if (!open) {
      const filed = yield* Effect.sync(() => propose(dir, { id, question: question(e), note: note(e), class: "public-commitment",
        decides: { record: "marketing-message", path: e.file }, at: MESSAGES, name: id.slice("copy-".length) }, { agentId: DRAFTER, via: "cli" }));
      if (!filed.ok) { proposed.push({ element: e.element, decision: id, ok: false, error: filed.error }); continue; }
    }
    const added: string[] = [];
    let failed: string | undefined;
    for (const c of drafts) {
      const put = yield* Effect.sync(() => addCandidate(dir, id, { id: c.id, label: c.label, ...(c.why ? { why: c.why } : {}), file: e.file, body: c.body,
        evidence: (c.body.cites ?? []).map((x) => x.record) }, { agentId: DRAFTER, via: "cli" }));
      if (put.ok) added.push(c.id); else failed = put.error;
    }
    proposed.push({ element: e.element, decision: id, ok: !failed, ...(failed ? { error: failed } : {}), filed: open ? "kept" : "proposed", candidates: added,
      cites: Object.fromEntries(drafts.filter((c) => c.cites.length).map((c) => [c.id, c.cites])) });
  }
  return { elements, prompt, ...(answer ? { answer } : {}), ...(error ? { error } : {}), proposed, ...(checked ? { support: checked.support } : {}), ...cascade } satisfies DraftResult;
});

/** What the one-shot path returns. */
export type OneShotResult = { ok: boolean; error?: string; approval?: Approval; skipped?: string[] };

/**
 * A person skips approving the text and has the pages built in one pass. It is their choice and no one else's:
 * the decision door refuses anyone who is not a person, the answer is recorded with their name, the time and the
 * elements that were unapproved when they chose, and every build from then on marks its output unapproved.
 */
export const oneShot = Effect.fnUntraced(function* (dir: string, { by, why }: { by?: string; why?: string } = {}) {
  if (!by) return { ok: false, error: "the one-shot path is a person's choice: give your name (--by <person>)" } satisfies OneShotResult;
  // The person is checked before anything is written, so a refused name leaves no record behind.
  const refused = yield* Effect.sync(() => refusedPerson(dir, by));
  if (refused) return { ok: false, error: `only a person approves building a site from words no one approved: ${refused}` } satisfies OneShotResult;
  const index = yield* decisionIndex(dir);
  const skipped = (yield* reportWith(dir, index, {})).unapproved;
  const text = [
    "Two ways to get the site's pages written. per-element: a person approves each element's words as its own record, and the pages are built from the approved records only. one-shot: the pages are built in one pass from whatever the agent drafts, with no approval step.",
    `${skipped.length} element${skipped.length === 1 ? "" : "s"} had no record a person stands behind when this question was asked: ${skipped.join(", ") || "none"}.`,
    "What one-shot costs: the pages carry words no one approved, every build records them as unapproved, and a page may claim what no record holds. Publishing still needs the publication policy and a person's approval.",
    `Reversible: mentura reopen ${ONE_SHOT} --by <your name> puts the question back, and from then on the gate asks for the text again.`,
  ].join(" ");
  if (!index.some((r) => r.id === ONE_SHOT)) {
    const filed = yield* Effect.sync(() => propose(dir, { id: ONE_SHOT, question: "Approve the site's text element by element, or build the pages in one pass?",
      note: text, class: "public-commitment", options: ["per-element", ONE_SHOT_ANSWER] }, { agentId: DRAFTER, via: "cli" }));
    if (!filed.ok) return { ok: false, error: filed.error } satisfies OneShotResult;
  }
  const decided = yield* Effect.sync(() => approve(dir, ONE_SHOT, { by, answer: ONE_SHOT_ANSWER, ...(why ? { reasons: [{ claim: why, kind: "for" }] } : {}),
    note: `${by} chose the one-shot path for the site's words${why ? `: ${why}` : ""}`, via: "cli" }));
  if (!decided.ok) return { ok: false, error: decided.error } satisfies OneShotResult;
  return { ok: true, approval: yield* approval(dir), skipped } satisfies OneShotResult;
});

/** How the gap report names an element's state on the venture graph, and a source's state. */
const MARKS: Readonly<Record<CopyStatus, string>> = { live: "approved", held: "draft held", undecided: "undecided", decided: "decided, not merged", withdrawn: "withdrawn", missing: "missing" };
const SOURCE_MARKS: Readonly<Record<State, string>> = { live: "approved", held: "draft held", undecided: "undecided", missing: "missing" };

const printReport = Effect.fnUntraced(function* (r: Report) {
  yield* Console.log(`${r.venture ?? "this venture"} (${r.phase ?? "no phase"}): ${r.elements.length} element${r.elements.length === 1 ? "" : "s"} of words, ${r.elements.filter((e) => e.status === "live").length} approved`);
  if (!r.sitemap) yield* Console.log(`  no sitemap yet (${SITEMAP}), so only the site's chrome is listed: plan the pages with mentura operations/marketing/sitemap run`);
  if (r.approval.mode === "one-shot") yield* Console.log(`  one-shot: ${r.approval.chosen_by ?? "a person"} chose to skip approving the text (decision ${r.approval.decision}). Pages built from here are marked unapproved.`);
  for (const e of r.elements) {
    yield* Console.log(`\n${e.element.padEnd(20)} ${MARKS[e.status].padEnd(20)} ${e.kind} ${e.chrome ? "(chrome)" : `on ${e.page} as ${e.item}`}`);
    if (e.text) yield* Console.log(`  "${e.text.length > 100 ? `${e.text.slice(0, 100)}...` : e.text}"`);
    if (e.decision) yield* Console.log(`  decision ${e.decision} is open with ${e.candidates ?? 0} option(s)`);
    for (const s of e.from) yield* Console.log(`  from ${s.record}: ${SOURCE_MARKS[s.state]}${s.decision ? ` (decision ${s.decision})` : ""}`);
  }
  if (r.unapproved.length) yield* Console.log(`\n${r.unapproved.length} element${r.unapproved.length === 1 ? "" : "s"} with no approved record: ${r.unapproved.join(", ")}\nnaive copy check names the step each one waits on. Nothing is designed or built until a person approves the text, unless you choose naive copy one-shot --by <your name>.`);
  else yield* Console.log("\nEvery element has a record a person stands behind: the pages can be built from these records.");
});

/** The CLI as one Effect: the only place this file's Effects are run is the runMain call below it. */
const main = Effect.fnUntraced(function* (argv: readonly string[]) {
  const flag = (n: string): string | undefined => { const i = argv.indexOf(`--${n}`); return i >= 0 ? argv[i + 1] : undefined; };
  const json = argv.includes("--json");
  const [dir, what = "gaps"] = argv.filter((a, i) => !a.startsWith("--") && !argv[i - 1]?.startsWith("--"));
  const fs = yield* VentureFs;
  if (!dir || !(yield* isVentureDirEffect(dir)) || !["gaps", "check", "draft", "one-shot"].includes(what)) {
    yield* Console.error("usage: node packages/naive/src/functions/marketing-and-sales/marketing/copy.ts <venture dir> [gaps [--page <id>] | check | draft [--element <id>] [--propose] [--print] | one-shot --by <person> [--why <text>]] [--json]");
    return 2;
  }
  if (what === "check") {
    const g = yield* gate(dir);
    if (json) yield* Console.log(JSON.stringify(g, null, 2));
    else if (g.ok && g.mode === "one-shot") yield* Console.log(`the text is not approved, and ${g.approval.chosen_by ?? "a person"} chose that: ${g.unapproved.length} element(s) are built unapproved (decision ${g.approval.decision})`);
    else if (g.ok) yield* Console.log("every element of every page has a record a person stands behind");
    else for (const e of g.errors) yield* Console.log(e);
    return g.ok ? 0 : 1;
  }
  if (what === "gaps") {
    const r = yield* report(dir, { ...(flag("page") ? { page: flag("page") } : {}) });
    if (json) yield* Console.log(JSON.stringify(r, null, 2));
    else yield* printReport(r);
    return 0;
  }
  if (what === "draft") {
    const r = yield* draft(dir, { ...(flag("element") ? { element: flag("element") } : {}), propose: argv.includes("--propose"), print: argv.includes("--print") });
    if (json) yield* Console.log(JSON.stringify(r, null, 2));
    else if (!r.elements.length && !r.proposed.length) yield* Console.log("every element already has a record or an open decision with options: nothing to draft");
    else {
      if (r.elements.length && !r.answer) {
        yield* Console.log(r.prompt);
        yield* Console.error(`\nNo words were drafted${r.error ? `: ${r.error}` : ": no agent harness answered"}. Paste the prompt above into any agent with MENTURA_ACTOR_ID=${ROLE} set, or set NAIVE_AGENT_CMD (for example "claude -p") and run again.`);
      }
      for (const p of r.proposed) {
        yield* Console.log(`${p.ok ? "ok  " : "FAIL"} ${p.decision} (${p.filed ?? "not filed"}): ${p.error ?? `${p.candidates?.length ?? 0} option(s)`}`);
        for (const [c, f] of Object.entries(p.cites ?? {})) for (const line of f) yield* Console.log(`       option ${c}: ${line}`);
      }
      if (r.support && !r.support.asked) yield* Console.log(`citation check: only the code check ran; ${r.support.why}`);
      for (const c of r.cascade?.elements ?? []) yield* Console.log(`cascade: ${c.element} drafted by ${c.by}${c.kept ? "" : `, because ${c.why}`}`);
      if (r.proposed.some((p) => p.ok)) yield* Console.log("\nYou choose: mentura decide <decision> --by <your name> --answer <option>, then mentura merge <decision> writes the record.");
    }
    return r.proposed.some((p) => !p.ok) ? 1 : 0;
  }
  const r = yield* oneShot(dir, { ...(flag("by") ? { by: flag("by") } : {}), ...(flag("why") ? { why: flag("why") } : {}) });
  if (json) yield* Console.log(JSON.stringify(r, null, 2));
  else if (r.ok) yield* Console.log(`recorded: ${flag("by")} chose the one-shot path (decision ${ONE_SHOT}). ${r.skipped?.length ?? 0} element(s) were unapproved, and every page built from here is marked unapproved. Reopen it with mentura reopen ${ONE_SHOT} --by ${flag("by")}.`);
  else yield* Console.error(r.error);
  return r.ok ? 0 : 1;
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const code = await runMain(main(process.argv.slice(2)));
  process.exit(code ?? (typeof process.exitCode === "number" ? process.exitCode : 2));
}
