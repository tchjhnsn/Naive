// Record generator for bill of materials (ISO 10303-242 (STEP AP242) product structure; ISA-95 material definition), generated from packages/naive/src/functions/supply-chain/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("bill-of-materials");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
