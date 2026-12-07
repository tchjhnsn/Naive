// check-authority fails on a refusal or an actor comparison outside the door, and passes the repository.
//
//   node packages/naive/src/checks/check-authority-test.ts

import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { check, findings } from "./check-authority.ts";
import { runPromise } from "../core/effect/run.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 500)}`}`); if (!ok) failed++; };

const sample = "packages/naive/src/router/example.ts";
expect("a call of a replaced refusal is a finding", findings(sample, "const why = targetWriteRefusal({ person });\n").length === 1);
expect("comparing the actor's kind is a finding", findings(sample, "if (actor.kind === \"person\") return;\n").length === 1);
expect("a function's definition is not a call", findings(sample, "export function targetWriteRefusal() { return null; }\n").length === 0);
expect("a comment is not a decision", findings(sample, "// actor.kind === \"person\"\n").length === 0);
expect("the door itself is not a finding", findings("packages/naive/src/platform/graph/admit.ts", "return actor.kind === \"person\";\n").length === 0);

const root = join(fileURLToPath(new URL(".", import.meta.url)), "../../../..");
const found = await runPromise(check(root));
expect("the repository decides who may act only in admit, outside the allow list", found.length === 0, found);

console.log(failed ? `\n${failed} failing` : "\ncheck-authority: all passing");
process.exit(failed ? 1 : 0);
