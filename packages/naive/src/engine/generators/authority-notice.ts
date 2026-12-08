// Record generator for authority notice (Standard Business Reporting; ISO 37301:2021 clause 9.1.2), generated from packages/naive/src/functions/risk-and-compliance/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("authority-notice");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
