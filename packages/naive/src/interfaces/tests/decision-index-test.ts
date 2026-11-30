// Tests for the live decision index: structural impact for open decisions, phase weight and the
// requirement lift, violations flagged now, updates that re-score every decision (equal to a
// rebuild), rank history, the route and the mentura index command.

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decisions, ownScore, propose } from "../../engine/decisions.ts";
import { phaseWeight, rankHistory, read, rebuild, scored, update, violations, type DecisionIndex, type IndexedRequirement, type IndexEntry } from "../../engine/decision-index.ts";
import { read as readAnswer } from "./answer.ts";
import { record } from "../../core/provenance.ts";
import { call } from "../../router/router.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail?: unknown): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };
const repo = new URL("../../../../..", import.meta.url).pathname;
const ws = mkdtempSync(join(tmpdir(), "dindex-"));
const v = join(ws, "idx");
const put = (rel: string, o: unknown): void => { mkdirSync(join(v, rel, ".."), { recursive: true }); writeFileSync(join(v, rel), JSON.stringify(o, null, 2) + "\n"); };
const agent = { kind: "person", id: "Founder", via: "cli" };
/** An index entry and a listed decision: only the fields this test reads. */
type Entry = IndexEntry;
type Listed = { id: string, rank: number | null };
const listed = (dir: string): Listed[] => decisions(dir).decisions;
const entryOf = (idx: { entries: Entry[] }, id: string): Entry => { const e = idx.entries.find((x) => x.id === id); if (!e) throw new Error(`no index entry ${id}`); return e; };

put("venture.json", { id: "idx", name: "Idx", type: "software-startup", parent: null, phase: "discovery", owner: "self", status: "active", layers: { purpose: true, knowledge: true, operations: false, evidence: false, governance: true, interface: false } });
put("product/shop.json", { id: "shop", name: "Shop" });
put("accounts/acme/account.json", { id: "acme", product: "shop" });
put("people/team-plan.json", { roles: ["engineer"] });
put("marketing/notes.json", { unrelated: true });

try {
  for (const f of ["product/shop.json", "accounts/acme/account.json", "marketing/notes.json"]) record(v, { entity: f, route: "x", activity: "write", agent } as Parameters<typeof record>[1]);
  record(v, { entity: "people/team-plan.json", route: "x", activity: "write", agent, derived_from: ["product/shop.json"] } as Parameters<typeof record>[1]);

  propose(v, { at: "product", id: "shop-price", question: "What does Shop cost?", applies_to: [{ file: "product/shop.json", field: "price" }] }, { agentId: "cos" });
  propose(v, { at: "product", id: "shop-billing", question: "Monthly or yearly?", parent: "shop-price", applies_to: [{ file: "product/shop.json", field: "billing" }] }, { agentId: "cos" });
  propose(v, { at: "marketing", id: "shop-copy", question: "How do we describe the price?", parent: "shop-price" }, { agentId: "cos" });
  propose(v, { at: "product", id: "shop-scale", question: "Which database?", needed_in: "scale", answer: "a single SQLite file", applies_to: [{ file: "product/shop.json", field: "store" }] }, { agentId: "cos" });
  propose(v, { at: "marketing", id: "tagline", question: "What is the tagline?", needed_in: "beachhead", applies_to: [{ file: "marketing/notes.json", field: "tagline" }] }, { agentId: "cos" });

  // (a) impact for open decisions, with no index yet and no requirements
  let idx = rebuild(v);
  const price = entryOf(idx, "shop-price");
  expect("an open decision has structural impact: records that read or refer to what it changes", price.impact.records.join() === "accounts/acme/account.json,people/team-plan.json", price.impact);
  expect("its functions span the venture", ["product", "customers", "people"].every((f) => price.impact.functions.includes(f)), price.impact.functions);
  expect("linked decisions are listed (child, shared record)", price.impact.decisions.some((d: { id: string }) => d.id === "shop-billing"), price.impact.decisions);
  expect("nothing is marked stale or proposed for an open decision", !listed(v).some((d) => d.id.startsWith("revise-")));
  expect("the docket's rank is kept and wrapped", price.docket_rank === listed(v).find((d) => d.id === "shop-price")?.rank, price);
  expect("the index lives in .naive/ as a cache", JSON.parse(readFileSync(join(v, ".naive/decision-index.json"), "utf8")).entries.length === idx.entries.length);

  // (c) phase weight
  expect("phase weight: 1 now, halved per phase further out", phaseWeight("discovery", "discovery") === 1 && phaseWeight("beachhead", "discovery") === 0.25 && phaseWeight(null, "validation") === 1);
  expect("a later-phase decision is a draft at reduced weight", entryOf(idx, "shop-scale").weight.phase === 0.125 && entryOf(idx, "shop-scale").weight.lifted_by === null);

  // (d) rank history
  expect("a rebuild appends a rank for every active decision", rankHistory(v).length === idx.entries.length && rankHistory(v, "shop-price")[0].rank === price.rank && Array.isArray(rankHistory(v, "shop-price")[0].why));

  // (b) update: nothing new, nothing moves; every update re-scores every decision, so it equals a rebuild.
  idx = update(v);
  expect("an update with no new events moves nothing", idx.last_update.mode === "update" && idx.last_update.events === 0 && idx.last_update.touched.length === 0, idx.last_update);
  record(v, { entity: "accounts/acme/account.json", route: "x", activity: "write", agent });
  idx = update(v);
  expect("an update counts the events since its cursor", idx.last_update.events === 1, idx.last_update);

  // A due time passing with no provenance event re-ranks the decision: update matches rebuild.
  propose(v, { at: "marketing", id: "launch-date", question: "When do we launch?", due: "2099-11-05T00:00:00Z" }, { agentId: "cos" });
  rebuild(v, { now: Date.parse("2099-11-01T00:00:00Z") });
  idx = update(v, { now: Date.parse("2099-11-06T00:00:00Z") });
  const ld = entryOf(idx, "launch-date");
  expect("a decision whose due time passed is overdue and ranks first after an update", ld.render === "overdue" && idx.entries[0].id === "launch-date", idx.entries.map((e: Entry) => [e.id, e.score, e.render]));
  const fresh = rebuild(v, { now: Date.parse("2099-11-06T00:00:00Z") });
  expect("update and rebuild give the same ranking", JSON.stringify(idx.entries.map((e: Entry) => [e.id, e.score])) === JSON.stringify(fresh.entries.map((e: Entry) => [e.id, e.score])));
  expect("history records the move", rankHistory(v, "launch-date").some((r) => r.cause === "rank moved" && r.rank === 1));
  expect("an agent may not withdraw a decision", propose(v, { at: "marketing", id: "launch-date", question: "When do we launch?", status: "withdrawn" }, { agentId: "cos" }).ok === false);
  const ldFile = join(v, "marketing/decisions/launch-date.decision.json");
  writeFileSync(ldFile, JSON.stringify({ ...JSON.parse(readFileSync(ldFile, "utf8")), status: "withdrawn" }, null, 2) + "\n");
  idx = rebuild(v);
  expect("a person's withdrawal takes the decision out of the ranking", !idx.entries.some((e: Entry) => e.id === "launch-date"), idx.entries.map((e: Entry) => e.id));

  // (c) requirements: a heavy one lifts a later decision into this phase; a violation is flagged now
  put("foundation/requirements/scale-to-millions.json", { id: "scale-to-millions", statement: "Serve hundreds of millions of users", derives_from: { ambition: "platform" }, phase: "scale", functions: ["product"], verified_by: "load test evidence", weight: 0.9, check: { answer_must_not_match: "sqlite" } });
  record(v, { entity: "foundation/requirements/scale-to-millions.json", route: "x", activity: "write", agent } as Parameters<typeof record>[1]);
  propose(v, { at: "product", id: "shop-scale", question: "Which database?", needed_in: "scale", answer: "a single SQLite file", requirements: [{ id: "scale-to-millions", relation: "constrains" }], applies_to: [{ file: "product/shop.json", field: "store" }] }, { agentId: "cos" });
  idx = update(v);
  const sc = entryOf(idx, "shop-scale");
  expect("a heavy requirement lifts a later-phase decision into the current phase", sc.weight.phase === 1 && sc.weight.lifted_by === "scale-to-millions", sc.weight);
  expect("an answer that breaks a later requirement is flagged now", sc.flags.length === 1 && sc.flags[0].requirement === "scale-to-millions" && sc.flags[0].holds_in === "scale", sc.flags);
  expect("the lifted, flagged decision now ranks first", idx.entries[0].id === "shop-scale", idx.entries.map((e: Entry) => e.id));
  const s = spawnSync(process.execPath, [join(repo, "packages/naive/src/records/validate.ts"), "--schema", "decision-record.schema.json", "--file", join(v, "product/decisions/shop-scale.decision.json")], { encoding: "utf8" });
  expect("the requirements field matches the decision-record schema", s.status === 0, s.stdout + s.stderr);
  // A deleted requirement constrains nothing: a decision naming it is told who deleted it and why.
  const cut = new Map<string, IndexedRequirement>([["cut", { id: "cut", file: "foundation/requirements/cut.json", statement: "Use one vendor", status: "deleted", deleted: { by: "Torian", at: "2026-11-19T05:00:00Z", why: "No goal needs it." }, check: { answer_must_not_match: "two" } } as IndexedRequirement]]);
  const gone = violations({ answer: "two vendors", requirements: [{ id: "cut", relation: "constrains" }] }, cut);
  expect("a decision naming a deleted requirement is told who deleted it, and its check no longer runs", gone.length === 1 && gone[0].requirement === "cut" && gone[0].deleted?.by === "Torian" && gone[0].deleted?.why === "No goal needs it.", gone);
  expect("deleting a requirement never raises the rank of a decision that named it", scored(gone).length === 0, gone);

  // --since counts events from a time.
  idx = update(v, { since: "2000-01-01T00:00:00Z" });
  expect("--since counts every event since a time", idx.last_update.events > 5, idx.last_update);

  // (e) the route and the command
  const r = await call({ venture: "idx", route: "system/decision-index", action: "run", input: { value: "read" }, workspace: ws, actor: "person", actor_id: "Founder" });
  expect("route system/decision-index runs", r.ok && readAnswer<DecisionIndex>(r).result.entries[0].id === "shop-scale", r);
  const vw = await call({ venture: "idx", route: "system/decision-index", action: "view", workspace: ws, actor: "person", actor_id: "Founder" });
  expect("route system/decision-index has a view", vw.ok, vw);
  const c = spawnSync("node", [join(repo, "packages/naive/src/interfaces/cli/mentura.ts"), "index", "--venture", "idx", "--workspace", ws], { encoding: "utf8", env: { ...process.env, MENTURA_WORKSPACE: ws } });
  expect("mentura index updates and reports the ranking", c.status === 0 && JSON.parse(c.stdout).ranked[0].id === "shop-scale", c.stdout + c.stderr);
} finally {
  rmSync(ws, { recursive: true, force: true });
}
// naive#72: a fail-closed decision due in five days scores above zero, and more than one due in fourteen.
{
  const now = Date.parse("2026-11-20T00:00:00Z");
  const at = (days: number): string => new Date(now + days * 864e5).toISOString();
  const five = ownScore({ id: "a", status: "open", boundary: "fail-closed", due: at(5) }, "discovery", now);
  const far = ownScore({ id: "b", status: "open", boundary: "fail-closed", due: at(14) }, "discovery", now);
  const open = ownScore({ id: "c", status: "open", boundary: "fail-open", due: at(5) }, "discovery", now);
  expect("a fail-closed decision due in five days scores above zero", five.score > 0 && five.why.some((w) => /due in 5 days/.test(w)) && five.why.some((w) => /fails closed/.test(w)), five);
  expect("a nearer due date scores higher", five.score > far.score && far.score > 0, { five, far });
  expect("fail-closed adds weight over the same decision failing open", five.score > open.score && open.score > 0, { five, open });
}
// The dogfood run: a one-way door ranked 0, below the framework's foundation placeholders. It now ranks above them,
// whether the record says door one-way or its class is one of the delegation's one_way_doors.
{
  const w2 = mkdtempSync(join(tmpdir(), "dindex-door-"));
  const d2 = join(w2, "door");
  try {
    mkdirSync(d2, { recursive: true });
    writeFileSync(join(d2, "venture.json"), JSON.stringify({ id: "door", name: "Door", type: "software-startup", parent: null, phase: "discovery", owner: "self", status: "active", layers: { purpose: true, knowledge: true, operations: false, evidence: false, governance: true, interface: false } }));
    propose(d2, { at: "governance", id: "who-owns", question: "Who owns the business?", class: "ownership-or-control" }, { agentId: "cos" });
    propose(d2, { at: "governance", id: "licence", question: "Which licence?", door: "one-way" }, { agentId: "cos" });
    propose(d2, { at: "governance", id: "two-way", question: "Which colour?", class: "set-priorities" }, { agentId: "cos" });
    const ds = decisions(d2).decisions;
    const rankOf = (id: string): number => ds.find((x) => x.id === id)?.rank ?? -1;
    const placeholders = ds.filter((x) => x.source !== "file" && x.rank !== null).map((x) => x.rank ?? 0);
    expect("a decision whose class is a one-way door is marked one", ds.find((x) => x.id === "who-owns")?.one_way === true && ds.find((x) => x.id === "two-way")?.one_way === undefined, ds.map((x) => [x.id, x.one_way]));
    expect("a one-way door ranks above every framework placeholder", placeholders.length > 0 && Math.min(rankOf("who-owns"), rankOf("licence")) > Math.max(...placeholders), { ranks: ds.map((x) => [x.id, x.rank]) });
    expect("it says why", (ds.find((x) => x.id === "who-owns")?.why ?? []).some((w) => /one-way door/.test(w)));
  } finally { rmSync(w2, { recursive: true, force: true }); }
}
// The score itself, measured: a deleted requirement constrains nothing, so deleting one must never raise
// the score of a decision that names it, and such a decision scores exactly as if it named no requirement.
{
  const w3 = mkdtempSync(join(tmpdir(), "dindex-deleted-"));
  const d3 = join(w3, "cut");
  try {
    mkdirSync(join(d3, "foundation/requirements"), { recursive: true });
    writeFileSync(join(d3, "venture.json"), JSON.stringify({ id: "cut", name: "Cut", type: "software-startup", parent: null, phase: "discovery", owner: "self", status: "active", layers: { purpose: true, knowledge: true, operations: false, evidence: false, governance: true, interface: false } }));
    const req = { id: "one-vendor", statement: "Use one vendor", owner: "Torian", derives_from: ["focus"], constrains: ["product"] };
    const reqFile = join(d3, "foundation/requirements/one-vendor.json");
    const putReq = (r: object): void => writeFileSync(reqFile, JSON.stringify(r, null, 2) + "\n");
    putReq(req);
    propose(d3, { at: "product", id: "vendor", question: "Which vendor?", answer: "one vendor, chosen on price", requirements: [{ id: "one-vendor", relation: "constrains" }] }, { agentId: "cos" });
    const live = entryOf(rebuild(d3), "vendor").score;
    putReq({ ...req, status: "deleted", deleted: { by: "Torian", at: "2026-11-19T05:00:00Z", why: "No goal needs it." } });
    const gone = entryOf(rebuild(d3), "vendor");
    const file = join(d3, "product/decisions/vendor.decision.json");
    writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), requirements: [] }, null, 2) + "\n");
    const none = entryOf(rebuild(d3), "vendor").score;
    expect("deleting a requirement never raises the score of a decision that names it", gone.score <= live, { live, deleted: gone.score });
    expect("a decision naming a deleted requirement scores as if it named none", gone.score === none, { deleted: gone.score, names_none: none });
    expect("the reader is still told who deleted it and why", gone.flags.length === 1 && gone.flags[0].deleted?.by === "Torian" && /Torian deleted/.test(gone.flags[0].why), gone.flags);
  } finally { rmSync(w3, { recursive: true, force: true }); }
}
if (failed) { console.log(`\n${failed} failing`); process.exit(1); }
