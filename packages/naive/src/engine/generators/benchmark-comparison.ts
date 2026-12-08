// Record generator for benchmark comparison (APQC Open Standards Benchmarking (measure, peer group and quartiles)), generated from packages/naive/src/functions/capabilities/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("benchmark-comparison");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
