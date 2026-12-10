// Record generator for payment (ISO 20022 pain.001 credit transfer initiation and camt.054 debit or credit notification (EndToEndId, InstructedAmount, RequestedExecutionDate, RemittanceInformation, ValueDate)), generated from packages/naive/src/functions/finance/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("payment");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
