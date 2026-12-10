// Record generator for return authorisation (UBL 2.3 ReceiptAdvice; return merchandise authorisation), generated from packages/naive/src/functions/customer-service/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("return-authorisation");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
