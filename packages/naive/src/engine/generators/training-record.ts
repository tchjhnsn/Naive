// Record generator for training record (ISO 10015:2019 7.4 evaluation records; xAPI 1.0.3 statement (actor, verb, object, result, timestamp)), generated from packages/naive/src/functions/human-capital/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("training-record");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
