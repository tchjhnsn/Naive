// Tests for the site's words before the site (EE-216): the gap report names every element a page shows and the
// state of the records under it, drafting files one decision per element with options a person picks between,
// a person's choice writes the record, the copy gate refuses a build whose text no one approved and names the
// elements, and the one-shot path is a person's alone and marks what it builds unapproved.
//
//   node packages/naive/src/functions/marketing-and-sales/marketing/copy-test.ts
//
// The drafting runs against a stand-in harness written here, as the loop tests do: no model and no network.

import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { approve, merge, propose, reopen, withdraw } from "../../../engine/decisions.ts";
import { draft as draftE, elementId, filesOfRef, gate as gateE, oneShot as oneShotE, parseAnswer, report as reportE, schemaError } from "./copy.ts";
import type { Answer, DraftOptions } from "./copy.ts";
import { Layer } from "effect";
import { Laptop } from "../../../core/effect/host-runtime.ts";
import { fakeProcess, NaiveProcess } from "../../../core/effect/process.ts";
import { ventureRuntime } from "../../../core/effect/runtime.ts";
import { runPromise, runSync } from "../../../core/effect/run.ts";
import { build as buildEffect } from "./publish-build.ts";
const build = (...a: Parameters<typeof buildEffect>) => runSync(buildEffect(...a));
import type { MarketingMessage, MarketingSitemap } from "../../../records/types/records.d.ts";

// copy.ts is Effects over VentureFs; this test is an entry point, so it runs them here.
const report = (dir: string, opts: { page?: string } = {}) => runSync(reportE(dir, opts));
const gate = (dir: string) => runSync(gateE(dir));
const oneShot = (dir: string, opts: { by?: string; why?: string } = {}) => runSync(oneShotE(dir, opts));
const draft = (dir: string, opts: DraftOptions = {}) => runPromise(draftE(dir, opts));

const repo = new URL("../../../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: unknown, detail?: unknown) => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const v = mkdtempSync(join(tmpdir(), "site-copy-"));
const out = join(v, "out");
const w = (rel: string, x: unknown) => { mkdirSync(join(v, rel, ".."), { recursive: true }); writeFileSync(join(v, rel), typeof x === "string" ? x : JSON.stringify(x, null, 2) + "\n"); };
const json = <T,>(rel: string): T => JSON.parse(readFileSync(join(v, rel), "utf8")) as T;

w("venture.json", { id: "copyco", name: "Copyco", type: "software-startup", parent: null, owner: "self", status: "active", phase: "discovery",
  layers: { purpose: true, knowledge: false, operations: true, evidence: false, governance: true, interface: false } });
w("people/people.json", { venture: "copyco", mode: "solo", people: [{ id: "founder", name: "Torian", role: "founder" }] });
// One upstream record exists and one does not, so the report has both states to show.
w("foundation/problem.json", { venture: "copyco", statement: "A founder cannot tell which decision matters most this week.", evidence: [] });
// The site the venture plans: one page, two sections, as site/plan.ts writes it.
const section = (item: string, component: string, record: string, file: string | null) => ({ item, label: item === "what" ? "What it is, in one line" : "A clear next step",
  component, need: 1, required: "home", for: ["customers"], why: ["customers need it"], source: { record, file, exists: file !== null }, variant: `marketing/content/home/${item}.mdx` });
w("operations/marketing/sitemap.json", {
  version: "0.1.0", venture: "copyco", name: "Copyco", phase: "discovery", planned_by: "conventions", facts: {}, offerings: [],
  audience: { offered_to: [], partner_led: false, types: [] },
  pages: [{ path: "/", parent: null, label: "Home", type: "home", level: "home", sections: [section("what", "Hero", "venture", "venture.json"), section("next-step", "CallToAction", "validation-go-to-market", null)] }],
  omitted: [], handoff: { to: "engineering" },
});

// --- 1. The gap report: every element a page shows, and the state of what it comes from ---

const r1 = report(v);
const ids = r1.elements.map((e) => e.element);
expect("every element a page shows is listed: the site's chrome, then each section the sitemap plans", ids.join(",") === "tagline,footer,home-what,home-next-step", ids);
expect("every element starts missing, with the record that would hold it", r1.elements.every((e) => e.state === "missing" && e.file === `marketing/message/${e.element}.json`), r1.elements);
expect("the report says which element is a chrome element and where each section's element sits", r1.elements[0].chrome === true && r1.elements[2].page === "/" && r1.elements[2].item === "what", r1.elements);
expect("a section's element takes its kind from the marketing matrix: a next step is the primary call to action", r1.elements[3].kind === "cta-primary" && r1.elements[2].kind === "headline", r1.elements.map((e) => e.kind));
expect("the tagline's own record is missing because venture.json holds no tagline, though the file is there",
  r1.elements[0].from[0].record === "foundation/core#brand.tagline" && r1.elements[0].from[0].file === "venture.json" && r1.elements[0].from[0].state === "missing", r1.elements[0].from);
expect("an upstream record that exists reads live, and one that does not reads missing",
  report(v, { page: "/" }).elements.length === 4 && r1.elements[3].from[0].state === "missing", r1.elements[3].from);
expect("the report names the sitemap it read and says nothing is approved yet", r1.sitemap?.file === "operations/marketing/sitemap.json" && r1.unapproved.length === 4 && r1.approval.mode === "per-element", r1.sitemap);
expect("a reference resolves to the files of its route, and a view of the venture record reads venture.json",
  filesOfRef("foundation/problem").files.includes("foundation/problem.json") && filesOfRef("foundation/core#brand.tagline").files[0] === "venture.json", filesOfRef("foundation/core"));
expect("an element's id is the page and the item, the one name the records and the report agree on", elementId("/", "what") === "home-what" && elementId("/about", "team") === "about-team");

// --- 2. The copy gate: no design and no page before the text is approved ---

w("naive.config.json", { publish_build: { channels: { site: { outputs: ["generated/venture-facts.json"], builders: [relative(v, join(repo, "packages/naive/src/functions/marketing-and-sales/marketing/fixtures/facts.ts"))] } } } });
const refused = build("site", v, { out });
expect("the build is refused before anything is compiled, at the copy stage", !refused.ok && refused.stage === "copy", refused);
expect("the refusal names every element whose words no one approved, and what to do about each",
  !refused.ok && refused.errors.some((e) => e.includes("marketing/message/home-what.json")) && refused.errors.some((e) => e.includes("naive copy draft --element tagline")), refused);
const bare = mkdtempSync(join(tmpdir(), "copy-bare-"));
writeFileSync(join(bare, "venture.json"), JSON.stringify({ id: "bare", phase: "discovery" }));
expect("a venture that plans no page passes the gate: no sitemap is no site", gate(bare).ok && report(bare).sitemap === null, gate(bare));

// --- 3. Drafting: options, never one answer ---

/** A stand-in harness: it answers the way an agent is asked to, with two candidates per element and no prose. */
const harness = (prompt: string): string => {
  const asked = [...prompt.matchAll(/^### ([a-z0-9-]+) \(([a-z-]+)\)$/gm)].map((m) => ({ element: m[1], kind: m[2] }));
  const body = (e: { element: string; kind: string }, text: string): MarketingMessage => ({ version: "0.1.0", id: e.element, kind: e.kind as MarketingMessage["kind"], text,
    ...(e.kind === "cta-primary" ? { destination: { kind: "none" as const } } : {}), cites: [{ record: "foundation/problem", why: "the problem it names" }] });
  return `Here are the drafts.\n\`\`\`json\n${JSON.stringify({ elements: asked.map((e) => ({ element: e.element,
    candidates: [{ id: "a", label: "From the problem", why: "It names a pain the reader feels", body: body(e, `${e.element}: the decision that matters is the hard part.`) },
      { id: "b", label: "From what you get", why: "It says what the reader gets", body: body(e, `${e.element}: your whole business in one place.`) }] })) })}\n\`\`\``;
};

const printed = await draft(v, { element: "home-what", print: true });
expect("the prompt names the element, what it is, and the records it may draw on, with their state",
  printed.prompt.includes("### home-what (headline)") && printed.prompt.includes("venture.json (live") && !printed.answer, printed.prompt.slice(-400));
expect("the prompt asks for two or three candidates and for JSON alone", /two or three candidates/.test(printed.prompt) && /Answer with JSON and nothing else/.test(printed.prompt));

const bad = await draft(v, { element: "home-what", propose: true, ask: () => "I would rather write prose." });
expect("a harness that answers no JSON files nothing and says so", bad.error === "the harness answered no JSON object" && bad.proposed[0].candidates?.length === 0, bad);

const vj = mkdtempSync(join(tmpdir(), "site-copy-judged-"));
cpSync(v, vj, { recursive: true });
// The venture as it stands before any draft, for the cascade's section 7.
const vbase = mkdtempSync(join(tmpdir(), "site-copy-base-"));
cpSync(v, vbase, { recursive: true });
const d = await draft(v, { propose: true, ask: harness });
expect("one decision is filed per element to draft, beside the record it decides", d.proposed.length === 4 && existsSync(join(v, "marketing/message/decisions/home-what.decision.json")), d.proposed);
const dec = json<{ status: string; answer: string | null; question: string; note: string; class: string; decides: { path: string }; candidates: { id: string; why?: string; proposed_by: { kind: string }; body: { text: string } }[] }>("marketing/message/decisions/home-what.decision.json");
expect("with no judge each candidate's why says the code check ran and the support check was not asked (EE-260)",
  dec.candidates.every((c) => /Citation check: every cited record and field exists\. Only the code check ran: the support check was not asked/.test(c.why ?? "")) && d.support?.asked === false, dec.candidates.map((c) => c.why));
const standIn = join(vj, "judge.mjs");
writeFileSync(standIn, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
console.log(JSON.stringify({ answers: Object.fromEntries(Object.keys(req.questions).map((k) => [k, { type: "choice", choice: /whole business/.test(req.state.claims[k.split(":")[1]].sentence) ? "contradicts" : "supports", confidence: 0.9 }])) }));
`);
const dj = await draft(vj, { propose: true, ask: harness, judge: { cmd: ["node", standIn], send: true } });
const decj = JSON.parse(readFileSync(join(vj, "marketing/message/decisions/home-what.decision.json"), "utf8")) as typeof dec;
expect("with a judge, a candidate its cited record contradicts is still filed, with the finding in its why, and the person still chooses",
  dj.support?.asked === true && decj.candidates.length === 2 && /contradicted: .*cites foundation\/problem/.test(decj.candidates.find((c) => c.id === "b")?.why ?? "")
  && /every cite supports these words\.$/.test(decj.candidates.find((c) => c.id === "a")?.why ?? "") && (dj.proposed.find((p) => p.element === "home-what")?.cites?.b ?? []).length === 1, decj.candidates.map((c) => c.why));
expect("each decision is open, decides that element's record, and holds the options an agent drafted",
  dec.status === "open" && dec.answer === undefined && dec.decides.path === "marketing/message/home-what.json" && dec.candidates.length === 2 && dec.candidates.every((c) => c.proposed_by.kind === "agent"), dec);
expect("the question asks which words, and the note names what the words rest on and how the founder answers",
  /^Which words for/.test(dec.question) && dec.note.includes("It comes from: venture.json (live)") && /Only you choose/.test(dec.note), dec.note);
const stepNote = json<{ note: string }>("marketing/message/decisions/home-next-step.decision.json").note;
expect("an element whose upstream record is missing says so, so no one mistakes the words for settled",
  /is not settled yet/.test(stepNote) && stepNote.includes("validation-go-to-market"), stepNote);
expect("the founder's decision goes to them: the class is the public commitment one", dec.class === "public-commitment", dec.class);
const r2 = report(v);
expect("the report now reads each element as undecided, with how many options are on the table",
  r2.elements.every((e) => e.state === "undecided" && e.candidates === 2) && r2.missing.length === 0 && r2.unapproved.length === 4, r2.elements.map((e) => [e.element, e.state, e.candidates]));
const again = await draft(v, { propose: true, ask: harness });
expect("a rerun keeps the decisions already filed and adds no option an agent already proposed",
  again.proposed.every((p) => p.filed === "kept" && p.candidates?.length === 0) && json<{ candidates: unknown[] }>("marketing/message/decisions/home-what.decision.json").candidates.length === 2, again.proposed);
expect("a draft that is not a message element is never filed", schemaError({ id: "x", kind: "headline" } as MarketingMessage) !== null && schemaError(dec.candidates[0].body as MarketingMessage) === null);
const answer: Answer | undefined = parseAnswer(harness(printed.prompt)).answer;
expect("the harness's answer is read out of its prose", answer?.elements[0]?.candidates.length === 2, answer?.elements[0]);

// --- 4. A person picks, and the merge writes the record ---

for (const e of ["tagline", "footer", "home-what", "home-next-step"]) {
  const chosen = approve(v, `copy-${e}`, { by: "Torian", answer: e === "home-what" ? "b" : "a" });
  const written = merge(v, `copy-${e}`, { by: "Torian" });
  if (!chosen.ok || !written.ok) expect(`a person chooses the words for ${e}`, false, { chosen, written });
}
const home = json<MarketingMessage>("marketing/message/home-what.json");
expect("the option the person chose is the record, whole", home.kind === "headline" && home.text.includes("your whole business in one place") && home.cites[0].record === "foundation/problem", home);
expect("the options not chosen stay on the decision", json<{ candidates: unknown[]; answer: string }>("marketing/message/decisions/home-what.decision.json").candidates.length === 2);
const r3 = report(v);
expect("every element now reads approved, with its words", r3.elements.every((e) => e.state === "live" && !!e.text) && r3.unapproved.length === 0, r3.elements.map((e) => [e.element, e.state]));
expect("the copy gate passes once a person stands behind every element", gate(v).ok && gate(v).unapproved.length === 0, gate(v));
const built = build("site", v, { out });
expect("the build runs, and records that the text was approved element by element",
  built.ok && built.copy.approved === true && built.copy.mode === "per-element" && built.copy.unapproved.length === 0, built);

// --- 5. The one-shot path: a person's choice, recorded, and what it builds is unapproved ---

rmSync(join(v, "marketing/message/home-next-step.json"));
expect("one element taken away refuses the build again", !build("site", v, { out }).ok && gate(v).unapproved.join() === "home-next-step", gate(v));
expect("the one-shot path needs a person's name", /a person's choice/.test(oneShot(v).error ?? ""), oneShot(v));
expect("a name that is nobody in this venture is refused: only a person skips approval", /only a person approves/.test(oneShot(v, { by: "Mallory" }).error ?? ""), oneShot(v, { by: "Mallory" }));
const skip = oneShot(v, { by: "Torian", why: "The page has to go up today" });
expect("a person skips approving the text, and the elements skipped are recorded", skip.ok && skip.skipped?.join() === "home-next-step" && skip.approval?.mode === "one-shot", skip);
const oneShotDecision = json<{ status: string; answer: string; note: string; provenance: { approved_by: string; approved_at: string; reasons?: { claim: string }[] } }>("decisions/site-copy-one-shot.decision.json");
expect("it is a decided decision with who chose it, when, why, and what it costs",
  oneShotDecision.status === "decided" && oneShotDecision.answer === "one-shot" && oneShotDecision.provenance.approved_by === "Torian"
  && !!oneShotDecision.provenance.approved_at && oneShotDecision.provenance.reasons?.[0]?.claim === "The page has to go up today"
  && /words no one approved/.test(oneShotDecision.note) && /Reversible/.test(oneShotDecision.note), oneShotDecision);
expect("a refused name left no record of itself", !oneShotDecision.note.includes("Mallory"), oneShotDecision.note);
expect("the report carries the person's own reason", report(v).approval.why === "The page has to go up today", report(v).approval);
expect("the gap report says plainly that the text is not being approved", report(v).approval.chosen_by === "Torian" && report(v).approval.mode === "one-shot", report(v).approval);
const loose = build("site", v, { out });
expect("the build now runs, and marks what it built unapproved, naming the elements",
  loose.ok && loose.copy.approved === false && loose.copy.mode === "one-shot" && loose.copy.unapproved.join() === "home-next-step" && loose.copy.chosen_by === "Torian", loose);
expect("the one-shot choice is in the build record a publish reads", JSON.parse(readFileSync(join(out, "generated/publish-build.site.json"), "utf8")).copy.approved === false);
const back = reopen(v, "site-copy-one-shot", { by: "Torian", why: "We have time after all" });
expect("a person takes the choice back, and the gate asks for the text again", back.ok && !gate(v).ok && gate(v).mode === "per-element", back);

// --- 6. The failure paths TLC found in docs/design/models/copy/Copy.tla, replayed ---

// A person writes the element back, so every element is live again and the gate passes per element.
w("marketing/message/home-next-step.json", { version: "0.1.0", id: "home-next-step", kind: "cta-primary", text: "Write to us.", destination: { kind: "none" },
  cites: [{ record: "foundation/problem", why: "the problem it names" }] });
expect("with every element written back the gate passes per element", gate(v).ok && gate(v).mode === "per-element", gate(v));
/** A builder that, while the pages are built, runs one change a person or the site planner makes at the same time. */
const racing = (name: string, change: string): Record<string, { outputs: string[]; builders: string[] }> => {
  const f = join(v, `${name}.ts`);
  writeFileSync(f, `import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { reopen } from ${JSON.stringify(join(repo, "packages/naive/src/engine/decisions.ts"))};
const dir = process.env.NAIVE_VENTURE as string, out = process.env.NAIVE_PUBLISH_OUT as string;
const sitemap = join(dir, "operations/marketing/sitemap.json");
void readFileSync; void reopen; void sitemap;
${change}
mkdirSync(join(out, "generated"), { recursive: true });
writeFileSync(join(out, "generated/page.html"), "<p>page</p>");
`);
  return { site: { outputs: ["generated/page.html"], builders: [f] } };
};
// Bug path 1 (RecordTrue): the site planner plans a new section while the pages are built. Stage 0 saw every
// element live, so the record said approved per element though a planned element had no record at all.
const addSection = racing("add-section", `const m = JSON.parse(readFileSync(sitemap, "utf8"));
m.pages[0].sections.push({ ...m.pages[0].sections[0], item: "proof", label: "Proof it works", component: "Body" });
writeFileSync(sitemap, JSON.stringify(m, null, 2));`);
const stale = build("site", v, { out, channels: addSection });
expect("a section planned while the pages are built refuses the build at the copy stage, not a record that says approved",
  !stale.ok && stale.stage === "copy" && stale.errors.some((e) => e.includes("home-proof")), stale.ok ? stale.copy : stale);
// Bug path 2 (RecordTrue, TLC's shortest): a person takes the one-shot choice back while a one-shot build runs.
const again1 = oneShot(v, { by: "Torian", why: "Up today after all" });
const reopenMid = racing("reopen-one-shot", `const r = reopen(dir, "site-copy-one-shot", { by: "Torian", why: "Not today" }); if (!r.ok) throw new Error(r.error);`);
const midway = build("site", v, { out, channels: reopenMid });
expect("a one-shot choice taken back while the pages are built refuses the build: the person's word holds when the record is written",
  again1.ok && !midway.ok && midway.stage === "copy" && gate(v).mode === "per-element", midway.ok ? midway.copy : midway);
// Bug path 3 (AdviceWorks): a person chooses an element's words and has not merged them. The gate named naive
// copy draft, and draft said to reopen the decision, which throws the person's choice away.
const drafted = await draft(v, { element: "home-proof", propose: true, ask: harness });
const chosen = approve(v, "copy-home-proof", { by: "Torian", answer: "a" });
const waiting = gate(v).errors.find((e) => e.includes("home-proof.json")) ?? "";
expect("an element whose words a person chose and did not merge is named with mentura merge, the step that writes it",
  drafted.proposed[0]?.ok && chosen.ok && waiting.includes("mentura merge copy-home-proof"), waiting);
const redraft = await draft(v, { element: "home-proof", propose: true, ask: harness });
expect("drafting it again changes nothing and points at the merge, never at reopening the person's choice",
  !redraft.proposed[0]?.ok && /mentura merge copy-home-proof/.test(redraft.proposed[0]?.error ?? "") && !/reopen/.test(redraft.proposed[0]?.error ?? ""), redraft.proposed);
expect("the merge then writes the record", merge(v, "copy-home-proof", { by: "Torian" }).ok && report(v).elements.find((e) => e.element === "home-proof")?.state === "live");
// Bug path 4 (AdviceWorks): a person withdraws an element's decision. Its id was fixed, so naive copy draft
// --element, the step the gate names, could never file a question for that element again.
const m = json<MarketingSitemap>("operations/marketing/sitemap.json");
m.pages[0].sections.push({ ...m.pages[0].sections[0], item: "faq", label: "Questions" });
w("operations/marketing/sitemap.json", m);
await draft(v, { element: "home-faq", propose: true, ask: harness });
const gone = withdraw(v, "copy-home-faq", { by: "Torian", why: "None of these" });
const bulk = await draft(v, { propose: true, ask: harness });
expect("a draft over every element leaves a withdrawn decision alone and says how to ask again",
  gone.ok && !bulk.proposed.find((p) => p.element === "home-faq")?.ok && /--element home-faq/.test(bulk.proposed.find((p) => p.element === "home-faq")?.error ?? ""), bulk.proposed);
const asked = await draft(v, { element: "home-faq", propose: true, ask: harness });
const faq = report(v).elements.find((e) => e.element === "home-faq");
expect("naming the element asks again under a fresh decision, and the withdrawn one stays as it was",
  asked.proposed[0]?.ok && asked.proposed[0]?.decision === "copy-home-faq-2" && faq?.state === "undecided" && faq?.decision === "copy-home-faq-2"
  && json<{ status: string }>("marketing/message/decisions/home-faq.decision.json").status === "withdrawn", { asked: asked.proposed, faq });

// The verifier's path: a decision of another id open over an element's record. There is one way to find an
// element's decision (decisionIndex, matching by the record a decision decides, as undecidedFor does), so the
// element reads undecided, the gate says to decide that question, and a draft adds its options there instead of
// filing a second question.
rmSync(join(v, "marketing/message/home-what.json"));
const other = propose(v, { id: "headline-words", question: "Which headline?", note: "Asked by hand.", class: "public-commitment",
  decides: { record: "marketing-message", path: "marketing/message/home-what.json" } }, { agentId: "marketing-and-sales-agent", via: "cli" });
const what = report(v).elements.find((e) => e.element === "home-what");
const told = gate(v).errors.find((e) => e.includes("home-what.json")) ?? "";
expect("a decision of another id open over the record reads undecided, and the gate names it, never a second draft",
  other.ok && what?.status === "undecided" && what?.decision === "headline-words" && told.includes("mentura decide headline-words") && !told.includes("naive copy draft"), { what, told });
const joined = await draft(v, { element: "home-what", propose: true, ask: harness });
expect("drafting the element adds its options to that open decision and files no other",
  joined.proposed[0]?.ok && joined.proposed[0]?.decision === "headline-words" && joined.proposed[0]?.filed === "kept"
  && !existsSync(join(v, "marketing/message/decisions/home-what-2.decision.json")), joined.proposed);

// With no `ask` the drafting goes to the person's own harness, through the process service, so a stand-in for that
// service shows what the harness is handed and no process is started here.
{
  const before = process.env.NAIVE_AGENT_CMD;
  process.env.NAIVE_AGENT_CMD = "my-harness --quiet";
  const fake = fakeProcess(() => ({ status: 0, stdout: JSON.stringify({ elements: [] }), stderr: "" }));
  const runtime = ventureRuntime(v, { host: Laptop, process: Layer.succeed(NaiveProcess, fake) });
  try {
    await runtime.runPromise(draftE(v, { element: "home-what" }));
    const call = fake.calls[0];
    expect("with no stand-in answer the drafting asks NAIVE_AGENT_CMD through the process service, in the venture, as the agent",
      fake.calls.length === 1 && call?.command === "my-harness" && call?.args?.[0] === "--quiet" && call?.cwd === v
      && call?.env?.MENTURA_ACTOR_ID === "marketing-and-sales-agent" && (call?.input ?? "").length > 0, call);
  } finally {
    await runtime.dispose();
    if (before === undefined) delete process.env.NAIVE_AGENT_CMD; else process.env.NAIVE_AGENT_CMD = before;
  }
}
// --- 7. The model cascade (EE-263): a cheap command drafts, the judge checks each field, the stronger one only on doubt ---

const bin = mkdtempSync(join(tmpdir(), "copy-cascade-bin-"));
/** A stand-in model: it answers as the harness above does, with words that name which model wrote them, and a mark that it ran. */
const model = (name: string, words: string, broken = false): string => {
  const f = join(bin, `${name}.mjs`);
  writeFileSync(f, `import { appendFileSync } from "node:fs";
let s = ""; for await (const c of process.stdin) s += c;
appendFileSync(${JSON.stringify(join(bin, `${name}.ran`))}, "x");
const asked = [...s.matchAll(/^### ([a-z0-9-]+) \\(([a-z-]+)\\)$/gm)].map((m) => ({ element: m[1], kind: m[2] }));
const body = (e, id) => (${broken} ? { id: e.element, text: "no kind and no cites" } : { version: "0.1.0", id: e.element, kind: e.kind, text: e.element + ": " + ${JSON.stringify(words)} + " " + id,
  ...(e.kind === "cta-primary" ? { destination: { kind: "none" } } : {}), cites: [{ record: "foundation/problem", why: "the problem it names" }] });
console.log(JSON.stringify({ elements: asked.map((e) => ({ element: e.element, candidates: ["a", "b"].map((id) => ({ id, label: ${JSON.stringify(name)} + " " + id, why: "An angle.", body: body(e, id) })) })) }));
`);
  return `node ${f}`;
};
/** A stand-in judge: every field-wrong Noul at the given probability (text at its own when given), and every cite supported. */
const judgeAt = (name: string, p: number, text = p): string[] => {
  const f = join(bin, `${name}.mjs`);
  writeFileSync(f, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
console.log(JSON.stringify({ answers: Object.fromEntries(Object.entries(req.questions).map(([k, q]) => [k, q.type === "noul"
  ? { type: "noul", noul: k === "field-wrong:text" ? ${text} : ${p} } : { type: "choice", choice: "supports", confidence: 0.9 }])) }));
`);
  return ["node", f];
};
const ran = (name: string): boolean => existsSync(join(bin, `${name}.ran`));
const CASCADE = { cascade: { set_by: { person: "Torian", at: "2026-12-08T00:00:00Z" }, sites: { "copy-draft": { draft: "NAIVE_DRAFT_CMD", escalate: "NAIVE_STRONG_CMD" } } } };
/** A fresh copy of the venture before any draft, with the cascade on, and the two models' commands set. */
const cascadeVenture = (label: string, cheap: string, config: unknown = CASCADE): string => {
  const at = mkdtempSync(join(tmpdir(), `copy-cascade-${label}-`));
  cpSync(vbase, at, { recursive: true });
  writeFileSync(join(at, "naive.config.json"), JSON.stringify(config, null, 2));
  process.env.NAIVE_DRAFT_CMD = cheap;
  process.env.NAIVE_STRONG_CMD = model(`strong-${label}`, "the stronger model's words");
  return at;
};
type Cand = { id: string; why?: string; body: { text: string } };
const candidatesOf = (dir: string): Cand[] => (JSON.parse(readFileSync(join(dir, "marketing/message/decisions/home-what.decision.json"), "utf8")) as { candidates: Cand[] }).candidates;
const savedJudge = process.env.NAIVE_JUDGE_CMD;
delete process.env.NAIVE_JUDGE_CMD;

const ck = cascadeVenture("kept", model("cheap-kept", "the cheap model's words"));
const kept = await draft(ck, { element: "home-what", propose: true, judge: { cmd: judgeAt("judge-pass", 0.1), send: true } });
const keptC = candidatesOf(ck);
expect("cascade: when the judge passes every field, the cheap draft is filed and the stronger model never runs",
  kept.cascade?.elements[0]?.kept === true && kept.cascade.elements[0].by === "NAIVE_DRAFT_CMD" && !ran("strong-kept")
  && keptC.length === 2 && keptC.every((c) => c.body.text.includes("cheap model's words")), { cascade: kept.cascade, keptC });
expect("cascade: each kept candidate's why names the cheap model, before the citation check's line",
  keptC.every((c) => /Drafted by NAIVE_DRAFT_CMD, the cheap model: the judge passed every field\. Citation check: every cite supports these words\.$/.test(c.why ?? "")), keptC.map((c) => c.why));

const cd = cascadeVenture("doubt", model("cheap-doubt", "the cheap model's words"));
const doubted = await draft(cd, { element: "home-what", propose: true, judge: { cmd: judgeAt("judge-doubt", 0.1, 0.9), send: true } });
const doubtC = candidatesOf(cd);
expect("cascade: a field the judge doubts sends the element to the stronger model, whose words are filed instead",
  doubted.cascade?.elements[0]?.kept === false && doubted.cascade.elements[0].by === "NAIVE_STRONG_CMD" && ran("strong-doubt")
  && doubtC.length === 2 && doubtC.every((c) => c.body.text.includes("stronger model's words")), { cascade: doubted.cascade, doubtC });
expect("cascade: an escalated candidate's why names the stronger model and the field the judge doubted",
  doubtC.every((c) => /Drafted by NAIVE_STRONG_CMD, the stronger model, because candidate a: text is wrong at 0\.90, so the stronger model drafts\./.test(c.why ?? "")), doubtC.map((c) => c.why));

const cs = cascadeVenture("schema", model("cheap-schema", "", true));
const broken = await draft(cs, { element: "home-what", propose: true, judge: { cmd: judgeAt("judge-schema", 0.1), send: true } });
const schemaC = candidatesOf(cs);
expect("cascade: a cheap draft that fails the record's schema escalates without the judge passing it",
  broken.cascade?.elements[0]?.kept === false && /fails its schema/.test(broken.cascade.elements[0].why) && ran("strong-schema")
  && schemaC.length === 2 && schemaC.every((c) => c.body.text.includes("stronger model's words") && /fails its schema/.test(c.why ?? "")), { cascade: broken.cascade, schemaC });

const cn = cascadeVenture("nojudge", model("cheap-nojudge", "the cheap model's words"));
const unjudged = await draft(cn, { element: "home-what", propose: true });
const noJudgeC = candidatesOf(cn);
expect("cascade: with no judge or no consent nothing is kept on trust, and the stronger model drafts, saying why",
  unjudged.cascade?.elements[0]?.kept === false && /the judge was not asked \((not-consented|no-judge)\)/.test(unjudged.cascade.elements[0].why) && ran("strong-nojudge")
  && noJudgeC.every((c) => c.body.text.includes("stronger model's words") && /because candidate a: the judge was not asked/.test(c.why ?? "")), { cascade: unjudged.cascade, noJudgeC });

const cu = cascadeVenture("unset", model("cheap-unset", "the cheap model's words"));
delete process.env.NAIVE_DRAFT_CMD;
const single = await draft(cu, { element: "home-what", propose: true, ask: harness });
const singleC = candidatesOf(cu);
expect("cascade: with the cheap model's variable unset, NAIVE_AGENT_CMD drafts alone, exactly as with no cascade",
  single.cascade === undefined && !ran("cheap-unset") && !ran("strong-unset") && singleC.length === 2
  && singleC.every((c) => !/Drafted by/.test(c.why ?? "") && /Only the code check ran/.test(c.why ?? "")), { cascade: single.cascade, singleC });
const plain = cascadeVenture("none", model("cheap-none", "the cheap model's words"), {});
const none = await draft(plain, { element: "home-what", propose: true, ask: harness });
expect("cascade: with no cascade in the config the cheap command is never run, even when its variable is set",
  none.cascade === undefined && !ran("cheap-none") && candidatesOf(plain).every((c) => !/Drafted by/.test(c.why ?? "")), none);
delete process.env.NAIVE_DRAFT_CMD;
delete process.env.NAIVE_STRONG_CMD;
if (savedJudge !== undefined) process.env.NAIVE_JUDGE_CMD = savedJudge;

console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
