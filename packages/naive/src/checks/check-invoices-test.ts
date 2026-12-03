#!/usr/bin/env node
// Breaks check-invoices on records and on venture folders made here (EE-296). A sound invoice and the payment that
// settles it pass and reconcile as paid, a part payment leaves an amount outstanding, and each cross-file rule fails
// with its reason. The pure rules run on records, and the whole checker on folders, so exit codes are tested too.
//
//   node packages/naive/src/checks/check-invoices-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { invoicesProblems, settled, settlement, type InvoiceInputs } from "./check-invoices.ts";
import { computeInvoice, type InvoiceDraft } from "../engine/invoice-totals.ts";
import type { Invoice, Payment } from "../records/types/records.d.ts";

const CHECK = new URL("./check-invoices.ts", import.meta.url).pathname;
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };

const draft: InvoiceDraft = { id: "inv-7", number: "INV-7", issue_date: "2026-11-01", type_code: "380", currency: "USD", due_date: "2026-11-15", status: "issued",
  seller: { name: "Steadfast Coaching LLC", party: "steadfast", address: { country: "US" } }, buyer: { name: "J W", address: { country: "US" } }, customer: "c-1",
  lines: [{ id: "1", quantity: 2, unit_code: "MON", price: 100, name: "Coaching", tax_category: "O" }], exemptions: { O: { reason: "Not subject to VAT" } } };
const { exemptions: _x, ...rest } = draft;
const inv: Invoice = { ...rest, ...computeInvoice(draft) } as Invoice;
const pay = (over: Partial<Payment> = {}): Payment => ({ id: "p-1", message: "camt.054", credit_debit: "CRDT", end_to_end_id: "E2E-1", amount: 200, currency: "USD",
  debtor: { name: "J W" }, creditor: { name: "Steadfast Coaching LLC" }, creditor_account: "operating", booking_date: "2026-11-10", status: "BOOK",
  remittance: { invoices: [{ invoice: "inv-7", number: "INV-7", amount: 200 }] }, ...over });
const inputs = (invoices: Invoice[], payments: Payment[]): InvoiceInputs => ({ venture: "v", invoices: invoices.map((b) => ({ file: `${b.id}.json`, body: b })),
  payments: payments.map((b) => ({ file: `${b.id}.json`, body: b })), parties: new Set(["steadfast"]), customers: new Set(["c-1"]), money: new Set(["operating"]) });
const errs = (i: InvoiceInputs) => invoicesProblems(i).errors.join("\n");

t("a sound invoice and its payment have nothing to report", errs(inputs([inv], [pay()])) === "", invoicesProblems(inputs([inv], [pay()])));
t("a booked camt.054 and a settled pain.001 count as settled, a pending one does not",
  settled(pay()) && settled(pay({ message: "pain.001", credit_debit: "DBIT", status: "ACSC" })) && !settled(pay({ status: "PDNG" })));
const s = settlement(inv, [pay()]);
t("the payment settles the invoice in full", s.state === "paid" && s.received === 200 && s.outstanding === 0, s);
const part = settlement(inv, [pay({ amount: 50, remittance: { invoices: [{ invoice: "inv-7", number: "INV-7", amount: 50 }] } })]);
t("a part payment leaves the rest outstanding", part.state === "part-paid" && part.outstanding === 150, part);
t("a pending payment pays nothing yet", settlement(inv, [pay({ status: "PDNG" })]).state === "unpaid");
t("paying more than is due is a warning, not an error", (() => { const r = invoicesProblems(inputs([inv], [pay({ amount: 250, remittance: { invoices: [{ invoice: "inv-7", number: "INV-7", amount: 250 }] } })])); return r.errors.length === 0 && /more than its 200.00 due/.test(r.warnings.join()); })());

t("an invoice whose totals break EN 16931 fails with the rule", /BR-CO-16/.test(errs(inputs([{ ...inv, totals: { ...inv.totals, payable: 199 } }], []))));
t("two invoices with one number fail", /INV-7 \(BT-1\) is already used/.test(errs(inputs([inv, { ...inv, id: "inv-8" }], []))));
t("an id that is not its file name fails", /id inv-7 is not its file name/.test(errs({ ...inputs([inv], []), invoices: [{ file: "other.json", body: inv }] })));
t("a party the venture lacks fails", /names party nobody/.test(errs(inputs([{ ...inv, buyer: { ...inv.buyer, party: "nobody" } }], []))));
t("a customer the venture lacks fails", /names customer c-9/.test(errs(inputs([{ ...inv, customer: "c-9" }], []))));
t("a money record the venture lacks fails", /creditor_account names money record savings/.test(errs(inputs([inv], [pay({ creditor_account: "savings" })]))));
t("a remittance naming an invoice the venture lacks fails", /no finance\/invoices\/inv-9\.json/.test(errs(inputs([inv], [pay({ remittance: { invoices: [{ invoice: "inv-9", number: "INV-9", amount: 1 }] } })]))));
t("a remittance quoting another invoice number fails", /quotes invoice number INV-70/.test(errs(inputs([inv], [pay({ remittance: { invoices: [{ invoice: "inv-7", number: "INV-70", amount: 200 }] } })]))));
t("a payment in another currency fails", /it is in EUR, but invoice INV-7 is in USD/.test(errs(inputs([inv], [pay({ currency: "EUR" })]))));
t("a remittance applying more than the payment fails", /applies 300.00 to invoices, more than the payment's 200.00/.test(errs(inputs([inv], [pay({ remittance: { invoices: [{ invoice: "inv-7", number: "INV-7", amount: 300 }] } })]))));

// The whole checker on folders.
const tmp = mkdtempSync(join(tmpdir(), "check-invoices-test-"));
let n = 0;
function venture(invoices: Invoice[], payments: Payment[], args: string[] = []) {
  const dir = join(tmp, `v-${++n}`);
  for (const sub of ["finance/invoices", "finance/payments", "parties", "customers", "money"]) mkdirSync(join(dir, sub), { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "t", name: "T", phase: "beachhead" }));
  writeFileSync(join(dir, "parties/steadfast.json"), "{}");
  writeFileSync(join(dir, "customers/c-1.json"), "{}");
  writeFileSync(join(dir, "money/operating.json"), "{}");
  for (const i of invoices) writeFileSync(join(dir, "finance/invoices", `${i.id}.json`), JSON.stringify(i));
  for (const p of payments) writeFileSync(join(dir, "finance/payments", `${p.id}.json`), JSON.stringify(p));
  const r = spawnSync(process.execPath, [CHECK, dir, ...args], { encoding: "utf8" });
  return { status: r.status, out: r.stdout + r.stderr };
}
try {
  const ok = venture([inv], [pay()]);
  t("a sound folder passes and prints the settlement", ok.status === 0 && /INV-7 {2}due 200.00 USD, received 200.00, outstanding 0.00 {2}paid/.test(ok.out), ok);
  const bad = venture([{ ...inv, totals: { ...inv.totals, line_net: 1 } }], []);
  t("a broken folder exits 1 naming the rule", bad.status === 1 && /BR-CO-10/.test(bad.out), bad);
  const json = venture([inv], [], ["--json"]);
  t("--json reports the settlement as unpaid", json.status === 0 && JSON.parse(json.out).settlements[0].state === "unpaid", json);
  const none = venture([], []);
  t("a venture with no invoices passes", none.status === 0 && /0 invoices and 0 payments/.test(none.out), none);
} finally { rmSync(tmp, { recursive: true, force: true }); }

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all invoice check tests passed");
