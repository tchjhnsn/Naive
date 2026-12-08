// Record generator for sales order (UBL 2.3 Order (IssueDate, BuyerCustomerParty, OrderLine, Delivery, PaymentTerms, AnticipatedMonetaryTotal)), generated from packages/naive/src/functions/marketing-and-sales/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("sales-order");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
