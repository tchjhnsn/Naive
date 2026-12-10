// Record generator for inspection (ISO 2859-1 sampling by attributes; ISO 9001:2015 clause 8.6 release of products and services; ISO/IEC 17025 for a calibration certificate), generated from packages/naive/src/functions/supply-chain/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("inspection");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
