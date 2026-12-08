// Record generator for price list (UBL 2.3 Catalogue (CatalogueLine, RequiredItemLocationQuantity, Price, ValidityPeriod, AllowanceCharge)), generated from packages/naive/src/functions/marketing-and-sales/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("price-list");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
