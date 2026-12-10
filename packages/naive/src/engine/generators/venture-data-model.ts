// Record generator for venture data model (ISO/IEC 11179-3 metadata registry (data element concept, data element, value domain, definition)), generated from packages/naive/src/functions/it/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("venture-data-model");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
