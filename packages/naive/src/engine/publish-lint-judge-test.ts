// Tests for the publish lint's claims judge (packages/naive/src/engine/publish-lint.ts, EE-262): with a stand-in
// judge, a claim the regular expressions miss and that has no source is an error, a harmless number they flag is
// cleared, a claim in the band is at most a warning, and a claim its record source contradicts is caught by the
// citation check; with no judge the regular expressions decide and the run says so.
//   node packages/naive/src/engine/publish-lint-judge-test.ts

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, sentencesOf } from "./publish-lint.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail?: unknown) => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const ws = mkdtempSync(join(tmpdir(), "publish-claims-"));
const v = join(ws, "acme");
const w = (rel: string, x: unknown) => { mkdirSync(join(v, rel, ".."), { recursive: true }); writeFileSync(join(v, rel), typeof x === "string" ? x : JSON.stringify(x, null, 2)); };
const page = (meta: string, body: string) => `---\n${meta}\n---\n${body}\n`;

try {
  w("venture.json", { id: "acme", name: "Acme", phase: "discovery" });
  w("naive.config.json", { publish_lint: { rules: { leaks: "off", "copy-distance": "off", brand: "off" } } });
  w("foundation/problem.json", { statement: "Owners keep a second paper list for the weekend rush." });
  w("pages/renewed.mdx", page("title: Renewed", "Half of our pilots renewed."));
  w("pages/teams.mdx", page("title: Teams", "We built the export for 10 teams of designers to try."));
  w("pages/maybe.mdx", page("title: Maybe", "Most owners like it."));
  w("pages/rush.mdx", page("title: Rush\nsources: foundation/problem.json", "Cafes have no weekend rush at all."));
  expect("sentences are split as the regular expressions read them", sentencesOf("# Head\nOne. Two!\nThree").join("|") === "One.|Two!|Three");

  const off = await check([join(v, "pages")], { venture: v, judgeCmd: "", send: true });
  const claimsOff = off.findings.filter((f) => f.rule === "claims").map((f) => f.file).sort();
  expect("with no judge the regular expressions decide: the 10 teams page is flagged and the renewed page is missed", claimsOff.join() === "pages/teams.mdx", claimsOff);
  expect("with no judge the run says the regular expressions decided", /not asked \(no-judge\)/.test(off.claims_judge ?? ""), off.claims_judge);

  const script = join(ws, "judge.mjs");
  writeFileSync(script, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
const claim = (t) => /renewed|weekend rush/.test(t) ? 0.92 : /Most owners/.test(t) ? 0.5 : 0.05;
const answer = (k) => k.startsWith("claim:") ? { type: "noul", noul: claim(req.state.sentences[k.slice(6)]) }
  : k.startsWith("support:") ? { type: "choice", choice: "contradicts", confidence: 0.9 } : { type: "noul", noul: 0.1 };
console.log(JSON.stringify({ model: "stand-in", answers: Object.fromEntries(Object.keys(req.questions).map((k) => [k, answer(k)])) }));
`);
  const on = await check([join(v, "pages")], { venture: v, judgeCmd: ["node", script], send: true });
  const by = (file: string) => on.findings.filter((f) => f.rule === "claims" && f.file === file);
  expect("a claim the regular expressions miss with no source is an error", by("pages/renewed.mdx")[0]?.severity === "error" && /judge read it as a claim/.test(by("pages/renewed.mdx")[0]?.message ?? ""), on.findings);
  expect("a number the judge clears is no claim", by("pages/teams.mdx").length === 0, by("pages/teams.mdx"));
  expect("a claim in the band is at most a warning", by("pages/maybe.mdx")[0]?.severity === "warn", by("pages/maybe.mdx"));
  expect("a claim its record source contradicts is caught by the citation check", by("pages/rush.mdx")[0]?.severity === "error" && /contradicted/.test(by("pages/rush.mdx")[0]?.message ?? ""), by("pages/rush.mdx"));
  expect("the run is not ok while an error stands, and no note says the judge was skipped", !on.ok && !on.claims_judge);
} finally {
  rmSync(ws, { recursive: true, force: true });
}

console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
