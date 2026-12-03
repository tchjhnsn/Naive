// Record generator for the standard chart of accounts (EE-291), packages/naive/src/functions/finance/accounts.json: the
// accounts a small business keeps, each from a published source and each rolling up to a concept of the concept catalog.
// Nothing here is Naive's invention: draft takes the classes and the accounts as they are read from the sources, sorts
// the accounts by id and refuses an id listed twice. format writes one account per line, so the same accounts always
// give the same bytes. packages/naive/src/checks/check-chart-of-accounts.ts checks the result across files (parents,
// classes against concept balances, concepts against the catalog, sources against the references).
import { cli, questions, schemaOf, validate } from "./generate.ts";
import type { AccountCatalog } from "../../records/types/records.d.ts";

export const record = "account-catalog";
export const FILE = "packages/naive/src/functions/finance/accounts.json";
export const NOTE = "The standard chart of accounts Naive ships (EE-291). The classes are the elements of financial statements of FASB Concepts Statement No. 8, Chapter 4. The accounts are the lines of the forms a US small business already files: Schedule C (Form 1040) for income, expenses and cost of goods sold, and Schedule L, Balance Sheets per Books (Forms 1120, 1120-S and 1065), for assets, liabilities and equity, with a few taken from a US GAAP concept where neither form names a line. Each account rolls up to a concept of packages/naive/src/functions/finance/concepts.json, so a ledger adds up to the facts a statement reports. Naive ships no account numbers: an id is a slug, and a business keeps its own codes in its own chart (finance/accounts.json, record type chart-of-accounts). Checked by packages/naive/src/checks/check-chart-of-accounts.ts.";
export type Account = AccountCatalog["accounts"][number];

export const describe = () => ({ record, ask: questions(schemaOf(record).properties.accounts.items, "accounts[]."),
  derived: { order: "accounts sorted by id", published: "an account's name is its source's, verbatim where the source is a form" } });

const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function draft(a: { classes?: AccountCatalog["classes"]; accounts?: Account[]; decided?: string }) {
  if (!a.classes?.length || !a.accounts?.length) return { ok: false, record, errors: ["the chart needs its classes and its accounts"] };
  const seen = new Set<string>(), errors: string[] = [];
  for (const c of a.accounts) { if (seen.has(c.id)) errors.push(`account ${c.id} is listed twice`); seen.add(c.id); }
  const rec: AccountCatalog = { decided: a.decided ?? "EE-291", note: NOTE, classes: a.classes, accounts: [...a.accounts].sort((x, y) => byString(x.id, y.id)) };
  const v = validate(record, rec);
  return { ok: v.ok && !errors.length, record, file: FILE, draft: rec, errors: [...v.errors, ...errors] };
}

/** The file's bytes: the header and the classes as indented JSON, then one account per line with its keys in schema order. */
export function format(rec: AccountCatalog): string {
  const { accounts, ...header } = rec;
  const head = JSON.stringify(header, null, 2).slice(0, -2);
  const keys = ["id", "name", "class", "parent", "concept", "contra", "says", "source"] as const;
  const line = (c: Account) => `    {${keys.filter((k) => c[k] !== undefined).map((k) => `${JSON.stringify(k)}: ${JSON.stringify(c[k])}`).join(", ")}}`;
  return `${head},\n  "accounts": [\n${accounts.map(line).join(",\n")}\n  ]\n}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
