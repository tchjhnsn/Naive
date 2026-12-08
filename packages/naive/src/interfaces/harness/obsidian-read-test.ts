// Tests reading Obsidian edits back into records (packages/naive/src/interfaces/harness/obsidian-read.ts) on a copy of
// the coaching example: an untouched mirror reads back nothing, an edited bound sentence, table cell and written
// section become writes as the person, a row added to a table is refused, and a real run writes the records, the
// document's passages and their provenance.

import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mirrorVenture, writeMirror } from "./obsidian.ts";
import { runPromise } from "../../core/effect/run.ts";
import { documentEdits, readBack, sectionsOfNote } from "./obsidian-read.ts";
import { catalog, passagesFrom } from "../../engine/documents.ts";

const root = new URL("../../../../..", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
  if (!ok) failed++;
};

const tmp = mkdtempSync(join(tmpdir(), "naive-obsidian-read-"));
try {
  cpSync(join(root, "packages/naive/src/records/examples/coaching"), join(tmp, "ws"), { recursive: true });
  const dir = join(tmp, "ws/ventures/steadfast");
  const { id, files } = mirrorVenture(dir);
  const mirror = writeMirror(join(tmp, "vault"), id, files);

  expect("an untouched mirror reads back nothing", (await runPromise(readBack(dir, mirror, { dryRun: true }))).length === 0);

  const planPath = join(mirror, "01 Strategy/Business plan.md");
  const plan = readFileSync(planPath, "utf8");
  const edited = plan
    .replace(/_Not written yet\. Write, in a few paragraphs and last of all[^\n]*_/, "Steadfast Coaching helps busy parents get strong again.\n\nWe ask for nothing yet.")
    .replace("I stopped training after the kids,", "After the kids I stopped training,")
    .replace(/(\[\[05 Service delivery\/Records\/Service offers\/Monthly Coaching\\\|Monthly Coaching\]\] \|[^|]*\| )189( \|)/, "$1199$2");
  expect("the test's three edits all landed in the note", edited !== plan && edited.includes("We ask for nothing yet.") && edited.includes("After the kids") && / 199 \| USD/.test(edited));
  writeFileSync(planPath, edited);

  const dry = await runPromise(readBack(dir, mirror, { dryRun: true }));
  const planResult = dry.find((r) => r.kind === "business-plan");
  const routes = (planResult?.written ?? []).map((w) => `${w.route} (${w.fields.join(",")})`).sort();
  expect("only the edited document reads back", dry.length === 1 && !!planResult && planResult.refused.length === 0);
  expect("a bound sentence, a table cell and a written section become writes", JSON.stringify(routes) === JSON.stringify([
    "documents/business-plan (executive-summary)",
    "foundation/problem (statement)",
    "service-delivery/offers/monthly-coaching (price)",
  ]));
  expect("a dry run writes nothing", JSON.parse(readFileSync(join(dir, "service-delivery/offers/monthly-coaching.json"), "utf8")).price === 189);

  // A row added to a table has no one record to go to, so it is refused and named.
  const offers = sectionsOfNote(edited).get("offers") ?? "";
  const lastRow = offers.trim().split("\n").filter((l) => l.startsWith("|")).at(-1) ?? "";
  const withRow = edited.replace(lastRow, `${lastRow}\n| Extra | A new offer | 10 | USD | one-time | offered |`);
  const read = (from: string) => {
    const f = join(dir, from);
    try { return [{ path: from, body: from.endsWith(".md") ? readFileSync(f, "utf8") : JSON.parse(readFileSync(f, "utf8")) as unknown }]; } catch { return []; }
  };
  const refused = documentEdits(catalog(), "business-plan", withRow, read).refused;
  expect("a row added to a table is refused with what to do instead", refused.some((r) => /row was added or removed/.test(r.why)));

  // Two notes that set one field to different words are both refused; the one-pager reads the problem statement too.
  const pagerPath = join(mirror, "01 Strategy/One-pager.md");
  const pager = readFileSync(pagerPath, "utf8");
  writeFileSync(pagerPath, pager.replace("I stopped training after the kids,", "Since the kids I stopped training,"));
  const clash = await runPromise(readBack(dir, mirror, { dryRun: true }));
  expect("two notes that change one field differently are both refused", clash.filter((r) => r.refused.some((x) => /another note changes statement/.test(x.why))).length === 2);
  writeFileSync(pagerPath, pager);

  const real = await runPromise(readBack(dir, mirror));
  const written = real.find((r) => r.kind === "business-plan");
  expect("a real run writes each record once, live, as the person", !!written && written.written.length === 3 && written.written.every((w) => !w.draft) && written.failed.length === 0);
  expect("the price is a number in the record", JSON.parse(readFileSync(join(dir, "service-delivery/offers/monthly-coaching.json"), "utf8")).price === 199);
  expect("the problem statement is the person's words", (JSON.parse(readFileSync(join(dir, "foundation/problem.json"), "utf8")) as { statement: string }).statement.startsWith("After the kids I stopped training,"));
  const passages = passagesFrom(readFileSync(join(dir, "documents/business-plan.md"), "utf8"));
  expect("the written section is kept as Markdown in the document's passages", passages.get("executive-summary") === "Steadfast Coaching helps busy parents get strong again.\n\nWe ask for nothing yet.");
  const log = readFileSync(join(dir, "provenance.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as { entity?: string; agent?: { kind?: string; via?: string } });
  expect("each write has its provenance line, by the person through Obsidian", ["service-delivery/offers/monthly-coaching.json", "foundation/problem.json", "documents/business-plan.md"].every((p) => log.some((l) => l.entity === p && l.agent?.kind === "person" && l.agent.via === "obsidian")));

  // Mirrored again, the business reads back nothing: the edits are the records now.
  writeMirror(join(tmp, "vault"), id, mirrorVenture(dir).files);
  expect("a fresh mirror after the read-back reads back nothing", (await runPromise(readBack(dir, mirror, { dryRun: true }))).length === 0);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failed) {
  console.log(`${failed} test(s) failed`);
  process.exit(1);
}
