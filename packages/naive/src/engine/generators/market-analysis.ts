// Record generator for the market analysis (EE-283, EE-099). The agent asks the market's size with its evidence, the segments, the trends and the industry.
import { cli } from "./generate.ts";
import { strategyGenerator } from "./strategy-record.ts";

const gen = strategyGenerator("market-analysis", () => "foundation/market-analysis", { fields: [], says: "" });
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
