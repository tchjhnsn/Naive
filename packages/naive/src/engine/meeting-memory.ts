// Simple memory for meetings (EE-263, TypeSafe's simple memory pattern, docs/design/JEV_IN_NAIVE_2026-11-28.md "Simple
// memory"). A closed meeting is already the shared memory agents read (meeting.schema.json: its takeaways and its
// outcome, and nothing copies a meeting into a second record), so this module adds no store. It reads each line of
// a closed meeting's minutes, and of its transcript when recording.transcript names a file inside the venture, and
// asks the judge three Nouls per line through the one seam (judge() in packages/naive/src/engine/caching.ts), with
// the questions in meeting-memory.questions.json beside it:
//
//   lasting-fact    the line states a fact worth keeping past the meeting
//   decision-made   the line records that the meeting chose one course over others
//   commitment      the line holds someone's promise to do a named thing
//
// Nothing is written from an answer. A fact or a commitment at or above the yes line becomes a takeaway inside one
// open decision, memory-<meeting>, whose one candidate patches the meeting's takeaways (EE-211), so a person chooses
// it or drops it and only then does mentura merge write it: a fact is given to every attendee, a commitment to the
// one who said it. Each decision made becomes its own open decision, meeting-<meeting>-<n>, which a person accepts
// as recorded or drops. A line between the lines is listed, never proposed. A rerun leaves a decision already filed
// as it is. With no judge, no consent or a judge that fails, nothing is proposed and the answer says why, which is
// what Naive did before: an app read the takeaways a person wrote.
//
//   memoryLines(meeting, transcript?)        pure: the lines asked about, each with who said it
//   memoryAsk(file, meeting, lines)          pure: the one judge request
//   readMemory(answers, lines, line)         pure: facts, decisions made, commitments and the unsure, by the lines
//   memoryProposals(meeting, read, file)     pure: the open decisions to file
//   proposeFromMeeting(dir, id, { send })    asks through the seam and files the proposals through propose
//   proposeFromTranscript(dir, path, { send }) the same, for a text file no meeting has to name
//
// An agent's transcript outside a meeting is the same three Nouls over a text file inside the venture that no meeting
// has to name (`naive memory propose --transcript <path>`). Facts and commitments become one open decision and each
// decision made its own, and a person accepts them. Nothing else is written, because a transcript has no takeaways
// record: the decision is the memory.
//
//   node packages/naive/src/engine/meeting-memory.ts <venture dir> <meeting id> [--send] [--json]
//   node packages/naive/src/engine/meeting-memory.ts <venture dir> --transcript <path> [--send] [--json]

import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";
import { noulCall, type JudgeAnswer, type JudgeQuestion, type NoulAnswer } from "../core/judge-protocol.ts";
import { lineOf, question, questionsBeside, type QuestionFile } from "../core/judge-questions.ts";
import type { Meeting } from "../records/types/records.d.ts";
import { judge } from "./caching.ts";
import { decisionFile, propose } from "./decisions.ts";
import { withheldWhy } from "./step-judge.ts";

export const SITE = "meeting-memory";
/** The agent id the proposals are filed under. */
export const MEMORY_AGENT = "meeting-memory";
const QUESTIONS = questionsBeside(import.meta.url, SITE);
type Line = { yes: number; no: number };
export const LINE: Line = { yes: lineOf(QUESTIONS).yes, no: lineOf(QUESTIONS).no ?? 1 - lineOf(QUESTIONS).yes };
/** At most this many lines go in one request, so a long transcript does not become one huge state. */
export const MAX_LINES = 60;

export type MemoryLine = { n: number; by: string | null; text: string; item: string | null; source: "minutes" | "transcript" };
export type MemoryRead = { facts: MemoryLine[]; decisions: MemoryLine[]; commitments: MemoryLine[]; unsure: { line: MemoryLine; question: string; p: number }[] };
export type Proposal = { at: string; id: string; question: string; options: string[]; note: string; decides?: { record: string; path: string }; candidates?: unknown[] };
export type MemoryResult =
  | { kind: "proposed"; meeting: string; filed: string[]; kept: string[]; unsure: MemoryRead["unsure"]; lines: string[] }
  | { kind: "none"; meeting: string; why: string; lines: string[] };

const KINDS = ["lasting-fact", "decision-made", "commitment"] as const;

/**
 * The lines asked about: every minute, then each non-empty line of the transcript text when there is one, numbered
 * from 1 in that order and cut at MAX_LINES. A transcript line written `name: text` names who said it. Pure.
 */
export function memoryLines(meeting: Pick<Meeting, "minutes">, transcript: string | null = null): MemoryLine[] {
  const out: MemoryLine[] = (meeting.minutes ?? []).map((m, i) => ({ n: i + 1, by: m.by, text: m.text, item: m.item ?? null, source: "minutes" as const }));
  for (const raw of (transcript ?? "").split("\n")) {
    const t = raw.trim();
    if (!t) continue;
    const said = /^([A-Za-z][\w .-]{0,40}):\s+(.+)$/.exec(t);
    out.push({ n: out.length + 1, by: said ? said[1].trim() : null, text: said ? said[2] : t, item: null, source: "transcript" });
  }
  return out.slice(0, MAX_LINES);
}

/** The one judge request: the meeting's title, goal and outcome summary as the state, and three Nouls per line. Pure. */
export function memoryAsk(file: QuestionFile, meeting: Pick<Meeting, "title" | "goal" | "outcome">, lines: MemoryLine[]): { state: unknown; questions: Record<string, JudgeQuestion> } {
  const questions: Record<string, JudgeQuestion> = {};
  for (const l of lines) for (const k of KINDS) questions[`${k}:${l.n}`] = question(file, k, { line: l.n });
  return {
    state: { meeting: { title: meeting.title, goal: meeting.goal, outcome: meeting.outcome?.summary ?? null }, lines: Object.fromEntries(lines.map((l) => [l.n, { by: l.by, text: l.text }])) },
    questions,
  };
}

/** What the answers say, by the lines: a yes is kept, an unsure is listed, a no or a missing answer is dropped. Pure. */
export function readMemory(answers: Readonly<Record<string, JudgeAnswer>>, lines: MemoryLine[], line: Line = LINE): MemoryRead {
  const read: MemoryRead = { facts: [], decisions: [], commitments: [], unsure: [] };
  const into = { "lasting-fact": read.facts, "decision-made": read.decisions, commitment: read.commitments };
  for (const l of lines) for (const k of KINDS) {
    const a = answers[`${k}:${l.n}`] as NoulAnswer | undefined;
    if (!a || a.type !== "noul") continue;
    const call = noulCall(a.noul, line);
    if (call === "yes") into[k].push(l);
    else if (call === "unsure") read.unsure.push({ line: l, question: k, p: a.noul });
  }
  return read;
}

const said = (l: MemoryLine) => `${l.source === "minutes" ? "minute" : "transcript line"} ${l.n}${l.by ? ` (${l.by})` : ""}: "${l.text}"`;

/**
 * The open decisions to file. memory-<meeting> carries one candidate that patches the meeting's takeaways with the
 * facts (for every attendee) and the commitments (for the one who made it, else every attendee) added after the
 * takeaways it has, and the option to keep none. Each decision made is meeting-<meeting>-<n>, unless the agenda item
 * the line is about already names a decision. Pure.
 */
export function memoryProposals(meeting: Meeting, read: MemoryRead, file: string): Proposal[] {
  const out: Proposal[] = [];
  const attendees = meeting.attendees.map((a) => a.id);
  const owner = (l: MemoryLine) => (l.by && attendees.includes(l.by) ? [l.by] : attendees);
  const add = [
    ...read.facts.flatMap((l) => attendees.map((a) => ({ attendee: a, text: `Fact: ${l.text}` }))),
    ...read.commitments.flatMap((l) => owner(l).map((a) => ({ attendee: a, text: `Commitment${l.by ? ` by ${l.by}` : ""}: ${l.text}` }))),
  ];
  const have = new Set((meeting.takeaways ?? []).map((t) => `${t.attendee}\n${t.text}`));
  const fresh = add.filter((t) => !have.has(`${t.attendee}\n${t.text}`));
  if (fresh.length) out.push({
    at: "operations/meetings",
    id: `memory-${meeting.id}`,
    question: `What should the attendees remember from the meeting "${meeting.title}"?`,
    options: ["remember-nothing"],
    decides: { record: "meeting", path: file },
    candidates: [{
      id: "remember",
      label: `Keep ${fresh.length} takeaway${fresh.length === 1 ? "" : "s"}`,
      why: `The judge read these lines at the yes line ${LINE.yes}: ${[...read.facts.map((l) => `a lasting fact in ${said(l)}`), ...read.commitments.map((l) => `a commitment in ${said(l)}`)].join("; ")}.`,
      proposed_by: { kind: "agent", id: MEMORY_AGENT },
      evidence: [file],
      patch: [{ field: "takeaways", value: [...(meeting.takeaways ?? []), ...fresh] }],
    }],
    note: `Proposed from the closed meeting ${meeting.id} by the meeting-memory judge site (EE-263). Choose remember to add the takeaways, which mentura merge writes into ${file}, or remember-nothing. An agent never decides.`,
  });
  const raised = new Set((meeting.agenda ?? []).filter((a) => (a.decisions ?? []).length).map((a) => a.id));
  for (const l of read.decisions) {
    if (l.item && raised.has(l.item)) continue;
    out.push({
      at: "operations/meetings",
      id: `meeting-${meeting.id}-${l.n}`,
      question: `Record the decision made in the meeting "${meeting.title}": ${l.text}`,
      options: ["recorded", "not-a-decision"],
      note: `The judge read ${said(l)} as a decision made, at the yes line ${LINE.yes} (EE-263). A person answers recorded to keep it as decided in the meeting, or not-a-decision. Source: ${file}.`,
    });
  }
  return out;
}

/** A text file inside the venture, else null. An absolute path or one that leaves the venture is refused here, at the boundary. */
function textInside(dir: string, rel: string | undefined): string | null {
  if (!rel || isAbsolute(rel)) return null;
  const f = join(dir, rel);
  if (relative(dir, f).startsWith("..") || !existsSync(f)) return null;
  return readFileSync(f, "utf8");
}

/** The id of the memory decision for a transcript path, stable so a rerun finds the one already filed. */
export function transcriptId(path: string): string {
  const slug = path.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
  return `memory-${slug || "transcript"}`;
}

/**
 * The open decisions for a transcript no meeting names. Facts and commitments are one decision, `memory-<path>`,
 * and each decision made is its own. There is no record to patch: choosing remember accepts the lines and writes
 * nothing else. Pure.
 */
export function transcriptProposals(path: string, read: MemoryRead): Proposal[] {
  const id = transcriptId(path);
  const out: Proposal[] = [];
  const bits = [
    ...read.facts.map((l) => `Fact: ${l.text}`),
    ...read.commitments.map((l) => `Commitment${l.by ? ` by ${l.by}` : ""}: ${l.text}`),
  ];
  if (bits.length) out.push({
    at: "",
    id,
    question: `What should be remembered from the transcript ${path}?`,
    options: ["remember-nothing"],
    candidates: [{
      id: "remember",
      label: `Keep ${bits.length} line${bits.length === 1 ? "" : "s"}`,
      why: `The judge read these lines at the yes line ${LINE.yes}: ${bits.join("; ")}.`,
      proposed_by: { kind: "agent", id: MEMORY_AGENT },
      evidence: [path],
    }],
    note: `Proposed from the transcript ${path}, which no meeting has to name (EE-263). Choose remember to accept these lines as memory, or remember-nothing. Nothing else is written, because a transcript outside a meeting has no takeaways record. An agent never decides.`,
  });
  for (const l of read.decisions) {
    out.push({
      at: "",
      id: `${id}-${l.n}`,
      question: `Record the decision in the transcript ${path}: ${l.text}`,
      options: ["recorded", "not-a-decision"],
      note: `The judge read transcript line ${l.n}${l.by ? ` (${l.by})` : ""}: "${l.text}" as a decision made, at the yes line ${LINE.yes} (EE-263). A person answers recorded or not-a-decision. Source: ${path}.`,
    });
  }
  return out;
}

type Asked = { subject: string; lines: MemoryLine[]; ask: ReturnType<typeof memoryAsk>; proposals: (_read: MemoryRead) => Proposal[]; empty: string; held: string };

/**
 * Asks the judge and files the proposals. Never throws for a missing judge or consent: the answer is then none,
 * with why, and nothing is filed. A judge that answers and keeps nothing is still proposed, with nothing filed,
 * so a rerun and a meeting whose takeaways already hold the lines read the same.
 */
async function proposeAsked(dir: string, prepared: Asked | { none: MemoryResult }, { send }: { send?: boolean } = {}): Promise<MemoryResult> {
  if ("none" in prepared) return prepared.none;
  if (!prepared.lines.length) return { kind: "none", meeting: prepared.subject, why: prepared.empty, lines: [] };
  let answers: Readonly<Record<string, JudgeAnswer>>, log: string[];
  try {
    const r = await judge(dir, prepared.ask, { site: SITE, ...(send ? { send } : {}) });
    answers = r.answers; log = r.line ? [r.line] : [];
  } catch (e) {
    return { kind: "none", meeting: prepared.subject, why: `${withheldWhy(e)}, so nothing was proposed; ${prepared.held}`, lines: [] };
  }
  const read = readMemory(answers, prepared.lines);
  const filed: string[] = [], kept: string[] = [];
  for (const p of prepared.proposals(read)) {
    if (decisionFile(dir, p.id)) { kept.push(p.id); continue; }
    const r = propose(dir, p as Parameters<typeof propose>[1], { agentId: MEMORY_AGENT, via: "cli" });
    if (!r.ok) throw new Error(`could not file ${p.id}: ${r.error}`);
    filed.push(p.id);
  }
  return { kind: "proposed", meeting: prepared.subject, filed, kept, unsure: read.unsure, lines: log };
}

/** A closed meeting, ready to ask, or the reason it is not. */
function meetingAsked(dir: string, id: string): Asked | { none: MemoryResult } {
  const file = `operations/meetings/${id}.json`;
  if (!existsSync(join(dir, file))) return { none: { kind: "none", meeting: id, why: `there is no meeting ${id} (${file})`, lines: [] } };
  const meeting = JSON.parse(readFileSync(join(dir, file), "utf8")) as Meeting;
  if (meeting.status !== "closed") return { none: { kind: "none", meeting: id, why: `the meeting is ${meeting.status}; only a closed meeting is read for memory`, lines: [] } };
  const lines = memoryLines(meeting, textInside(dir, meeting.recording?.transcript));
  return {
    subject: id,
    lines,
    ask: memoryAsk(QUESTIONS, meeting, lines),
    proposals: (read) => memoryProposals(meeting, read, file),
    empty: "the meeting has no minutes and no transcript to read",
    held: "the takeaways stay the ones a person wrote",
  };
}

/** A transcript file inside the venture, ready to ask, or the reason it is not. */
function transcriptAsked(dir: string, path: string): Asked | { none: MemoryResult } {
  const text = textInside(dir, path);
  if (text === null) return { none: { kind: "none", meeting: path, why: `${path} is not a file inside the venture`, lines: [] } };
  const lines = memoryLines({ minutes: [] }, text);
  return {
    subject: path,
    lines,
    ask: memoryAsk(QUESTIONS, { title: path, goal: "What this transcript should be remembered for", outcome: undefined }, lines),
    proposals: (read) => transcriptProposals(path, read),
    empty: "the transcript has no lines to read",
    held: "a transcript outside a meeting is remembered only when a person accepts the decision",
  };
}

/**
 * Asks the judge what a closed meeting should be remembered for and files the proposals as open decisions.
 */
export function proposeFromMeeting(dir: string, id: string, opts: { send?: boolean } = {}): Promise<MemoryResult> {
  return proposeAsked(dir, meetingAsked(dir, id), opts);
}

/**
 * Asks the judge what an agent's transcript outside a meeting should be remembered for, and files the proposals
 * as open decisions. The file is a path inside the venture. Nothing but the decisions is written.
 */
export function proposeFromTranscript(dir: string, path: string, opts: { send?: boolean } = {}): Promise<MemoryResult> {
  return proposeAsked(dir, transcriptAsked(dir, path), opts);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const send = args.includes("--send");
  const asJson = args.includes("--json");
  const at = args.indexOf("--transcript");
  const positional = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--transcript");
  const dir = positional[0];
  const usage = "usage: node packages/naive/src/engine/meeting-memory.ts <venture dir> (<meeting id> | --transcript <path>) [--send] [--json]";
  if (!dir || (at < 0 ? !positional[1] : !args[at + 1])) { console.error(usage); process.exit(2); }
  const r = at >= 0
    ? await proposeFromTranscript(dir, args[at + 1], { send })
    : await proposeFromMeeting(dir, positional[1], { send });
  if (asJson) console.log(JSON.stringify(r, null, 2));
  else if (r.kind === "none") console.log(`nothing proposed from ${r.meeting}: ${r.why}`);
  else {
    console.log(`from ${r.meeting}: ${r.filed.length ? `filed ${r.filed.join(", ")}` : "filed nothing new"}${r.kept.length ? `; kept as filed ${r.kept.join(", ")}` : ""}. A person decides each.`);
    for (const u of r.unsure) console.log(`  unsure (${u.question} at ${u.p.toFixed(2)}): ${u.line.text}`);
  }
}
