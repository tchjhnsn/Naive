// Record generator for architecture principle (TOGAF 10 architecture principles (name, statement, rationale, implications)), generated from packages/naive/src/functions/it/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("architecture-principle");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
