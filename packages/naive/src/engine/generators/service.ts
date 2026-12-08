// Record generator for it service (ISO/IEC 20000-1:2018 8.2.4 service catalogue management), generated from packages/naive/src/functions/it/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("service");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
