// Record generator for the vision (EE-283, EE-099). The agent asks where the business means to be and by when; a person settles it.
import { cli } from "./generate.ts";
import { strategyGenerator } from "./strategy-record.ts";

const gen = strategyGenerator("vision", () => "foundation/vision", { fields: ["statement"], says: "a vision needs its statement" });
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
