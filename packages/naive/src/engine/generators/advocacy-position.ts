// Record generator for advocacy position (US Lobbying Disclosure Act LD-1 and LD-2 disclosure fields), generated from packages/naive/src/functions/external-relationships/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("advocacy-position");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
