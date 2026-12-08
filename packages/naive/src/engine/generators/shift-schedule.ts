// Record generator for shift schedule (ISO 8601-1:2019 time intervals; IANA time zone names), generated from packages/naive/src/functions/human-capital/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("shift-schedule");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
