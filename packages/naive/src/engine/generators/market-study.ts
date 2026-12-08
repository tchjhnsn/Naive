// Record generator for market study (ISO 20252:2019 market, opinion and social research (objectives, methodology, fieldwork, reporting, limitations)), generated from packages/naive/src/functions/marketing-and-sales/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("market-study");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
