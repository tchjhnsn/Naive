// Record generator for intellectual property asset (WIPO Standard ST.96 intellectual property data; WIPO ST.3 jurisdiction codes), generated from packages/naive/src/functions/external-relationships/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("ip-asset");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
