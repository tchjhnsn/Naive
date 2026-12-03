// Record generator for the standard financial statements (EE-299), packages/naive/src/functions/finance/statements.json:
// each statement's line items in the order a reader expects them, and the concept of the concept catalog each line
// reports. Nothing here is Naive's invention: draft takes the statements as they are read from the taxonomy's statement
// presentation and refuses a statement or a line id listed twice. format writes one line item per line and keeps the
// statements in the order they are given, because a statement's order is the standard's and never sorted by a machine.
// packages/naive/src/checks/check-statements.ts checks the result across files (concepts, period types, roles, sources).
import { cli, questions, schemaOf, validate } from "./generate.ts";
import type { StatementCatalog } from "../../records/types/records.d.ts";

export const record = "statement-catalog";
export const FILE = "packages/naive/src/functions/finance/statements.json";
export const NOTE = "The standard financial statements Naive ships (EE-299): for each statement, its line items in the order a reader expects them and the concept of packages/naive/src/functions/finance/concepts.json each line reports. The order is not Naive's. It is the statement presentation of the US GAAP Financial Reporting Taxonomy, whose authority is the FASB Accounting Standards Codification, with the IFRS statement named beside it. A line's role is the XBRL preferred label role: total and negated-total mark a subtotal or a total, negated shows a value as a deduction, and period-start and period-end read the instant at each end of a duration, which is how an opening and a closing balance share one concept. A line with concept null is a heading that reports nothing. Nothing here is computed: a statement is rendered from the business's financial-facts (finance/facts/<id>.json) and a line with no fact is a hole. Checked by packages/naive/src/checks/check-statements.ts.";

export type Statement = StatementCatalog["statements"][number];
export type Line = Statement["lines"][number];

export const describe = () => ({ record, ask: questions(schemaOf(record).properties.statements.items, "statements[]."),
  derived: { order: "the statements and their lines stay in the order the taxonomy presents them", published: "a line's label is the concept's preferred label in the taxonomy's statement presentation" } });

export function draft(a: { statements?: Statement[]; decided?: string }) {
  if (!a.statements?.length) return { ok: false, record, errors: ["the catalog needs at least one statement"] };
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const s of a.statements) {
    if (seen.has(s.id)) errors.push(`statement ${s.id} is listed twice`);
    seen.add(s.id);
    const lines = new Set<string>();
    for (const l of s.lines) { if (lines.has(l.id)) errors.push(`statement ${s.id} lists the line ${l.id} twice`); lines.add(l.id); }
  }
  const rec: StatementCatalog = { decided: a.decided ?? "EE-299", note: NOTE, statements: a.statements };
  const v = validate(record, rec);
  return { ok: v.ok && !errors.length, record, file: FILE, draft: rec, errors: [...v.errors, ...errors] };
}

/** The file's bytes: the header and each statement as indented JSON, with one line item per line in schema order. */
export function format(rec: StatementCatalog): string {
  const keys = ["id", "label", "level", "concept", "role", "says"] as const;
  const line = (l: Line) => `        {${keys.filter((k) => l[k] !== undefined).map((k) => `${JSON.stringify(k)}: ${JSON.stringify(l[k])}`).join(", ")}}`;
  const statement = (s: Statement) => {
    const { lines, ...head } = s;
    const body = JSON.stringify(head, null, 2).slice(0, -2).split("\n").map((x, i) => (i ? `    ${x}` : x)).join("\n");
    return `    ${body},\n      "lines": [\n${lines.map(line).join(",\n")}\n      ]\n    }`;
  };
  const { statements, ...header } = rec;
  return `${JSON.stringify(header, null, 2).slice(0, -2)},\n  "statements": [\n${statements.map(statement).join(",\n")}\n  ]\n}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
