// Record generator for the value proposition (EE-283, EE-099). The agent asks why the customers choose this business, which profiles it is for, its advantage and the proof.
import { cli } from "./generate.ts";
import { strategyGenerator } from "./strategy-record.ts";

const gen = strategyGenerator("value-proposition", () => "foundation/value-proposition", { fields: ["statement"], says: "a value proposition needs its statement" });
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
