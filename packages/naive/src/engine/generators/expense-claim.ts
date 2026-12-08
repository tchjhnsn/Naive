// Record generator for expense claim (UBL 2.3 expense report fields (IssueDate, lines with Item and Price, TaxTotal, LegalMonetaryTotal)), generated from packages/naive/src/functions/finance/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("expense-claim");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
