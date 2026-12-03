// The arithmetic of an invoice on the EN 16931 semantic model (EE-296): each line's net amount, the VAT breakdown by
// category and rate, and the document totals, by the standard's calculation rules, and every way a stored invoice
// disagrees with them. It is pure: no I/O, no clock, no model. The generator computes a new invoice with it, the
// UBL renderer trusts what it computed, and check-invoices.ts runs invoiceProblems on every invoice a venture keeps.
//
//   lineNet(line)              // BT-131 = BT-129 x BT-146 / BT-149, rounded to two decimals
//   computeInvoice(draft)      // { lines, tax_breakdown, totals }: BG-25 with BT-131, BG-23 and BG-22
//   invoiceProblems(invoice)   // ["BR-CO-15: ...", ...], each naming the EN 16931 rule or business term it breaks
//
// Money is summed in whole cents, so a total never drifts by a float's last digit, and a half cent rounds away from
// zero. EN 16931 holds every amount to two decimals whatever the currency (the BR-DEC rules), so cents are exact.
// Line level allowances and charges (BG-27, BG-28) are not built.

import type { Invoice } from "../records/types/records.d.ts";

type Line = Invoice["lines"][number];
type Breakdown = Invoice["tax_breakdown"][number];
type Category = Breakdown["category"];
type Totals = Invoice["totals"];
type AllowanceCharge = NonNullable<Invoice["allowances"]>[number];

/** An invoice before its arithmetic: lines without their net amount, and no breakdown or totals yet. */
export type InvoiceDraft = Omit<Invoice, "lines" | "tax_breakdown" | "totals"> & {
  readonly lines: readonly Omit<Line, "net_amount">[],
  /** BT-113, paid in advance. */
  readonly paid?: number,
  /** BT-114, the rounding amount. */
  readonly rounding?: number,
  /** BT-120 and BT-121 for each category that needs an exemption reason, by category code. */
  readonly exemptions?: Readonly<Partial<Record<Category, { reason?: string, code?: string }>>>,
};

/** The categories whose breakdown must give an exemption reason (BR-E-10, BR-AE-10, BR-IC-10, BR-G-10, BR-O-10). */
export const EXEMPT: ReadonlySet<Category> = new Set<Category>(["E", "AE", "K", "G", "O"]);
/** The categories that carry a rate of zero (BR-Z-05, BR-E-05, BR-AE-05, BR-IC-05, BR-G-05). */
const ZERO_RATED: ReadonlySet<Category> = new Set<Category>(["Z", "E", "AE", "K", "G"]);
/** The rule prefix EN 16931 uses for each category; K is intra-community supply, IC in the rule ids. */
const RULE: Readonly<Record<Category, string>> = { S: "S", Z: "Z", E: "E", AE: "AE", K: "IC", G: "G", O: "O", L: "IG", M: "IP" };

/** An amount in whole cents, a half cent away from zero. toPrecision drops the binary noise of x * 100 first. */
export const cents = (x: number): number => Math.sign(x) * Math.round(Number(Math.abs(x * 100).toPrecision(15)));
/** An amount rounded to two decimals. */
export const round2 = (x: number): number => cents(x) / 100;
const sum = (xs: readonly number[]): number => xs.reduce((s, x) => s + cents(x), 0) / 100;

/** BT-131: the invoiced quantity times the net price over the price base quantity, rounded to two decimals. */
export function lineNet(line: Pick<Line, "quantity" | "price" | "base_quantity">): number {
  return round2(line.quantity * line.price / (line.base_quantity ?? 1));
}

/** The key one breakdown entry stands for: a category and its rate, with no rate for O. */
const keyOf = (category: Category, rate: number | undefined): string => `${category}:${rate ?? ""}`;

interface Group { category: Category, rate: number | undefined, lines: number[], allowances: number[], charges: number[] }

function groups(lines: readonly Pick<Line, "tax_category" | "tax_rate" | "net_amount">[], allowances: readonly AllowanceCharge[], charges: readonly AllowanceCharge[]): Map<string, Group> {
  const out = new Map<string, Group>();
  const at = (category: Category, rate: number | undefined): Group => {
    const k = keyOf(category, rate);
    const g = out.get(k) ?? { category, rate, lines: [], allowances: [], charges: [] };
    out.set(k, g);
    return g;
  };
  for (const l of lines) at(l.tax_category, l.tax_rate).lines.push(l.net_amount);
  for (const a of allowances) at(a.tax_category, a.tax_rate).allowances.push(a.amount);
  for (const c of charges) at(c.tax_category, c.tax_rate).charges.push(c.amount);
  return out;
}

/** BT-116 for one category and rate: its lines' net amounts, less its allowances, plus its charges. */
const taxableOf = (g: Group): number => round2(sum(g.lines) - sum(g.allowances) + sum(g.charges));
/** BT-117: the taxable amount times the rate, rounded to two decimals (BR-CO-17); zero with no rate. */
export const taxOf = (taxable: number, rate: number | undefined): number => round2(taxable * (rate ?? 0) / 100);

/** The totals BG-22 holds, from the lines, the allowances, the charges and the breakdown (BR-CO-10 to BR-CO-16). */
function totalsOf(lines: readonly { net_amount: number }[], allowances: readonly AllowanceCharge[], charges: readonly AllowanceCharge[],
  breakdown: readonly Pick<Breakdown, "tax_amount">[], paid?: number, rounding?: number): Totals {
  const line_net = sum(lines.map((l) => l.net_amount));
  const allowed = sum(allowances.map((a) => a.amount));
  const charged = sum(charges.map((c) => c.amount));
  const tax_exclusive = round2(line_net - allowed + charged);
  const tax = sum(breakdown.map((b) => b.tax_amount));
  const tax_inclusive = round2(tax_exclusive + tax);
  const payable = round2(tax_inclusive - (paid ?? 0) + (rounding ?? 0));
  return {
    line_net,
    ...(allowances.length ? { allowances: allowed } : {}),
    ...(charges.length ? { charges: charged } : {}),
    tax_exclusive, tax, tax_inclusive,
    ...(paid !== undefined ? { paid } : {}),
    ...(rounding !== undefined ? { rounding } : {}),
    payable,
  };
}

/** The lines with their net amounts, the VAT breakdown and the totals of a draft invoice. */
export function computeInvoice(draft: InvoiceDraft): { lines: Line[], tax_breakdown: Breakdown[], totals: Totals } {
  const lines = draft.lines.map((l) => ({ ...l, net_amount: lineNet(l) }) as Line);
  const allowances = draft.allowances ?? [], charges = draft.charges ?? [];
  const tax_breakdown: Breakdown[] = [...groups(lines, allowances, charges).values()].map((g) => {
    const taxable_amount = taxableOf(g);
    const why = draft.exemptions?.[g.category];
    return {
      category: g.category,
      ...(g.rate !== undefined ? { rate: g.rate } : {}),
      taxable_amount,
      tax_amount: taxOf(taxable_amount, g.rate),
      ...(why?.reason ? { exemption_reason: why.reason } : {}),
      ...(why?.code ? { exemption_reason_code: why.code } : {}),
    };
  });
  return { lines, tax_breakdown, totals: totalsOf(lines, allowances, charges, tax_breakdown, draft.paid, draft.rounding) };
}

const twoDecimals = (x: number): boolean => Math.abs(x * 100 - Math.round(x * 100)) < 1e-6;
const differs = (a: number | undefined, b: number | undefined): boolean => cents(a ?? 0) !== cents(b ?? 0);
const money = (x: number | undefined): string => (x ?? 0).toFixed(2);

/** Every way an invoice breaks EN 16931's calculation and category rules, each naming the rule or term. Pure. */
export function invoiceProblems(inv: Invoice): string[] {
  const out: string[] = [];
  const allowances = inv.allowances ?? [], charges = inv.charges ?? [];
  const amounts: [string, number | undefined][] = [
    ...inv.lines.map((l): [string, number] => [`line ${l.id} net amount (BT-131)`, l.net_amount]),
    ...allowances.map((a, i): [string, number] => [`allowance ${i + 1} (BT-92)`, a.amount]),
    ...charges.map((c, i): [string, number] => [`charge ${i + 1} (BT-99)`, c.amount]),
    ...inv.tax_breakdown.flatMap((b): [string, number][] => [[`${b.category} taxable amount (BT-116)`, b.taxable_amount], [`${b.category} tax amount (BT-117)`, b.tax_amount]]),
    ...Object.entries(inv.totals).map(([k, v]): [string, number] => [`total ${k}`, v]),
  ];
  for (const [what, x] of amounts) if (x !== undefined && !twoDecimals(x)) out.push(`BR-DEC: ${what} ${x} has more than two decimals`);

  const ids = new Set<string>();
  for (const l of inv.lines) {
    if (ids.has(l.id)) out.push(`BT-126: line id ${l.id} is used twice; each line has its own`);
    ids.add(l.id);
    const want = lineNet(l);
    if (differs(l.net_amount, want)) out.push(`BT-131: line ${l.id} net amount is ${money(l.net_amount)}, but ${l.quantity} x ${l.price}${l.base_quantity ? ` / ${l.base_quantity}` : ""} is ${money(want)}`);
  }

  // Category rules: the rate each category may carry and what it requires of the invoice (BR-<cat>-02, -05, -10, BR-O-11).
  const used = [...inv.lines.map((l) => ({ category: l.tax_category, rate: l.tax_rate, at: `line ${l.id}` })),
    ...allowances.map((a, i) => ({ category: a.tax_category, rate: a.tax_rate, at: `allowance ${i + 1}` })),
    ...charges.map((c, i) => ({ category: c.tax_category, rate: c.tax_rate, at: `charge ${i + 1}` }))];
  for (const u of used) {
    const r = RULE[u.category];
    if (u.category === "S" && !(u.rate !== undefined && u.rate > 0)) out.push(`BR-S-05: ${u.at} is standard rated (S) and needs a rate above zero`);
    if (ZERO_RATED.has(u.category) && u.rate !== 0) out.push(`BR-${r}-05: ${u.at} is category ${u.category}, whose rate is 0`);
    if (u.category === "O" && u.rate !== undefined) out.push(`BR-O-05: ${u.at} is outside the scope of tax (O) and carries no rate`);
    if ((u.category === "L" || u.category === "M") && u.rate === undefined) out.push(`BR-${r}-05: ${u.at} is category ${u.category} and needs a rate, 0 or more`);
  }
  const categories = new Set(used.map((u) => u.category));
  if (categories.has("O") && categories.size > 1) out.push(`BR-O-11: an invoice with a line outside the scope of tax (O) has no other category, but this one also has ${[...categories].filter((c) => c !== "O").join(", ")}`);
  if (categories.has("O") && inv.seller.vat_id) out.push("BR-O-02: an invoice outside the scope of tax (O) carries no seller VAT identifier (BT-31)");
  for (const c of ["S", "Z", "E", "AE", "K", "G"] as const) {
    if (categories.has(c) && !inv.seller.vat_id) out.push(`BR-${RULE[c]}-02: category ${c} needs the seller VAT identifier (BT-31)`);
  }
  if (categories.has("K") && !inv.buyer.vat_id) out.push("BR-IC-02: an intra-community supply (K) needs the buyer VAT identifier (BT-48)");
  if (categories.has("AE") && !inv.buyer.vat_id && !inv.buyer.legal_id) out.push("BR-AE-02: a reverse charge (AE) needs the buyer VAT identifier (BT-48) or legal registration identifier (BT-47)");

  // The breakdown: one entry per category and rate in use, each with the taxable and tax amounts the rules give.
  const want = groups(inv.lines, allowances, charges);
  const seen = new Set<string>();
  for (const b of inv.tax_breakdown) {
    const k = keyOf(b.category, b.rate), r = RULE[b.category];
    const label = `${b.category}${b.rate !== undefined ? ` at ${b.rate}%` : ""}`;
    if (seen.has(k)) out.push(`BR-CO-18: the VAT breakdown lists ${label} twice`);
    seen.add(k);
    const g = want.get(k);
    if (!g) { out.push(`BR-${r}-01: the VAT breakdown lists ${label}, which no line, allowance or charge uses`); continue; }
    const taxable = taxableOf(g);
    if (differs(b.taxable_amount, taxable)) out.push(`BR-${r}-08: the ${label} taxable amount is ${money(b.taxable_amount)}, but its lines less allowances plus charges are ${money(taxable)}`);
    const tax = taxOf(b.taxable_amount, b.rate);
    if (differs(b.tax_amount, tax)) out.push(`BR-CO-17: the ${label} tax amount is ${money(b.tax_amount)}, but ${money(b.taxable_amount)} at ${b.rate ?? 0}% is ${money(tax)}`);
    if (EXEMPT.has(b.category) && !b.exemption_reason && !b.exemption_reason_code) out.push(`BR-${r}-10: the ${label} breakdown needs an exemption reason (BT-120) or code (BT-121)`);
    if (!EXEMPT.has(b.category) && (b.exemption_reason || b.exemption_reason_code)) out.push(`BR-${r}-10: the ${label} breakdown carries an exemption reason, which only E, AE, K, G and O take`);
  }
  for (const [k, g] of want) if (!seen.has(k)) out.push(`BR-${RULE[g.category]}-01: the VAT breakdown has no entry for ${g.category}${g.rate !== undefined ? ` at ${g.rate}%` : ""}, which the invoice uses`);

  // The totals, each against the rule that defines it.
  const t = inv.totals;
  const expect = totalsOf(inv.lines, allowances, charges, inv.tax_breakdown, t.paid, t.rounding);
  const rules: [keyof Totals, string, string][] = [
    ["line_net", "BR-CO-10", "BT-106, the sum of the line net amounts"],
    ["allowances", "BR-CO-11", "BT-107, the sum of the document allowances"],
    ["charges", "BR-CO-12", "BT-108, the sum of the document charges"],
    ["tax_exclusive", "BR-CO-13", "BT-109, the line net sum less allowances plus charges"],
    ["tax", "BR-CO-14", "BT-110, the sum of the breakdown's tax amounts"],
    ["tax_inclusive", "BR-CO-15", "BT-112, the total without VAT plus the total VAT"],
    ["payable", "BR-CO-16", "BT-115, the total with VAT less the paid amount plus the rounding amount"],
  ];
  for (const [field, rule, what] of rules) {
    if (differs(t[field], expect[field])) out.push(`${rule}: totals.${field} is ${money(t[field])}, but ${what} is ${money(expect[field])}`);
  }
  if (t.payable > 0 && !inv.due_date && !inv.payment_terms) out.push("BR-CO-25: an amount is due (BT-115), so the invoice needs a due date (BT-9) or payment terms (BT-20)");
  if (inv.period?.start && inv.period.end && inv.period.end < inv.period.start) out.push("BR-29: the invoicing period ends (BT-74) before it starts (BT-73)");
  return out;
}
