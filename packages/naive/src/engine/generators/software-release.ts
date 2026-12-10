// Record generator for software release (ISO/IEC 20000-1:2018 8.5.3 release and deployment management), generated from packages/naive/src/functions/it/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("software-release");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
