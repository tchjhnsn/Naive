// Record generator for purchase requisition (UBL 2.3 Order, as the requested order before it is placed), generated from packages/naive/src/functions/supply-chain/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("requisition");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
