// The rules more than one products workflow asks, as Effect programs (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md),
// and the record helpers every products workflow module reads the business through. A rule only one workflow asks
// stays in that workflow's module, beside the step it settles.
//
// Nothing here writes a record. A code body is a rule, and a rule reports what it read
// (packages/naive/src/engine/workflow-module.ts), so a step that must write a record keeps its agent.

import { Effect } from "effect";
import { readJson, VentureFs } from "../../core/effect/fs.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import type { StepContext } from "../../engine/workflow-module.ts";
import type { Product, ProductCapability, Venture } from "../../records/types/records.d.ts";

/** The lifecycle phases in order, as venture.schema.json declares them (check-team.ts holds the same list). */
export const PHASES = ["discovery", "validation", "beachhead", "scale", "platform"];

/** Every JSON record directly in one logical folder of the business, each with its file name. Unreadable files are left out. */
export const recordsIn = Effect.fnUntraced(function* <T>(dir: string, folder: string) {
  const fs = yield* VentureFs;
  const at = ventureFile(dir, folder);
  if (!(yield* fs.exists(at))) return [] as { name: string; record: T }[];
  const out: { name: string; record: T }[] = [];
  for (const name of (yield* fs.list(at)).toSorted()) {
    if (!name.endsWith(".json")) continue;
    const record = yield* readJson(`${at}/${name}`).pipe(Effect.orElseSucceed((): unknown => null));
    if (record !== null && typeof record === "object") out.push({ name, record: record as T });
  }
  return out;
});

/** One record of the business by its logical path, or null when it is missing or is not a JSON object. */
export const readRecord = Effect.fnUntraced(function* <T>(dir: string, rel: string) {
  const fs = yield* VentureFs;
  const at = ventureFile(dir, rel);
  if (!(yield* fs.exists(at))) return null;
  const r = yield* readJson(at).pipe(Effect.orElseSucceed((): unknown => null));
  return r !== null && typeof r === "object" ? (r as T) : null;
});

/** The business's phase, or null when venture.json is missing or names none this list holds. */
export const phaseOf = Effect.fnUntraced(function* (dir: string) {
  const v = yield* readRecord<Venture>(dir, "venture.json");
  const phase: unknown = v?.phase;
  return typeof phase === "string" && PHASES.includes(phase) ? phase : null;
});

/** Whether a business at `phase` stands at `least` or later. A phase nobody recorded is later than nothing. Pure. */
export const atLeast = (phase: string | null, least: string): boolean => phase !== null && PHASES.indexOf(phase) >= PHASES.indexOf(least);

/** The product cards of the business: every products/<id>.json, which is where a card sits. */
export const productCards = Effect.fnUntraced(function* (dir: string) {
  return (yield* recordsIn<Product>(dir, "products")).map((p) => p.record);
});

/** The products and capabilities the business records as live, which is what "a product people use today" names. */
export const liveProducts = Effect.fnUntraced(function* (dir: string) {
  const products = (yield* productCards(dir)).filter((p) => p.status === "live");
  const capabilities = (yield* recordsIn<ProductCapability>(dir, "product/capabilities")).map((c) => c.record).filter((c) => c.status === "live");
  return { products, capabilities };
});

/** How what is live reads in a sentence. Pure. */
export const liveNamed = (live: { products: Product[]; capabilities: ProductCapability[] }): string =>
  [
    live.products.length ? `${live.products.length} live product${live.products.length === 1 ? "" : "s"} (${live.products.map((p) => p.id).join(", ")})` : "",
    live.capabilities.length ? `${live.capabilities.length} live capabilit${live.capabilities.length === 1 ? "y" : "ies"} (${live.capabilities.map((c) => c.id).join(", ")})` : "",
  ]
    .filter(Boolean)
    .join(" and ");

/** The test of "the venture has a product people use today", read from the product cards and the capabilities. */
export const aProductInUse = Effect.fn("aProductInUse")(function* (ctx: StepContext) {
  const live = yield* liveProducts(ctx.dir);
  if (live.products.length || live.capabilities.length) return { holds: true, why: `the business records ${liveNamed(live)}` };
  return { holds: false, why: "no product card and no capability is live, so nobody uses a product of this business yet" };
});
