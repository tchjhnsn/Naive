// Record generator for a payment (EE-296; docs/design/INVOICES_AND_PAYMENTS_2026-12-03.md), on ISO 20022 message
// elements. The agent asks which message it is shaped on (pain.001 for a transfer the business initiates, camt.054 for
// a debit or credit its bank notifies), the end-to-end id, the amount and currency, the debtor and creditor, and the
// invoices it settles. The generator takes the id given or derives one from the end-to-end id, sets credit_debit to
// DBIT for a pain.001, and starts the status at PDNG for a pain.001 and BOOK for a camt.054. Accounts are money record
// ids, never account numbers. The record type carries decision class spend-money, so an agent's write is held.
import { cli, drop, questions, schemaOf, slug, validate } from "./generate.ts";
import type { Payment } from "../../records/types/records.d.ts";

export const record = "payment";
const DERIVED = ["id", "status"];
export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q: { field: string }) => !DERIVED.includes(q.field)),
  derived: { id: "from the end-to-end id unless given", credit_debit: "DBIT for a pain.001", status: "PDNG for a pain.001, BOOK for a camt.054, unless given" } });

export function draft(a: Partial<Payment>) {
  if (!a.message || !a.end_to_end_id || a.amount === undefined || !a.currency || !a.debtor || !a.creditor) {
    return { ok: false, record, errors: ["a payment needs its message (pain.001 or camt.054), an end-to-end id, an amount, a currency, the debtor and the creditor"] };
  }
  const id = slug(a.id ?? a.end_to_end_id);
  const pain = a.message === "pain.001";
  const rec = drop({ id, message: a.message, credit_debit: pain ? "DBIT" : a.credit_debit, end_to_end_id: a.end_to_end_id, instruction_id: a.instruction_id,
    amount: a.amount, currency: a.currency, debtor: a.debtor, debtor_account: a.debtor_account, creditor: a.creditor, creditor_account: a.creditor_account,
    remittance: a.remittance, requested_execution_date: a.requested_execution_date, booking_date: a.booking_date, value_date: a.value_date,
    status: a.status ?? (pain ? "PDNG" : "BOOK"), decision: a.decision, note: a.note }) as Payment;
  const v = validate(record, rec);
  return { ok: v.ok, record, route: `finance/payments/${id}`, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
