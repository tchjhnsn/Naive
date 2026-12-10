// Record generator for the business's industry (EE-099): the NAICS classification of what it produces, written
// through foundation/industry, a view of the venture record. The agent asks for the code; the label is the
// business's own words for it. Only a person writes the route, so the draft goes to the write chain as any other.
import { cli } from "./generate.ts";
import { strategyGenerator } from "./strategy-record.ts";

const gen = strategyGenerator("venture-industry", () => "foundation/industry",
  { fields: ["code"], says: "an industry needs its NAICS code (packages/naive/src/functions/naics.json)" });
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
