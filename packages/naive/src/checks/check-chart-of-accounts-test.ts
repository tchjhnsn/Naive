// Tests check-chart-of-accounts (EE-291). The pure rules run on records built in the test, each case breaking one rule
// and expecting the finding that names it; the shipped standard chart and the coaching example pass through the
// command; and the schemas refuse an account with no code and a class outside the five.
//
//   node packages/naive/src/checks/check-chart-of-accounts-test.ts

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateValue } from "../records/validate.ts";
import { ACCOUNTS, catalogProblems, chartProblems, normalBalance, type Shared } from "./check-chart-of-accounts.ts";
import { CONCEPTS, DIMENSIONS } from "./check-financial-facts.ts";
import type { AccountCatalog, ChartOfAccounts, ConceptCatalog, DimensionCatalog, ExtensionTaxonomy } from "../records/types/records.d.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
const CHECK = join(repo, "packages/naive/src/checks/check-chart-of-accounts.ts");
const COACHING = join(repo, "packages/naive/src/records/examples/coaching");
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const json = <T>(file: string): T => JSON.parse(readFileSync(join(repo, file), "utf8")) as T;

const catalog = json<AccountCatalog>(ACCOUNTS), concepts = json<ConceptCatalog>(CONCEPTS), dimensions = json<DimensionCatalog>(DIMENSIONS);
const refs = new Set([...catalog.classes.map((c) => c.source), ...catalog.accounts.map((a) => a.source.standard)]);
const shared: Shared = {
  classes: new Map(catalog.classes.map((c) => [c.id, c])),
  accounts: new Map(catalog.accounts.map((a) => [a.id, a])),
  landings: new Map(concepts.concepts.map((c) => [c.qname, { balance: c.balance, period_type: c.period_type }])),
  dimensions: new Set(dimensions.dimensions.map((d) => d.id)),
};

// The standard chart.
t("the shipped standard chart holds together", catalogProblems(catalog, concepts, refs).length === 0, catalogProblems(catalog, concepts, refs));
t("every class the standard chart declares is one of the five elements", catalog.classes.length === 5 && catalog.classes.every((c) => ["asset", "liability", "equity", "revenue", "expense"].includes(c.id)));
t("every standard account rolls up to a concept of the concept catalog", catalog.accounts.every((a) => shared.landings.has(a.concept)));
t("the standard chart ships no account numbers", catalog.accounts.every((a) => /^[a-z][a-z0-9-]*$/.test(a.id) && !/^[0-9]/.test(a.id)));
t("an asset increases on the debit side and a contra asset on the credit side",
  normalBalance(shared.classes.get("asset") as AccountCatalog["classes"][number], false) === "debit" &&
  normalBalance(shared.classes.get("asset") as AccountCatalog["classes"][number], true) === "credit");

const cat = (change: (_c: AccountCatalog) => void) => { const c = structuredClone(catalog); change(c); return catalogProblems(c, concepts, refs).join("\n"); };
const catFails = (name: string, change: (_c: AccountCatalog) => void, says: RegExp) => { const out = cat(change); t(name, says.test(out), out); };
catFails("a class listed twice", (c) => { c.classes.push(c.classes[0]); }, /class asset is listed twice/);
catFails("a class source no layer holds", (c) => { c.classes[0].source = "made-up"; }, /names source made-up, which is not a reference id/);
catFails("an account source no layer holds", (c) => { c.accounts[0].source.standard = "made-up"; }, /names source made-up, which is not a reference id/);
catFails("an account listed twice", (c) => { c.accounts.push(c.accounts[0]); }, /is listed twice/);
catFails("an account of a class the chart does not declare", (c) => { c.accounts[0].class = "gain" as AccountCatalog["accounts"][number]["class"]; }, /is a gain, which the chart does not declare as a class/);
catFails("a concept the concept catalog lacks", (c) => { c.accounts[0].concept = "us-gaap:NoSuchThing"; }, /which is in neither the concept catalog/);
catFails("a concept with no balance", (c) => { const a = c.accounts.find((x) => x.id === "cash"); if (a) a.concept = "us-gaap:NetCashProvidedByUsedInOperatingActivities"; }, /carries no balance; an account lands on a debit or a credit side/);
catFails("a concept on the wrong side", (c) => { const a = c.accounts.find((x) => x.id === "cash"); if (a) a.concept = "us-gaap:AccountsPayableCurrent"; }, /whose normal balance is debit, but us-gaap:AccountsPayableCurrent is a credit concept/);
catFails("a duration concept on the balance sheet", (c) => { const a = c.accounts.find((x) => x.id === "cash"); if (a) a.concept = "us-gaap:Depreciation"; }, /takes an instant concept, but us-gaap:Depreciation is duration/);
catFails("an instant concept on the income statement", (c) => { const a = c.accounts.find((x) => x.id === "advertising"); if (a) a.concept = "us-gaap:Assets"; }, /takes a duration concept, but us-gaap:Assets is instant/);
catFails("a parent the chart does not have", (c) => { c.accounts[0].parent = "nowhere"; }, /rolls up into nowhere, which the chart does not have/);
catFails("an account that is its own parent", (c) => { c.accounts[0].parent = c.accounts[0].id; }, /is its own parent/);
catFails("a parent of another class", (c) => { const a = c.accounts.find((x) => x.id === "advertising"); if (a) a.parent = "cash"; }, /is an expense and rolls up into cash, which is an asset/);
catFails("a loop of parents", (c) => { const a = c.accounts.find((x) => x.id === "operating-expenses"), b = c.accounts.find((x) => x.id === "advertising"); if (a && b) { a.parent = "advertising"; b.parent = "operating-expenses"; } }, /rolls up into itself through/);
catFails("a class no account is of", (c) => { c.accounts = c.accounts.filter((a) => a.class !== "equity"); }, /class equity is declared and no account is of it/);
t("the schema refuses a class outside the five", validateValue("account-catalog.schema.json", { ...catalog, classes: [{ ...catalog.classes[0], id: "gain" }] }).status !== 0);
t("the schema refuses an account with a numeric id", validateValue("account-catalog.schema.json", { ...catalog, accounts: [{ ...catalog.accounts[0], id: "1000 cash" }] }).status !== 0);

// A business's own chart.
const tax: ExtensionTaxonomy = {
  namespace: "acme",
  members: [],
  elements: [{ qname: "acme:ProgramRevenue", label: "Program revenue", anchor: "us-gaap:Revenues", period_type: "duration", balance: "credit", data_type: "xbrli:monetaryItemType", source: "test" }],
};
const chart: ChartOfAccounts = {
  basis: "cash",
  accounts: [
    { code: "1000", name: "Bank", standard_account: "cash", status: "active", dimensions: ["instrument"], source: "money/operating" },
    { code: "4000", name: "Sales", standard_account: "gross-receipts", status: "active", dimensions: ["product"], source: "products/x" },
    { code: "4010", name: "Programs", standard_account: "gross-receipts", concept: "acme:ProgramRevenue", parent: "4000", status: "active", source: "finance/taxonomy" },
    { code: "4900", name: "Refunds", standard_account: "returns-and-allowances", parent: "4000", status: "active", source: "products/x" },
    { code: "6000", name: "Running costs", standard_account: "operating-expenses", status: "active", source: "finance/budget/x" },
    { code: "6900", name: "Old desk", standard_account: "rent-other-business-property", parent: "6000", status: "inactive", source: "finance/spend" },
  ],
};
const sound = chartProblems(chart, shared, tax, "c");
t("a sound chart passes with no warning", sound.errors.length === 0 && sound.warnings.length === 0, sound);

const run = (change: (_x: ChartOfAccounts) => void, taxonomy: ExtensionTaxonomy | null = tax) => { const x = structuredClone(chart); change(x); return chartProblems(x, shared, taxonomy, "c"); };
const fails = (name: string, change: (_x: ChartOfAccounts) => void, says: RegExp, taxonomy: ExtensionTaxonomy | null = tax) => { const out = run(change, taxonomy).errors.join("\n"); t(name, says.test(out), out); };
fails("a code used twice", (x) => { x.accounts.push(x.accounts[0]); }, /account code 1000 is used twice/);
fails("a standard account the catalog lacks", (x) => { x.accounts[0].standard_account = "petty-cash"; }, /answers to standard account petty-cash, which .* does not have/);
fails("a class that differs from the standard account's", (x) => { x.accounts[0].class = "expense"; }, /is an expense and answers to cash, which is an asset/);
fails("no standard account and no class", (x) => { x.accounts[0].standard_account = null; delete x.accounts[0].class; }, /names its own class, and it names none/);
fails("no standard account and no concept", (x) => { x.accounts[0].standard_account = null; x.accounts[0].class = "asset"; }, /names the concept it is reported as, and it names none/);
fails("a concept in neither the catalog nor the extensions", (x) => { x.accounts[1].concept = "acme:Nothing"; }, /which is in neither the concept catalog .* nor the business's extension taxonomy/);
fails("an extension concept with no taxonomy to hold it", () => {}, /acme:ProgramRevenue, which is in neither/, null);
fails("an own concept on the wrong side", (x) => { x.accounts[1].concept = "us-gaap:AccountsPayableCurrent"; }, /takes a duration concept, but us-gaap:AccountsPayableCurrent is instant/);
fails("a dimension the catalog lacks", (x) => { x.accounts[0].dimensions = ["flavour"]; }, /names dimension flavour, which .* does not have/);
fails("a dimension a fact keeps in a field of its own", (x) => { x.accounts[0].dimensions = ["period"]; }, /names dimension period, which a fact keeps in a field of its own/);
fails("a parent the chart does not have", (x) => { x.accounts[0].parent = "9999"; }, /rolls up into 9999, which the chart does not have/);
fails("an account that is its own parent", (x) => { x.accounts[0].parent = "1000"; }, /is its own parent/);
fails("a parent of another class", (x) => { x.accounts[1].parent = "1000"; }, /is a revenue and rolls up into 1000, which is an asset/);
fails("a loop of parents", (x) => { x.accounts[1].parent = "4010"; }, /rolls up into itself through/);
fails("an active account under a closed one", (x) => { x.accounts[4].status = "inactive"; x.accounts[5].status = "active"; }, /is active and rolls up into 6000, which is closed/);
const own = run((x) => { x.accounts[0].standard_account = null; x.accounts[0].class = "asset"; x.accounts[0].concept = "us-gaap:CashAndCashEquivalentsAtCarryingValue"; });
t("an account that answers to no standard account passes with a warning", own.errors.length === 0 && /nothing compares it with another business's books/.test(own.warnings.join("\n")), own);
t("the schema refuses an account with no code", validateValue("chart-of-accounts.schema.json", { ...chart, accounts: [{ name: "x", standard_account: null, status: "active", source: "t" }] }).status !== 0);
t("the schema refuses a basis outside the three", validateValue("chart-of-accounts.schema.json", { ...chart, basis: "hybrid" }).status !== 0);

// The command.
const cmd = (args: string[]) => { const r = spawnSync(process.execPath, [CHECK, ...args], { encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };
const clean = cmd([]);
t("the command passes on the shipped standard chart", clean.status === 0 && /83 standard accounts in 5 classes/.test(clean.out), clean);
const example = cmd([COACHING, "--json"]);
const report = example.status === 0 ? JSON.parse(example.out) as { ok: boolean; charts: number; accounts: number; warnings: string[] } : null;
t("the coaching example's chart passes", report?.ok === true && report.charts === 1 && report.accounts === 20 && report.warnings.length === 0, example);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
