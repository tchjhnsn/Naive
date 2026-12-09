// Tests reading a person's edits to the business folder's pages back into the records
// (packages/naive/src/interfaces/folders-read.ts, docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section
// 4.2 and section 9 row 4), on the coaching example moved onto the hidden layout and rendered: an untouched folder
// reads back nothing, an edited sentence, table cell and written section become writes through the router in the
// person's name with their provenance, an edit the read-back cannot place is refused with what to do instead, an
// edited question is left as it was with the command that answers it, a record that changed is rendered again over
// every page that reads it, and a second read writes nothing.

import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { runPromise } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { passagesFrom } from "../engine/documents.ts";
import { call } from "../router/router.ts";
import { located } from "./harness/obsidian-read.ts";
import { MARKER, renderFolders } from "./folders.ts";
import { planPageEdits, readPagesBack, report } from "./folders-read.ts";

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
    (await runPromise(readPagesBack(dir, { dryRun: true }))).read.length === 0);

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

  const dry = await runPromise(readPagesBack(dir, { dryRun: true }));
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

  const real = await runPromise(readPagesBack(dir));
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
    (await runPromise(readPagesBack(dir, { dryRun: true }))).read.length === 0);

  // A record written outside the folder leaves every page that reads it behind. Such a page and the records
  // disagree exactly as an edited page does, and reading it back would write its old words over the newer record,
  // so what the marker says the render left on each page is the one thing that tells them apart.
  const offer = record("service-delivery/offers/monthly-coaching.json");
  const wrote = await call({ ...located(dir), route: "service-delivery/offers/monthly-coaching", action: "write", input: { ...offer, price: 209 }, actor: "person" }) as { ok: boolean; error?: string };
  expect("the record is written through the router, and the pages are not rendered again",
    wrote.ok && record("service-delivery/offers/monthly-coaching.json").price === 209
    && readFileSync(join(dir, "Marketing and sales/Price sheet.md"), "utf8").includes("| 199 |"), wrote.error ?? "");
  const stale = await runPromise(readPagesBack(dir, { dryRun: true }));
  expect("a page nobody edited is not read back, so its old words never go back over the newer record",
    stale.read.length === 0 && stale.questions.length === 0, JSON.stringify(stale.read.map((r) => r.document)));
  await runPromise(renderFolders(dir));
  expect("a render brings those pages up to the record", readFileSync(join(dir, "Marketing and sales/Price sheet.md"), "utf8").includes("| 209 |"));

  // A page the marker names with no recorded version is not read back either: nothing says what the render left.
  const marked = JSON.parse(readFileSync(join(dir, MARKER), "utf8")) as { wrote: string[]; pages: Record<string, string> };
  expect("the marker records the words the render left on every page it wrote",
    marked.wrote.length > 40 && marked.wrote.every((p) => /^[0-9a-f]{64}$/.test(marked.pages[p] ?? "")),
    `${marked.wrote.length} pages, ${Object.keys(marked.pages).length} recorded`);
  writeFileSync(join(dir, MARKER), `${JSON.stringify({ ...marked, pages: {} }, null, 2)}\n`);
  writeFileSync(page, readFileSync(page, "utf8").replace("After the kids I stopped training,", "Since the kids I have not trained,"));
  const unrecorded = await runPromise(readPagesBack(dir, { dryRun: true }));
  expect("with no recorded version nothing is read back, and the report says to render the folder first",
    !unrecorded.read.length && unrecorded.unrecorded.length === marked.wrote.length
    && report(unrecorded, { dryRun: true }).some((l) => /no recorded version/.test(l) && /naive render folders/.test(l)),
    report(unrecorded, { dryRun: true }).join(" / "));
  writeFileSync(join(dir, MARKER), `${JSON.stringify(marked, null, 2)}\n`);
  expect("with the marker back, the edit is the person's again", (await runPromise(readPagesBack(dir, { dryRun: true }))).read.length === 1);
  writeFileSync(page, readFileSync(page, "utf8").replace("Since the kids I have not trained,", "After the kids I stopped training,"));

  // An edit the read-back cannot place: a row is a record, so adding one on the page has no record to go to.
  writeFileSync(page, readFileSync(page, "utf8").replace(/\n(\| Twelve-Week Reset \|[^\n]*\|)\n/, "\n$1\n| Extra | A new offer | 10 | USD | one-time | offered |\n"));
  const added = await runPromise(readPagesBack(dir, { dryRun: true }));
  expect("a row added to a table is refused with what to do instead, and nothing of that page is written",
    added.read.length === 1 && added.read[0].written.length === 0 && added.read[0].refused.some((x) => /row was added or removed/.test(x.why)),
    JSON.stringify(added.read.map((r) => r.refused)));
  writeFileSync(page, readFileSync(page, "utf8").replace("| Extra | A new offer | 10 | USD | one-time | offered |\n", ""));
  expect("the page is back as it was, so nothing is left to read", (await runPromise(readPagesBack(dir, { dryRun: true }))).read.length === 0);

  // A question: a person answers one with naive decide, and editing its page answers nothing.
  const questions = readdirSync(join(dir, "Strategy/Decisions")).sort();
  expect("the folder shows the open questions", questions.length > 0, questions.join(", "));
  const ask = join(dir, "Strategy/Decisions", questions[0]);
  const before = readFileSync(ask, "utf8");
  writeFileSync(ask, before.replace("## Options", "## Options\n\nI pick the first one.\n"));
  const answered = await runPromise(readPagesBack(dir));
  expect("an edited question is left as it was, with the command that answers it",
    answered.questions.length === 1 && /only a person decides/.test(answered.questions[0].why)
    && /^naive decide \S+ --by <your name>/.test(answered.questions[0].hint) && !answered.read.length,
    JSON.stringify(answered.questions));
  expect("nothing of the question's own record changed", readFileSync(ask, "utf8").includes("I pick the first one."));
  expect("a question page says in words that editing it does not answer it", before.includes("Editing this page does not answer it"));

  // A section bound to the venture record: the business's own record takes no write of its own, so each field goes
  // through the view route that owns it (packages/naive/src/engine/venture-views.ts). The business plan's industry
  // is still venture.json industry.label, so it writes foundation/industry. Its competence section now reads the
  // value proposition's advantage, which this example does not hold, so the page does not write core.competence.
  // A field no view owns is refused by name, which is how id, name, phase, owner and status stay out of reach.
  writeFileSync(ask, before);
  const competenceBefore = String((record("venture.json").core as { competence?: string }).competence);
  writeFileSync(page, readFileSync(page, "utf8")
    .replace("Sports and Recreation Instruction", "Strength coaching for parents")
    .replace("## Organization and management: legal structure\n\nllc", "## Organization and management: legal structure\n\ns-corp"));
  const venture = await runPromise(readPagesBack(dir, { dryRun: true }));
  const bound = venture.read.find((r) => r.kind === "business-plan");
  expect("each edited field of the venture record goes through the view route that owns it",
    JSON.stringify((bound?.written ?? []).map((w) => `${w.route} (${w.fields.join(",")})`).sort())
      === JSON.stringify(["foundation/industry (industry.label)"]),
    (bound?.written ?? []).map((w) => `${w.route} (${w.fields.join(",")})`).join(" / "));
  expect("a field of the venture record no view owns is refused by name, and nothing of it is written",
    (bound?.refused ?? []).some((x) => /no route writes form\.legal_form of the business's own record/.test(x.why))
    && !(bound?.written ?? []).some((w) => w.fields.includes("form.legal_form")),
    JSON.stringify(bound?.refused ?? []));
  const wroteVenture = await runPromise(readPagesBack(dir));
  expect("a real run writes the industry view live, so the business's own record is written through the router",
    (wroteVenture.read.find((r) => r.kind === "business-plan")?.written ?? []).every((w) => !w.draft)
    && (record("venture.json").industry as { label?: string }).label === "Strength coaching for parents"
    && String((record("venture.json").core as { competence?: string }).competence) === competenceBefore,
    JSON.stringify(record("venture.json").industry));
  expect("the field no view owns is as it was: no page can reach it",
    (record("venture.json").form as { legal_form?: string }).legal_form === "llc");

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

  // The read-back runs before naive watch and before naive sync push (section 4.2): an edit is a write in the
  // person's name before anything counts the records as changed by nobody, or sends them to the store.
  writeFileSync(budget, readFileSync(budget, "utf8").replace("so the budget starts in April.", "so the budget starts in April. Maya reads it on a Monday."));
  const listed = naive("watch", "--list", "--venture", dir);
  // naive watch exits 1 when it finds a record nothing explains, which the example has of its own, so its exit code
  // says nothing about the read-back.
  expect("naive watch --list reads the pages first and writes nothing, because --list writes nothing",
    /naive render folders --read:.*1 record to write/.test(listed.stdout)
    && !String(record("finance/budget/fy2026-base.json").note).includes("on a Monday"), listed.stdout.split("\n")[0]);
  const watched = naive("watch", "--once", "--venture", dir);
  expect("naive watch reads the pages back, so the edit is a write in the person's name and not a change nobody explains",
    String(record("finance/budget/fy2026-base.json").note).includes("on a Monday")
    && !/unattributed-finance-budget/.test(watched.stdout), watched.stdout.split("\n").slice(0, 2).join(" / "));
  writeFileSync(budget, readFileSync(budget, "utf8").replace("Maya reads it on a Monday.", "Maya reads it on a Friday."));
  const pushed = naive("sync", "push", "--venture", dir);
  expect("naive sync push reads the pages back first, so the push carries the records and not a stale page",
    String(record("finance/budget/fy2026-base.json").note).includes("on a Friday")
    && /naive render folders --read:/.test(pushed.stdout), pushed.stdout.split("\n").slice(0, 2).join(" / "));
  const status = naive("sync", "status", "--venture", dir);
  expect("naive sync status reads nothing back: it is a read of where this copy stands", !/naive render folders --read:/.test(status.stdout), status.stdout.split("\n")[0]);

  // The watch reads back on every tick, not only before it starts: an edit made while it runs is a write in the
  // person's name at the next tick, before that tick's scan (packages/naive/src/interfaces/watch-folders.ts).
  const watcher = spawn(process.execPath, [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "watch", "--every", "1 second", "--venture", dir], { stdio: ["ignore", "pipe", "pipe"] });
  let heard = "";
  watcher.stdout.on("data", (b: Buffer) => { heard += b.toString(); });
  watcher.stderr.on("data", (b: Buffer) => { heard += b.toString(); });
  const until = async (ok: () => boolean, ms: number): Promise<boolean> => {
    for (const end = Date.now() + ms; Date.now() < end; await new Promise((r) => setTimeout(r, 200))) if (ok()) return true;
    return ok();
  };
  try {
    // The first tick has read and scanned once the example's own unattributed records are filed, or after a pause.
    await new Promise((r) => setTimeout(r, 4000));
    writeFileSync(budget, readFileSync(budget, "utf8").replace("Maya reads it on a Friday.", "Maya reads it on a Sunday."));
    const tick = await until(() => String(record("finance/budget/fy2026-base.json").note).includes("on a Sunday"), 20000);
    expect("naive watch --every reads an edit made while it runs back into the records at the next tick", tick, heard.split("\n").slice(-4).join(" / "));
    await until(() => /naive render folders --read:/.test(heard), 10000);
    expect("the tick names the read-back, and the scan files no decision about the person's edit",
      /naive render folders --read:.*1 record written/.test(heard) && !/finance\/budget\/fy2026-base\.json/.test(heard), heard.split("\n").slice(-4).join(" / "));
  } finally {
    watcher.kill();
  }
} finally {
  rmSync(base, { recursive: true, force: true });
}

console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
