// Tests the reference library end to end on a small business folder written here: the CSV parser, the import
// (party records through writeRecordEffect, the SQLite store), full-text search, the data room and its gaps, and the
// /library endpoints, which answer through the LibraryStore port whatever store is provided. No dataset is needed. Run: node packages/naive/src/interfaces/tests/library-test.ts
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Layer } from "effect";
import { runPromise } from "../../core/effect/run.ts";
import { parseCsv } from "../../engine/library/source.ts";
import { importBusiness } from "../../engine/library/import.ts";
import { SqliteLibrary } from "../../engine/library/index-db.ts";
import { LibraryStore, type LibraryStoreShape } from "../../engine/library/store.ts";
import { dataRoom, renderDocument } from "../../engine/library/data-room.ts";

const root = mkdtempSync(join(tmpdir(), "library-test-"));
try {
  assert.deepEqual(parseCsv('a,b\n1,"x, ""y"""\n2,\n'), [{ a: "1", b: 'x, "y"' }, { a: "2", b: "" }]);

  // A dataset laid out as full-records: <dataset>/full-records/businesses/<id>/, texts under <dataset>/full-records/texts/.
  const dataset = join(root, "dataset");
  const biz = join(dataset, "full-records", "businesses", "acme");
  mkdirSync(join(biz, "source"), { recursive: true });
  mkdirSync(join(dataset, "full-records", "texts", "d1"), { recursive: true });
  writeFileSync(join(dataset, "full-records", "texts", "d1", "text.txt"), "Acme makes reusable rocket widgets for orbital launch.");
  writeFileSync(join(biz, "manifest.json"), JSON.stringify({ business_id: "acme", entity_name: "ACME CORP", cik: "0000000042" }));
  writeFileSync(join(biz, "source", "submissions.json"), JSON.stringify({ name: "ACME CORP", tickers: ["ACME"], exchanges: ["Nasdaq"], addresses: { business: { city: "AUSTIN", stateOrCountry: "TX" } } }));
  writeFileSync(join(biz, "documents.csv"), "document_id,form,kind,filing_date,sec_url,title,text_path,role\nd1,10-K,annual-report,2025-03-01,https://sec.example/d1,10-K,full-records/texts/d1/text.txt,primary\n");
  writeFileSync(join(biz, "filings.csv"), "accession,form,filing_date,sec_url,description\n0001-25-1,10-K,2025-03-01,https://sec.example/f,Annual report\n");
  writeFileSync(join(biz, "measures.csv"), [
    "concept,label,unit,value,period_start,period_end,filed,form,accession,frame",
    "us-gaap:Revenues,Revenues,USD,1000,2024-01-01,2024-12-31,2025-03-01,10-K,0001-25-1,CY2024",
    "us-gaap:NetIncomeLoss,Net income,USD,100,2024-01-01,2024-12-31,2025-03-01,10-K,0001-25-1,CY2024",
    "us-gaap:Assets,Assets,USD,5000000000,,2024-12-31,2025-03-01,10-K,0001-25-1,CY2024Q4I",
  ].join("\n") + "\n");

  const to = join(root, "library");
  mkdirSync(to);
  const writing = SqliteLibrary(to);
  const r = await runPromise(importBusiness(to, biz, { texts: true }).pipe(Effect.provide(writing)));
  assert.equal(r.id, "acme");
  assert.equal(r.counts.texts, 1);
  const party = JSON.parse(readFileSync(join(to, "parties", "acme.json"), "utf8"));
  assert.deepEqual(party, { id: "acme", kind: "organization", name: "ACME CORP", identifiers: [{ scheme: "SEC CIK", value: "42" }] });
  assert.match(readFileSync(join(to, "provenance.jsonl"), "utf8"), /parties\/acme\.json/);

  // Re-importing replaces the company and does not double its rows.
  await runPromise(importBusiness(to, biz, { texts: true }).pipe(Effect.provide(writing)));
  const reading = <A, E>(f: (store: LibraryStoreShape) => Effect.Effect<A, E>) =>
    runPromise(Effect.gen(function* () { return yield* f(yield* LibraryStore); }).pipe(Effect.provide(SqliteLibrary(to, { readOnly: true }))));
  const hits = await reading((s) => s.search("reusable rockets"));
  assert.equal(hits.length, 1, "stemmed: rockets finds rocket, once");
  assert.equal(hits[0].kind, "document");
  assert.equal((await reading((s) => s.search('ac"me('))).length, (await reading((s) => s.search("acme"))).length, "punctuation is stripped, never query syntax");
  assert.equal((await reading((s) => s.search("acm")))[0]?.kind, "company", "the last word matches as a prefix");
  await assert.rejects(runPromise(Effect.gen(function* () { return yield* (yield* LibraryStore).companies(); }).pipe(Effect.provide(SqliteLibrary(join(root, "empty"), { readOnly: true })))),
    (e: { _tag?: string }) => e._tag === "NotFound", "a folder with no index fails NotFound when read");

  const src = await reading((s) => s.loadCompany("acme"));
  assert.ok(src);
  const room = dataRoom(src);
  assert.equal(room.overview.stats[0].label, "revenue, FY2024");
  assert.equal(room.overview.stats[2].value, "$5.0B");
  assert.equal(room.functions.length, 13);
  const income = renderDocument(src, "income-statement");
  assert.ok(income && income.blocks[0].type === "table" && income.blocks[0].columns[0] === "FY2024");
  assert.ok(room.gaps.some((g) => g.document === "board-and-officers"), "no people.csv shows Board and officers as a gap");

  // The endpoints answer from NAIVE_LIBRARY_DIR and say so when it is not set or holds no index.
  const { answer, libraryRoute } = await import("../api/library.ts");
  const get = (path: string, q: Record<string, string> = {}) => runPromise(libraryRoute(path, new URLSearchParams(q)));
  delete process.env.NAIVE_LIBRARY_DIR;
  assert.equal((await get("/library/companies"))?.[0], 404);
  process.env.NAIVE_LIBRARY_DIR = join(root, "empty");
  assert.equal((await get("/library/companies"))?.[0], 404, "a folder with no index serves nothing");
  process.env.NAIVE_LIBRARY_DIR = to;
  assert.equal(await get("/ventures"), null);
  assert.equal((await get("/library/companies/acme"))?.[0], 200);
  assert.equal((await get("/library/search", { q: "widgets", kind: "nope" }))?.[0], 422);
  const t = (await get("/library/companies/acme/texts/d1"))?.[1] as { result: { text: string } };
  assert.match(t.result.text, /orbital launch/);
  assert.equal((await get("/library/companies/acme/measures"))?.[0], 422);

  // The endpoints know only the port: any store provided answers them, so another database is one more layer.
  const none = Effect.succeed(null);
  const stub: LibraryStoreShape = {
    writeCompany: () => Effect.succeed({}), loadCompany: () => none, people: () => Effect.succeed([]), search: () => Effect.succeed([]),
    documentText: () => none, sources: () => Effect.succeed([]),
    companies: () => Effect.succeed([{ id: "stub", name: "STUB INC", tickers: "", naics: "", naicsTitle: "", region: "", firstFiled: "", lastFiled: "", filings: 0, documents: 0, measures: 0, facts: 0, people: 0 }]),
  };
  const fromStub = (path: string) => runPromise(answer(path, new URLSearchParams()).pipe(Effect.provide(Layer.succeed(LibraryStore, stub))));
  const listed = (await fromStub("/library/companies"))[1] as { result: { id: string }[] };
  assert.deepEqual(listed.result.map((c) => c.id), ["stub"]);
  assert.equal((await fromStub("/library/companies/acme"))[0], 404, "the stub has no acme, whatever the SQLite file holds");
  console.log("library-test: ok");
} finally { rmSync(root, { recursive: true, force: true }); }
