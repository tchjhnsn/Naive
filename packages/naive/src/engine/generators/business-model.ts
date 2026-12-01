// Record generator for the business model (EE-283, EE-099). The agent asks how the business makes money, reaches and keeps customers, and what it relies on.
import { cli } from "./generate.ts";
import { strategyGenerator } from "./strategy-record.ts";

const gen = strategyGenerator("business-model", () => "foundation/business-model", { fields: ["revenue_streams"], says: "a business model needs at least one revenue stream" });
export const { record, describe, draft } = gen;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli(gen);
