// Record generator for legal hold (EDRM preservation; Federal Rule of Civil Procedure 37(e), United States), generated from packages/naive/src/functions/risk-and-compliance/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("legal-hold");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
