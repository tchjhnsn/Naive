#!/usr/bin/env node
// Tests the migrate plan's grounding (packages/naive/src/router/orchestration/migrate-venture.ts, EE-262): each
// sentence-like field of a planned record is checked against the files the item cites through the citation check;
// the agent's confidence is kept and the judge's least support replaces it; an item below the line is marked in its
// decision's note with the fields its source did not support; with no judge the agent's self-report stands and the
// note says so. A stand-in judge answers; nothing reaches a model.
//   node packages/naive/src/interfaces/tests/migrate-grounding-test.ts

import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fieldsOf, groundPlan, noteLine, type MigratePlan } from "../../router/orchestration/migrate-venture.ts";

let fails = 0;
const ok = (name: string, cond: boolean, detail?: unknown) => { console.log(`${cond ? "pass" : "FAIL"}  ${name}`); if (!cond) { fails++; if (detail !== undefined) console.log(JSON.stringify(detail, null, 2)); } };

const files: Record<string, string> = { "notes/plan.md": "# Plan\n\nWe sell kettles to cafes.\n", "brand.md": "# Brand\n\nWarm, plain, local.\n" };
const fresh = (): MigratePlan => ({ from: "/nowhere/old-project", venture: "kettle", at: "2026-11-28T00:00:00Z", left_behind: [], items: [
  { id: "m-1", from: ["notes/plan.md"], route: "foundation/problem", record: { statement: "Cafes need kettles they can trust.", forms: [{ id: "f", text: "We sell kettles to cafes" }] }, reshaping: "", confidence: 0.9, status: "planned" },
  { id: "m-2", from: ["brand.md"], route: "marketing/brand", record: { voice: "Loud and global", name: "kettle" }, reshaping: "", confidence: 0.95, status: "planned" },
] });

ok("a record's fields with a space in them are the ones checked, by path", JSON.stringify(fieldsOf(fresh().items[0].record).map((f) => f.field)) === JSON.stringify(["statement", "forms[0].text"]) && fieldsOf(fresh().items[1].record).length === 1);

const read = (f: string) => files[f];
const dir = mkdtempSync(join(tmpdir(), "migrate-grounding-"));
writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "kettle", name: "Kettle", phase: "discovery" }));

const off = await groundPlan(fresh(), dir, { cmd: "", send: true, read });
ok("with no judge the agent's confidence stands and the plan says the check was not asked", off.grounding?.by === "agent" && /no-judge/.test(off.grounding.why) && off.items[0].confidence === 0.9 && off.items[0].agent_confidence === undefined, off.grounding);
ok("with no judge the note says nothing about support", noteLine(off.items[1], off.grounding) === "m-2: brand.md -> marketing/brand");

const script = join(dir, "judge.mjs");
writeFileSync(script, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
const answer = (k) => { const c = req.state.claims[k.slice(8)];
  return /Loud/.test(c.sentence) ? { type: "choice", choice: "contradicts", confidence: 0.9 } : /trust/.test(c.sentence) ? { type: "choice", choice: "supports", confidence: 0.75 } : { type: "choice", choice: "supports", confidence: 0.95 }; };
console.log(JSON.stringify({ model: "stand-in", answers: Object.fromEntries(Object.keys(req.questions).map((k) => [k, answer(k)])) }));
`);
const on = await groundPlan(fresh(), dir, { cmd: ["node", script], send: true, read });
const [m1, m2] = on.items;
ok("the judge's least support replaces the confidence and the agent's is kept", on.grounding?.by === "judge" && m1.confidence === 0.75 && m1.agent_confidence === 0.9 && !m1.unsupported, on.items);
ok("a field its source contradicts sets the confidence to 0 and is named", m2.confidence === 0 && m2.agent_confidence === 0.95 && m2.unsupported?.join() === "voice (contradicted)", m2);
ok("an item below the line is marked in its decision note with the fields", /below the line at 0\.00: voice \(contradicted\)/.test(noteLine(m2, on.grounding)) && noteLine(m1, on.grounding) === "m-1: notes/plan.md -> foundation/problem");

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("migrate grounding: all pass");
