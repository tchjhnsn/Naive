// Record generator for skill (ESCO v1 skill pillar (preferredLabel, skillType, reuseLevel); O*NET content model elements), generated from packages/naive/src/functions/human-capital/record-types.json by scripts/record-catalog.ts.
import { cli } from "./generate.ts";
import { catalogGenerator } from "./catalog-record.ts";

const gen = catalogGenerator("skill");
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
