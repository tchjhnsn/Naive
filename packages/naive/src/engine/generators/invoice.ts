// Record generator for invoice (UBL 2.3 Invoice; EN 16931 core invoice model (IssueDate, DueDate, InvoiceLine, TaxTotal, LegalMonetaryTotal)), generated from packages/naive/src/functions/finance/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("invoice");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
