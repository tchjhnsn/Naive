// The default start (EE-270, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md section 6): a business created with
// no type lists strategy and products only in venture.json departments, in the flat and the src layout, with each
// department's folder and starter research program; need-now suggests the other functions later rather than listing
// them; a typed start keeps its type's departments exactly; and the structured layout, whose org chart is venture.json
// functions, lists no departments, as a typed structured start does not.
//
//   node packages/naive/src/engine/default-start-test.ts

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { needNow } from "./need-now.ts";
import { ventureFile } from "../core/venture-paths.ts";
import type { Venture, VentureTypes } from "../records/types/records.d.ts";

const here = new URL(".", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "default-start-"));
const init = (name: string, ...args: string[]): Venture => {
  const dir = join(tmp, name);
  const r = spawnSync(process.execPath, [join(here, "init-venture.ts"), dir, name, ...args], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`init-venture ${name} ${args.join(" ")}: ${r.stderr || r.stdout}`);
  return JSON.parse(readFileSync(join(dir, "venture.json"), "utf8")) as Venture;
};
const types = (JSON.parse(readFileSync(join(here, "venture-types.json"), "utf8")) as VentureTypes).types;

try {
  for (const layout of ["flat", "src"]) {
    const v = init(`plain-${layout}`, "--layout", layout);
    expect(`a ${layout} business with no type lists strategy and products only`, JSON.stringify(v.departments) === JSON.stringify(["strategy", "products"]), v.departments);
    const dir = join(tmp, `plain-${layout}`);
    expect(`each of its departments has its folder and its starter research program (${layout})`, ["strategy", "products"].every((d) => existsSync(join(ventureFile(dir, "operations/departments"), d, "department.json")) && existsSync(join(dir, "programs", `${d}.md`))));
  }

  // Need-now still suggests the other functions; they join when the maker adds them, not at the start.
  const rows = needNow(join(tmp, "plain-flat")).departments as { type: string; status: string }[];
  const held = rows.filter((r) => r.status === "held").map((r) => r.type.replace(/^department:/, "")).sort();
  expect("need-now holds strategy and products and leaves every other function to suggest", JSON.stringify(held) === JSON.stringify(["products", "strategy"]) && rows.length > 2 && rows.filter((r) => r.status !== "held").length === rows.length - 2, rows);

  for (const id of ["software-startup", "vc-fund", "side-project"]) {
    const t = types.find((x) => x.id === id);
    const v = init(`typed-${id}`, "--type", id);
    expect(`a ${id} start keeps its type's departments`, JSON.stringify(v.departments) === JSON.stringify(t?.departments), { got: v.departments, want: t?.departments });
  }

  const s = init("plain-structured", "--layout", "structured");
  expect("a structured business with no type lists no departments, as a typed structured one does not", s.departments === undefined && typeof s.functions === "object", s);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
