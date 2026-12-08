// Record generator for project (ISO 21502:2020 project management guidance (sponsor, scope, schedule, cost and benefits); ISO 21504:2022 for the portfolio field), generated from packages/naive/src/functions/capabilities/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("project");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
