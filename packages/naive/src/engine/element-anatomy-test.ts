// Strategy's element anatomy (EE-302): category 1.0 and its process groups each read their seven
// parts as built, and a copy with one part removed reads that part as not built. Reading is an
// Effect over VentureFs. The built-or-not rule is partState.
//
//   node packages/naive/src/engine/element-anatomy-test.ts

import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { runPromise } from "../core/effect/run.ts";
import { validateValue } from "../records/validate.ts";
import { PARTS, partState, readElement, statesOf } from "./element-anatomy.ts";

const elements = ["1.0", "1.1", "1.2", "1.3", "1.4"];

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`);
  if (!ok) failed++;
};

const fileOf = (element: string) => fileURLToPath(new URL(`../functions/strategy/anatomy/${element}.json`, import.meta.url));

const main = Effect.gen(function* () {
  t("a missing record is not built on any part", PARTS.every((part) => partState(null, part) === "not-built"));
  t("blank text is not built", partState({ purpose: "   " }, "purpose") === "not-built" && partState({ purpose: "" }, "purpose") === "not-built");
  t("text is built", partState({ purpose: "Decide what the venture is for." }, "purpose") === "built");

  for (const element of elements) {
    const record = yield* readElement(fileOf(element));
    const verdict = validateValue("element-anatomy.schema.json", record);
    t(`${element} validates`, verdict.status === 0, verdict.stdout || verdict.stderr);
    const body = record !== null && typeof record === "object" ? record as Record<string, unknown> : {};
    t(`${element} is strategy's file for that hierarchy id`, body.element === element && body.function === "strategy");
    const drafted = body.drafted_by;
    const by = drafted !== null && typeof drafted === "object" ? drafted as Record<string, unknown> : {};
    t(`${element} was drafted by an agent`, by.kind === "agent" && typeof by.id === "string" && by.id.length > 0, by);
    const states = statesOf(record);
    t(`${element} reads all seven parts as built`, PARTS.every((part) => states[part] === "built"), states);
    for (const part of PARTS) {
      const copy: Record<string, unknown> = { ...body };
      delete copy[part];
      const removed = validateValue("element-anatomy.schema.json", copy);
      t(`${element} without ${part} still validates`, removed.status === 0, removed.stdout || removed.stderr);
      t(`${element} without ${part} reads that part as not built`, partState(copy, part) === "not-built");
      t(`${element} without ${part} keeps the other parts built`, PARTS.filter((other) => other !== part).every((other) => partState(copy, other) === "built"));
    }
  }
});

await runPromise(main);
if (failed) {
  console.error(`${failed} failed`);
  process.exitCode = 1;
} else {
  console.log(`element anatomy: strategy ${elements.join(", ")} each read their seven parts as built, and a removed part reads as not built.`);
}
