// Record generator for hazardous substance (GHS rev. 10 safety data sheet sections 1, 2, 7, 8 and 14; OSHA Hazard Communication Standard 29 CFR 1910.1200), generated from packages/naive/src/functions/assets/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("hazardous-substance");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
