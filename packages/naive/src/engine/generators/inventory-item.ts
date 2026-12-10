// Record generator for inventory item (GS1 General Specifications (GTIN); UBL 2.3 Item), generated from packages/naive/src/functions/supply-chain/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("inventory-item");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
