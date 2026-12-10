// Record generator for research synthesis (ISO 20252:2019 market, opinion and social research, 4.7 and its reporting requirements), generated from packages/naive/src/functions/strategy/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("research-synthesis");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
