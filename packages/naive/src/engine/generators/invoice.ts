// Record generator for an invoice (EE-296; docs/design/INVOICES_AND_PAYMENTS_2026-12-03.md). The agent asks for the
// invoice number (BT-1), the issue date (BT-2), the currency (BT-5), the seller (BG-4) and buyer (BG-7) as they stand on
// the day of issue, and the lines (BG-25) with quantity, unit code, price, name and VAT category. The generator takes
// the id given or derives one from the number, computes each line's net amount, the VAT breakdown and the totals by
// EN 16931's calculation rules (packages/naive/src/engine/invoice-totals.ts), and starts the status at draft. An
// exemption reason for categories E, AE, K, G and O is passed in exemptions by category. The record type carries
// decision class legal-or-terms, so an agent's write to finance/invoices/<id>.json is held for a person.
import { cli, drop, questions, schemaOf, slug, validate } from "./generate.ts";
import { computeInvoice, type InvoiceDraft } from "../invoice-totals.ts";
import type { Invoice } from "../../records/types/records.d.ts";

export const record = "invoice";
const DERIVED = ["id", "tax_breakdown", "totals", "status"];
export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q: { field: string }) => !DERIVED.includes(q.field)),
  derived: { id: "from the invoice number unless given", "lines[].net_amount": "quantity times price over base quantity (BT-131)",
    tax_breakdown: "one entry per VAT category and rate (BG-23)", totals: "EN 16931 BR-CO-10 to BR-CO-16 (BG-22)", status: "draft unless given" } });

export function draft(a: Partial<InvoiceDraft>) {
  if (!a.number || !a.issue_date || !a.currency || !a.seller || !a.buyer || !a.lines?.length) {
    return { ok: false, record, errors: ["an invoice needs a number (BT-1), an issue date (BT-2), a currency (BT-5), the seller (BG-4), the buyer (BG-7) and at least one line (BG-25)"] };
  }
  const id = slug(a.id ?? a.number);
  const { lines, tax_breakdown, totals } = computeInvoice({ ...(a as InvoiceDraft), type_code: a.type_code ?? "380", status: a.status ?? "draft", id });
  const rec = drop({ id, number: a.number, issue_date: a.issue_date, type_code: a.type_code ?? "380", currency: a.currency, due_date: a.due_date,
    buyer_reference: a.buyer_reference, order_reference: a.order_reference, payment_terms: a.payment_terms, invoice_note: a.invoice_note,
    period: a.period, seller: a.seller, buyer: a.buyer, customer: a.customer, payment_means: a.payment_means, allowances: a.allowances,
    charges: a.charges, lines, tax_breakdown, totals, status: a.status ?? "draft", decision: a.decision, note: a.note }) as Invoice;
  const v = validate(record, rec);
  return { ok: v.ok, record, route: `finance/invoices/${id}`, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
