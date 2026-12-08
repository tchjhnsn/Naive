// Record generator for timesheet (HR Open Standards TimeCard (worker, period, time entries, pay code, approval)), generated from packages/naive/src/functions/human-capital/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("timesheet");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
