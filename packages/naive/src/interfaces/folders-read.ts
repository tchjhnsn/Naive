// Reads a person's edits to the pages of the business folder back into the records (docs/design/
// PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 4.2 and section 9 row 4). The pages are rendered from the
// records (packages/naive/src/interfaces/folders.ts) and are not where a record sits, so an edit to a page becomes a
// write through the router in the person's name, under the gate, the one-writer rule and provenance like any other
// write. It is the Obsidian read-back's own matching (packages/naive/src/interfaces/harness/obsidian-read.ts,
// EE-282), over the folder's pages instead of a vault's notes: the same sections, the same comparison against what
// the records render now, the same one write per record, and the same refusals.
//
//   naive render folders --read [--dry-run] [--json]
//   node packages/naive/src/interfaces/folders-read.ts <venture dir> [--dry-run] [--json]
//
// Which files it reads: the pages the last render wrote, as `.naive/folders.json` names them, and of those the ones
// whose words are no longer the ones it left there, which the marker records as a sha256. That is what tells a page
// a person edited from a page the records have moved past, because the two look the same from the records' side. A
// file a person added to a function folder is theirs and is never read as a page, and a page a person deleted is
// written again by the next render.
//
// What an edit becomes, page by page:
//   a document page    the writes the Obsidian read-back makes: a bound sentence to its record's field, a table cell
//                      to the field of the record its row names, a written section or a filled hole to the
//                      document's own passages. A row added or removed, and a text section reading several records,
//                      are refused with what to do instead, exactly as they are in a vault.
//   a question page    refused, with the `naive decide` command to run. Only a person decides, and a decision names
//                      who decided it, which a page edit cannot say: the file holds no name, so an answer read out
//                      of it would be an answer in nobody's name. The question is not touched either way.
//
// A page that says nothing about what it renders is left alone, because nothing says which records it is made of.
// A page the marker names with no sha has no recorded version, so an edit to it cannot be told from a record that
// moved: it is not read back, and the report says to render the folder first.
//
// A record that changed is rendered again before the run ends, so every page that reads it shows what the person
// wrote. Inside one run no page writes its old words over another's edit either, because every page is matched
// against the records as they stood before any write. A person who edits a page the records have already moved past
// writes their own words over the newer record, which is a person's write and is recorded as one.
//
// Not built: an edit to a section bound to the venture record. No route takes a write to `venture.json`, so such an
// edit is reported as not written and the page is left as it is; the mission, the competence and the tagline have a
// route of their own (`foundation/core`), which writes only those fields and confirms each statement a person names,
// and the industry has none at all. Also not built: keeping a person's attempted answer to a question anywhere but
// their editor and git, since the next render over a record that changed writes the question back over the page.
//
// The reading half (planPageEdits) is an Effect over VentureFs and writes nothing; readPagesBack is one Effect too,
// which writes the records through the router. Both run only where a command begins: this module's own command line
// and `naive render folders --read`, on a runtime built for the business they name (`runVenture`), so their spans
// belong to that business and are disposed with it.

import { Effect } from "effect";
import { join } from "node:path";
import { VentureFs } from "../core/effect/fs.ts";
import { runVenture } from "../core/effect/run.ts";
import { Refused } from "../core/effect/errors.ts";
import { layoutOf } from "../core/venture-paths.ts";
import { catalog as documentCatalog } from "../engine/documents.ts";
import { kindOfNote, readNotesBack, type Note, type ReadBack } from "./harness/obsidian-read.ts";
import { decisionOfPage, lastPages, lastRun, pageSha, renderFolders } from "./folders.ts";
import type { DocumentCatalog } from "../records/types/records.d.ts";

/** How a page edit reaches the records: the provenance line says the person wrote it through the business folder. */
export const VIA = "folders";

/** A question page a person edited, which answers nothing: the question, why, and the command that answers it. */
export type Question = { page: string; id: string; why: string; hint: string };
/** What the pages hold that the records do not, before anything is written. */
export type Plan = { folder: string; pages: number; notes: Note[]; questions: Question[]; unrecorded: string[] };
/** What one read of the folder found and did, with the pages the render then brought up to the records. */
export type PagesRead = Plan & { read: ReadBack[]; rendered: string[] };

/**
 * The pages a person edited, found by comparing each page with the words the last render left on it, which the
 * marker records as a sha256. It writes nothing. Refused on any layout but hidden, where the pages are.
 *
 * The marker is what makes this safe. A page and the records disagree for two reasons, and no comparison between
 * them tells the two apart: the person edited the page, or a record moved and the page has not been rendered since.
 * The sha says which. Without it a stale page would be read as an edit, and its old words written back over the
 * record that moved.
 */
export const planPageEdits = Effect.fn("planPageEdits")(function* (dir: string) {
  const fs = yield* VentureFs;
  const layout = layoutOf(dir);
  if (layout !== "hidden") return yield* Effect.fail(new Refused({
    rule: "layout-not-hidden",
    message: `${dir} is on the ${layout} layout, where the records are the folder a person opens, so it has no rendered page to read back`,
    hint: "Move it with naive upgrade --layout hidden and render the folders with naive render folders.",
  }));
  const left = yield* lastPages(dir);
  const notes: Note[] = [];
  const questions: Question[] = [];
  const unrecorded: string[] = [];
  let seen = 0;
  for (const path of yield* lastRun(dir)) {
    const file = join(dir, path);
    // A page a person deleted is written again by the next render.
    if (!(yield* fs.exists(file))) continue;
    seen++;
    const was = left.get(path);
    if (was === undefined) { unrecorded.push(path); continue; }
    const text = yield* fs.readText(file);
    if (pageSha(text) === was) continue; // The words the render left: nobody edited this page.
    const kind = kindOfNote(text);
    if (kind !== null) { notes.push({ document: path, kind, text }); continue; }
    const id = decisionOfPage(text);
    if (id === null) continue;
    questions.push({
      page: path, id,
      why: "editing a question does not answer it: only a person decides, and a decision names who decided it, which this file does not say",
      hint: `naive decide ${id} --by <your name> --answer <your answer>`,
    });
  }
  return { folder: dir, pages: seen, notes, questions, unrecorded };
});

/**
 * Reads the business folder's pages back into its records: each document page's edits become writes through the
 * router as the person, one per record, and each edited question page is refused with the command that answers it.
 * With `dryRun`, nothing is written and the writes are listed.
 *
 * A record that changed is then rendered again, over every page that reads it, because several pages read one record
 * and the rest of them now say what it said before: left as they are, a later read would write those words back over
 * the person's edit. A run that wrote nothing, or whose every write the gate held as a draft, changed no record and
 * renders nothing, so a refused edit stays on the page until a record it reads changes.
 */
export const readPagesBack = Effect.fnUntraced(function* (dir: string, { dryRun = false, catalog = documentCatalog(), plan }: { dryRun?: boolean; catalog?: DocumentCatalog; plan?: Plan } = {}) {
  const found = plan ?? (yield* planPageEdits(dir));
  const read = found.notes.length ? yield* readNotesBack(dir, found.notes, { dryRun, catalog, via: VIA }) : [];
  const landed = read.some((x) => x.written.some((w) => !w.draft));
  const rendered = dryRun || !landed ? [] : (yield* renderFolders(dir)).wrote;
  return { ...found, read, rendered } satisfies PagesRead;
});

/** What one read did, as a person reads it: what was written, what was refused, and what to do about it. */
export function report(r: PagesRead, { dryRun = false }: { dryRun?: boolean } = {}): string[] {
  const writes = r.read.reduce((n, x) => n + x.written.length, 0);
  const out = [`naive render folders --read: ${r.pages} ${r.pages === 1 ? "page" : "pages"} read, ${writes} ${writes === 1 ? "record" : "records"} ${dryRun ? "to write" : "written"}${r.questions.length ? `, ${r.questions.length} ${r.questions.length === 1 ? "question" : "questions"} left as it was` : ""}${r.rendered.length ? `, ${r.rendered.length} ${r.rendered.length === 1 ? "page" : "pages"} rendered again` : ""}.`];
  for (const x of r.read) {
    for (const w of x.written) out.push(`  ${x.document}: ${w.route} (${w.fields.join(", ")})${w.draft ? ", held as a draft for a person" : ""}`);
    for (const f of x.failed) out.push(`  ${x.document}: not written, ${f.route}: ${f.error}`);
    for (const s of x.refused) out.push(`  ${x.document}: ${s.section} is left as it was, because ${s.why}`);
  }
  for (const q of r.questions) out.push(`  ${q.page}: ${q.why}. Run \`${q.hint}\`.`);
  if (r.unrecorded.length) out.push(`  ${r.unrecorded.length} ${r.unrecorded.length === 1 ? "page has" : "pages have"} no recorded version, so an edit to ${r.unrecorded.length === 1 ? "it" : "them"} cannot be told from a record that moved: run \`naive render folders\` first.`);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith("--"));
  if (!dir) {
    console.error("usage: node packages/naive/src/interfaces/folders-read.ts <venture dir> [--dry-run] [--json]");
    process.exit(2);
  }
  const dryRun = args.includes("--dry-run");
  // The command is where the read-back runs, on a runtime built for this business, so its spans go to this
  // business's trace files and are disposed with it; a refusal prints there as one line.
  const r = await runVenture(dir, readPagesBack(dir, { dryRun }));
  if (r) {
    // The pages themselves are on disk, so --json names each one it read and leaves its words out.
    if (args.includes("--json")) console.log(JSON.stringify({ ...r, notes: r.notes.map((n) => ({ page: n.document, kind: n.kind })) }, null, 2));
    else for (const line of report(r, { dryRun })) console.log(line);
  }
}
