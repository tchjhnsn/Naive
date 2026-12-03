#!/usr/bin/env node
// Renders an invoice record as an OASIS UBL 2.1 Invoice document (EE-296), the XML syntax EN 16931 binds to and Peppol
// BIS Billing 3.0 sends. invoiceXml is pure: the record in, the XML text out, every element in the order the UBL 2.1
// schema's sequences require, every amount with two decimals and its currencyID. It declares the EN 16931 core
// specification (CustomizationID urn:cen.eu:en16931:2017) and not Peppol's, because Peppol also requires both
// parties' electronic addresses (BT-34, BT-49), which a record may leave out. It renders what the record holds and
// computes nothing: check-invoices.ts holds the record's arithmetic to EN 16931 first. Sending it is not built.
//
//   node packages/naive/src/engine/invoice-ubl.ts <venture dir> <invoice id>   // prints the XML
//
// The map from each business term to its UBL element is the TERMS table below, read by the renderer's comments and by
// the test, which checks every BT it names is the one the schema describes.

import { Effect } from "effect";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { readJson } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import type { Invoice } from "../records/types/records.d.ts";

type Trader = Invoice["seller"];
type Category = Invoice["tax_breakdown"][number]["category"];

/** The EN 16931 core specification identifier (BT-24). */
export const CUSTOMIZATION = "urn:cen.eu:en16931:2017";

/** Each record field, the business term it holds and the UBL 2.1 element that carries it. */
export const TERMS: readonly { field: string, bt: string, ubl: string }[] = [
  { field: "number", bt: "BT-1", ubl: "cbc:ID" },
  { field: "issue_date", bt: "BT-2", ubl: "cbc:IssueDate" },
  { field: "type_code", bt: "BT-3", ubl: "cbc:InvoiceTypeCode" },
  { field: "currency", bt: "BT-5", ubl: "cbc:DocumentCurrencyCode" },
  { field: "due_date", bt: "BT-9", ubl: "cbc:DueDate" },
  { field: "buyer_reference", bt: "BT-10", ubl: "cbc:BuyerReference" },
  { field: "order_reference", bt: "BT-13", ubl: "cac:OrderReference/cbc:ID" },
  { field: "payment_terms", bt: "BT-20", ubl: "cac:PaymentTerms/cbc:Note" },
  { field: "invoice_note", bt: "BT-22", ubl: "cbc:Note" },
  { field: "period", bt: "BG-14", ubl: "cac:InvoicePeriod" },
  { field: "seller", bt: "BG-4", ubl: "cac:AccountingSupplierParty/cac:Party" },
  { field: "buyer", bt: "BG-7", ubl: "cac:AccountingCustomerParty/cac:Party" },
  { field: "payment_means", bt: "BG-16", ubl: "cac:PaymentMeans" },
  { field: "allowances", bt: "BG-20", ubl: "cac:AllowanceCharge (ChargeIndicator false)" },
  { field: "charges", bt: "BG-21", ubl: "cac:AllowanceCharge (ChargeIndicator true)" },
  { field: "tax_breakdown", bt: "BG-23", ubl: "cac:TaxTotal/cac:TaxSubtotal" },
  { field: "totals", bt: "BG-22", ubl: "cac:LegalMonetaryTotal" },
  { field: "lines", bt: "BG-25", ubl: "cac:InvoiceLine" },
];

const NS = [
  'xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2"',
  'xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2"',
  'xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2"',
].join(" ");

const esc = (s: string): string => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
/** One element, or nothing when the value is missing. */
const el = (name: string, value: string | number | undefined, attrs = ""): string[] =>
  value === undefined || value === "" ? [] : [`<${name}${attrs}>${esc(String(value))}</${name}>`];
/** A group element around its children, or nothing when it has none. */
const group = (name: string, children: string[]): string[] => children.length ? [`<${name}>`, ...children.map((c) => `  ${c}`), `</${name}>`] : [];
const amount = (name: string, x: number | undefined, currency: string): string[] => x === undefined ? [] : [`<${name} currencyID="${esc(currency)}">${x.toFixed(2)}</${name}>`];

/** cac:TaxCategory or cac:ClassifiedTaxCategory: the category code, its rate unless O, and the VAT scheme. */
const taxCategory = (name: string, category: Category, rate: number | undefined, why?: { reason?: string, code?: string }): string[] => group(name, [
  ...el("cbc:ID", category),
  ...(category === "O" ? [] : el("cbc:Percent", rate)),
  ...el("cbc:TaxExemptionReasonCode", why?.code),
  ...el("cbc:TaxExemptionReason", why?.reason),
  ...group("cac:TaxScheme", el("cbc:ID", "VAT")),
]);

/** cac:Party for the seller (BG-4) or the buyer (BG-7), in the order UBL's Party sequence gives. */
function party(t: Trader): string[] {
  const a = t.address;
  return group("cac:Party", [
    ...(t.endpoint ? el("cbc:EndpointID", t.endpoint.id, ` schemeID="${esc(t.endpoint.scheme)}"`) : []),
    ...group("cac:PartyName", el("cbc:Name", t.trading_name)),
    ...group("cac:PostalAddress", [
      ...el("cbc:StreetName", a.lines?.[0]),
      ...el("cbc:AdditionalStreetName", a.lines?.[1]),
      ...el("cbc:CityName", a.city),
      ...el("cbc:PostalZone", a.postal_code),
      ...el("cbc:CountrySubentity", a.subdivision),
      ...group("cac:AddressLine", el("cbc:Line", a.lines?.[2])),
      ...group("cac:Country", el("cbc:IdentificationCode", a.country)),
    ]),
    ...(t.vat_id ? group("cac:PartyTaxScheme", [...el("cbc:CompanyID", t.vat_id), ...group("cac:TaxScheme", el("cbc:ID", "VAT"))]) : []),
    ...group("cac:PartyLegalEntity", [...el("cbc:RegistrationName", t.name), ...el("cbc:CompanyID", t.legal_id)]),
  ]);
}

/** The invoice as UBL 2.1 Invoice XML. Pure. */
export function invoiceXml(inv: Invoice): string {
  const cur = inv.currency;
  const allowanceCharge = (charge: boolean) => (x: NonNullable<Invoice["allowances"]>[number]): string[] => group("cac:AllowanceCharge", [
    ...el("cbc:ChargeIndicator", String(charge)),
    ...el("cbc:AllowanceChargeReasonCode", x.reason_code),
    ...el("cbc:AllowanceChargeReason", x.reason),
    ...amount("cbc:Amount", x.amount, cur),
    ...taxCategory("cac:TaxCategory", x.tax_category, x.tax_rate),
  ]);
  const t = inv.totals;
  const body = [
    ...el("cbc:CustomizationID", CUSTOMIZATION),
    ...el("cbc:ID", inv.number),
    ...el("cbc:IssueDate", inv.issue_date),
    ...el("cbc:DueDate", inv.due_date),
    ...el("cbc:InvoiceTypeCode", inv.type_code),
    ...el("cbc:Note", inv.invoice_note),
    ...el("cbc:DocumentCurrencyCode", cur),
    ...el("cbc:BuyerReference", inv.buyer_reference),
    ...(inv.period ? group("cac:InvoicePeriod", [...el("cbc:StartDate", inv.period.start), ...el("cbc:EndDate", inv.period.end)]) : []),
    ...(inv.order_reference ? group("cac:OrderReference", el("cbc:ID", inv.order_reference)) : []),
    ...group("cac:AccountingSupplierParty", party(inv.seller)),
    ...group("cac:AccountingCustomerParty", party(inv.buyer)),
    ...(inv.payment_means ? group("cac:PaymentMeans", [...el("cbc:PaymentMeansCode", inv.payment_means.code), ...el("cbc:PaymentID", inv.payment_means.payment_id)]) : []),
    ...(inv.payment_terms ? group("cac:PaymentTerms", el("cbc:Note", inv.payment_terms)) : []),
    ...(inv.allowances ?? []).flatMap(allowanceCharge(false)),
    ...(inv.charges ?? []).flatMap(allowanceCharge(true)),
    ...group("cac:TaxTotal", [
      ...amount("cbc:TaxAmount", t.tax ?? 0, cur),
      ...inv.tax_breakdown.flatMap((b) => group("cac:TaxSubtotal", [
        ...amount("cbc:TaxableAmount", b.taxable_amount, cur),
        ...amount("cbc:TaxAmount", b.tax_amount, cur),
        ...taxCategory("cac:TaxCategory", b.category, b.rate, { reason: b.exemption_reason, code: b.exemption_reason_code }),
      ])),
    ]),
    ...group("cac:LegalMonetaryTotal", [
      ...amount("cbc:LineExtensionAmount", t.line_net, cur),
      ...amount("cbc:TaxExclusiveAmount", t.tax_exclusive, cur),
      ...amount("cbc:TaxInclusiveAmount", t.tax_inclusive, cur),
      ...amount("cbc:AllowanceTotalAmount", t.allowances, cur),
      ...amount("cbc:ChargeTotalAmount", t.charges, cur),
      ...amount("cbc:PrepaidAmount", t.paid, cur),
      ...amount("cbc:PayableRoundingAmount", t.rounding, cur),
      ...amount("cbc:PayableAmount", t.payable, cur),
    ]),
    ...inv.lines.flatMap((l) => group("cac:InvoiceLine", [
      ...el("cbc:ID", l.id),
      ...el("cbc:InvoicedQuantity", l.quantity, ` unitCode="${esc(l.unit_code)}"`),
      ...amount("cbc:LineExtensionAmount", l.net_amount, cur),
      ...group("cac:Item", [
        ...el("cbc:Description", l.description),
        ...el("cbc:Name", l.name),
        // An exemption reason belongs to the breakdown (BT-120), not the line, so the line's category carries none.
        ...taxCategory("cac:ClassifiedTaxCategory", l.tax_category, l.tax_rate),
      ]),
      ...group("cac:Price", [
        // BT-146 may carry more than two decimals, so the price is written as recorded.
        `<cbc:PriceAmount currencyID="${esc(cur)}">${l.price}</cbc:PriceAmount>`,
        ...(l.base_quantity !== undefined ? el("cbc:BaseQuantity", l.base_quantity, ` unitCode="${esc(l.unit_code)}"`) : []),
      ]),
    ])),
  ];
  return [`<?xml version="1.0" encoding="UTF-8"?>`, `<Invoice ${NS}>`, ...body.map((l) => `  ${l}`), `</Invoice>`, ""].join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, id] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (!dir || !id) return yield* new CannotRun({ message: "usage: node packages/naive/src/engine/invoice-ubl.ts <venture dir> <invoice id>" });
    const inv = (yield* readJson(ventureFile(dir, `finance/invoices/${id}.json`))) as Invoice;
    process.stdout.write(invoiceXml(inv));
  });
  await runMain(program);
}
