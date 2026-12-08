// Record generator for tax registration (UBL 2.3 PartyTaxScheme (CompanyID, TaxScheme, RegistrationName, ExemptionReason)), generated from packages/naive/src/functions/finance/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("tax-registration");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
