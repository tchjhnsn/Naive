// Record generator for legal matter (LEDES 1998B matter fields; UTBMS practice areas), generated from packages/naive/src/functions/external-relationships/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("legal-matter");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
