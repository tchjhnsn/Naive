// Tests the business folder renderer (packages/naive/src/interfaces/folders.ts, docs/design/
// PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 4, section 9 row 2): the pure placement and page rules
// without a business, then the coaching example moved onto the hidden layout and rendered, where every function it
// runs gets a plain-named folder of readable pages, each open question shows once under the function the decision
// queue gives it, a rerun writes nothing, a page it no longer renders is removed with the folder it emptied, and a
// person's own file is never touched.

import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runPromise } from "../core/effect/run.ts";
import { Effect } from "effect";
import { ventureFile } from "../core/venture-paths.ts";
import { catalog } from "../engine/documents.ts";
import {
  DECISIONS, FALLBACK, MARKER, decisionFunction, decisionName, decisionPage, documentPage, functionFolder,
  recordPage, renderFolders, report, type Rendered,
} from "./folders.ts";
import type { DecisionRecord } from "../records/types/records.d.ts";

const repo = new URL("../../../..", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: unknown, detail = ""): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || !detail ? "" : `\n      ${detail}`}`);
  if (!ok) failed++;
};

// ---------------------------------------------------------------------------------------------------------------
// The pure half: plain folder names, where a page goes, and which function owns a question.
// ---------------------------------------------------------------------------------------------------------------

expect("a function folder is its name in plain words, with no number and no developer word",
  functionFolder("strategy") === "Strategy" && functionFolder("marketing-and-sales") === "Marketing and sales"
  && functionFolder("risk-and-compliance") === "Risk and compliance" && functionFolder("it") === "IT",
  [functionFolder("strategy"), functionFolder("marketing-and-sales"), functionFolder("it")].join(", "));

const c = catalog();
const budget = c.kinds.find((k) => k.id === "budget");
expect("a document's page goes in its function's folder, by the title the catalog gives it",
  !!budget && documentPage(budget) === "Finance/Budget.md", budget && documentPage(budget));

const ctx = { functions: ["strategy", "finance", "human-capital"], classes: { "move-payment-method": "finance" }, recordFunctions: { "team-plan": "human-capital", "founder-agreement": null, investor: "external-relationships" } };
expect("a question's class names its function", decisionFunction({ class: "move-payment-method" }, ctx).function === "finance");
expect("with no class, the record it settles names its function", decisionFunction({ decides: { record: "team-plan" } }, ctx).function === "human-capital");
expect("with no class and no record, a record it would change names its function",
  decisionFunction({ applies_to: [{ file: "people/team-plan.json", field: "roles" }] }, ctx).function === "human-capital");
expect("a question no class and no record names shows under Strategy",
  decisionFunction({ decides: { record: "founder-agreement" } }, ctx).function === FALLBACK
  && /under Strategy/.test(decisionFunction({}, ctx).why), decisionFunction({}, ctx).why);
expect("a question owned by a function the business does not run shows under Strategy, where its folder is",
  decisionFunction({ decides: { record: "investor" } }, ctx).function === FALLBACK);

expect("a question's page is named by its id in plain words", decisionName("founding-team") === "Founding team" && decisionName("venture.team") === "Venture team");

const question: DecisionRecord = {
  id: "price-monthly", question: "What should monthly coaching cost?", status: "open",
  decides: { record: "validation-pricing", path: "validation/pricing.json" },
  class: "public-commitment", options: ["$189", "$149"], note: "Maya wants December's numbers first.",
  provenance: { drafted_by: { kind: "person", id: "maya" } },
};
const page = decisionPage(question, { source: "decisions/price-monthly.decision.json", at: "2026-12-01T00:00:00Z", business: "Steadfast Coaching" });
expect("a question's page leads with the question, says it needs a person, and says how to answer it",
  page.startsWith("# What should monthly coaching cost?") && page.includes("Open: it needs you")
  && page.includes("naive decide price-monthly --by <your name> --answer <$189 | $149>"), page.split("\n").slice(0, 4).join(" / "));
expect("a question's page shows what it settles, its class and its options, and cites the record it came from",
  page.includes("## Decides") && page.includes("validation/pricing.json") && page.includes("## Class") && page.includes("- $189")
  && page.includes("Rendered from `decisions/price-monthly.decision.json`"));
expect("a question's page shows no field a person does not need to answer it", !page.includes("## Provenance") && !page.includes("## Status"));
expect("a plain record page shows only the fields it is asked for, each under its name in words",
  recordPage({ id: "x", name: "A name", hidden: "nope" }, { title: "A name", source: "x.json", at: "2026-12-01T00:00:00Z", fields: ["name"] })
    .includes("## Name\n\nA name\n") === true
  && !recordPage({ id: "x", name: "A name", hidden: "nope" }, { title: "A name", source: "x.json", at: "2026-12-01T00:00:00Z", fields: ["name"] }).includes("Hidden"));
expect("a plain record page leaves out a field that holds nothing",
  !recordPage({ note: null, options: [] }, { title: "T", source: "x.json", at: "2026-12-01T00:00:00Z" }).includes("##"));

// ---------------------------------------------------------------------------------------------------------------
// The coaching example, moved onto the hidden layout and rendered.
// ---------------------------------------------------------------------------------------------------------------

const base = mkdtempSync(join(tmpdir(), "business-folder-"));
const dir = join(base, "coaching/ventures/steadfast");
cpSync(join(repo, "packages/naive/src/records/examples/coaching"), join(base, "coaching"), { recursive: true });

const flat = await runPromise(Effect.result(renderFolders(dir)));
expect("a venture whose records are the folder a person opens is refused, and told to move onto the hidden layout",
  flat._tag === "Failure" && flat.failure._tag === "Refused" && flat.failure.rule === "layout-not-hidden" && /naive upgrade --layout hidden/.test(String(flat.failure.hint)),
  flat._tag === "Failure" ? flat.failure.message : "it rendered");

const naive = (...a: string[]) => spawnSync(process.execPath, [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), ...a], { encoding: "utf8" });
const moved = naive("upgrade", dir, "--layout", "hidden");
expect("the example moves onto the hidden layout", moved.status === 0, moved.stdout + moved.stderr);

// Three more open questions, one for each placement rule, written as the records the renderer reads.
const ask = (file: string, body: Record<string, unknown>) => {
  const at = ventureFile(dir, file);
  mkdirSync(join(at, ".."), { recursive: true });
  writeFileSync(at, `${JSON.stringify(body, null, 2)}\n`);
};
ask("decisions/card-on-file.decision.json", { id: "card-on-file", question: "Which card pays for the software?", status: "open", class: "move-payment-method", options: ["The business debit card"] });
ask("decisions/assistant-hours.decision.json", { id: "assistant-hours", question: "How many hours a week should the assistant work?", status: "open", decides: { record: "team-plan", path: "people/team-plan.json" }, options: ["Ten", "Twenty"] });
ask("decisions/first-investor.decision.json", { id: "first-investor", question: "Should Steadfast take outside money?", status: "open", decides: { record: "investor", path: "external/investors/angel.json" }, options: ["Not now"] });

const first = await runPromise(renderFolders(dir)) as Rendered;
const venture = JSON.parse(readFileSync(ventureFile(dir, "venture.json"), "utf8")) as { departments: string[] };
const top = readdirSync(dir).sort();

expect("one folder per function the business runs, in plain words",
  venture.departments.every((d) => top.includes(functionFolder(d))), top.join(", "));
expect("no folder for a function the business does not run", !top.includes("External relationships") && !venture.departments.includes("external-relationships"));
expect("no developer words at the top: no src/, no decisions/, no record and no config",
  top.every((e) => !["src", "decisions", "public", "venture.json", "naive.config.json", "provenance.jsonl", "governance", "foundation"].includes(e)), top.join(", "));
expect("the only loose files at the top are the rules for agents, and every hidden folder is the store or a harness's",
  top.filter((e) => !statSync(join(dir, e)).isDirectory()).every((e) => e === "AGENTS.md" || e === "README.md" || e === ".mcp.json")
  && top.filter((e) => e.startsWith(".")).join(",") === ".claude,.cursor,.mcp.json,.naive" && top.includes("AGENTS.md"), top.join(", "));

// The rules the render installs first (packages/naive/src/interfaces/rules.ts); rules-test.ts tests the install itself.
expect("every function folder gets the rules for agents working in it, from the install the render runs first",
  venture.departments.every((d) => existsSync(join(dir, functionFolder(d), "AGENTS.md")))
  && first.rules.files.some((f) => f.path === "Strategy/AGENTS.md") && existsSync(join(dir, ".claude/settings.json")),
  venture.departments.filter((d) => !existsSync(join(dir, functionFolder(d), "AGENTS.md"))).join(", "));
expect("a page the renderer plans is never one of the rules files it installed",
  first.pages.every((p) => !first.rules.files.some((f) => f.path === p.path)));

const paths = first.pages.map((p) => p.path);
expect("every page is Markdown in a function folder, and nothing is written outside one",
  paths.length > 40 && paths.every((p) => p.endsWith(".md") && venture.departments.some((d) => p.startsWith(`${functionFolder(d)}/`))),
  paths.filter((p) => !venture.departments.some((d) => p.startsWith(`${functionFolder(d)}/`))).join(", "));
expect("every page the renderer planned is on disk", paths.every((p) => existsSync(join(dir, p))), paths.filter((p) => !existsSync(join(dir, p))).join(", "));

const plan = readFileSync(join(dir, "Finance/Budget.md"), "utf8");
expect("a page is the document renderer's reading copy: its title block, its sections and a citation for each claim",
  plan.startsWith("# Budget\n") && plan.includes("**Steadfast Coaching**") && plan.includes("Written for ")
  && /\[\^1\]: Source: `finance\/budget\//.test(plan), plan.split("\n").slice(0, 5).join(" / "));
expect("a fact no record holds yet is a hole on the page, never filled in", plan.includes("**Still to prepare**"));
expect("each section is wrapped in the markers the read-back matches an edit by, and the page says which kind it renders",
  plan.includes("<!-- naive:section lines -->") && plan.includes("<!-- naive:end -->")
  && plan.trimEnd().endsWith("<!-- naive:document budget -->"), plan.split("\n").filter((l) => l.startsWith("<!-- ")).join(" / "));
expect("no marker names a record path, so no line of the page runs to the width of the records it reads",
  !plan.includes("<!-- naive:rows") && plan.split("\n").filter((l) => l.startsWith("<!-- ")).every((l) => l.length < 60),
  plan.split("\n").filter((l) => l.startsWith("<!-- ")).map((l) => l.length).join(", "));

const questions = first.pages.filter((p) => p.kind === "decision");
expect("each open question appears once, and only the open ones", questions.length === 5, questions.map((q) => q.path).join(", "));
expect("a question goes in its own function's Decisions folder, by class, by the record it settles, else Strategy",
  questions.some((q) => q.path === `Finance/${DECISIONS}/Card on file.md`)
  && questions.some((q) => q.path === `Human capital/${DECISIONS}/Assistant hours.md`)
  && questions.some((q) => q.path === `Strategy/${DECISIONS}/First investor.md`)
  && questions.some((q) => q.path === `Strategy/${DECISIONS}/In person workshops.md`),
  questions.map((q) => q.path).join(", "));
expect("a page a document kind does not cover is a plain record page a person can answer",
  readFileSync(join(dir, `Finance/${DECISIONS}/Card on file.md`), "utf8").includes("naive decide card-on-file"));

expect("the marker lives in the hidden store and names every file the run wrote", existsSync(join(dir, MARKER)) && MARKER.startsWith(".naive/"));
const markerBody = JSON.parse(readFileSync(join(dir, MARKER), "utf8")) as { wrote: string[]; pages: Record<string, string> };
const marked = markerBody.wrote;
expect("the marker names the pages and nothing else", marked.join(",") === [...paths].sort().join(","), `${marked.length} marked, ${paths.length} pages`);
expect("the marker records the words it left on each page, so the read-back can tell an edit from a record that moved",
  marked.every((p) => markerBody.pages[p] === createHash("sha256").update(readFileSync(join(dir, p), "utf8")).digest("hex")),
  marked.filter((p) => markerBody.pages[p] !== createHash("sha256").update(readFileSync(join(dir, p), "utf8")).digest("hex")).join(", "));
expect("a person reads what the run did, folder by folder", report(first)[0].includes("in 12 folders") && report(first).some((l) => l.startsWith("  Strategy/:")), report(first).slice(0, 2).join(" / "));

// A rerun: the pages say the same thing, so nothing is written again.
const again = await runPromise(renderFolders(dir)) as Rendered;
expect("a rerun writes nothing and leaves every page as it is", again.wrote.length === 0 && again.unchanged.length === first.pages.length && !again.removed.length,
  `wrote ${again.wrote.length}, unchanged ${again.unchanged.length}, removed ${again.removed.length}`);

// A person's own file: at a page's path it is refused, and anywhere else it is left alone. The marker is what says
// which files are the renderer's, so a page taken out of it is a page a person holds.
const mine = join(dir, "Finance/My own notes.md");
writeFileSync(mine, "mine\n");
writeFileSync(join(dir, "Finance/Budget.md"), "# Budget\n\nmy own words\n");
writeFileSync(join(dir, MARKER), `${JSON.stringify({ wrote: marked.filter((p) => p !== "Finance/Budget.md") }, null, 2)}\n`);
const after = await runPromise(renderFolders(dir)) as Rendered;
expect("a file the renderer did not write is refused and left as it was",
  after.refused.some((r) => r.path === "Finance/Budget.md") && readFileSync(join(dir, "Finance/Budget.md"), "utf8").includes("my own words"),
  after.refused.map((r) => r.path).join(", "));
expect("a file a person added to a function folder is left alone", readFileSync(mine, "utf8") === "mine\n");
expect("every other page is still the renderer's, and is left as it is", after.unchanged.length === first.pages.length - 1, `${after.unchanged.length} unchanged`);

// A function the business stops running: its pages go, and the folder they emptied goes with them.
rmSync(join(dir, "Finance/Budget.md"));
rmSync(mine);
const back = await runPromise(renderFolders(dir)) as Rendered;
expect("a page a person had held is the renderer's again once the person's file is gone", back.wrote.includes("Finance/Budget.md"), back.wrote.join(", "));
const fewer = { ...venture, departments: venture.departments.filter((d) => d !== "supply-chain") };
writeFileSync(ventureFile(dir, "venture.json"), `${JSON.stringify(fewer, null, 2)}\n`);
const dropped = await runPromise(renderFolders(dir)) as Rendered;
expect("a page the renderer no longer renders is removed", dropped.removed.includes("Supply chain/Vendor list.md"), dropped.removed.join(", "));
expect("the folder it emptied is removed with it, and every other folder stays",
  !existsSync(join(dir, "Supply chain")) && existsSync(join(dir, "Finance")) && existsSync(join(dir, "Strategy")));

// A person's attempt at a question stays on the page. The next render does not write the decision back over it,
// and neither does a render after the decision record itself has moved. A question they did not edit still updates.
const attempt = join(dir, `Strategy/${DECISIONS}/First investor.md`);
const attemptWas = readFileSync(attempt, "utf8");
writeFileSync(attempt, `${attemptWas}\nI would wait.\n`);
const keptDraft = await runPromise(renderFolders(dir)) as Rendered;
expect("a render leaves a person's attempt on the question page",
  keptDraft.kept.includes(`Strategy/${DECISIONS}/First investor.md`) && !keptDraft.wrote.includes(`Strategy/${DECISIONS}/First investor.md`)
  && readFileSync(attempt, "utf8").includes("I would wait."),
  keptDraft.kept.join(", "));
const investor = ventureFile(dir, "decisions/first-investor.decision.json");
const investorBody = JSON.parse(readFileSync(investor, "utf8")) as { options: string[] };
investorBody.options = [...investorBody.options, "Yes, a small angel"];
writeFileSync(investor, `${JSON.stringify(investorBody, null, 2)}\n`);
const still = await runPromise(renderFolders(dir)) as Rendered;
expect("a render after the decision moved still leaves the attempt",
  still.kept.includes(`Strategy/${DECISIONS}/First investor.md`) && readFileSync(attempt, "utf8").includes("I would wait.")
  && !readFileSync(attempt, "utf8").includes("Yes, a small angel"),
  readFileSync(attempt, "utf8").split("\n").slice(-3).join(" / "));
const attemptPath = `Strategy/${DECISIONS}/First investor.md`;
const keptMarker = JSON.parse(readFileSync(join(dir, MARKER), "utf8")) as { pages: Record<string, string>; basis?: Record<string, string> };
const keptSha = createHash("sha256").update(readFileSync(attempt, "utf8")).digest("hex");
const wouldRender = still.pages.find((p) => p.path === attemptPath)?.text ?? "";
expect("the marker records the words left on a kept question, not the words the records would render",
  keptMarker.pages[attemptPath] === keptSha && keptMarker.pages[attemptPath] !== createHash("sha256").update(wouldRender).digest("hex")
  && keptMarker.basis?.[attemptPath] === createHash("sha256").update(attemptWas).digest("hex"),
  JSON.stringify({ page: keptMarker.pages[attemptPath], basis: keptMarker.basis?.[attemptPath], file: keptSha }));
writeFileSync(attempt, attemptWas);
const restored = await runPromise(renderFolders(dir)) as Rendered;
expect("a page restored to the last rendered words is replaced once the decision has moved",
  restored.wrote.includes(attemptPath) && readFileSync(attempt, "utf8").includes("Yes, a small angel")
  && !readFileSync(attempt, "utf8").includes("I would wait."),
  readFileSync(attempt, "utf8").split("\n").slice(-4).join(" / "));
const hoursPage = join(dir, `Human capital/${DECISIONS}/Assistant hours.md`);
const hours = ventureFile(dir, "decisions/assistant-hours.decision.json");
const hoursBody = JSON.parse(readFileSync(hours, "utf8")) as { options: string[] };
hoursBody.options = [...hoursBody.options, "Thirty"];
writeFileSync(hours, `${JSON.stringify(hoursBody, null, 2)}\n`);
const updated = await runPromise(renderFolders(dir)) as Rendered;
expect("a question nobody edited is rewritten when its decision changes",
  updated.wrote.includes(`Human capital/${DECISIONS}/Assistant hours.md`) && readFileSync(hoursPage, "utf8").includes("Thirty"),
  updated.wrote.join(", "));

// The command, inside the business folder a person opens: it finds the business by its hidden venture record.
const cli = spawnSync(process.execPath, [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "render", "folders", "--json"], { cwd: dir, encoding: "utf8" });
const said = JSON.parse(cli.stdout || "{}") as { pages?: { path: string }[]; wrote?: string[] };
expect("naive render folders runs inside the business folder and writes nothing a second time",
  cli.status === 0 && (said.pages ?? []).length === dropped.pages.length && (said.wrote ?? []).length === 0,
  (cli.stdout + cli.stderr).trim().split("\n").slice(-3).join("\n      "));
expect("a page's words are not in what the command prints", !cli.stdout.includes("Still to prepare"));

rmSync(base, { recursive: true, force: true });
console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
