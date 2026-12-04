// Migration stakeholder-audiences (investors package 0.4.0, EE-303): a stakeholder update's audience
// becomes ids from the one audience catalog.
//
//   investors            -> ["investor"]
//   board                -> ["board"]
//   advisors             -> ["advisor"]
//   investors-and-board  -> ["investor", "board"]
//
// An audience that is already an array of catalog ids is left as it is. A value the map does not know is
// escalated, never guessed, and the record stays as it is.
//
// Every change goes through ctx (packages/naive/src/engine/upgrades.ts).

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { ventureFile } from "../../core/venture-paths.ts";
import { readSchema } from "../../records/index.ts";

/** The part of the upgrade context (packages/naive/src/engine/upgrades.ts) this migration uses. */
type Ctx = {
  write(_rel: string, _text: string, _opts?: { note?: string }): void;
  escalate(_msg: string): void;
  note(_msg: string): void;
};

export const id = "stakeholder-audiences";
export const describe = "Moves a stakeholder update's audience from the old words to ids in the audience catalog (EE-303)";

const DIR = "investor-relations/updates";
const OLD: Record<string, readonly string[]> = {
  investors: ["investor"],
  board: ["board"],
  advisors: ["advisor"],
  "investors-and-board": ["investor", "board"],
};
const IDS = new Set(((readSchema("audience") as { enum?: unknown[] }).enum ?? []).filter((id): id is string => typeof id === "string"));
const json = (x: unknown) => JSON.stringify(x, null, 2) + "\n";

/** The catalog ids an audience becomes, or why it cannot be mapped. Pure. */
export function mapAudience(value: unknown): { audience: readonly string[] } | { escalate: string } {
  if (Array.isArray(value) && value.length > 0 && value.every((x) => typeof x === "string" && IDS.has(x))) return { audience: value };
  if (typeof value === "string" && OLD[value]) return { audience: OLD[value] };
  return { escalate: `${JSON.stringify(value)} is not an audience id and not one of ${Object.keys(OLD).join(", ")}` };
}

const same = (value: unknown, audience: readonly string[]) =>
  Array.isArray(value) && value.length === audience.length && value.every((x, i) => x === audience[i]);

export function apply(dir: string, ctx: Ctx) {
  const folder = ventureFile(dir, DIR);
  if (!existsSync(folder)) return;
  let moved = 0;
  for (const f of readdirSync(folder).filter((x) => x.endsWith(".json")).sort()) {
    const rel = `${DIR}/${f}`;
    let body: Record<string, unknown>;
    try { body = JSON.parse(readFileSync(ventureFile(dir, rel), "utf8")) as Record<string, unknown>; }
    catch (e) { ctx.escalate(`${rel} does not parse (${(e as Error).message}); left as it is`); continue; }
    const mapped = mapAudience(body.audience);
    if ("escalate" in mapped) { ctx.escalate(`${rel}: audience ${mapped.escalate}; left as it is`); continue; }
    if (same(body.audience, mapped.audience)) continue;
    body.audience = [...mapped.audience];
    ctx.write(rel, json(body), { note: `audience is ${mapped.audience.join(", ")} (EE-303)` });
    moved++;
  }
  if (moved) ctx.note(`${moved} stakeholder update${moved === 1 ? "" : "s"} now name audience ids`);
}
