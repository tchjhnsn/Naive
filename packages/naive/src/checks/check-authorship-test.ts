#!/usr/bin/env node
// Breaks check-authorship on venture folders made here (EE-264). A venture that records no licence and no credit
// passes, a sound product card and artifact pass, and each broken rule fails with the rule named. The pure rules are
// run directly on records, and the whole checker on folders, so the exit codes and the output are tested too.
//
//   node packages/naive/src/checks/check-authorship-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { authorshipProblems, creditRoles, type Authored, type AuthorshipInputs } from "./check-authorship.ts";
import type { SpdxIds } from "../engine/spdx.ts";
import type { Artifact, Contributor, Product } from "../records/types/records.d.ts";

const CHECK = new URL("./check-authorship.ts", import.meta.url).pathname;
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "check-authorship-test-"));
let n = 0;

const spdx: SpdxIds = { licenses: new Set(["MIT", "Apache-2.0", "GPL-2.0"]), exceptions: new Set(["LLVM-exception"]), deprecated: new Set(["GPL-2.0"]) };
const credit = creditRoles();
const base = { venture: "v", people: new Set(["maya-chen"]), roster: true, roles: new Set(["builder", "products-agent", "founder"]), person_roles: new Set(["founder"]), spdx, credit };
const problems = (records: Authored[], over: Partial<AuthorshipInputs> = {}) => authorshipProblems({ ...base, records, ...over });
const card = (over: Partial<Authored> = {}): Authored => ({ file: "product/cli.json", ...over });
const who = (id: string, kind: Contributor["kind"], roles: string[]): Contributor => ({ id, kind, roles: roles as Contributor["roles"] });

/** A venture holding these product cards and artifacts, with a roster when `people` is given, run through the checker. */
function venture(products: Partial<Product>[], artifacts: Partial<Artifact>[] = [], people: string[] | null = null, args: string[] = []) {
  const dir = join(tmp, `v-${++n}`);
  mkdirSync(join(dir, "product"), { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "t", name: "T", phase: "discovery" }));
  for (const p of products) writeFileSync(join(dir, "product", `${p.id}.json`), JSON.stringify(p, null, 2));
  if (artifacts.length) mkdirSync(join(dir, "artifacts"), { recursive: true });
  for (const a of artifacts) writeFileSync(join(dir, "artifacts", `${a.id}.json`), JSON.stringify(a, null, 2));
  if (people) {
    mkdirSync(join(dir, "people"), { recursive: true });
    writeFileSync(join(dir, "people/people.json"), JSON.stringify({ venture: "t", mode: "team", people: people.map((id) => ({ id, name: id, role: "founder" })) }, null, 2));
  }
  const r = spawnSync(process.execPath, [CHECK, dir, ...args], { encoding: "utf8" });
  return { status: r.status, out: r.stdout + r.stderr };
}

try {
  // The 14 roles come from the schema, so nothing can drift from the taxonomy.
  t("the CRediT roles are the 14 of the taxonomy, read from contributor.schema.json",
    credit.size === 14 && credit.has("conceptualization") && credit.has("writing-review-and-editing") && !credit.has("writing"), [...credit]);

  // The rules, on records alone.
  t("a record with no licence and no credit has nothing to report", problems([card()]).errors.length === 0);
  t("an SPDX license expression passes", problems([card({ license: "MIT OR Apache-2.0" })]).errors.length === 0, problems([card({ license: "MIT OR Apache-2.0" })]));
  const bad = problems([card({ license: "MIT-ish" })]).errors.join("\n");
  t("a licence that is no SPDX expression fails, naming the file and the reason", /product\/cli\.json: license "MIT-ish" is not an SPDX license expression: MIT-ish is not a license identifier/.test(bad), bad);
  t("a licence with a lower case operator fails", /write the operator in capitals/.test(problems([card({ license: "MIT or Apache-2.0" })]).errors.join("\n")));
  const deprecated = problems([card({ license: "GPL-2.0" })]);
  t("a licence SPDX has deprecated warns and does not fail", deprecated.errors.length === 0 && /SPDX has deprecated/.test(deprecated.warnings.join("\n")), deprecated);

  t("a known agent role and a person of the venture pass",
    problems([card({ contributors: [who("builder", "agent", ["software"]), who("maya-chen", "person", ["conceptualization", "supervision"])] })]).errors.length === 0,
    problems([card({ contributors: [who("builder", "agent", ["software"]), who("maya-chen", "person", ["conceptualization"])] })]));
  const notCredit = problems([card({ contributors: [who("builder", "agent", ["coding"])] })]).errors.join("\n");
  t("a role that is not one of the 14 CRediT roles fails, naming it", /credited with coding, which is not one of the 14 CRediT roles/.test(notCredit), notCredit);
  t("a contributor with no role at all fails", /credited with no role/.test(problems([card({ contributors: [who("builder", "agent", [])] })]).errors.join("\n")));
  const stranger = problems([card({ contributors: [who("ana-ruiz", "person", ["software"])] })]).errors.join("\n");
  t("a person who is not in the roster fails, naming the roster", /people\/people\.json has no ana-ruiz/.test(stranger), stranger);
  const noRoster = problems([card({ contributors: [who("ana-ruiz", "person", ["software"])] })], { roster: false, people: new Set() }).errors.join("\n");
  t("a person credited by a venture with no roster is told so", /no people\/people\.json to name them in/.test(noRoster), noRoster);
  const unknownRole = problems([card({ contributors: [who("ghostwriter", "agent", ["software"])] })]).errors.join("\n");
  t("an agent role Naive does not know fails, naming where a venture writes its own", /no role Naive knows/.test(unknownRole) && /governance\/roles\/ghostwriter\/role\.json/.test(unknownRole), unknownRole);
  const personRole = problems([card({ contributors: [who("founder", "agent", ["supervision"])] })]).errors.join("\n");
  t("a role a person holds, credited as an agent, fails (EE-235)", /is a role a person holds and is never deployed as an agent/.test(personRole), personRole);
  const twice = problems([card({ contributors: [who("builder", "agent", ["software"]), who("builder", "agent", ["validation"])] })]).errors.join("\n");
  t("a contributor with two entries fails, so credit is never split", /credits agent builder twice/.test(twice), twice);
  t("the same id as a person and as an agent is two contributors, not one",
    problems([card({ contributors: [who("maya-chen", "person", ["software"]), who("products-agent", "agent", ["software"])] })]).errors.length === 0);
  t("two contributors may hold the same CRediT role",
    problems([card({ contributors: [who("builder", "agent", ["software"]), who("products-agent", "agent", ["software"])] })]).errors.length === 0);

  // The checker on folders.
  const none = venture([{ id: "cli", name: "CLI", description: "A tool." }]);
  t("a venture that records no licence and no credit passes", none.status === 0 && /ok {2}0 licensed and 0 credited records/.test(none.out), none);
  const sound = venture(
    [{ id: "cli", name: "CLI", description: "A tool.", license: "Apache-2.0 WITH LLVM-exception", contributors: [who("maya-chen", "person", ["software"])] }],
    [{ id: "one-pager", kind: "document", title: "One-pager", built_at: "2026-11-29T00:00:00Z", built_from: [{ record: "venture.json" }], license: "CC-BY-4.0", contributors: [who("products-agent", "agent", ["writing-original-draft"])] }],
    ["maya-chen"],
  );
  t("a sound product card and artifact pass, and both are counted", sound.status === 0 && /ok {2}2 licensed and 2 credited records in 1 venture/.test(sound.out), sound);
  const broken = venture([{ id: "cli", name: "CLI", description: "A tool.", license: "Apache 2.0" }]);
  t("a licence the SPDX release does not hold exits 1 and names the file", broken.status === 1 && /product\/cli\.json: license/.test(broken.out), broken);
  const artifact = venture([], [{ id: "deck", kind: "deck", title: "Deck", built_at: "2026-11-29T00:00:00Z", built_from: [{ record: "venture.json" }], contributors: [who("nobody", "agent", ["visualization"])] }]);
  t("an artifact's contributor is checked too", artifact.status === 1 && /artifacts\/deck\.json: credits nobody/.test(artifact.out), artifact);
  const json = venture([{ id: "cli", name: "CLI", description: "A tool.", license: "MIT" }], [], null, ["--json"]);
  const parsed = JSON.parse(json.out) as { ok: boolean, licensed: number, credited: number, errors: string[], license_list_version: string };
  t("--json gives ok, the counts, the errors and the SPDX release they were read against",
    json.status === 0 && parsed.ok && parsed.licensed === 1 && parsed.credited === 0 && parsed.errors.length === 0 && /^\d+\.\d+/.test(parsed.license_list_version), json.out.slice(0, 300));
  const missing = spawnSync(process.execPath, [CHECK, join(tmp, "not-a-venture")], { encoding: "utf8" });
  t("a folder with no venture cannot be checked", missing.status === 2 && /no venture.json/.test(missing.stdout + missing.stderr), missing.stdout + missing.stderr);
} finally { rmSync(tmp, { recursive: true, force: true }); }

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
