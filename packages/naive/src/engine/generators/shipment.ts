// Record generator for shipment (UBL 2.3 Despatch Advice; GS1 EPCIS 2.0 shipping and receiving events), generated from packages/naive/src/functions/supply-chain/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("shipment");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
