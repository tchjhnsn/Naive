// Tests reading a person's edits to the business folder's pages back into the records
// (packages/naive/src/interfaces/folders-read.ts, docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section
// 4.2 and section 9 row 4), on the coaching example moved onto the hidden layout and rendered: an untouched folder
// reads back nothing, an edited sentence, table cell and written section become writes through the router in the
// person's name with their provenance, an edit the read-back cannot place is refused with what to do instead, an
// edited question is left as it was with the command that answers it, a record that changed is rendered again over
// every page that reads it, and a second read writes nothing.

import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { runPromise } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { passagesFrom } from "../engine/documents.ts";
import { renderFolders } from "./folders.ts";
import { planPageEdits, readPagesBack } from "./folders-read.ts";

const repo = new URL("../../../..", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: unknown, detail = ""): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || !detail ? "" : `\n      ${detail}`}`);
  if (!ok) failed++;
};
const naive = (...a: string[]) => spawnSync(process.execPath, [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), ...a], { encoding: "utf8" });

const base = mkdtempSync(join(tmpdir(), "folder-read-"));
try {
  cpSync(join(repo, "packages/naive/src/records/examples/coaching"), join(base, "coaching"), { recursive: true });
  const dir = join(base, "coaching/ventures/steadfast");
  const record = (path: string): Record<string, unknown> => JSON.parse(readFileSync(ventureFile(dir, path), "utf8")) as Record<string, unknown>;

  // A business whose records are the folder a person opens has no rendered page, so there is nothing to read back.
  const flat = await runPromise(Effect.result(planPageEdits(dir)));
  expect("a venture that is not on the hidden layout is refused, and told how to get a folder of pages",
    flat._tag === "Failure" && flat.failure._tag === "Refused" && flat.failure.rule === "layout-not-hidden",
    flat._tag === "Failure" ? flat.failure.message : "it read back");

  expect("the example moves onto the hidden layout", naive("upgrade", dir, "--layout", "hidden").status === 0);
  const first = await runPromise(renderFolders(dir));
  expect("the folder is rendered", first.pages.length > 40, `${first.pages.length} pages`);

  expect("an untouched folder reads back nothing",
    (await readPagesBack(dir, { dryRun: true })).read.length === 0);

  // A person edits one page: a bound sentence, one cell of a table, and a section that is theirs to write.
  const page = join(dir, "Strategy/Business plan.md");
  const was = readFileSync(page, "utf8");
  const edited = was
    .replace(/_Not written yet\. Write, in a few paragraphs and last of all[^\n]*_/, "Steadfast Coaching helps busy parents get strong again.\n\nWe ask for nothing yet.")
    .replace("I stopped training after the kids,", "After the kids I stopped training,")
    .replace("life. | 189 |", "life. | 199 |");
  expect("the three edits all landed on the page",
    edited !== was && edited.includes("We ask for nothing yet.") && edited.includes("After the kids I stopped training,") && edited.includes("life. | 199 |"));
  writeFileSync(page, edited);

  const dry = await readPagesBack(dir, { dryRun: true });
  const planned = dry.read.find((r) => r.kind === "business-plan");
  expect("only the edited page reads back, and only its own edits",
    dry.read.length === 1 && !!planned && planned.refused.length === 0 && planned.document === "Strategy/Business plan.md",
    dry.read.map((r) => `${r.document}: ${r.written.map((w) => w.route).join(",")}`).join(" / "));
  expect("a sentence, a table cell and a written section become one write each, by route",
    JSON.stringify((planned?.written ?? []).map((w) => `${w.route} (${w.fields.join(",")})`).sort()) === JSON.stringify([
      "documents/business-plan (executive-summary)",
      "foundation/problem (statement)",
      "service-delivery/offers/monthly-coaching (price)",
    ]), (planned?.written ?? []).map((w) => `${w.route} (${w.fields.join(",")})`).join(" / "));
  expect("a dry run writes no record and renders no page", record("service-delivery/offers/monthly-coaching.json").price === 189 && dry.rendered.length === 0);

  const real = await readPagesBack(dir);
  const done = real.read.find((r) => r.kind === "business-plan");
  expect("a real run writes each record once, live, and nothing fails",
    !!done && done.written.length === 3 && done.written.every((w) => !w.draft) && done.failed.length === 0,
    JSON.stringify(done?.failed ?? []));
  expect("the person's sentence is the record's words", String(record("foundation/problem.json").statement).startsWith("After the kids I stopped training,"));
  expect("the cell is a number in the record, not its text", record("service-delivery/offers/monthly-coaching.json").price === 199);
  expect("the section that is the person's to write is kept as Markdown in the document's own passages",
    passagesFrom(readFileSync(ventureFile(dir, "documents/business-plan.md"), "utf8")).get("executive-summary")
      === "Steadfast Coaching helps busy parents get strong again.\n\nWe ask for nothing yet.");
  const log = readFileSync(ventureFile(dir, "provenance.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as { entity?: string; agent?: { kind?: string; via?: string } });
  expect("each write has its provenance line, by the person through the business folder",
    ["foundation/problem.json", "service-delivery/offers/monthly-coaching.json", "documents/business-plan.md"]
      .every((p) => log.some((l) => l.entity === p && l.agent?.kind === "person" && l.agent.via === "folders")));

  // Several pages read one record, so the ones nobody edited are brought up to it before the run ends.
  expect("every page that reads a record that changed is rendered again",
    real.rendered.includes("Marketing and sales/Price sheet.md") && real.rendered.includes("Strategy/Business plan.md"),
    real.rendered.join(", "));
  expect("the price sheet shows the person's price now", readFileSync(join(dir, "Marketing and sales/Price sheet.md"), "utf8").includes("| 199 |"));
  expect("a second read writes nothing, so no page writes its old words back over the edit",
    (await readPagesBack(dir, { dryRun: true })).read.length === 0);

  // An edit the read-back cannot place: a row is a record, so adding one on the page has no record to go to.
  writeFileSync(page, readFileSync(page, "utf8").replace(/\n(\| Twelve-Week Reset \|[^\n]*\|)\n/, "\n$1\n| Extra | A new offer | 10 | USD | one-time | offered |\n"));
  const added = await readPagesBack(dir, { dryRun: true });
  expect("a row added to a table is refused with what to do instead, and nothing of that page is written",
    added.read.length === 1 && added.read[0].written.length === 0 && added.read[0].refused.some((x) => /row was added or removed/.test(x.why)),
    JSON.stringify(added.read.map((r) => r.refused)));
  writeFileSync(page, readFileSync(page, "utf8").replace("| Extra | A new offer | 10 | USD | one-time | offered |\n", ""));
  expect("the page is back as it was, so nothing is left to read", (await readPagesBack(dir, { dryRun: true })).read.length === 0);

  // A question: a person answers one with naive decide, and editing its page answers nothing.
  const questions = readdirSync(join(dir, "Strategy/Decisions")).sort();
  expect("the folder shows the open questions", questions.length > 0, questions.join(", "));
  const ask = join(dir, "Strategy/Decisions", questions[0]);
  const before = readFileSync(ask, "utf8");
  writeFileSync(ask, before.replace("## Options", "## Options\n\nI pick the first one.\n"));
  const answered = await readPagesBack(dir);
  expect("an edited question is left as it was, with the command that answers it",
    answered.questions.length === 1 && /only a person decides/.test(answered.questions[0].why)
    && /^naive decide \S+ --by <your name>/.test(answered.questions[0].hint) && !answered.read.length,
    JSON.stringify(answered.questions));
  expect("nothing of the question's own record changed", readFileSync(ask, "utf8").includes("I pick the first one."));
  expect("a question page says in words that editing it does not answer it", before.includes("Editing this page does not answer it"));

  // A section bound to the venture record: no route takes a write to venture.json, so the edit is reported as not
  // written and the page is left as it is (not built: the fields of foundation/core have a route and their own
  // confirm, and industry has none at all).
  writeFileSync(ask, before);
  writeFileSync(page, readFileSync(page, "utf8").replace("Sports and Recreation Instruction", "Strength coaching for parents"));
  const venture = await readPagesBack(dir, { dryRun: true });
  expect("an edit to a section bound to the venture record is reported as not written, and says why",
    venture.read.length === 1 && venture.read[0].failed.some((f) => f.route === "venture.json" && /no route that takes a write/.test(f.error)),
    JSON.stringify(venture.read.map((r) => r.failed)));
  writeFileSync(page, readFileSync(page, "utf8").replace("Strength coaching for parents", "Sports and Recreation Instruction"));

  // The command, inside the business folder a person opens.
  const budget = join(dir, "Finance/Budget.md");
  writeFileSync(budget, readFileSync(budget, "utf8").replace("so the budget starts in April.", "so the budget starts in April. Maya reads it on the first Monday of the month."));
  const cli = spawnSync(process.execPath, [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "render", "folders", "--read", "--json"], { cwd: dir, encoding: "utf8" });
  const said = JSON.parse(cli.stdout || "{}") as { read?: { written: { route: string }[] }[]; rendered?: string[] };
  expect("naive render folders --read runs inside the business folder and writes the record the page's section named",
    cli.status === 0 && (said.read ?? []).some((r) => r.written.some((w) => w.route === "finance/budget/fy2026-base"))
    && String(record("finance/budget/fy2026-base.json").note).includes("first Monday of the month"),
    (cli.stdout + cli.stderr).trim().split("\n").slice(-3).join("\n      "));
  expect("a page's words are not in what the command prints", !cli.stdout.includes("Still to prepare"));
  expect("the folder is still the renderer's: the page it read is rendered again", (said.rendered ?? []).includes("Finance/Budget.md") && existsSync(join(dir, "Strategy/Business plan.md")),
    (said.rendered ?? []).join(", "));
} finally {
  rmSync(base, { recursive: true, force: true });
}

console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
