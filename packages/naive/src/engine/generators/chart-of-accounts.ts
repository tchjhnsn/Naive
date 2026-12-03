// Record generator for a business's own chart of accounts (EE-291), finance/accounts.json. The agent asks for the
// accounting basis and, for each account, the business's own code, its name, the standard account it answers to, its
// parent, its status, the dimensions every entry on it carries and where it came from. The generator fills a status
// nobody gave with active and sorts the accounts by code, so a chart read twice reads the same. The draft goes to the
// write chain for finance/accounts, which only the finance agent (finance-agent) or a person may write;
// packages/naive/src/checks/check-chart-of-accounts.ts holds the chart to the standard chart and the catalogs.
import { cli, questions, schemaOf, validate } from "./generate.ts";
import type { ChartOfAccounts } from "../../records/types/records.d.ts";

export const record = "chart-of-accounts";
type Account = ChartOfAccounts["accounts"][number];

export const describe = () => ({ record, ask: questions(schemaOf(record)),
  derived: { "accounts[].status": "active when not given", order: "accounts sorted by code" } });

export function draft(a: Partial<ChartOfAccounts> & { accounts?: (Omit<Account, "status"> & { status?: Account["status"] })[] }) {
  if (!a.basis || !a.accounts?.length) return { ok: false, record, errors: ["a chart of accounts needs its accounting basis and at least one account"] };
  const accounts = a.accounts.map((x) => ({ ...x, status: x.status ?? "active" }) as Account)
    .sort((x, y) => (x.code < y.code ? -1 : x.code > y.code ? 1 : 0));
  const rec: ChartOfAccounts = { basis: a.basis, ...(a.note ? { note: a.note } : {}), accounts };
  const v = validate(record, rec);
  return { ok: v.ok, record, route: "finance/accounts", draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
