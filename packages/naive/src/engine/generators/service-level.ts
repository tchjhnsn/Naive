// Record generator for service level (ISO/IEC 20000-1:2018 8.3.3 service level management), generated from packages/naive/src/functions/service-delivery/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("service-level");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
