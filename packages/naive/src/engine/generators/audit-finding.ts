// Record generator for audit finding (ISO 19011:2018 clause 6.4.8, generating audit findings), generated from packages/naive/src/functions/risk-and-compliance/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("audit-finding");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
