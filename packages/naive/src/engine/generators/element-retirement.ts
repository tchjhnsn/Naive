// Record generator for element retirement (APQC Process Classification Framework 8.0, 13.2 Manage business processes), generated from packages/naive/src/functions/capabilities/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("element-retirement");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
