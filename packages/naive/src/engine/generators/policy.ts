// Record generator for policy (ISO 37301:2021 clause 5.2 compliance policy; ISO/IEC 27001:2022 clause 5.2 policy), generated from packages/naive/src/functions/risk-and-compliance/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("policy");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
