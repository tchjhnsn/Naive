#!/usr/bin/env node
// Checks a venture's invoices and payments (EE-296) and reconciles them. An invoice is shaped on EN 16931's semantic
// model (finance/invoices/<id>.json) and a payment on ISO 20022's message elements (finance/payments/<id>.json); the
// schemas hold one record's shape, and this checks the arithmetic EN 16931 defines and what crosses files.
//
//   node packages/naive/src/checks/check-invoices.ts <workspace or venture dir> [--json]
//
// Errors (exit 1):
//   rules      an invoice whose lines, VAT breakdown or totals break EN 16931's calculation and category rules, each
//              named by its rule (BR-CO-10 to BR-CO-18, BR-<category>-01, -02, -05, -08 and -10, BR-CO-25, BR-DEC),
//              from invoiceProblems in packages/naive/src/engine/invoice-totals.ts
//   id         a record whose id is not its file name
//   number     two invoices with one invoice number (BT-1)
//   party      a seller, buyer, debtor or creditor naming a party the venture does not have (parties/<id>.json)
//   customer   an invoice naming a customer the venture does not have (customers/<id>.json)
//   account    a payment naming a money record the venture does not have (money/<id>.json)
//   remittance a payment whose remittance names an invoice the venture does not have, quotes another invoice number,
//              is in another currency, or applies more to its invoices than the payment's amount
//
// Warnings: an invoice paid more than its amount due, and a void invoice that a settled payment names.
//
// It reports each issued invoice's settlement: its amount due (BT-115), what settled payments applied to it (a
// pain.001 at ACSC or ACCC, a camt.054 at BOOK), what is outstanding, and whether it is unpaid, part paid, paid or
// overpaid. Nothing about payment is stored on the invoice, so the settlement is read on every run. Reading is an
// Effect through VentureFs (EE-125) and the rules are pure (invoicesProblems, settlement); it writes nothing and calls
// no model. Matching a bank feed's lines to invoices, which have no remittance, is not built.

import { Effect } from "effect";
import { join } from "node:path";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { cents, invoiceProblems } from "../engine/invoice-totals.ts";
import { venturesIn } from "./check-goals.ts";
import type { Invoice, Payment } from "../records/types/records.d.ts";

/** What the rules read for one venture: its invoices and payments by file name, and the ids they may name. */
export interface InvoiceInputs {
  readonly venture: string,
  readonly invoices: readonly { file: string, body: Invoice }[],
  readonly payments: readonly { file: string, body: Payment }[],
  readonly parties: ReadonlySet<string>,
  readonly customers: ReadonlySet<string>,
  readonly money: ReadonlySet<string>,
}
export interface Problems { readonly errors: string[], readonly warnings: string[] }

/** Whether a payment has settled: a pain.001 settled or credited (ACSC, ACCC), or a camt.054 booked (BOOK). */
export const settled = (p: Payment): boolean => p.message === "pain.001" ? p.status === "ACSC" || p.status === "ACCC" : p.status === "BOOK";

export type SettlementState = "unpaid" | "part-paid" | "paid" | "overpaid";
export interface Settlement { readonly invoice: string, readonly number: string, readonly currency: string, readonly payable: number, readonly received: number, readonly outstanding: number, readonly state: SettlementState, readonly payments: string[] }

/** One invoice's settlement against every settled payment whose remittance names it. Pure. */
export function settlement(inv: Invoice, payments: readonly Payment[]): Settlement {
  const applied = payments.filter(settled).flatMap((p) => (p.remittance?.invoices ?? []).filter((r) => r.invoice === inv.id).map((r) => ({ p: p.id, amount: r.amount })));
  const received = applied.reduce((s, a) => s + cents(a.amount), 0);
  const due = cents(inv.totals.payable);
  const state: SettlementState = received === 0 ? "unpaid" : received < due ? "part-paid" : received === due ? "paid" : "overpaid";
  return { invoice: inv.id, number: inv.number, currency: inv.currency, payable: due / 100, received: received / 100, outstanding: (due - received) / 100, state, payments: applied.map((a) => a.p) };
}

/** Everything wrong with one venture's invoices and payments. Pure. */
export function invoicesProblems(i: InvoiceInputs): Problems {
  const errors: string[] = [], warnings: string[] = [];
  const byId = new Map(i.invoices.map((x) => [x.body.id, x.body]));
  const numbers = new Map<string, string>();
  for (const { file, body: inv } of i.invoices) {
    const at = `${i.venture}/finance/invoices/${file}`;
    if (`${inv.id}.json` !== file) errors.push(`${at}: id ${inv.id} is not its file name`);
    for (const p of invoiceProblems(inv)) errors.push(`${at}: ${p}`);
    const other = numbers.get(inv.number);
    if (other) errors.push(`${at}: invoice number ${inv.number} (BT-1) is already used by ${other}; each invoice has its own`);
    numbers.set(inv.number, file);
    for (const [role, t] of [["seller", inv.seller], ["buyer", inv.buyer]] as const) {
      if (t.party && !i.parties.has(t.party)) errors.push(`${at}: the ${role} names party ${t.party}, but the venture has no parties/${t.party}.json`);
    }
    if (inv.customer && !i.customers.has(inv.customer)) errors.push(`${at}: names customer ${inv.customer}, but the venture has no customers/${inv.customer}.json`);
  }
  for (const { file, body: p } of i.payments) {
    const at = `${i.venture}/finance/payments/${file}`;
    if (`${p.id}.json` !== file) errors.push(`${at}: id ${p.id} is not its file name`);
    for (const [role, a] of [["debtor", p.debtor], ["creditor", p.creditor]] as const) {
      if (a.party && !i.parties.has(a.party)) errors.push(`${at}: the ${role} names party ${a.party}, but the venture has no parties/${a.party}.json`);
    }
    for (const [role, acct] of [["debtor_account", p.debtor_account], ["creditor_account", p.creditor_account]] as const) {
      if (acct && !i.money.has(acct)) errors.push(`${at}: ${role} names money record ${acct}, but the venture has no money/${acct}.json`);
    }
    const remitted = p.remittance?.invoices ?? [];
    for (const r of remitted) {
      const inv = byId.get(r.invoice);
      if (!inv) { errors.push(`${at}: its remittance names invoice ${r.invoice}, but the venture has no finance/invoices/${r.invoice}.json`); continue; }
      if (r.number !== inv.number) errors.push(`${at}: its remittance quotes invoice number ${r.number} for ${r.invoice}, whose number (BT-1) is ${inv.number}`);
      if (p.currency !== inv.currency) errors.push(`${at}: it is in ${p.currency}, but invoice ${inv.number} is in ${inv.currency}; currency conversion is not built`);
      if (inv.status === "void" && settled(p)) warnings.push(`${at}: it settles invoice ${inv.number}, which is void`);
    }
    const applied = remitted.reduce((s, r) => s + cents(r.amount), 0);
    if (applied > cents(p.amount)) errors.push(`${at}: its remittance applies ${(applied / 100).toFixed(2)} to invoices, more than the payment's ${p.amount.toFixed(2)}`);
  }
  for (const { body: inv } of i.invoices) {
    if (inv.status !== "issued") continue;
    const s = settlement(inv, i.payments.map((x) => x.body));
    if (s.state === "overpaid") warnings.push(`${i.venture}/finance/invoices/${inv.id}.json: invoice ${inv.number} is paid ${s.received.toFixed(2)}, more than its ${s.payable.toFixed(2)} due`);
  }
  return { errors, warnings };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const jsonIn = (dir: string) => Effect.gen(function* () {
  const fs = yield* VentureFs;
  if (!(yield* fs.exists(dir))) return [] as { file: string, body: unknown }[];
  const out: { file: string, body: unknown }[] = [];
  for (const name of (yield* fs.list(dir)).filter((n) => n.endsWith(".json")).sort()) {
    out.push({ file: name, body: yield* readJson(join(dir, name)).pipe(Effect.orElseSucceed(() => null)) });
  }
  return out;
});
const idsIn = (dir: string) => Effect.map(jsonIn(dir), (xs) => new Set(xs.map((x) => x.file.replace(/\.json$/, "")).filter((id) => !id.startsWith("_"))));

/** One venture's invoices, payments and the ids they may name, read from disk. A record that is not an object is the schema's business and is read past. */
export const invoicesOf = (dir: string, venture: string): Effect.Effect<InvoiceInputs, NaiveError, "naive/VentureFs"> => Effect.gen(function* () {
  const objects = <T>(xs: { file: string, body: unknown }[]) => xs.filter((x) => isObject(x.body)) as { file: string, body: T }[];
  return {
    venture,
    invoices: objects<Invoice>(yield* jsonIn(ventureFile(dir, "finance/invoices"))),
    payments: objects<Payment>(yield* jsonIn(ventureFile(dir, "finance/payments"))),
    parties: yield* idsIn(ventureFile(dir, "parties")),
    customers: yield* idsIn(ventureFile(dir, "customers")),
    money: yield* idsIn(ventureFile(dir, "money")),
  };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const [dir] = args.filter((a) => !a.startsWith("--"));
  const json = args.includes("--json");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (!dir) return yield* new CannotRun({ message: "usage: node packages/naive/src/checks/check-invoices.ts <workspace or venture dir> [--json]" });
    const roots = yield* venturesIn(dir);
    if (!roots.length) return yield* new CannotRun({ message: `no venture.json in ${dir} or below it` });
    const errors: string[] = [], warnings: string[] = [], settlements: (Settlement & { venture: string })[] = [];
    let invoices = 0, payments = 0;
    for (const vdir of roots) {
      const name = vdir.slice(dir.length).replace(/^\/+/, "") || ".";
      const inputs = yield* invoicesOf(vdir, name);
      const found = invoicesProblems(inputs);
      errors.push(...found.errors);
      warnings.push(...found.warnings);
      invoices += inputs.invoices.length;
      payments += inputs.payments.length;
      for (const { body } of inputs.invoices) if (body.status === "issued") settlements.push({ venture: name, ...settlement(body, inputs.payments.map((x) => x.body)) });
    }
    if (json) { console.log(JSON.stringify({ ok: errors.length === 0, errors, warnings, invoices, payments, settlements }, null, 2)); if (errors.length) process.exitCode = 1; return; }
    for (const w of warnings) console.warn(`warning: ${w}`);
    if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; return; }
    for (const s of settlements) console.log(`${s.venture}  ${s.number}  due ${s.payable.toFixed(2)} ${s.currency}, received ${s.received.toFixed(2)}, outstanding ${s.outstanding.toFixed(2)}  ${s.state}`);
    console.log(`ok  ${invoices} ${invoices === 1 ? "invoice" : "invoices"} and ${payments} ${payments === 1 ? "payment" : "payments"} in ${roots.length} ${roots.length === 1 ? "venture" : "ventures"}: every invoice's lines, VAT breakdown and totals agree by EN 16931's rules, and every payment's remittance names an invoice the venture has.`);
  });
  await runMain(program);
}
