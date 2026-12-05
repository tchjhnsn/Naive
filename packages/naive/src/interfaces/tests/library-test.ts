// Tests the reference library end to end on a small business folder written here: the CSV parser, the import
// (party records through writeRecord, the SQLite index), full-text search, the data room and its gaps, and the
// /library endpoints. No dataset is needed. Run: node packages/naive/src/interfaces/tests/library-test.ts
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseCsv } from "../../engine/library/source.ts";
import { importBusiness } from "../../engine/library/import.ts";
import { loadCompany, openIndex, search } from "../../engine/library/index-db.ts";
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
  const r = importBusiness(to, biz, { texts: true });
  assert.equal(r.id, "acme");
  assert.equal(r.counts.texts, 1);
  const party = JSON.parse(readFileSync(join(to, "parties", "acme.json"), "utf8"));
  assert.deepEqual(party, { id: "acme", kind: "organization", name: "ACME CORP", identifiers: [{ scheme: "SEC CIK", value: "42" }] });
  assert.match(readFileSync(join(to, "provenance.jsonl"), "utf8"), /parties\/acme\.json/);

  // Re-importing replaces the company and does not double its rows.
  importBusiness(to, biz, { texts: true });
  const db = openIndex(to, { readOnly: true });
  const hits = search(db, "reusable rockets");
  assert.equal(hits.length, 1, "stemmed: rockets finds rocket, once");
  assert.equal(hits[0].kind, "document");
  assert.equal(search(db, 'ac"me(').length, search(db, "acme").length, "punctuation is stripped, never query syntax");
  assert.equal(search(db, "acm")[0]?.kind, "company", "the last word matches as a prefix");

  const src = loadCompany(db, "acme");
  assert.ok(src);
  const room = dataRoom(src);
  assert.equal(room.overview.stats[0].label, "revenue, FY2024");
  assert.equal(room.overview.stats[2].value, "$5.0B");
  assert.equal(room.functions.length, 13);
  const income = renderDocument(src, "income-statement");
  assert.ok(income && income.blocks[0].type === "table" && income.blocks[0].columns[0] === "FY2024");
  assert.ok(room.gaps.some((g) => g.document === "board-and-officers"), "no people.csv shows Board and officers as a gap");
  db.close();

  // The endpoints answer from NAIVE_LIBRARY_DIR and say so when it is not set.
  const { libraryRoute } = await import("../api/library.ts");
  delete process.env.NAIVE_LIBRARY_DIR;
  assert.equal(libraryRoute("/library/companies", new URLSearchParams())?.[0], 404);
  process.env.NAIVE_LIBRARY_DIR = to;
  assert.equal(libraryRoute("/ventures", new URLSearchParams()), null);
  assert.equal(libraryRoute("/library/companies/acme", new URLSearchParams())?.[0], 200);
  assert.equal(libraryRoute("/library/search", new URLSearchParams({ q: "widgets", kind: "nope" }))?.[0], 422);
  const t = libraryRoute("/library/companies/acme/texts/d1", new URLSearchParams())?.[1] as { result: { text: string } };
  assert.match(t.result.text, /orbital launch/);
  assert.equal(libraryRoute("/library/companies/acme/measures", new URLSearchParams())?.[0], 422);
  console.log("library-test: ok");
} finally { rmSync(root, { recursive: true, force: true }); }
