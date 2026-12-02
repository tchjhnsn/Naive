// Record generator for the mission (EE-283, EE-099). The agent asks what the business does, for whom and why; a person settles it.
import { cli } from "./generate.ts";
import { strategyGenerator } from "./strategy-record.ts";

const gen = strategyGenerator("mission", () => "foundation/mission", { fields: ["statement"], says: "a mission needs its statement" });
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
