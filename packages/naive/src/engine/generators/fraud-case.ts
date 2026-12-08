// Record generator for fraud case (ACFE fraud tree (asset misappropriation, corruption, financial statement fraud) and its detection methods), generated from packages/naive/src/functions/finance/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("fraud-case");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
