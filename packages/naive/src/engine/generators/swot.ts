// Record generator for the SWOT analysis (EE-283, EE-099). The agent asks each strength, weakness, opportunity and threat with the records that show it.
import { cli } from "./generate.ts";
import { strategyGenerator } from "./strategy-record.ts";

const gen = strategyGenerator("swot", () => "foundation/swot", { fields: [], says: "" });
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
