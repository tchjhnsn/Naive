#!/usr/bin/env node
// Tests the EN 16931 arithmetic of an invoice (EE-296): line net amounts, the VAT breakdown by category and rate, the
// document totals and each rule invoiceProblems names when a stored invoice disagrees with them.
//
//   node packages/naive/src/engine/invoice-totals-test.ts

import { cents, computeInvoice, invoiceProblems, lineNet, round2, type InvoiceDraft } from "./invoice-totals.ts";
import type { Invoice } from "../records/types/records.d.ts";

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };

const seller = { name: "Atelier Nord SAS", vat_id: "FR12345678901", address: { country: "FR" } };
const buyer = { name: "Kleinbau GmbH", vat_id: "DE123456789", address: { country: "DE" } };
const base: InvoiceDraft = { id: "inv-1", number: "F-1", issue_date: "2026-11-30", type_code: "380", currency: "EUR", due_date: "2026-12-30", seller, buyer, status: "draft", lines: [] };
const invoice = (d: Partial<InvoiceDraft>): Invoice => { const draft = { ...base, ...d }; const { exemptions: _e, paid: _p, rounding: _r, ...rest } = draft; return { ...rest, ...computeInvoice(draft) } as Invoice; };
const has = (inv: Invoice, rule: string) => invoiceProblems(inv).some((p) => p.startsWith(`${rule}:`));

// Rounding: half a cent goes away from zero, and binary noise does not move a cent.
t("1.005 rounds to 1.01 and -1.005 to -1.01", round2(1.005) === 1.01 && round2(-1.005) === -1.01, [round2(1.005), round2(-1.005)]);
t("0.1 + 0.2 is 30 cents", cents(0.1 + 0.2) === 30);

// BT-131: quantity times price over base quantity.
t("line net amount is quantity x price", lineNet({ quantity: 3, price: 19.99 }) === 59.97);
t("a price base quantity divides the price", lineNet({ quantity: 250, price: 4.5, base_quantity: 100 }) === 11.25);
t("a fractional quantity rounds to the cent", lineNet({ quantity: 1.333, price: 10 }) === 13.33);

// A standard rated invoice with two rates, an allowance and a charge.
const s = invoice({
  lines: [
    { id: "1", quantity: 10, unit_code: "HUR", price: 85, name: "Design work", tax_category: "S", tax_rate: 20 },
    { id: "2", quantity: 2, unit_code: "C62", price: 12.345, name: "Printed proofs", tax_category: "S", tax_rate: 5.5 },
  ],
  allowances: [{ amount: 50, reason: "Loyalty discount", tax_category: "S", tax_rate: 20 }],
  charges: [{ amount: 15, reason: "Courier", tax_category: "S", tax_rate: 20 }],
  paid: 100,
});
t("the line nets are 850.00 and 24.69", s.lines[0].net_amount === 850 && s.lines[1].net_amount === 24.69, s.lines);
const at20 = s.tax_breakdown.find((b) => b.rate === 20), at55 = s.tax_breakdown.find((b) => b.rate === 5.5);
t("BG-23 has one entry per rate", s.tax_breakdown.length === 2, s.tax_breakdown);
t("the 20% taxable amount is lines less allowances plus charges (815.00) and its tax 163.00", at20?.taxable_amount === 815 && at20.tax_amount === 163, at20);
t("the 5.5% tax is rounded to the cent (24.69 x 5.5% = 1.36)", at55?.taxable_amount === 24.69 && at55.tax_amount === 1.36, at55);
t("BT-106 to BT-115 follow BR-CO-10 to BR-CO-16",
  s.totals.line_net === 874.69 && s.totals.allowances === 50 && s.totals.charges === 15 && s.totals.tax_exclusive === 839.69
  && s.totals.tax === 164.36 && s.totals.tax_inclusive === 1004.05 && s.totals.paid === 100 && s.totals.payable === 904.05, s.totals);
t("a computed invoice has no problems", invoiceProblems(s).length === 0, invoiceProblems(s));

// Outside the scope of tax, with its exemption reason.
const o = invoice({ seller: { name: "Steadfast Coaching LLC", address: { country: "US" } }, buyer: { name: "J W", address: { country: "US" } },
  lines: [{ id: "1", quantity: 1, unit_code: "MON", price: 189, name: "Monthly Coaching", tax_category: "O" }],
  exemptions: { O: { reason: "Not subject to VAT", code: "VATEX-EU-O" } } });
t("category O carries no rate, a tax of zero and its exemption reason", o.tax_breakdown.length === 1 && o.tax_breakdown[0].rate === undefined && o.tax_breakdown[0].tax_amount === 0 && o.tax_breakdown[0].exemption_reason_code === "VATEX-EU-O", o.tax_breakdown);
t("an O invoice with its reason has no problems", invoiceProblems(o).length === 0, invoiceProblems(o));

// Each rule, broken on a copy.
const broken = (f: (x: Invoice) => void, from: Invoice = s): Invoice => { const x = structuredClone(from); f(x); return x; };
t("a wrong line net amount names BT-131", has(broken((x) => { x.lines[0].net_amount = 851; }), "BT-131"));
t("a wrong line sum names BR-CO-10", has(broken((x) => { x.totals.line_net = 870; }), "BR-CO-10"));
t("a wrong allowance sum names BR-CO-11", has(broken((x) => { x.totals.allowances = 40; }), "BR-CO-11"));
t("a wrong charge sum names BR-CO-12", has(broken((x) => { x.totals.charges = 0; }), "BR-CO-12"));
t("a wrong total without VAT names BR-CO-13", has(broken((x) => { x.totals.tax_exclusive = 874.69; }), "BR-CO-13"));
t("a wrong VAT total names BR-CO-14", has(broken((x) => { x.totals.tax = 160; }), "BR-CO-14"));
t("a wrong total with VAT names BR-CO-15", has(broken((x) => { x.totals.tax_inclusive = 1000; }), "BR-CO-15"));
t("a payable that forgets the paid amount names BR-CO-16", has(broken((x) => { x.totals.payable = 1004.05; }), "BR-CO-16"));
t("a wrong category tax names BR-CO-17", has(broken((x) => { x.tax_breakdown[0].tax_amount = 160; }), "BR-CO-17"));
t("a wrong category taxable amount names BR-S-08", has(broken((x) => { x.tax_breakdown[0].taxable_amount = 850; }), "BR-S-08"));
t("a missing breakdown entry names BR-S-01", has(broken((x) => { x.tax_breakdown.pop(); }), "BR-S-01"));
t("a breakdown entry no line uses names BR-S-01", has(broken((x) => { x.tax_breakdown.push({ category: "S", rate: 10, taxable_amount: 0, tax_amount: 0 }); }), "BR-S-01"));
t("a standard rated line with no rate names BR-S-05", has(broken((x) => { delete x.lines[0].tax_rate; }), "BR-S-05"));
t("a standard rated invoice with no seller VAT id names BR-S-02", has(broken((x) => { delete x.seller.vat_id; }), "BR-S-02"));
t("an O line with a rate names BR-O-05", has(broken((x) => { x.lines[0].tax_rate = 0; }, o), "BR-O-05"));
t("an O breakdown with no exemption reason names BR-O-10", has(broken((x) => { delete x.tax_breakdown[0].exemption_reason; delete x.tax_breakdown[0].exemption_reason_code; }, o), "BR-O-10"));
t("an O invoice with a seller VAT id names BR-O-02", has(broken((x) => { x.seller.vat_id = "US1"; }, o), "BR-O-02"));
t("an O line beside a standard rated one names BR-O-11", has(broken((x) => { x.lines.push({ id: "2", quantity: 1, unit_code: "C62", price: 1, name: "x", tax_category: "S", tax_rate: 20, net_amount: 1 }); }, o), "BR-O-11"));
t("a zero rated line with a rate names BR-Z-05", has(invoice({ lines: [{ id: "1", quantity: 1, unit_code: "C62", price: 10, name: "Book", tax_category: "Z", tax_rate: 5 }] }), "BR-Z-05"));
t("an intra-community supply with no buyer VAT id names BR-IC-02", has(invoice({ buyer: { name: "B", address: { country: "DE" } }, exemptions: { K: { code: "VATEX-EU-IC" } },
  lines: [{ id: "1", quantity: 1, unit_code: "C62", price: 10, name: "Part", tax_category: "K", tax_rate: 0 }] }), "BR-IC-02"));
t("an amount due with no due date or terms names BR-CO-25", has(broken((x) => { delete x.due_date; }), "BR-CO-25"));
t("an amount with three decimals names BR-DEC", has(broken((x) => { x.lines[0].net_amount = 850.001; }), "BR-DEC"));
t("a period that ends before it starts names BR-29", has(broken((x) => { x.period = { start: "2026-12-01", end: "2026-11-01" }; }), "BR-29"));
t("a line id used twice names BT-126", has(broken((x) => { x.lines[1].id = "1"; }), "BT-126"));

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all invoice totals tests passed");
