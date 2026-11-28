// Tests for fetch-first answers and citation checks (packages/naive/src/engine/citations.ts, EE-260): the answer format
// parses, code finds a fabricated quote and a missing record with no model, code passes words that are the record's own,
// and only the rest go to the judge, which a stand-in plays here. With no judge only the code check runs and the result
// says the support check was not asked.
//   node packages/naive/src/engine/citations-test.ts

import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkCitations, fileOf, parseCited, problems, stringCheck, supportRequest, type Read } from "./citations.ts";
import { requestErrors } from "../core/judge-protocol.ts";

let fails = 0;
const ok = (name: string, cond: boolean, detail?: unknown) => { console.log(`${cond ? "pass" : "FAIL"}  ${name}`); if (!cond) { fails++; if (detail !== undefined) console.log(JSON.stringify(detail, null, 2)); } };

// --- the answer format ---
const answer = `Here is what the records say.

The weekend rush is why cafes run out.
> Owners keep a second paper list
> for the weekend rush
Source: \`foundation/problem\`#statement

Cafes pay per location.
> Charge per seat
Source: foundation/problem#statement

## Rendered

Owners keep a second paper list for the weekend rush.

Source: \`foundation/problem.json\` (\`statement\`)

Source: \`foundation/problem\`#statement`;
const cited = parseCited(answer);
ok("a claim, a quote over two lines and a Source line with a field parse", cited[0]?.claim === "The weekend rush is why cafes run out." && cited[0]?.quote === "Owners keep a second paper list for the weekend rush" && cited[0]?.ref === "foundation/problem" && cited[0]?.field === "statement", cited);
ok("the Source line may drop its backticks", cited[1]?.ref === "foundation/problem" && cited[1]?.quote === "Charge per seat");
ok("the artifact form, a block then Source: `path` (`field`), parses as a claim with no quote", cited[2]?.claim.startsWith("Owners keep") && cited[2]?.quote === undefined && cited[2]?.field === "statement" && cited[2]?.at === "Rendered", cited[2]);
ok("a Source line with nothing above it is skipped", cited.length === 3, cited.length);

// --- the code check ---
const records: Record<string, unknown> = { "foundation/problem": { statement: "Owners keep a second paper list for the weekend rush, so drafts miss it.", empty: "" } };
const read: Read = (ref) => (ref.replace(/\.json$/, "") in records ? { file: `${ref.replace(/\.json$/, "")}.json`, body: records[ref.replace(/\.json$/, "")] } : null);
const coded = stringCheck([
  ...cited,
  { claim: "Pricing is per seat.", ref: "finance/pricing", field: "model" },
  { claim: "x", ref: "foundation/problem", field: "empty" },
  { claim: "", quote: "a second paper list", ref: "foundation/problem", field: "statement" },
], read);
ok("a quote that is in the field verbatim, across lines and whitespace, goes on to the judge", coded[0]?.verdict === undefined && coded[0]?.cited?.startsWith("Owners") === true, coded[0]);
ok("a quote that is not in the field is fabricated, with no model", coded[1]?.verdict === "fabricated", coded[1]);
ok("a claim with no quote whose words are the field's own is supported by code", coded[2]?.verdict === "supported", coded[2]);
ok("a record the venture does not hold is unresolved", coded[3]?.verdict === "unresolved");
ok("a field with no text is unresolved", coded[4]?.verdict === "unresolved");
ok("a quote with no claim around it is supported once it is verbatim", coded[5]?.verdict === "supported");
ok("the support request carries only the sentence, the quote and the cited field, and is one the protocol carries", requestErrors(supportRequest([coded[0]!])).length === 0
  && JSON.stringify(supportRequest([coded[0]!]).state) === JSON.stringify({ claims: { "1": { sentence: coded[0]?.claim, quote: coded[0]?.quote, cited: coded[0]?.cited } } }));

// --- through the seam, in a venture ---
const v = mkdtempSync(join(tmpdir(), "citations-"));
writeFileSync(join(v, "venture.json"), JSON.stringify({ id: "acme" }));
mkdirSync(join(v, "foundation"), { recursive: true });
writeFileSync(join(v, "foundation/problem.json"), JSON.stringify(records["foundation/problem"]));
ok("a route resolves to its record's file", fileOf(v, "foundation/problem") === "foundation/problem.json" && fileOf(v, "foundation/telos") === null);
const script = join(v, "judge.mjs");
writeFileSync(script, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
const pick = (k) => { const st = req.state.claims[k.split(":")[1]]; return /paper list/.test(st.sentence) ? "supports" : /never/.test(st.sentence) ? "contradicts" : "silent"; };
console.log(JSON.stringify({ model: "stand-in", answers: Object.fromEntries(Object.keys(req.questions).map((k) => [k, { type: "choice", choice: pick(k), confidence: 0.9 }])) }));
`);
const items = [
  { claim: "Cafes keep a paper list for weekends.", quote: "second paper list", ref: "foundation/problem", field: "statement" },
  { claim: "Owners never keep lists.", quote: "second paper list", ref: "foundation/problem", field: "statement" },
  { claim: "Cafes love the product.", quote: "weekend rush", ref: "foundation/problem", field: "statement" },
  { claim: "Made up.", quote: "a quote nobody wrote", ref: "foundation/problem", field: "statement" },
];
const r = await checkCitations(v, items, { cmd: ["node", script], send: true });
ok("the judge's supports, contradicts and silent become supported, contradicted and unsupported", r.support.asked && r.results.map((x) => x.verdict).join() === "supported,contradicted,unsupported,fabricated", r.results);
const log = join(v, ".naive/judge-answers.jsonl");
ok("the judge was asked only what passed the code check", existsSync(log) && JSON.parse(readFileSync(log, "utf8").trim().split("\n").at(-1) ?? "{}").questions.length === 3);
ok("problems lists every claim that is not supported", problems(r.results).length === 3 && problems(r.results)[0]?.startsWith("contradicted"));
ok("a repeat is answered from the judgment cache with no judge at all", (await checkCitations(v, items, { cmd: "", send: true })).support.asked);
const v2 = mkdtempSync(join(tmpdir(), "citations-"));
writeFileSync(join(v2, "venture.json"), JSON.stringify({ id: "acme" }));
mkdirSync(join(v2, "foundation"), { recursive: true });
writeFileSync(join(v2, "foundation/problem.json"), JSON.stringify(records["foundation/problem"]));
const off = await checkCitations(v2, items, { cmd: "", send: true });
ok("with no judge only the code check runs, and it says the support check was not asked", !off.support.asked && /not asked/.test(off.support.why ?? "")
  && off.results.map((x) => x.verdict).join() === "not-asked,not-asked,not-asked,fabricated", off);

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("citations: all pass");
