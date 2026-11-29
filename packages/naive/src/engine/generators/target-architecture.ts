// Record generator for a target architecture (EE-266): the business target at foundation/target/business.json, or a
// product's at foundation/target/products/<product>.json. It drafts the target's own fields, the level, the product
// and the parent, and the parts it is handed with their acceptance dropped: only a person accepts a part
// (naive target accept <part> --by <person>), so a generated draft never carries accepted_by or accepted_at. A part
// with no origin is the maker's own idea (original). packages/naive/src/checks/check-target.ts checks the result
// across files (slots, links, adopted blocks, the parent). The draft goes to the write chain for the target's route,
// foundation/target or foundation/target/products/<product>.
import { cli, drop, questions, schemaOf, validate } from "./generate.ts";
import { BUSINESS_ROUTE, productRoute, unaccepted, type Part } from "../target-parts.ts";
import type { TargetArchitecture } from "../../records/types/records.d.ts";

export const record = "target-architecture";
const DERIVED = ["parent"];
export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q: { field: string }) => !DERIVED.includes(q.field)),
  derived: { parent: `${BUSINESS_ROUTE} on a product target, absent on the business target`, "parts[].accepted_by": "never: only a person accepts a part", "parts[].origin": "original unless given" } });

export function draft(a: Partial<TargetArchitecture>) {
  if (a.level !== "business" && a.level !== "product") return { ok: false, record, errors: ["a target is the business's (level business) or one product's (level product, with the product)"] };
  const product = a.level === "product" ? a.product : undefined;
  if (a.level === "product" && !product) return { ok: false, record, errors: ["a product target names its product"] };
  const part = (p: Part): Part => unaccepted({ ...p, origin: p.origin ?? { kind: "original" } });
  const rec = drop({ level: a.level, product, parent: product ? BUSINESS_ROUTE : undefined, parts: (a.parts ?? []).map(part),
    concept_of_operations: a.concept_of_operations ? part(a.concept_of_operations) : undefined }) as TargetArchitecture;
  const v = validate(record, rec);
  return { ok: v.ok, record, route: product ? productRoute(product) : BUSINESS_ROUTE, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
