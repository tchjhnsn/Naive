// Tests the model cascade's plan and per-field check (EE-263): the cascade runs only with the site in the config, a
// person in set_by and the draft variable set; a field passes only at or below the no line; an unsure field, a
// missing answer, a schema error and no judge all escalate; and the config shape is held by the schema.
//
//   node packages/naive/src/engine/cascade-test.ts

import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { askFor, cascadeCheck, cascadePlan } from "./cascade.ts";
import { validateFile } from "../records/validate.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const nl = (noul: number) => ({ type: "noul" as const, noul });
const SET = { person: "Ana", at: "2026-11-28T00:00:00Z" };
const config = { cascade: { set_by: SET, sites: { "copy-draft": { draft: "NAIVE_DRAFT_CMD" } } } };

// ---- The plan.
const on = cascadePlan(config, "copy-draft", { NAIVE_DRAFT_CMD: "cheap -p", NAIVE_AGENT_CMD: "strong -p" });
expect("with the site, a person and the draft variable set, the cheap model drafts and NAIVE_AGENT_CMD escalates", on.kind === "cascade" && on.draft === "NAIVE_DRAFT_CMD" && on.escalate === "NAIVE_AGENT_CMD" && /set by Ana/.test(on.why), on);
expect("the stronger model may be named", (() => { const p = cascadePlan({ cascade: { set_by: SET, sites: { "copy-draft": { draft: "NAIVE_DRAFT_CMD", escalate: "NAIVE_STRONG_CMD" } } } }, "copy-draft", { NAIVE_DRAFT_CMD: "x" }); return p.kind === "cascade" && p.escalate === "NAIVE_STRONG_CMD"; })());
expect("with no cascade the one agent command runs, and the plan says why", (() => { const p = cascadePlan({}, "copy-draft", {}); return p.kind === "single" && p.command === "NAIVE_AGENT_CMD" && /no cascade/.test(p.why); })());
expect("with the draft variable unset, or hosted (no environment), the one agent command runs", (() => { const p = cascadePlan(config, "copy-draft", {}); return p.kind === "single" && /NAIVE_DRAFT_CMD, the cheap model's command, is not set/.test(p.why); })());
expect("with no person in set_by the cascade does not run", cascadePlan({ cascade: { set_by: { person: "", at: SET.at }, sites: { "copy-draft": { draft: "NAIVE_DRAFT_CMD" } } } }, "copy-draft", { NAIVE_DRAFT_CMD: "x" }).kind === "single");

// ---- The request.
const ask = askFor("Write the hero headline.", { words: "Scheduling for dental clinics", destination: "none" }, { "foundation/icp.json": { segment: "dental clinics" } });
expect("one Noul per field, with the task, the draft and the cited records as the state", Object.keys(ask.questions).join() === "field-wrong:words,field-wrong:destination" && JSON.stringify(ask.state).includes("dental clinics"));

// ---- The check.
const fields = ["words", "destination"];
const keep = cascadeCheck({ "field-wrong:words": nl(0.1), "field-wrong:destination": nl(0.3) }, fields);
expect("every field at or below the no line keeps the cheap draft", keep.keep && keep.fields.every((f) => f.call === "pass"), keep);
const unsure = cascadeCheck({ "field-wrong:words": nl(0.1), "field-wrong:destination": nl(0.31) }, fields);
expect("a field just above the no line escalates, naming it", !unsure.keep && /destination is unsure at 0\.31/.test(unsure.why), unsure);
const wrong = cascadeCheck({ "field-wrong:words": nl(0.9), "field-wrong:destination": nl(0.1) }, fields);
expect("a wrong field escalates", !wrong.keep && wrong.fields[0].call === "wrong", wrong);
expect("a field the judge did not answer escalates", !cascadeCheck({ "field-wrong:words": nl(0.1) }, fields).keep);
expect("a draft that fails its schema escalates whatever the judge said", (() => { const c = cascadeCheck({ "field-wrong:words": nl(0.1), "field-wrong:destination": nl(0.1) }, fields, { schemaErrors: ["/words must be string"] }); return !c.keep && /fails its schema/.test(c.why); })());
expect("no judge escalates", (() => { const c = cascadeCheck(null, fields); return !c.keep && /not asked/.test(c.why); })());

// ---- The config shape.
const ws = mkdtempSync(join(tmpdir(), "cascade-"));
try {
  const check = (c: unknown) => { const f = join(ws, "naive.config.json"); writeFileSync(f, JSON.stringify(c)); return validateFile("naive-config.schema.json", f).status === 0; };
  expect("the schema takes a cascade naming variables and the person who set it", check(config));
  expect("the schema refuses a command line where a variable name belongs", !check({ cascade: { set_by: SET, sites: { "copy-draft": { draft: "claude -p --model haiku" } } } }));
  expect("the schema refuses a cascade with no set_by and a site it does not know", !check({ cascade: { sites: { "copy-draft": { draft: "NAIVE_DRAFT_CMD" } } } }) && !check({ cascade: { set_by: SET, sites: { migrate: { draft: "NAIVE_DRAFT_CMD" } } } }));
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("cascade: all passed");
