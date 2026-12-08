// Record generator for measure reading (ISO/IEC 15939:2017 measurement process; XBRL fact (entity, period and scenario as its context)), generated from packages/naive/src/functions/capabilities/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("measure-reading");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
