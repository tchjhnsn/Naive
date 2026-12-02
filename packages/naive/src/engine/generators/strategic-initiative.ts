// Record generator for the strategic initiative (EE-283, EE-099). The agent asks the initiative's name, the goals it serves, its owner, dates, budget and milestones.
import { cli } from "./generate.ts";
import { strategyGenerator } from "./strategy-record.ts";

const gen = strategyGenerator("strategic-initiative", (r) => `foundation/initiatives/${String(r.id)}`, { fields: ["name", "serves"], says: "an initiative needs a name and the goals it serves" });
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
