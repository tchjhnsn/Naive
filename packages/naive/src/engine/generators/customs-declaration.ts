// Record generator for customs declaration (WCO Data Model 3.x declaration (goods item, commodity code, customs value, duty and tax); HS 2022 tariff nomenclature), generated from packages/naive/src/functions/finance/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("customs-declaration");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
