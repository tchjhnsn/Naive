// Record generator for work order (ISO 55000:2024 asset management; ISO 14224:2016 maintenance record and failure data; EN 13306 maintenance types), generated from packages/naive/src/functions/assets/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("work-order");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
