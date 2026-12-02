// Route, not path: a clause where a write verb comes before a record file a write route serves fails, with the route
// to name; naming the route outside the file, naming a naive or mentura command, a file with no write verb before it
// in its clause, a file no write route serves and a placeholder in the path each behave as the check says; and the
// shipped skills, agents and adapters pass.
//
//   node packages/naive/src/checks/check-route-not-path-test.ts

import { spawnSync } from "node:child_process";
import { findingsIn, writeRoutes } from "./check-route-not-path.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const table = writeRoutes();
const hits = (text: string) => findingsIn("x/SKILL.md", text, table);

const bad = hits("Writes marketing/brand.json with the values.");
expect("a write verb before a record file fails, naming its route", bad.length === 1 && bad[0]?.routes.includes("marketing/brand") && bad[0]?.line === 1, bad);
expect("the route held inside the file name does not count as naming it", hits("Then write `marketing/brand.json`.").length === 1);
expect("naming the route outside the file passes", hits("Writes the route marketing/brand (marketing/brand.json).").length === 0);
expect("a collection item's route counts without its [id]", hits("Write each through `assets/register` at `assets/register/<id>.json`.").length === 0);
expect("a placeholder in the path is read as one name", hits("Write one record at `assets/register/<id>.json`.").length === 1);
expect("a line naming a mentura or naive command passes", hits("Write it with `mentura marketing/brand write` to marketing/brand.json.").length === 0);
expect("a file with no write verb before it in its clause passes", hits("Reads `operations/team-plan.json`; writes a brief per role.").length === 0 && hits("If `knowledge/sources.json` names a CRM, write a pointer.").length === 0);
expect("a file no write route serves passes", hits("Write notes/whatever.md for yourself.").length === 0);
expect("each line is reported by its number", hits("intro\n\nwrite marketing/brand.json")[0]?.line === 3);

const run = spawnSync(process.execPath, [new URL("./check-route-not-path.ts", import.meta.url).pathname], { encoding: "utf8" });
expect("the shipped skills, agents and adapters pass", run.status === 0, run.stdout + run.stderr);
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
