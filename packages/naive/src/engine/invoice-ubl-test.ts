#!/usr/bin/env node
// Tests the UBL 2.1 Invoice renderer (EE-296): the root elements come in the order the UBL 2.1 Invoice schema's
// sequence gives, each business term lands in its element, amounts carry two decimals and the currency, category O
// carries no rate, text is escaped, and every BT the TERMS table names is the one invoice.schema.json describes for
// that field. Validating against the OASIS XSD needs the schema files, which are not committed; the design doc says
// how the example was validated.
//
//   node packages/naive/src/engine/invoice-ubl-test.ts

import { readSchema } from "../records/index.ts";
import { computeInvoice, type InvoiceDraft } from "./invoice-totals.ts";
import { CUSTOMIZATION, TERMS, invoiceXml } from "./invoice-ubl.ts";
import type { Invoice } from "../records/types/records.d.ts";

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };

const draft: InvoiceDraft = {
  id: "f-2026-17", number: "F-2026-17", issue_date: "2026-11-30", type_code: "380", currency: "EUR", due_date: "2026-12-30", status: "issued",
  buyer_reference: "PO-88", order_reference: "PO-88", payment_terms: "Net 30", invoice_note: "Thanks & see you <soon>",
  period: { start: "2026-11-01", end: "2026-11-30" },
  seller: { name: "Atelier Nord SAS", trading_name: "Atelier Nord", vat_id: "FR12345678901", legal_id: "123456789", endpoint: { scheme: "0009", id: "12345678900011" },
    address: { lines: ["1 rue de la Paix", "Bat. B", "Etage 3"], city: "Paris", postal_code: "75002", country: "FR" } },
  buyer: { name: "Kleinbau GmbH", vat_id: "DE123456789", address: { city: "Berlin", postal_code: "10115", country: "DE" } },
  payment_means: { code: "58", payment_id: "F-2026-17" },
  allowances: [{ amount: 50, reason: "Loyalty discount", tax_category: "S", tax_rate: 20 }],
  charges: [{ amount: 15, reason: "Courier", tax_category: "S", tax_rate: 20 }],
  lines: [
    { id: "1", quantity: 10, unit_code: "HUR", price: 85, name: "Design work", description: "Poster series", tax_category: "S", tax_rate: 20 },
    { id: "2", quantity: 250, unit_code: "C62", price: 4.5, base_quantity: 100, name: "Proofs", tax_category: "S", tax_rate: 20 },
  ],
};
const inv = { ...draft, ...computeInvoice(draft) } as Invoice;
const xml = invoiceXml(inv);

// The children of <Invoice> in order, read from the text: each is indented by exactly two spaces.
const root = [...xml.matchAll(/^ {2}<((?:cbc|cac):[A-Za-z]+)/gm)].map((m) => m[1]);
// The UBL 2.1 Invoice schema's sequence, for the elements the renderer writes.
const SEQUENCE = ["cbc:CustomizationID", "cbc:ID", "cbc:IssueDate", "cbc:DueDate", "cbc:InvoiceTypeCode", "cbc:Note", "cbc:DocumentCurrencyCode", "cbc:BuyerReference",
  "cac:InvoicePeriod", "cac:OrderReference", "cac:AccountingSupplierParty", "cac:AccountingCustomerParty", "cac:PaymentMeans", "cac:PaymentTerms",
  "cac:AllowanceCharge", "cac:TaxTotal", "cac:LegalMonetaryTotal", "cac:InvoiceLine"];
const order = root.map((e) => SEQUENCE.indexOf(e));
t("every root element is one the sequence names", order.every((i) => i >= 0), root);
t("the root elements follow the UBL 2.1 Invoice sequence", order.every((i, k) => k === 0 || i >= order[k - 1]), root);
t("the invoice declares the UBL Invoice namespace and the EN 16931 core", xml.includes('xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"') && xml.includes(`<cbc:CustomizationID>${CUSTOMIZATION}</cbc:CustomizationID>`));
t("BT-1, BT-2, BT-3 and BT-5 land in their elements", xml.includes("<cbc:ID>F-2026-17</cbc:ID>") && xml.includes("<cbc:IssueDate>2026-11-30</cbc:IssueDate>") && xml.includes("<cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>") && xml.includes("<cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>"));
t("text is escaped", xml.includes("<cbc:Note>Thanks &amp; see you &lt;soon&gt;</cbc:Note>"));
t("the seller's endpoint, VAT id and registration name are written", xml.includes('<cbc:EndpointID schemeID="0009">12345678900011</cbc:EndpointID>') && xml.includes("<cbc:CompanyID>FR12345678901</cbc:CompanyID>") && xml.includes("<cbc:RegistrationName>Atelier Nord SAS</cbc:RegistrationName>"));
t("the third address line goes to AddressLine", /<cac:AddressLine>\s*<cbc:Line>Etage 3<\/cbc:Line>\s*<\/cac:AddressLine>/.test(xml));
t("an allowance and a charge carry their indicator", xml.includes("<cbc:ChargeIndicator>false</cbc:ChargeIndicator>") && xml.includes("<cbc:ChargeIndicator>true</cbc:ChargeIndicator>"));
t("amounts carry two decimals and the currency", xml.includes('<cbc:PayableAmount currencyID="EUR">991.50</cbc:PayableAmount>') && xml.includes('<cbc:TaxAmount currencyID="EUR">165.25</cbc:TaxAmount>'), inv.totals);
t("a price base quantity is written with its unit", xml.includes('<cbc:BaseQuantity unitCode="C62">100</cbc:BaseQuantity>'));
t("a standard rated category carries its percent", xml.includes("<cbc:Percent>20</cbc:Percent>"));

const o = invoiceXml({ ...inv, seller: { ...inv.seller, vat_id: undefined }, lines: [{ ...inv.lines[0], tax_category: "O", tax_rate: undefined }],
  allowances: undefined, charges: undefined, tax_breakdown: [{ category: "O", taxable_amount: 850, tax_amount: 0, exemption_reason: "Not subject to VAT", exemption_reason_code: "VATEX-EU-O" }] } as Invoice);
t("category O carries no percent, and its breakdown carries the exemption reason and code", !o.includes("<cbc:Percent>") && o.includes("<cbc:TaxExemptionReasonCode>VATEX-EU-O</cbc:TaxExemptionReasonCode>") && o.includes("<cbc:TaxExemptionReason>Not subject to VAT</cbc:TaxExemptionReason>"));
t("a seller with no VAT id writes no PartyTaxScheme", !/<cac:AccountingSupplierParty>[\s\S]*?<cac:PartyTaxScheme>[\s\S]*?<\/cac:AccountingSupplierParty>/.test(o));

// The TERMS table and the schema name the same business term for each field.
const schema = readSchema("invoice") as { properties: Record<string, { description?: string }> };
for (const term of TERMS) {
  const desc = schema.properties[term.field]?.description ?? "";
  t(`${term.field} is ${term.bt} in invoice.schema.json too`, desc.startsWith(`${term.bt} `) || desc === term.bt, desc);
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all UBL renderer tests passed");
