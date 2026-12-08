// Record generator for corporate transaction (ABA Model Stock Purchase Agreement; ABA Model Asset Purchase Agreement), generated from packages/naive/src/functions/strategy/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("corporate-transaction");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
