// Breaks check-patterns on copies (EE-268). Each case copies the pattern library, the Venture Anatomy Matrix, the
// business model vocabulary and the references files into a small EE_ROOT, breaks one rule, and expects the check to
// name it. The repository passes.
//
//   node packages/naive/src/checks/check-patterns-test.ts

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { PatternCatalog } from "../records/types/records.d.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
const CHECK = join(repo, "packages/naive/src/checks/check-patterns.ts");
const CATALOG = "packages/naive/library/patterns/st-gallen-business-models.json";
const VOCAB = "packages/naive/src/records/vocab/business-models.json";
const ANATOMY = "packages/naive/src/functions/strategy/venture-anatomy.json";
const LAYERS = "packages/naive/src/records/layers";
const REFERENCES = readdirSync(join(repo, LAYERS)).map((l) => `${LAYERS}/${l}/references/references.json`).filter((f) => existsSync(join(repo, f)));
const COPIED = [CATALOG, VOCAB, ANATOMY, ...REFERENCES];
type Vocab = { catalog: string; extras: { id: string }[] };

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "check-patterns-test-"));
const run = (env: Record<string, string> = {}) => {
  const r = spawnSync(process.execPath, [CHECK], { encoding: "utf8", env: { ...process.env, ...env } });
  return { status: r.status, out: r.stdout + r.stderr };
};
const original = JSON.parse(readFileSync(join(repo, CATALOG), "utf8")) as PatternCatalog;
const vocab = JSON.parse(readFileSync(join(repo, VOCAB), "utf8")) as Vocab;

let n = 0;
/** A copy of the repository's files with the catalog (and, if given, the vocabulary) changed, run through the check. */
function broken(change: (_c: PatternCatalog) => void, changeVocab?: (_v: Vocab) => void) {
  const root = join(tmp, `r-${++n}`);
  for (const f of COPIED) { mkdirSync(dirname(join(root, f)), { recursive: true }); cpSync(join(repo, f), join(root, f)); }
  const c = structuredClone(original); change(c);
  writeFileSync(join(root, CATALOG), JSON.stringify(c, null, 2) + "\n");
  if (changeVocab) { const v = structuredClone(vocab); changeVocab(v); writeFileSync(join(root, VOCAB), JSON.stringify(v, null, 2) + "\n"); }
  return run({ EE_ROOT: root });
}
const block = (c: PatternCatalog, id: string) => {
  const b = c.blocks.find((x) => x.id === id);
  if (!b) throw new Error(`no block ${id} in the catalog`);
  return b;
};
const fails = (name: string, change: (_c: PatternCatalog) => void, says: RegExp, changeVocab?: (_v: Vocab) => void) => {
  const r = broken(change, changeVocab);
  t(name, r.status === 1 && says.test(r.out), r);
};

const clean = run();
t("the repository's pattern library passes with 55 St. Gallen blocks", clean.status === 0 && /st-gallen-business-models \(55 blocks\)/.test(clean.out), clean);
t("the copy passes unchanged", broken(() => {}).status === 0);

fails("an unknown field fails the schema", (c) => { Object.assign(block(c, "subscription"), { text: "x" }); }, /additional|text/i);
fails("a catalog whose id is not its file name", (c) => { c.id = "other"; }, /id other is not the file's name/);
fails("a block id listed twice", (c) => { c.blocks.push(structuredClone(block(c, "freemium"))); }, /block freemium is listed twice/);
fails("requires naming a block the catalog lacks", (c) => { block(c, "freemium").requires = ["no-such-block"]; }, /freemium requires no-such-block, which is not a block in this catalog/);
fails("conflicts naming a block the catalog lacks", (c) => { block(c, "freemium").conflicts = ["no-such-block"]; }, /freemium conflicts no-such-block, which is not a block/);
fails("a block that conflicts with itself", (c) => { block(c, "auction").conflicts = ["auction"]; }, /auction conflicts itself/);
fails("a one-sided conflict", (c) => { block(c, "pay-per-use").conflicts = []; }, /flat-rate conflicts with pay-per-use, but pay-per-use does not conflict with flat-rate/);
fails("a block that requires a block it conflicts with", (c) => { block(c, "flat-rate").requires = ["pay-per-use"]; }, /flat-rate requires pay-per-use, which it conflicts with/);
fails("a slot that is not a sub-matrix of the matrix", (c) => { block(c, "subscription").slot.submatrix = "pricing"; }, /subscription fills pricing, which is not a sub-matrix/);
fails("a source that is not a reference id", (c) => { c.source = "no-such-reference"; }, /source no-such-reference is not a reference id/);
fails("a standard ref that is not a reference id", (c) => { c.standard.ref = "no-such-standard"; }, /standard ref no-such-standard is not a reference id/);
fails("a pointer ref that is not a reference id", (c) => { block(c, "license").pointer.ref = "no-such-book"; }, /license pointer ref no-such-book is not a reference id/);
fails("an instance ref that is not a reference id", (c) => { block(c, "license").instances = [{ name: "Acme", note: "a note", ref: "no-such-source" }]; }, /license instance Acme ref no-such-source is not a reference id/);
fails("a vocabulary that names a catalog the library lacks", () => {}, /catalog packages\/naive\/library\/patterns\/gone.json is not a catalog/, (v) => { v.catalog = "packages/naive/library/patterns/gone.json"; });
fails("a vocabulary extra that repeats a block id", () => {}, /extra subscription repeats a block id/, (v) => { v.extras.push({ id: "subscription" }); });

rmSync(tmp, { recursive: true, force: true });
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("check-patterns: all cases pass");
