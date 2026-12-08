// Record generator for waste manifest (US EPA Form 8700-22 uniform hazardous waste manifest; 40 CFR 262 subpart B), generated from packages/naive/src/functions/assets/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("waste-manifest");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
