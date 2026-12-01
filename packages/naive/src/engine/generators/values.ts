// Record generator for the values (EE-283, EE-099). The agent asks what the business holds to, what each value means and what it will not do; a person settles it.
import { cli } from "./generate.ts";
import { strategyGenerator } from "./strategy-record.ts";

const gen = strategyGenerator("values", () => "foundation/values", { fields: ["values"], says: "values need at least one value" });
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
