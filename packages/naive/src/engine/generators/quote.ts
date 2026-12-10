// Record generator for quote (UBL 2.3 Quotation (IssueDate, ValidityPeriod, SellerSupplierParty, BuyerCustomerParty, QuotationLine, QuotedMonetaryTotal)), generated from packages/naive/src/functions/marketing-and-sales/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("quote");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
