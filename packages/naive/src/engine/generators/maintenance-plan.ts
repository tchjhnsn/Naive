// Record generator for maintenance and capital plan (ISO 55001:2024 6.2.2 asset management plans and 6.2.1 objectives; EN 13306 maintenance policies), generated from packages/naive/src/functions/assets/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("maintenance-plan");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
