// Breaks check-sustainability on copies (EE-297). The pure rules run on a changed copy of the committed catalog and on
// changed disclosure records; the command runs on the repository, on the coaching example and on a small business
// written here whose disclosure breaks each venture rule.
//
//   node packages/naive/src/checks/check-sustainability-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { SustainabilityCatalog, SustainabilityDisclosure } from "../records/types/records.d.ts";
import { CATALOG, catalogErrors, disclosureErrors } from "./check-sustainability.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
const CHECK = join(repo, "packages/naive/src/checks/check-sustainability.ts");
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const run = (args: string[] = []) => { const r = spawnSync(process.execPath, [CHECK, ...args], { encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };

const catalog = JSON.parse(readFileSync(join(repo, CATALOG), "utf8")) as SustainabilityCatalog;
const refs = new Set(catalog.frameworks.map((f) => f.source));
const broken = (change: (_c: SustainabilityCatalog) => void, says: RegExp, name: string) => {
  const c = structuredClone(catalog); change(c);
  const errors = catalogErrors(c, refs);
  t(name, errors.some((e) => says.test(e)), errors);
};

t("the committed catalog has no finding", catalogErrors(catalog, refs).length === 0, catalogErrors(catalog, refs));
broken((c) => { c.frameworks[0]!.source = "made-up"; }, /source made-up is not a reference id/, "a framework source that is not a reference id");
broken((c) => { c.frameworks.push({ ...c.frameworks[0]! }); }, /framework ifrs-s1 is listed twice/, "a framework listed twice");
broken((c) => { c.entries.push({ ...c.entries.find((e) => e.id === "gri-305-1")! }); }, /entry gri-305-1 is listed twice/, "an entry listed twice");
broken((c) => { c.entries.find((e) => e.id === "gri-305-1")!.framework = "sasb"; }, /names framework sasb/, "an entry under a framework the catalog lacks");
broken((c) => { c.entries = c.entries.filter((e) => e.id !== "gri-305"); }, /gri-305-1: parent gri-305 is not an earlier entry/, "an entry whose parent is missing");
broken((c) => { c.entries.find((e) => e.id === "ghg-scope-3-06")!.parent = "gri-305"; }, /ghg-scope-3-06: parent gri-305 belongs to another framework/, "a parent in another framework");

const entries = new Set(catalog.entries.map((e) => e.id));
const good: SustainabilityDisclosure = { id: "gri-302-1-2026", disclosure: "gri-302-1", period: { start: "2026-01-01", end: "2026-12-31" }, measure: { value: 12, unit: "GJ" }, cites: ["finance/spend/power"] };
const holds = (ref: string) => ref === "finance/spend/power";
const says = (rec: SustainabilityDisclosure, file: string, re: RegExp) => disclosureErrors(file, rec, entries, holds).some((e) => re.test(e));
t("a disclosure naming an entry and citing a held record has no finding", disclosureErrors("capabilities/sustainability/gri-302-1-2026.json", good, entries, holds).length === 0);
t("an id that is not the file's name", says(good, "capabilities/sustainability/other.json", /id gri-302-1-2026 is not the file's name, other/));
t("a disclosure naming no catalog entry", says({ ...good, disclosure: "gri-999-9" }, "x/gri-302-1-2026.json", /disclosure gri-999-9 is no entry/));
t("a period that ends before it starts", says({ ...good, period: { start: "2026-12-31", end: "2026-01-01" } }, "x/gri-302-1-2026.json", /ends on 2026-01-01, before it starts/));
t("a cite naming no record the venture holds", says({ ...good, cites: ["finance/spend/missing"] }, "x/gri-302-1-2026.json", /cites finance\/spend\/missing, which is no record/));

const clean = run();
t("the command passes on the repository's catalog", clean.status === 0 && /5 ifrs-s1, 13 ifrs-s2, 80 gri, 18 ghg-protocol entries/.test(clean.out), clean);
const coaching = run([join(repo, "packages/naive/src/records/examples/coaching")]);
t("the coaching example's disclosure passes", coaching.status === 0 && /1 disclosure in 1 venture/.test(coaching.out), coaching);

const tmp = mkdtempSync(join(tmpdir(), "check-sustainability-test-"));
const put = (path: string, body: unknown) => { mkdirSync(dirname(join(tmp, path)), { recursive: true }); writeFileSync(join(tmp, path), JSON.stringify(body)); };
put("venture.json", { id: "tiny" });
put("finance/spend/power.json", { id: "power" });
put("capabilities/sustainability/gri-302-1-2026.json", good);
t("a small business whose disclosure holds passes", run([tmp]).status === 0);
put("capabilities/sustainability/bad.json", { id: "bad", disclosure: "gri-999-9", period: { start: "2026-01-01", end: "2026-12-31" }, narrative: "x", cites: ["finance/spend/missing"] });
const bad = run([tmp]);
t("the command names an unknown entry and a missing cite, and exits 1", bad.status === 1 && /bad.json: disclosure gri-999-9/.test(bad.out) && /bad.json: cites finance\/spend\/missing/.test(bad.out), bad);
put("capabilities/sustainability/bad.json", { id: "bad", disclosure: "gri-302-1", period: { start: "2026-01-01", end: "2026-12-31" }, cites: ["finance/spend/power"] });
const shape = run([tmp]);
t("a disclosure with neither a measure nor a narrative fails the schema", shape.status === 1 && /bad.json/.test(shape.out), shape);
const json = JSON.parse(run(["--json"]).out) as { ok: boolean, entries: Record<string, number> };
t("--json counts the entries per framework", json.ok && json.entries["gri"] === 80 && json.entries["ghg-protocol"] === 18, json);

rmSync(tmp, { recursive: true, force: true });
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("check-sustainability: every rule fails on a copy that breaks it");
