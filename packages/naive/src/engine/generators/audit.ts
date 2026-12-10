// Record generator for audit (ISO 19011:2018 clauses 5 and 6, managing and performing an audit programme), generated from packages/naive/src/functions/risk-and-compliance/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("audit");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
