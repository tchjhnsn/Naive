# Invoices and payments

Date: 2026-12-03. Decision: EE-296. Part of the standards program Torian asked for on 2026-12-03 ("we need to build all of these"), unit 7 of 8: invoice and payment messages.

## The problem

A business that charges customers sends invoices and receives payments, and one that buys pays bills. Before this, Naive had no record for either. The 9.2.2 workflow (Invoice customer) drafted an invoice into nothing, the 9.2.3 workflow (Process accounts receivable) matched receipts to invoices that were not records, and the spend register held a recurring charge but not one bill or one payment. Stripe, banks and accounting tools all speak standard formats for these, so a Naive record shaped any other way would need a translation per system.

## What it is (the four causes)

- Material: two record types, `invoice` at `finance/invoices/<id>.json` and `payment` at `finance/payments/<id>.json`, both owned by the finance function.
- Formal: the invoice is the semantic data model of EN 16931-1:2017 as OASIS UBL 2.1 and Peppol BIS Billing 3.0 express it, and the payment is the ISO 20022 message elements of pain.001 (customer credit transfer initiation) and camt.054 (bank to customer debit and credit notification). Every field names the business term (BT), business group (BG) or ISO 20022 element it holds. Field names are Naive's words; no text of either standard is copied.
- Efficient: the finance agent drafts both through the generators and the 9.2.2, 9.2.3 and 9.6.1 workflows, and a person holds the pen: an invoice carries decision class `legal-or-terms` and a payment `spend-money`, so an agent's write is held as a draft.
- Final: an invoice a bank, Stripe, a Peppol access point or an accounting tool can read without a translation table, and a reconciliation that says, for every issued invoice, what has been paid and what is outstanding.

## The data shape

```text
invoice                                   payment
  id, number (BT-1), issue_date (BT-2)      id, message (pain.001 | camt.054)
  type_code (BT-3, 380), currency (BT-5)    credit_debit (CdtDbtInd: CRDT | DBIT)
  due_date (BT-9), payment_terms (BT-20)    end_to_end_id (EndToEndId), instruction_id (InstrId)
  buyer_reference (BT-10), order_ref (BT-13)amount (InstdAmt | Amt), currency (Ccy)
  invoice_note (BT-22), period (BG-14)      debtor (Dbtr), creditor (Cdtr): { party?, name }
  seller (BG-4), buyer (BG-7):              debtor_account, creditor_account: money record ids
    { party?, name, trading_name, legal_id,  remittance (RmtInf):
      vat_id, endpoint, address (BG-5/BG-8) }  unstructured (Ustrd)
  customer (customers/<id>)                   invoices[] (Strd/RfrdDocInf): { invoice, number, amount }
  payment_means (BG-16: BT-81, BT-83)       requested_execution_date (ReqdExctnDt)
  allowances (BG-20), charges (BG-21)       booking_date (BookgDt), value_date (ValDt)
  lines (BG-25): id, quantity, unit_code,   status: pain.002 TxSts or camt.054 Sts
    price, base_quantity, name, tax_category,
    tax_rate, net_amount (BT-131), delivery
  tax_breakdown (BG-23): category, rate,
    taxable_amount, tax_amount, exemption reason
  totals (BG-22): BT-106 to BT-115
  status: draft | issued | void
```

Three choices shape it.

1. The seller and buyer name their party record and also keep the name, identifiers and address as they stood on the day of issue. An issued invoice is a legal document and must not change when the party record does. The address keeps only what EN 16931 requires (the country) plus what the business chooses to put on it, so a private buyer's street is never required.
2. The totals and the VAT breakdown are stored, not derived. An issued invoice states its amounts, and a bank or an accounting tool reads them as stated. Drift is caught instead: the generator computes them by EN 16931's rules and the check recomputes them and names every rule a stored invoice breaks.
3. Whether an invoice is paid is never stored. It is read on every run from the settled payments whose remittance names the invoice, so the invoice and the money cannot disagree.

No bank account number, IBAN or card number is kept anywhere. A payment names the business's own account as a money record id, as the spend register already does, and an invoice leaves out BT-84; the system that sends the invoice or the payment adds the number.

## How it fits

```mermaid
flowchart LR
  subgraph finance["finance function"]
    W922["9.2.2 Invoice customer"] -->|writes| INV["finance/invoices/[id]<br/>EN 16931 terms"]
    W923["9.2.3 Process AR"] -->|writes camt.054 credits| PAY["finance/payments/[id]<br/>ISO 20022 elements"]
    W961["9.6.1 Process AP"] -->|writes pain.001 debits| PAY
  end
  GEN["generators/invoice.ts"] -->|computeInvoice| TOT["engine/invoice-totals.ts<br/>BR-CO-10 to BR-CO-17"]
  INV --> CHK["checks/check-invoices.ts"]
  PAY -->|remittance names invoice| CHK
  TOT --> CHK
  CHK -->|settlement per invoice| OUT["unpaid, part paid, paid, overpaid"]
  INV --> UBL["engine/invoice-ubl.ts"] --> XML["UBL 2.1 Invoice XML"]
  PARTY["parties/[id]"] -.-> INV
  CUST["customers/[id]"] -.-> INV
  MONEY["money/[id]"] -.-> PAY
```

## The arithmetic

`packages/naive/src/engine/invoice-totals.ts` is pure. A line's net amount (BT-131) is its quantity times its price over the price base quantity, rounded to two decimals. The breakdown has one entry per VAT category and rate in use; its taxable amount (BT-116) is that group's line net amounts less its allowances plus its charges, and its tax (BT-117) is the taxable amount times the rate, rounded (BR-CO-17). The totals follow BR-CO-10 to BR-CO-16: the line sum, the allowance and charge sums, the total without VAT, the VAT total, the total with VAT and the amount due, which is the total with VAT less the paid amount plus the rounding amount. Money is summed in whole cents and a half cent rounds away from zero; EN 16931 holds every amount to two decimals whatever the currency (BR-DEC), so cents are exact.

`invoiceProblems` names every rule a stored invoice breaks by its id: the BR-CO calculation rules, each category's rules (BR-S-05 a standard rate above zero, BR-Z-05 and its siblings a rate of zero, BR-O-05 no rate outside the scope of tax, BR-O-11 nothing beside an O line, BR-O-02 and BR-S-02 the seller's VAT identifier, BR-IC-02 and BR-AE-02 the buyer's, BR-<category>-01 and -08 the breakdown, BR-<category>-10 the exemption reason), BR-CO-25 a due date or terms when money is due, and BR-29 the period. A business outside every VAT system, such as the US coaching example, uses category O with an exemption reason.

## Built

- `packages/naive/src/records/invoice.schema.json` and `payment.schema.json`, their data model entries, need-now priors, routes `finance/invoices/[id]` and `finance/payments/[id]`, and generators.
- `packages/naive/src/engine/invoice-totals.ts` with `invoice-totals-test.ts`.
- `packages/naive/src/engine/invoice-ubl.ts` with `invoice-ubl-test.ts`: `node packages/naive/src/engine/invoice-ubl.ts <venture dir> <invoice id>` prints a UBL 2.1 Invoice. Its root elements follow the UBL 2.1 Invoice schema's sequence and it declares the EN 16931 core (CustomizationID `urn:cen.eu:en16931:2017`), not Peppol's customization, because Peppol also requires both parties' electronic addresses, which a record may leave out. The example invoice, and a fuller EU invoice with every optional element the renderer writes, both validated against `UBL-Invoice-2.1.xsd` from the OASIS UBL 2.1 package with `xmllint --schema` on 2026-12-03. The XSD files are not committed, so the test checks the order and the elements without them.
- `packages/naive/src/checks/check-invoices.ts` with `check-invoices-test.ts`, run by `naive check`: EN 16931's rules, invoice numbers, the parties, customers and money records named, each remittance against its invoice, and each issued invoice's settlement.
- The finance workflows 9.2.2, 9.2.3 and 9.6.1 write the new routes, and the finance agent and the revenue accounting skill say how to use them.
- An example in the coaching venture: invoice `INV-2026-0118` for a month of coaching and the camt.054 credit that settles it.
- References in the purpose layer: EN 16931-1, UBL 2.1, Peppol BIS Billing 3.0, ISO 20022 and ISO 4217.

## Not built

- Sending an invoice, a Peppol access point, the Peppol customization and its extra rules, and the CEN schematron validation of EN 16931's full rule set (only the calculation and category rules above are checked).
- Credit notes (UBL CreditNote, type code 381), line level allowances and charges (BG-27, BG-28), invoice attachments, and tax currency (BT-6).
- Sending a pain.001 to a bank, reading a camt.054 or a Stripe payout, matching a bank line that has no remittance, and currency conversion.
- Checking that a line's `delivery` route names a record the venture has.
