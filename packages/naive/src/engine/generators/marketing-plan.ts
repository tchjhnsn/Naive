// Record generator for marketing plan (American Marketing Association marketing plan (situation analysis, objectives, target market, marketing mix, budget, controls)), generated from packages/naive/src/functions/marketing-and-sales/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("marketing-plan");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
