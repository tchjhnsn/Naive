#!/usr/bin/env node
// Checks the chart of accounts (EE-291): the standard chart Naive ships and each business's own chart mapped onto it.
// An account is a line of a ledger; a concept is a line of a statement. The schemas hold one record's shape, and this
// checks what crosses files, above all that every account rolls up to a concept, so a trial balance becomes facts.
//
//   node packages/naive/src/checks/check-chart-of-accounts.ts [<workspace or venture dir>] [--json]
//
// With no folder it checks the standard chart alone. Errors (exit 1):
//   catalog   the standard chart (packages/naive/src/functions/finance/accounts.json) lists a class or an account id
//             twice, names a source no layer's references.json holds, gives an account a class it does not declare, a
//             parent that is missing, is itself, is of another class or loops, or declares a class no account uses
//   roll-up   an account whose concept the concept catalog lacks, whose concept carries no balance (so nothing says
//             which side it lands on), whose concept's balance is not its class's normal balance, or whose concept's
//             period type does not suit its class's statement (instant on the balance sheet, duration on the income
//             statement). A contra account keeps its class's concept and reverses only its own normal balance
//   schema    a finance/accounts.json that does not match chart-of-accounts.schema.json
//   chart     a business account whose code is used twice, whose standard account the catalog lacks, whose class
//             differs from that standard account's, that maps to no standard account and names no class or no concept
//             of its own, whose concept is in neither the concept catalog nor the business's extension taxonomy
//             (finance/taxonomy.json), whose parent is missing, is itself, is of another class or loops, that is
//             active under an inactive parent, or that names a dimension the dimension catalog lacks or one a fact
//             keeps in a field of its own (period, scenario)
//
// Warnings: a business account that maps to no standard account, because nothing compares it with another business's.
//
// The rules are pure (catalogProblems, chartProblems), so the test runs them on records with no venture on disk.
// Reading is an Effect through VentureFs (EE-125). It writes nothing and calls no model.

import { Effect } from "effect";
import { join } from "node:path";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { validateValue } from "../records/validate.ts";
import { referenceIds } from "./check-activities.ts";
import { venturesIn } from "./check-goals.ts";
import { CONCEPTS, DIMENSIONS } from "./check-financial-facts.ts";
import type { AccountCatalog, ChartOfAccounts, ConceptCatalog, DimensionCatalog, ExtensionTaxonomy } from "../records/types/records.d.ts";

export const ACCOUNTS = "packages/naive/src/functions/finance/accounts.json";
// EE_ROOT points the check at another copy of the repository (used by check-chart-of-accounts-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
/** Dimensions a fact keeps in a field of its own, so an account never names them (EE-290). */
const OWN_FIELDS = new Set(["period", "scenario"]);

type Class = AccountCatalog["classes"][number];
type Account = AccountCatalog["accounts"][number];
/** What a concept says about where a value lands: enough for the roll-up rules, from the catalog or an extension. */
export type Landing = { balance: "debit" | "credit" | null; period_type: "instant" | "duration" };
export type Problems = { errors: string[]; warnings: string[] };

/** What the venture rules read from the framework. */
export interface Shared {
  readonly classes: ReadonlyMap<string, Class>;
  readonly accounts: ReadonlyMap<string, Account>;
  readonly landings: ReadonlyMap<string, Landing>;
  readonly dimensions: ReadonlySet<string>;
}

/** "a" or "an" before a word, so a finding reads as a sentence. */
const a = (word: string) => `${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}`;

/** The side an account itself increases on: its class's, reversed when it reduces the line it rolls up to. Pure. */
export function normalBalance(cls: Class, contra: boolean | undefined): "debit" | "credit" {
  if (!contra) return cls.normal_balance;
  return cls.normal_balance === "debit" ? "credit" : "debit";
}

/** Everything wrong with one account's roll-up to its concept. Pure, and shared by both charts. */
function rollUpProblems(what: string, cls: Class, concept: string, landing: Landing | undefined, file: string): string[] {
  const out: string[] = [];
  if (!landing) return [`${file}: ${what} is reported as ${concept}, which is in neither the concept catalog (${CONCEPTS}) nor the business's extension taxonomy`];
  if (landing.balance === null) out.push(`${file}: ${what} is reported as ${concept}, which carries no balance; an account lands on a debit or a credit side`);
  else if (landing.balance !== cls.normal_balance) out.push(`${file}: ${what} is ${a(cls.id)}, whose normal balance is ${cls.normal_balance}, but ${concept} is ${a(landing.balance)} concept`);
  const wanted = cls.statement === "balance-sheet" ? "instant" : "duration";
  if (landing.period_type !== wanted) out.push(`${file}: ${what} is ${a(cls.id)}, reported on the ${cls.statement}, which takes ${a(wanted)} concept, but ${concept} is ${landing.period_type}`);
  return out;
}

/** Walks parents from one account and says where it loops, or null. Pure. */
function loop(id: string, parentOf: (_x: string) => string | undefined): string | null {
  const seen = new Set<string>([id]);
  for (let at = parentOf(id); at !== undefined; at = parentOf(at)) {
    if (seen.has(at)) return at;
    seen.add(at);
  }
  return null;
}

/** Everything wrong with the standard chart itself. Pure. */
export function catalogProblems(catalog: AccountCatalog, concepts: ConceptCatalog, references: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const classes = new Map<string, Class>();
  for (const c of catalog.classes) {
    if (classes.has(c.id)) out.push(`${ACCOUNTS}: class ${c.id} is listed twice`);
    classes.set(c.id, c);
    if (!references.has(c.source)) out.push(`${ACCOUNTS}: class ${c.id} names source ${c.source}, which is not a reference id in any layer's references.json`);
  }
  const landings = new Map(concepts.concepts.map((c) => [c.qname, { balance: c.balance, period_type: c.period_type } as Landing]));
  const accounts = new Map<string, Account>();
  for (const x of catalog.accounts) {
    if (accounts.has(x.id)) out.push(`${ACCOUNTS}: account ${x.id} is listed twice`);
    accounts.set(x.id, x);
  }
  const used = new Set<string>();
  for (const x of catalog.accounts) {
    if (!references.has(x.source.standard)) out.push(`${ACCOUNTS}: account ${x.id} names source ${x.source.standard}, which is not a reference id in any layer's references.json`);
    const cls = classes.get(x.class);
    if (!cls) { out.push(`${ACCOUNTS}: account ${x.id} is ${a(x.class)}, which the chart does not declare as a class`); continue; }
    used.add(cls.id);
    out.push(...rollUpProblems(`account ${x.id}`, cls, x.concept, landings.get(x.concept), ACCOUNTS));
    if (x.parent === undefined) continue;
    if (x.parent === x.id) { out.push(`${ACCOUNTS}: account ${x.id} is its own parent`); continue; }
    const parent = accounts.get(x.parent);
    if (!parent) out.push(`${ACCOUNTS}: account ${x.id} rolls up into ${x.parent}, which the chart does not have`);
    else if (parent.class !== x.class) out.push(`${ACCOUNTS}: account ${x.id} is ${a(x.class)} and rolls up into ${x.parent}, which is ${a(parent.class)}; an account rolls up within its class`);
  }
  for (const x of catalog.accounts) {
    const at = loop(x.id, (id) => accounts.get(id)?.parent);
    if (at) out.push(`${ACCOUNTS}: account ${x.id} rolls up into itself through ${at}`);
  }
  for (const c of catalog.classes) if (!used.has(c.id)) out.push(`${ACCOUNTS}: class ${c.id} is declared and no account is of it`);
  return out;
}

/** Everything wrong with one business's chart. Pure. */
export function chartProblems(chart: ChartOfAccounts, shared: Shared, tax: ExtensionTaxonomy | null, file: string): Problems {
  const errors: string[] = [], warnings: string[] = [];
  const extensions = new Map((tax?.elements ?? []).map((e) => [e.qname, { balance: e.balance, period_type: e.period_type } as Landing]));
  const landing = (q: string) => shared.landings.get(q) ?? extensions.get(q);
  const byCode = new Map<string, ChartOfAccounts["accounts"][number]>();
  for (const x of chart.accounts) {
    if (byCode.has(x.code)) errors.push(`${file}: account code ${x.code} is used twice`);
    byCode.set(x.code, x);
  }
  for (const x of chart.accounts) {
    const standard = x.standard_account === null ? null : shared.accounts.get(x.standard_account);
    if (x.standard_account !== null && !standard) {
      errors.push(`${file}: account ${x.code} answers to standard account ${x.standard_account}, which ${ACCOUNTS} does not have`);
    } else {
      const classId = standard ? standard.class : x.class;
      if (standard && x.class !== undefined && x.class !== standard.class) errors.push(`${file}: account ${x.code} is ${a(x.class)} and answers to ${standard.id}, which is ${a(standard.class)}`);
      const concept = x.concept ?? standard?.concept;
      if (!classId) errors.push(`${file}: account ${x.code} answers to no standard account, so it names its own class, and it names none`);
      if (!concept) errors.push(`${file}: account ${x.code} answers to no standard account, so it names the concept it is reported as, and it names none`);
      if (classId && concept) {
        const cls = shared.classes.get(classId);
        if (!cls) errors.push(`${file}: account ${x.code} is ${a(classId)}, which ${ACCOUNTS} does not declare as a class`);
        else errors.push(...rollUpProblems(`account ${x.code}`, cls, concept, landing(concept), file));
      }
    }
    if (x.standard_account === null) warnings.push(`${file}: account ${x.code} answers to no standard account, so nothing compares it with another business's books`);
    for (const d of x.dimensions ?? []) {
      if (OWN_FIELDS.has(d)) errors.push(`${file}: account ${x.code} names dimension ${d}, which a fact keeps in a field of its own`);
      else if (!shared.dimensions.has(d)) errors.push(`${file}: account ${x.code} names dimension ${d}, which ${DIMENSIONS} does not have`);
    }
    if (x.parent === undefined) continue;
    if (x.parent === x.code) { errors.push(`${file}: account ${x.code} is its own parent`); continue; }
    const parent = byCode.get(x.parent);
    if (!parent) { errors.push(`${file}: account ${x.code} rolls up into ${x.parent}, which the chart does not have`); continue; }
    const mine = shared.accounts.get(x.standard_account ?? "")?.class ?? x.class;
    const theirs = shared.accounts.get(parent.standard_account ?? "")?.class ?? parent.class;
    if (mine && theirs && mine !== theirs) errors.push(`${file}: account ${x.code} is ${a(mine)} and rolls up into ${x.parent}, which is ${a(theirs)}; an account rolls up within its class`);
    if (x.status === "active" && parent.status === "inactive") errors.push(`${file}: account ${x.code} is active and rolls up into ${x.parent}, which is closed`);
  }
  for (const x of chart.accounts) {
    const at = loop(x.code, (id) => byCode.get(id)?.parent);
    if (at) errors.push(`${file}: account ${x.code} rolls up into itself through ${at}`);
  }
  return { errors, warnings };
}

const schemaErrors = (schema: string, value: unknown, file: string): string[] => {
  const v = validateValue(schema, value);
  return v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l)).map((l: string) => `${file}: ${l}`);
};
const read = (file: string) => readJson(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));

/** The standard chart with the catalogs it rolls up to, and what is wrong with the standard chart itself. */
export const sharedInputs = Effect.gen(function* () {
  const catalog = (yield* read(ACCOUNTS)) as AccountCatalog;
  const concepts = (yield* read(CONCEPTS)) as ConceptCatalog;
  const dimensions = (yield* read(DIMENSIONS)) as DimensionCatalog;
  const errors = schemaErrors("account-catalog.schema.json", catalog, ACCOUNTS);
  if (!errors.length) errors.push(...catalogProblems(catalog, concepts, yield* referenceIds));
  const shared: Shared = {
    classes: new Map(catalog.classes.map((c) => [c.id, c])),
    accounts: new Map(catalog.accounts.map((a) => [a.id, a])),
    landings: new Map(concepts.concepts.map((c) => [c.qname, { balance: c.balance, period_type: c.period_type } as Landing])),
    dimensions: new Set(dimensions.dimensions.map((d) => d.id)),
  };
  return { shared, errors, catalog };
});

/** One venture's own chart, checked. A venture with no chart is fine: not every business keeps one yet. */
export const ventureProblems = (dir: string, name: string, shared: Shared) => Effect.gen(function* () {
  const fs = yield* VentureFs;
  const errors: string[] = [], warnings: string[] = [];
  const file = ventureFile(dir, "finance/accounts.json");
  if (!(yield* fs.exists(file))) return { errors, warnings, accounts: 0, charts: 0 };
  const shown = `${name}/finance/accounts.json`;
  const raw = yield* readJson(file).pipe(Effect.mapError((e) => new CannotRun({ message: `${shown}: ${describe(e)}`, cause: e })));
  const bad = schemaErrors("chart-of-accounts.schema.json", raw, shown);
  if (bad.length) return { errors: bad, warnings, accounts: 0, charts: 1 };
  let tax: ExtensionTaxonomy | null = null;
  const taxFile = ventureFile(dir, "finance/taxonomy.json");
  if (yield* fs.exists(taxFile)) {
    const t = yield* readJson(taxFile).pipe(Effect.mapError((e) => new CannotRun({ message: `${name}/finance/taxonomy.json: ${describe(e)}`, cause: e })));
    if (!schemaErrors("extension-taxonomy.schema.json", t, `${name}/finance/taxonomy.json`).length) tax = t as ExtensionTaxonomy;
  }
  const chart = raw as ChartOfAccounts;
  const found = chartProblems(chart, shared, tax, shown);
  return { errors: found.errors, warnings: found.warnings, accounts: chart.accounts.length, charts: 1 };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const [dir] = args.filter((a) => !a.startsWith("--"));
  const json = args.includes("--json");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const { shared, errors: catalogErrors, catalog } = yield* sharedInputs;
    const errors = [...catalogErrors], warnings: string[] = [];
    const roots = dir ? yield* venturesIn(dir) : [];
    if (dir && !roots.length) return yield* new CannotRun({ message: `no venture.json in ${dir} or below it` });
    let accounts = 0, charts = 0;
    for (const vdir of roots) {
      const r = yield* ventureProblems(vdir, vdir.slice(dir.length).replace(/^\/+/, "") || ".", shared);
      errors.push(...r.errors); warnings.push(...r.warnings);
      accounts += r.accounts; charts += r.charts;
    }
    const concepts = new Set(catalog.accounts.map((a) => a.concept)).size;
    if (json) { console.log(JSON.stringify({ ok: errors.length === 0, errors, warnings, classes: catalog.classes.length, standard_accounts: catalog.accounts.length, concepts, ventures: roots.length, charts, accounts }, null, 2)); if (errors.length) process.exitCode = 1; return; }
    for (const w of warnings) console.warn(`warning: ${w}`);
    if (errors.length) { console.error(errors.map((e) => `FAIL  ${e}`).join("\n")); process.exitCode = 1; return; }
    console.log(`ok  ${catalog.accounts.length} standard accounts in ${catalog.classes.length} classes roll up to ${concepts} concepts.`);
    if (dir) console.log(`ok  ${accounts} accounts in ${charts} ${charts === 1 ? "chart" : "charts"} across ${roots.length} ${roots.length === 1 ? "venture" : "ventures"}: every standard account, class, concept, parent and dimension resolves.`);
  });
  await runMain(program);
}
