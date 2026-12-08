// Record generator for training plan (ISO 10015:2019 (defining needs, designing and planning, providing for, evaluating outcomes)), generated from packages/naive/src/functions/human-capital/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("training-plan");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
