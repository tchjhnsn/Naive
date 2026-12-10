// Record generator for the lifecycle shapes (F-record-types, EE-099): it asks what the schema asks and drafts one that passes it.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("lifecycle-shapes");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
