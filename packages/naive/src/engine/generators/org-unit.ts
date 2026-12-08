// Record generator for organisational unit (W3C Organization Ontology (org:OrganizationalUnit, org:unitOf, org:Post, org:headOf, org:classification)), generated from packages/naive/src/functions/human-capital/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("org-unit");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
