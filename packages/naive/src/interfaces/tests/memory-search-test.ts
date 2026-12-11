// Tests memory search across runs (build item 10 of docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md):
// the pure matching and ranking, the reach rule a person and an agent each meet, the records read from one venture
// folder made here, and the command.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runSync } from "../../core/effect/run.ts";
import { format, matchOf, memoriesOf, rank, searchMemory, termsOf, visible, wanted, type Asker, type MemoryItem, type SearchReport } from "../../engine/memory-search.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };

const script = fileURLToPath(new URL("../../engine/memory-search.ts", import.meta.url));
const naive = fileURLToPath(new URL("../cli/naive.ts", import.meta.url));
const person: Asker = { kind: "person", id: null };
const agent = (id: string | null): Asker => ({ kind: "agent", id });

const item = (over: Partial<MemoryItem> = {}): MemoryItem => ({
  kind: "worker", record: "finance-worker-dunning", owner: "finance-worker-dunning",
  path: "operations/workers/finance-worker-dunning/memory.json", route: "operations/worker-memory/finance-worker-dunning",
  cite: "operations/workers/finance-worker-dunning/memory.json#entries[0]", text: "Pricing objections come up on every renewal call.",
  at: "2026-12-01T00:00:00.000Z", by: "finance-worker-dunning", source: "operations/meeting/renewals", hidden: false, ...over,
});

// The terms and the matching.
expect("a query is cut into distinct words, and a one-letter word is dropped", termsOf("Pricing a PRICING objection") .join() === "pricing,objection");
expect("a term matches a word that is it or starts with it", matchOf(item(), ["renew", "object"]).terms.join() === "renew,object");
expect("a term no word starts with does not match", matchOf(item(), ["invoice"]).score === 0);
expect("the score counts the words matched, not the terms", matchOf(item({ text: "price the price again" }), ["price"]).score === 2);
expect("matching is not case sensitive", matchOf(item({ text: "Dunning Letters" }), ["dunning"]).score === 1);

// The ranking.
const many = item({ cite: "a#entries[0]", text: "pricing objections on renewal", at: "2026-11-01T00:00:00.000Z" });
const one = item({ cite: "b#entries[0]", text: "pricing again and pricing again", at: "2026-12-01T00:00:00.000Z" });
const ranked = rank([one, many], ["pricing", "objections"], person);
expect("more distinct terms ranks above more words matched", ranked.hits.map((h) => h.item.cite).join() === "a#entries[0],b#entries[0]", ranked.hits);
const newer = item({ cite: "c#entries[0]", text: "pricing", at: "2026-12-05T00:00:00.000Z" });
const older = item({ cite: "d#entries[0]", text: "pricing", at: "2026-10-05T00:00:00.000Z" });
expect("an equal score ranks the newer entry first", rank([older, newer], ["pricing"], person).hits.map((h) => h.item.cite).join() === "c#entries[0],d#entries[0]");
expect("an entry that matches no term is no hit", rank([item({ text: "nothing of the sort" })], ["pricing"], person).hits.length === 0);
expect("a query with no term searches the memories and returns no hit", rank([item()], termsOf("a"), person).searched.length === 1 && rank([item()], termsOf("a"), person).hits.length === 0);
expect("each hit cites its record path and the entry inside it", rank([item()], ["pricing"], person).hits[0]?.item.cite === "operations/workers/finance-worker-dunning/memory.json#entries[0]");

// The reach rule, the brief's (packages/naive/src/engine/agents/reach.ts).
const mine = item(), theirs = item({ record: "growth-worker-ads", owner: "growth-worker-ads", cite: "e#entries[0]" });
expect("a person sees every memory", visible(person, mine) && visible(person, theirs));
expect("a worker sees its own memory and no other worker's", visible(agent("finance-worker-dunning"), mine) && !visible(agent("finance-worker-dunning"), theirs));
expect("an agent that declares no role sees nothing", !visible(agent(null), mine));
expect("a private or sensitive record never reaches an agent, and a person still reads it", !visible(agent("finance-worker-dunning"), item({ hidden: true })) && visible(person, item({ hidden: true })));
const takeaway = item({ kind: "meeting", record: "renewals", owner: "finance-agent", path: "operations/meetings/renewals.json", route: "operations/meeting/renewals", cite: "operations/meetings/renewals.json#takeaways[0]", at: null, by: null, source: null });
expect("an agent sees a takeaway addressed to it and no one else's", visible(agent("finance-agent"), takeaway) && !visible(agent("growth-agent"), takeaway));
expect("the search over a worker's own reach holds in rank too", rank([mine, theirs], ["pricing"], agent("finance-worker-dunning")).hits.length === 1);

// Narrowing.
expect("with neither named, every memory is searched", wanted(mine) && wanted(takeaway));
expect("--worker looks at that worker's memory alone", wanted(mine, { worker: "finance-worker-dunning" }) && !wanted(theirs, { worker: "finance-worker-dunning" }) && !wanted(takeaway, { worker: "finance-worker-dunning" }));
expect("--meeting looks at that meeting's takeaways alone", wanted(takeaway, { meeting: "renewals" }) && !wanted(mine, { meeting: "renewals" }));

// One venture folder, read through VentureFs.
const tmp = mkdtempSync(join(tmpdir(), "memory-search-"));
const dir = join(tmp, "steadfast");
const write = (rel: string, value: unknown): void => { mkdirSync(join(dir, rel, ".."), { recursive: true }); writeFileSync(join(dir, rel), `${JSON.stringify(value, null, 2)}\n`); };
try {
  mkdirSync(dir, { recursive: true });
  write("venture.json", { id: "steadfast", name: "Steadfast", phase: "discovery" });
  write("operations/workers/finance-worker-dunning/memory.json", { worker: "finance-worker-dunning", entries: [
    { at: "2026-12-01T00:00:00.000Z", by: "finance-worker-dunning", text: "Pricing objections come up on every renewal call.", source: "operations/meeting/renewals" },
    { at: "2026-12-02T00:00:00.000Z", by: "Torian", text: "The dunning letter goes out on day seven.", source: "finance/policy" },
  ] });
  write("operations/workers/growth-worker-ads/memory.json", { worker: "growth-worker-ads", entries: [
    { at: "2026-12-03T00:00:00.000Z", by: "growth-worker-ads", text: "Pricing in the ad copy lowered the click rate.", source: "marketing/message/hero" },
  ] });
  write("operations/meetings/renewals.json", { id: "renewals", title: "Renewals", status: "closed", closed_at: "2026-12-04T00:00:00.000Z",
    takeaways: [{ attendee: "finance-agent", text: "Pricing is reviewed before each renewal." }, { attendee: "Torian", text: "Nothing changes this quarter." }] });
  write("operations/meetings/planned.json", { id: "planned", title: "Later", status: "planned",
    takeaways: [{ attendee: "finance-agent", text: "Pricing will be discussed." }] });

  const all = runSync(memoriesOf(dir));
  expect("every worker entry and every closed meeting takeaway is read", all.length === 5, all.map((m) => m.cite));
  expect("an open or planned meeting is not memory yet", !all.some((m) => m.record === "planned"));
  expect("a takeaway names the attendee as its owner and the meeting as its record", all.some((m) => m.kind === "meeting" && m.owner === "finance-agent" && m.record === "renewals" && m.cite === "operations/meetings/renewals.json#takeaways[0]"), all);
  expect("a worker entry keeps when it was written, who wrote it and its source", all.some((m) => m.by === "Torian" && m.source === "finance/policy" && m.at === "2026-12-02T00:00:00.000Z"));

  const asPerson = runSync(searchMemory(dir, "pricing", { asker: person }));
  expect("a person searching the business finds every memory that matches", asPerson.hits.length === 3 && asPerson.searched === 5, asPerson.hits.map((h) => h.item.cite));
  expect("the report names the business, the query and that there is no vector search", asPerson.venture === "steadfast" && asPerson.query === "pricing" && /vector search is not built/.test(asPerson.note));
  const asWorker = runSync(searchMemory(dir, "pricing", { asker: agent("finance-worker-dunning") }));
  expect("a worker searching finds its own entry and no other worker's", asWorker.hits.length === 1 && asWorker.hits[0].item.owner === "finance-worker-dunning" && asWorker.searched === 2, asWorker.hits.map((h) => h.item.cite));
  const asFunction = runSync(searchMemory(dir, "pricing", { asker: agent("finance-agent") }));
  expect("a function agent finds the takeaway addressed to it and no worker's memory", asFunction.hits.length === 1 && asFunction.hits[0].item.kind === "meeting", asFunction.hits.map((h) => h.item.cite));
  expect("narrowing to one meeting leaves the worker memories out", runSync(searchMemory(dir, "pricing", { asker: person, meeting: "renewals" })).hits.map((h) => h.item.record).join() === "renewals");
  expect("narrowing to one worker leaves the other worker out", runSync(searchMemory(dir, "pricing", { asker: person, worker: "growth-worker-ads" })).hits.map((h) => h.item.owner).join() === "growth-worker-ads");
  expect("a record marked private is kept from an agent and read by a person", (() => {
    write("operations/workers/finance-worker-dunning/memory.json", { worker: "finance-worker-dunning", private: true, entries: [{ at: "2026-12-01T00:00:00.000Z", by: "Torian", text: "Pricing talks with the bank." }] });
    const hidden = runSync(searchMemory(dir, "pricing", { asker: agent("finance-worker-dunning") }));
    const seen = runSync(searchMemory(dir, "pricing", { asker: person }));
    write("operations/workers/finance-worker-dunning/memory.json", { worker: "finance-worker-dunning", entries: [
      { at: "2026-12-01T00:00:00.000Z", by: "finance-worker-dunning", text: "Pricing objections come up on every renewal call.", source: "operations/meeting/renewals" },
      { at: "2026-12-02T00:00:00.000Z", by: "Torian", text: "The dunning letter goes out on day seven.", source: "finance/policy" },
    ] });
    return hidden.hits.length === 0 && seen.hits.some((h) => h.item.text === "Pricing talks with the bank.");
  })());

  const text = format(asPerson);
  expect("the lines say how many matched, of how many searched, and cite each hit", text.startsWith("3 of 5 memories match \"pricing\"") && text.includes("#entries[0]"), text);

  // The command, and who it answers as.
  const run = (args: string[], env: Record<string, string> = {}) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8", env: { ...process.env, MENTURA_ACTOR: "", MENTURA_ACTOR_ID: "", MENTURA_MODEL: "", ...env } });
  const cli = run([dir, "pricing", "--json"]);
  expect("the command exits 0 and reports a person's hits", cli.status === 0 && (JSON.parse(cli.stdout) as SearchReport).hits.length === 3, cli.stderr || cli.stdout);
  const asOther = run([dir, "pricing", "--json"], { MENTURA_ACTOR_ID: "growth-worker-ads" });
  const otherReport = asOther.status === 0 ? JSON.parse(asOther.stdout) as SearchReport : null;
  expect("a run that declares a worker answers as that worker", otherReport?.asker.kind === "agent" && otherReport.hits.length === 1 && otherReport.hits[0].item.owner === "growth-worker-ads", asOther.stderr || asOther.stdout);
  expect("a missing query exits 2 with the usage", run([dir]).status === 2 && /usage: node packages\/naive\/src\/engine\/memory-search.ts/.test(run([dir]).stderr));
  expect("an unknown flag exits 2", run([dir, "pricing", "--vector"]).status === 2);
  expect("a folder that is no business exits 2", run([tmp, "pricing"]).status === 2 && /no venture.json/.test(run([tmp, "pricing"]).stderr));
  const viaCli = spawnSync(process.execPath, [naive, "memory", "search", "pricing", "--venture", dir, "--json"], { encoding: "utf8", env: { ...process.env, MENTURA_ACTOR_ID: "" } });
  expect("naive memory search runs it", viaCli.status === 0 && (JSON.parse(viaCli.stdout) as SearchReport).hits.length === 3, viaCli.stderr || viaCli.stdout);
  const propose = spawnSync(process.execPath, [naive, "memory", "--venture", dir], { encoding: "utf8" });
  expect("naive memory with no subcommand still names propose and search", propose.status === 2 && /propose/.test(propose.stderr) && /search/.test(propose.stderr), propose.stderr);

  // The MCP tool, where every caller is an agent and the role it names decides what it is given.
  process.env.MENTURA_WORKSPACE = tmp;
  for (const key of ["MENTURA_ACTOR", "MENTURA_ACTOR_ID", "MENTURA_MODEL"]) Reflect.deleteProperty(process.env, key);
  const { handle } = await import("../mcp/server.ts");
  const tool = async (args: Record<string, unknown>): Promise<SearchReport | string> => {
    const answer = await handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "mentura_memory_search", arguments: args } });
    const result = answer?.result as { content: { text: string }[]; isError: boolean } | undefined;
    const said = result?.content[0]?.text ?? "";
    return result?.isError ? said : JSON.parse(said) as SearchReport;
  };
  const mine = await tool({ venture: "steadfast", q: "pricing", agent_id: "finance-worker-dunning" });
  expect("the MCP tool gives a worker its own memory alone", typeof mine !== "string" && mine.hits.length === 1 && mine.hits[0].item.owner === "finance-worker-dunning", mine);
  const nameless = await tool({ venture: "steadfast", q: "pricing" });
  expect("the MCP tool gives an agent that names no role nothing", typeof nameless !== "string" && nameless.asker.kind === "agent" && nameless.hits.length === 0, nameless);
  expect("the MCP tool refuses a venture the workspace does not hold", typeof (await tool({ venture: "nowhere", q: "pricing" })) === "string");
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
