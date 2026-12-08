// Record generator for customer survey (ISO 20252:2019 market, opinion and social research; Net Promoter Score), generated from packages/naive/src/functions/customer-service/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("survey");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
