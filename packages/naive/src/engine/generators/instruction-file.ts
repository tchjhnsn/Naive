// Record generator for instruction file (AGENTS.md convention (agents.md); ISO/IEC/IEEE 26514:2022 information for users), generated from packages/naive/src/functions/it/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("instruction-file");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
