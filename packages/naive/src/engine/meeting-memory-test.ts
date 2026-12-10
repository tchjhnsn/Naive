// Tests simple memory for meetings (EE-263) with a stand-in judge: the lines read from minutes and a transcript inside
// the venture, three Nouls per line in one request, facts and commitments proposed as takeaways in one open decision
// whose candidate a person chooses before merge writes them, each decision made filed as its own open decision, an
// unsure line listed and never proposed, a rerun that files nothing new, and nothing proposed with no judge or for a
// meeting that is not closed.
//
//   node packages/naive/src/engine/meeting-memory-test.ts

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { approve, merge } from "./decisions.ts";
import { memoryAsk, memoryLines, memoryProposals, proposeFromMeeting, proposeFromTranscript, readMemory, transcriptId, transcriptProposals } from "./meeting-memory.ts";
import { questionsBeside } from "../core/judge-questions.ts";
import type { Meeting } from "../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
process.env.NAIVE_CACHE = "off";
for (const k of ["MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_SESSION", "NAIVE_AGENT_CMD", "NAIVE_JUDGE_CMD", "NAIVE_RUNTIME"]) Reflect.deleteProperty(process.env, k);
const nl = (noul: number) => ({ type: "noul" as const, noul });

const meeting: Meeting = {
  id: "kickoff", title: "Kickoff", goal: "Agree the first customer segment", outcome_expected: ["a segment chosen"], called_by: "ana",
  attendees: [{ id: "ana", kind: "person" }, { id: "strategy-agent", kind: "agent" }], status: "closed", opened_at: "2026-11-20T10:00:00Z", closed_at: "2026-11-20T11:00:00Z",
  agenda: [{ id: "segment", title: "Pick a segment", status: "done" }],
  minutes: [
    { at: "2026-11-20T10:05:00Z", by: "ana", text: "Hello everyone, thanks for coming." },
    { at: "2026-11-20T10:20:00Z", by: "ana", item: "segment", text: "Dental clinics pay for scheduling software today." },
    { at: "2026-11-20T10:40:00Z", by: "ana", item: "segment", text: "We go with dental clinics first." },
    { at: "2026-11-20T10:50:00Z", by: "strategy-agent", text: "I will draft the interview guide by Friday." },
  ],
  outcome: { reached: "yes", summary: "Dental clinics first" },
  recording: { tool: "agent run", transcript: "operations/meetings/kickoff.transcript.txt" },
};

// ---- Pure.
const lines = memoryLines(meeting, "ana: Maybe we look at vets later.\n\n");
expect("minutes then transcript lines are read, numbered in order, a transcript line naming who said it", lines.length === 5 && lines[4].by === "ana" && lines[4].text === "Maybe we look at vets later." && lines[4].source === "transcript" && lines[1].item === "segment");
const ask = memoryAsk(questionsBeside(new URL("./meeting-memory.ts", import.meta.url).href, "meeting-memory"), meeting, lines);
expect("one request asks three Nouls per line, with the meeting and the lines as the state", Object.keys(ask.questions).length === 15 && "lasting-fact:2" in ask.questions && "decision-made:3" in ask.questions && "commitment:4" in ask.questions && JSON.stringify(ask.state).includes("Dental clinics pay"));
const answers = { "lasting-fact:2": nl(0.9), "decision-made:3": nl(0.85), "commitment:4": nl(0.8), "lasting-fact:5": nl(0.5) };
const read = readMemory(answers, lines);
expect("a yes is kept, an unsure is listed and a missing answer is dropped", read.facts.map((l) => l.n).join() === "2" && read.decisions.map((l) => l.n).join() === "3" && read.commitments.map((l) => l.n).join() === "4" && read.unsure.length === 1 && read.unsure[0].line.n === 5);
const props = memoryProposals(meeting, read, "operations/meetings/kickoff.json");
const mem = props.find((p) => p.id === "memory-kickoff");
const value = (mem?.candidates?.[0] as { patch: { value: { attendee: string; text: string }[] }[] } | undefined)?.patch[0].value ?? [];
expect("a fact goes to every attendee and a commitment to the one who made it", value.length === 3 && value.filter((t) => t.text.startsWith("Fact:")).length === 2 && value.some((t) => t.attendee === "strategy-agent" && /^Commitment by strategy-agent: I will draft/.test(t.text)));
expect("a decision made is its own open decision, unless its agenda item already names one",
  props.some((p) => p.id === "meeting-kickoff-3") && memoryProposals({ ...meeting, agenda: [{ id: "segment", title: "Pick", status: "done", decisions: ["segment"] }] }, read, "x.json").every((p) => !p.id.startsWith("meeting-kickoff-")));
const outside = transcriptProposals("traces/run-1.txt", read);
expect("a transcript outside a meeting files facts as one decision and a decision made as its own, and patches nothing",
  transcriptId("traces/run-1.txt") === "memory-traces-run-1-txt"
  && outside.some((p) => p.id === "memory-traces-run-1-txt" && !("decides" in p) && !(p.candidates?.[0] as { patch?: unknown } | undefined)?.patch)
  && outside.some((p) => p.id === "memory-traces-run-1-txt-3"));

// ---- Through the seam.
const ws = mkdtempSync(join(tmpdir(), "meeting-memory-"));
const dir = join(ws, "v");
const answersFile = join(ws, "answers.json"), judgeScript = join(ws, "judge.mjs"), asked = join(ws, "asked.jsonl");
writeFileSync(judgeScript, `import { appendFileSync, readFileSync } from "node:fs";
let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
appendFileSync(${JSON.stringify(asked)}, JSON.stringify(req) + "\\n");
const a = JSON.parse(readFileSync(${JSON.stringify(answersFile)}, "utf8"));
console.log(JSON.stringify({ model: "jev-stand-in-1", answers: Object.fromEntries(Object.keys(req.questions).filter((k) => k in a).map((k) => [k, a[k]])) }));
`);
const json = (rel: string) => JSON.parse(readFileSync(join(dir, rel), "utf8"));
try {
  mkdirSync(join(dir, "operations/meetings"), { recursive: true });
  mkdirSync(join(dir, "people"), { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", type: "software-startup", parent: null, owner: "self", status: "active", phase: "discovery", layers: { purpose: true, knowledge: false, operations: true, evidence: false, governance: true, interface: false } }));
  writeFileSync(join(dir, "people/people.json"), JSON.stringify({ venture: "v", mode: "solo", people: [{ id: "ana", name: "Ana", role: "founder" }] }));
  writeFileSync(join(dir, "naive.config.json"), JSON.stringify({ judge: { send: true, set_by: { person: "Ana", at: "2026-11-28T00:00:00Z" } } }));
  writeFileSync(join(dir, "operations/meetings/kickoff.json"), JSON.stringify(meeting, null, 2));
  writeFileSync(join(dir, "operations/meetings/kickoff.transcript.txt"), "ana: Maybe we look at vets later.\n");
  writeFileSync(join(dir, "operations/meetings/later.json"), JSON.stringify({ ...meeting, id: "later", status: "open", outcome: undefined, closed_at: undefined }, null, 2));

  const none = await proposeFromMeeting(dir, "kickoff");
  expect("with no judge nothing is proposed, and the answer says there is no judge", none.kind === "none" && /no judge/.test(none.why) && !existsSync(join(dir, "operations/meetings/decisions")), none);

  process.env.NAIVE_JUDGE_CMD = `${process.execPath} ${judgeScript}`;
  writeFileSync(answersFile, JSON.stringify(answers));
  const open = await proposeFromMeeting(dir, "later");
  expect("a meeting that is not closed is not read", open.kind === "none" && /only a closed meeting/.test(open.why) && !existsSync(asked), open);

  const r = await proposeFromMeeting(dir, "kickoff");
  const req = JSON.parse(readFileSync(asked, "utf8").trim().split("\n")[0]) as { questions: Record<string, unknown> };
  expect("one request reads the minutes and the transcript the meeting names", Object.keys(req.questions).length === 15, Object.keys(req.questions).length);
  expect("the takeaways and the decision made are filed as open decisions, and the unsure line only listed",
    r.kind === "proposed" && r.filed.sort().join() === "meeting-kickoff-3,memory-kickoff" && r.unsure.length === 1 && r.lines.length === 1, r);
  const d = json("operations/meetings/decisions/memory-kickoff.decision.json");
  expect("the memory decision is open, drafted by an agent, and the meeting is unchanged until a person chooses",
    d.status === "open" && d.provenance.drafted_by.kind === "agent" && d.candidates[0].id === "remember" && !json("operations/meetings/kickoff.json").takeaways, d);

  const again = await proposeFromMeeting(dir, "kickoff");
  expect("a rerun leaves the decisions already filed as they are", again.kind === "proposed" && again.filed.length === 0 && again.kept.length === 2, again);

  const ok = approve(dir, "memory-kickoff", { by: "Ana", answer: "remember" });
  const m = ok.ok ? merge(dir, "memory-kickoff", { by: "Ana" }) : ok;
  const kept = json("operations/meetings/kickoff.json").takeaways as { attendee: string; text: string }[] | undefined;
  expect("once a person chooses remember, merge writes the takeaways into the meeting", m.ok && kept?.length === 3 && kept.some((t) => t.attendee === "strategy-agent" && /interview guide/.test(t.text)), { ok, m, kept });

  const after = await proposeFromMeeting(dir, "kickoff");
  expect("takeaways the meeting already has are not proposed again", after.kind === "proposed" && after.filed.length === 0, after);

  const cli = spawnSync(process.execPath, [new URL("../interfaces/cli/naive.ts", import.meta.url).pathname, "memory", "propose", "kickoff", "--venture", dir], { encoding: "utf8", env: process.env });
  expect("naive memory propose says what it filed and that a person decides", cli.status === 0 && /from kickoff: filed nothing new; kept as filed meeting-kickoff-3\. A person decides each\./.test(cli.stdout), cli.stdout + cli.stderr);

  mkdirSync(join(dir, "traces"), { recursive: true });
  writeFileSync(join(dir, "traces/run-1.txt"), "ana: The agent run settled on dental clinics.\nstrategy-agent: I will send the guide on Monday.\n");
  const transcriptAnswers = { "lasting-fact:1": nl(0.91), "commitment:2": nl(0.88), "decision-made:1": nl(0.86) };
  writeFileSync(answersFile, JSON.stringify(transcriptAnswers));
  const left = await proposeFromTranscript(dir, "../secret.txt");
  expect("a transcript outside the venture is refused and nothing is filed", left.kind === "none" && /not a file inside the venture/.test(left.why), left);
  const tr = await proposeFromTranscript(dir, "traces/run-1.txt");
  const trFile = "decisions/memory-traces-run-1-txt.decision.json";
  const trDecision = existsSync(join(dir, trFile)) ? json(trFile) : null;
  expect("an agent's transcript outside a meeting is filed as open decisions and does not write a meeting",
    tr.kind === "proposed" && tr.filed.includes("memory-traces-run-1-txt") && tr.filed.includes("memory-traces-run-1-txt-1")
    && trDecision?.status === "open" && !trDecision.candidates[0].patch && !json("operations/meetings/kickoff.json").takeaways?.some((t: { text: string }) => /agent run/.test(t.text)), tr);
  const trAgain = await proposeFromTranscript(dir, "traces/run-1.txt");
  expect("a second read of the same transcript files nothing new", trAgain.kind === "proposed" && trAgain.filed.length === 0 && trAgain.kept.includes("memory-traces-run-1-txt"), trAgain);
  const trCli = spawnSync(process.execPath, [new URL("../interfaces/cli/naive.ts", import.meta.url).pathname, "memory", "propose", "--transcript", "traces/run-1.txt", "--venture", dir], { encoding: "utf8", env: process.env });
  expect("naive memory propose --transcript says a person decides", trCli.status === 0 && /from traces\/run-1\.txt: filed nothing new/.test(trCli.stdout), trCli.stdout + trCli.stderr);
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("meeting-memory: all passed");
