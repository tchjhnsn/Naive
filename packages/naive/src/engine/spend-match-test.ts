// Tests for spend matching (packages/naive/src/engine/spend-match.ts, EE-262): code lists an unlinked active line
// against a connected tool no line pays for, and pairs of active lines that share words; the request sends vendor and
// purpose and never the amount; a sure same tool answer links or flags a duplicate, overlapping is listed, the band is
// left, and a connection goes to its surest line; matchSpend asks through the judge seam with a stand-in judge and
// writes nothing, and with no judge matches nothing and says so. The sensor's use of the links is in
// packages/naive/src/interfaces/tests/seams-test.ts.
//   node packages/naive/src/engine/spend-match-test.ts

import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { requestErrors, type JudgeAnswer } from "../core/judge-protocol.ts";
import { decideSpend, dupPairs, linkPairs, matchSpend, spendRequest, type SpendFacts } from "./spend-match.ts";

let fails = 0;
const ok = (name: string, cond: boolean, detail?: unknown) => { console.log(`${cond ? "pass" : "FAIL"}  ${name}`); if (!cond) { fails++; if (detail !== undefined) console.log(JSON.stringify(detail, null, 2)); } };

const connections = [{ id: "slack", title: "Slack workspace", status: "connected" as const }, { id: "figma", status: "connected" as const }, { id: "zoom", status: "declared" as const }];
const spend: SpendFacts[] = [
  { id: "slack-tech", vendor: "Slack Technologies", purpose: "Team chat", status: "active" },
  { id: "chat-pro", vendor: "Slack", purpose: "Team chat seats", status: "active" },
  { id: "figma-line", vendor: "Figma", purpose: "Design", status: "active", connection: "figma" },
  { id: "old-zoom", vendor: "Zoom", purpose: "Video calls", status: "cancelled" },
];
const links = linkPairs(connections, spend);
ok("an unlinked active line is paired with a connected tool no line names and shares words with, not a paid or declared one", links.map((p) => `${p.a.id}>${p.b.id}`).sort().join() === "chat-pro>slack,slack-tech>slack", links.map((p) => `${p.a.id}>${p.b.id}`));
const pairs = dupPairs(spend);
ok("active lines that share words are paired, a cancelled line never", pairs.length === 1 && `${pairs[0].a.id}:${pairs[0].b.id}` === "slack-tech:chat-pro", pairs.map((p) => `${p.a.id}:${p.b.id}`));
const req = spendRequest(links, pairs);
ok("the request is one the judge protocol carries, one Choice per pair", requestErrors(req).length === 0 && Object.keys(req.questions).length === 3, requestErrors(req));
ok("the state carries vendor and purpose and the tool's title, never an amount or approval", !/amount|approval|account/.test(JSON.stringify(req.state)) && JSON.stringify(req.state).includes("Slack workspace"));

const c = (choice: string, confidence: number): JudgeAnswer => ({ type: "choice", choice, confidence });
const d = decideSpend(links, pairs, { "pays:slack-tech:slack": c("same tool", 0.9), "pays:chat-pro:slack": c("same tool", 0.8), "same:slack-tech:chat-pro": c("same tool", 0.85) });
ok("a connection goes to its surest line, and the other claim is left", d.links.length === 1 && d.links[0].spend === "slack-tech" && d.left.some((x) => x.a === "chat-pro"), d);
ok("a sure same tool answer between two lines is a duplicate", d.duplicates.length === 1 && d.duplicates[0].a === "slack-tech");
const o = decideSpend(links, pairs, { "pays:slack-tech:slack": c("related", 0.9), "pays:chat-pro:slack": c("same tool", 0.5), "same:slack-tech:chat-pro": c("overlapping", 0.75) });
ok("related links nothing, the band is left, and overlapping is listed", o.links.length === 0 && o.left.length === 1 && o.overlapping.length === 1 && o.duplicates.length === 0, o);

// --- through the seam, in a venture ---
const v = mkdtempSync(join(tmpdir(), "spend-match-"));
const put = (rel: string, body: unknown) => { mkdirSync(join(v, rel, ".."), { recursive: true }); writeFileSync(join(v, rel), JSON.stringify(body, null, 2)); };
put("venture.json", { id: "acme", name: "Acme", phase: "beachhead" });
for (const x of connections) put(`it/connections/${x.id}.json`, x);
for (const x of spend) put(`finance/spend/${x.id}.json`, x);
const off = await matchSpend(v, { cmd: "", send: true });
ok("with no judge nothing is matched, the short list is kept and it says why", off.links.length === 0 && off.asked.length === 3 && /no-judge/.test(off.withheld ?? ""), off);
const script = join(v, "judge.mjs");
writeFileSync(script, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
console.log(JSON.stringify({ model: "stand-in", answers: Object.fromEntries(Object.keys(req.questions).map((k) => [k, { type: "choice", choice: k === "pays:chat-pro:slack" ? "related" : "same tool", confidence: 0.9 }])) }));
`);
const r = await matchSpend(v, { cmd: ["node", script], send: true });
ok("matchSpend links the line and flags the duplicate from the stand-in judge", r.model === "stand-in" && r.links.map((l) => `${l.spend}>${l.connection}`).join() === "slack-tech>slack" && r.duplicates.length === 1, r);
ok("it writes no record", readdirSync(join(v, "finance/spend")).length === 4 && readdirSync(join(v, "it/connections")).length === 3);

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("spend-match: all pass");
