// Record generator for journal entry (XBRL GL (entry header, entry detail, account, amount, sign, document reference)), generated from packages/naive/src/functions/finance/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("journal-entry");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
