// The rules more than one finance workflow asks, as Effect programs (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md),
// and the record helpers every finance workflow module reads the business through. A rule only one workflow asks stays
// in that workflow's module, beside the step it settles.
//
// Nothing here writes a record. A code body is a rule, and a rule reports what it read
// (packages/naive/src/engine/workflow-module.ts), so a step that must write a record keeps its agent.

import { Effect } from "effect";
import { readJson, VentureFs } from "../../core/effect/fs.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import type { StepContext } from "../../engine/workflow-module.ts";
import type { DataMaster, FixedAsset, Lease, SpendRegister, Venture } from "../../records/types/records.d.ts";

/** The lifecycle phases in order, as venture.schema.json declares them (check-team.ts holds the same list). */
export const PHASES = ["discovery", "validation", "beachhead", "scale", "platform"];

/** Every JSON record in one logical folder of the business, each with its file name. Unreadable files are left out. */
export const recordsIn = Effect.fnUntraced(function* <T>(dir: string, folder: string, suffix = ".json") {
  const fs = yield* VentureFs;
  const at = ventureFile(dir, folder);
  if (!(yield* fs.exists(at))) return [] as { name: string; record: T }[];
  const out: { name: string; record: T }[] = [];
  for (const name of (yield* fs.list(at)).toSorted()) {
    if (!name.endsWith(suffix)) continue;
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

/** The money accounts of the business: every money/<id>.json but the summary, which is derived from them. */
export const moneyAccounts = Effect.fnUntraced(function* (dir: string) {
  return (yield* recordsIn<DataMaster>(dir, "money")).filter((a) => a.name !== "_summary.json");
});

/** An ISO 4217 code, or null. Pure. */
export const currencyCode = (v: unknown): string | null => (typeof v === "string" && /^[A-Z]{3}$/.test(v) ? v : null);

/**
 * Every currency the business holds, bills or pays in, each with the records it was read from: the money accounts'
 * balances, the spend register, the budgets, the purchase orders, the service offers and the engagements.
 */
export const currencies = Effect.fnUntraced(function* (dir: string) {
  const seen = new Map<string, Set<string>>();
  const add = (v: unknown, where: string): void => {
    const code = currencyCode(v);
    if (!code) return;
    const at = seen.get(code) ?? new Set<string>();
    at.add(where);
    seen.set(code, at);
  };
  for (const a of yield* moneyAccounts(dir)) {
    const balance: unknown = a.record.balance;
    add(balance !== null && typeof balance === "object" ? (balance as { currency?: unknown }).currency : null, "the money accounts");
  }
  for (const s of yield* recordsIn<SpendRegister>(dir, "finance/spend")) add(s.record.currency, "the spend register");
  for (const b of yield* recordsIn<{ currency?: unknown }>(dir, "finance/budget")) add(b.record.currency, "the budgets");
  for (const p of yield* recordsIn<{ currency?: unknown }>(dir, "supply-chain/purchase-orders")) add(p.record.currency, "the purchase orders");
  for (const o of yield* recordsIn<{ currency?: unknown }>(dir, "service-delivery/offers")) add(o.record.currency, "the service offers");
  for (const e of yield* recordsIn<{ currency?: unknown }>(dir, "service-delivery/engagements")) add(e.record.currency, "the engagements");
  return seen;
});

/** The test of "the venture holds, bills or pays in more than one currency", read from the records that name one. */
export const moreThanOneCurrency = Effect.fn("moreThanOneCurrency")(function* (ctx: StepContext) {
  const found = yield* currencies(ctx.dir);
  const named = [...found].toSorted(([a], [b]) => a.localeCompare(b)).map(([code, where]) => `${code} (${[...where].toSorted().join(", ")})`).join("; ");
  if (found.size > 1) return { holds: true, why: `the business records amounts in ${found.size} currencies: ${named}` };
  if (found.size === 1) return { holds: false, why: `every amount the business records is in ${named}, so it holds, bills and pays in one currency` };
  return { holds: false, why: "no account, spend line, budget, purchase order, offer or engagement names a currency, so there is none to measure" };
});

/**
 * The test of "the venture owns or leases an asset recorded in the register": the asset register, and the lease
 * register too when `leases` is set, which is what APQC 9.1.4's asset-utilization step asks about.
 */
export const assetsRecorded = (leases: boolean) => Effect.fn("assetsRecorded")(function* (ctx: StepContext) {
  const assets = yield* recordsIn<FixedAsset>(ctx.dir, "assets/register");
  const leased = leases ? yield* recordsIn<Lease>(ctx.dir, "assets/leases") : [];
  const where = [assets.length ? `${assets.length} in the asset register` : "", leased.length ? `${leased.length} in the lease register` : ""].filter(Boolean).join(" and ");
  if (assets.length || leased.length) return { holds: true, why: `the business records ${where}` };
  return { holds: false, why: `the asset register${leases ? " and the lease register hold" : " holds"} nothing, so there is no asset to work on` };
});
