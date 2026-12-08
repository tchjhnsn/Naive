// Record generator for board meeting (Model Business Corporation Act 8.20 to 8.24; Robert's Rules of Order), generated from packages/naive/src/functions/external-relationships/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("board-meeting");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
