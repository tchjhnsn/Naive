// Breaks check-target on copies (EE-266). Each case writes a small venture with a business target that passes, breaks
// one rule, and expects the check to name it. The venture that is not broken passes.
//
//   node packages/naive/src/checks/check-target-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { TargetArchitecture } from "../records/types/records.d.ts";

const CHECK = new URL("./check-target.ts", import.meta.url).pathname;
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "check-target-test-"));

const business = (): TargetArchitecture => ({
  level: "business",
  parts: [
    { id: "add-on-revenue", slot: { anatomy: "business-model" }, value: "A cheap base with paid extras.", origin: { kind: "adopted", block: "st-gallen-business-models/add-on" }, accepted_by: "Torian", accepted_at: "2026-11-29T00:00:00Z" },
    { id: "small-teams", slot: { anatomy: "customer", cell: "segment" }, value: "Founding teams of one to five.", origin: { kind: "original" } },
    { id: "first-goal", slot: { record: "foundation/goals/first-ten" }, origin: { kind: "original" } },
  ],
  concept_of_operations: { id: "concept-of-operations", slot: { record: "foundation/telos" }, origin: { kind: "original" }, accepted_by: "Torian", accepted_at: "2026-11-29T00:00:00Z" },
});
const product = (): TargetArchitecture => ({
  level: "product", product: "shop", parent: "foundation/target",
  parts: [{ id: "next-day", slot: { product_anatomy: "promise_delivery" }, value: "Orders arrive the next day.", origin: { kind: "original" } }],
});

let n = 0;
/** A venture with the passing targets, each file replaced or removed as the case says, checked with --json. */
const run = (files: Record<string, unknown | null> = {}) => {
  const dir = join(tmp, `v${n++}`);
  const all: Record<string, unknown | null> = {
    "venture.json": { id: "v", name: "V", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["strategy"] },
    "people/people.json": { venture: "v", mode: "solo", people: [{ id: "founder", name: "Torian", role: "founder" }] },
    "foundation/telos.json": { purpose: "x" },
    "foundation/goals/first-ten.json": { id: "first-ten", statement: "Ten paying teams" },
    "products/shop.json": { id: "shop", name: "Shop" },
    "foundation/target/business.json": business(),
    "foundation/target/products/shop.json": product(),
    ...files,
  };
  for (const [f, v] of Object.entries(all)) {
    if (v === null) continue;
    mkdirSync(dirname(join(dir, f)), { recursive: true });
    writeFileSync(join(dir, f), typeof v === "string" ? v : JSON.stringify(v, null, 2));
  }
  const r = spawnSync(process.execPath, [CHECK, dir, "--json"], { encoding: "utf8" });
  let errors: string[] = [];
  try { errors = (JSON.parse(r.stdout) as { errors: string[] }).errors; } catch { errors = [r.stdout + r.stderr]; }
  return { status: r.status, errors, text: errors.join("\n") };
};
const breaks = (name: string, files: Record<string, unknown | null>, says: RegExp) => {
  const r = run(files);
  t(name, r.status === 1 && says.test(r.text), r);
};
const withPart = (i: number, over: Record<string, unknown>) => { const b = business(); b.parts[i] = { ...b.parts[i], ...over } as TargetArchitecture["parts"][number]; return b; };

try {
  const good = run();
  t("a business target and a product target that keep every rule pass", good.status === 0 && good.errors.length === 0, good);
  t("a venture with no target passes, since a target is written when a person accepts its first part",
    run({ "foundation/target/business.json": null, "foundation/target/products/shop.json": null }).status === 0);

  breaks("a target that does not match the schema fails", { "foundation/target/business.json": { level: "business" } }, /parts/);
  breaks("a product target in the business file fails", { "foundation/target/business.json": { ...product() } }, /its level is product, but the file is the business target/);
  breaks("a product target naming another product than its file fails", { "foundation/target/products/shop.json": { ...product(), product: "cart" } }, /names product cart, not shop/);
  breaks("a product target with no product card fails", { "products/shop.json": null }, /has no product shop/);
  breaks("a product target with no business target to nest under fails", { "foundation/target/business.json": null }, /nests under the business target/);
  breaks("a sub-matrix the Venture Anatomy Matrix lacks fails", { "foundation/target/business.json": withPart(1, { slot: { anatomy: "weather" } }) }, /weather is not a sub-matrix/);
  breaks("a Product Anatomy column on the business target fails", { "foundation/target/business.json": withPart(1, { slot: { product_anatomy: "ready" } }) }, /only a product target has/);
  breaks("a Product Anatomy column the matrix lacks fails", { "foundation/target/products/shop.json": { ...product(), parts: [{ ...product().parts[0], slot: { product_anatomy: "vibes" } }] } }, /vibes is not a column/);
  breaks("a Venture Anatomy slot on a product target fails", { "foundation/target/products/shop.json": { ...product(), parts: [{ ...product().parts[0], slot: { anatomy: "customer" } }] } }, /only the business target has/);
  breaks("a linked record the venture does not hold fails", { "foundation/goals/first-ten.json": null }, /links foundation\/goals\/first-ten, which the venture does not hold/);
  breaks("a linked part that carries a value fails", { "foundation/target/business.json": withPart(2, { value: "copied words" }) }, /carries no value/);
  breaks("a part of a sub-matrix that says nothing and adopts nothing fails", { "foundation/target/business.json": withPart(1, { value: undefined }) }, /with no value/);
  breaks("an adopted block the library lacks fails", { "foundation/target/business.json": withPart(0, { origin: { kind: "adopted", block: "st-gallen-business-models/teleport" } }) }, /not a block of the pattern library/);
  breaks("an adopted block in another sub-matrix than the block fills fails", { "foundation/target/business.json": withPart(0, { slot: { anatomy: "customer" } }) }, /fills the business-model sub-matrix/);
  const conops = business();
  conops.concept_of_operations = { ...conops.concept_of_operations!, slot: { record: "foundation/goals/first-ten" } };
  breaks("a concept of operations that does not link the telos fails", { "foundation/target/business.json": conops }, /links the telos/);
  const twice = business();
  twice.parts.push({ ...twice.parts[1] });
  breaks("a part id used twice fails", { "foundation/target/business.json": twice }, /used twice/);
  breaks("a part accepted by a role fails", { "foundation/target/business.json": withPart(0, { accepted_by: "strategy-agent" }) }, /strategy-agent is a role, not a person/);
  breaks("a part accepted by someone the venture does not name fails", { "foundation/target/business.json": withPart(0, { accepted_by: "Mallory" }) }, /Mallory is not a person/);
  breaks("a part accepted with no one who accepted it fails the schema", { "foundation/target/business.json": withPart(1, { accepted_at: "2026-11-29T00:00:00Z" }) }, /accepted_by/);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
if (failed) { console.error(`\n${failed} failing`); process.exit(1); }
console.log("\nall passing");
