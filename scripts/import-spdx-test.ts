// Tests scripts/import-spdx.ts (EE-264) on a tiny SPDX release written in the test, never a download: the release
// writes exactly the expected bytes, sorted and one identifier per line, the same bytes on a rerun and from its
// entries in another order, and a release SPDX has deprecated nothing in writes no deprecated list; a folder the
// script cannot use, two files from different releases and an entry with no identifier are refused. The committed
// packages/naive/src/functions/spdx-licenses.json is checked against its schema by packages/naive/src/records/validate.ts.
//
//   node scripts/import-spdx-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { SpdxLicenses } from "../packages/naive/src/records/types/records.d.ts";

const repo = new URL("..", import.meta.url).pathname;
const SCRIPT = join(repo, "scripts/import-spdx.ts");
const FILE = "packages/naive/src/functions/spdx-licenses.json";
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "import-spdx-test-"));
let n = 0;

type Entry = Record<string, unknown>;
const license = (licenseId: string, isDeprecatedLicenseId = false): Entry => ({ reference: `https://spdx.org/licenses/${licenseId}.html`, licenseId, name: `The ${licenseId} license`, isDeprecatedLicenseId, isOsiApproved: true, seeAlso: ["https://example.invalid"] });
const exception = (licenseExceptionId: string): Entry => ({ licenseExceptionId, name: `The ${licenseExceptionId} exception` });
const licenses = { licenseListVersion: "3.27.0", releaseDate: "2025-07-01T00:00:00Z", licenses: [license("MIT"), license("GPL-2.0", true), license("Apache-2.0"), license("GPL-2.0-only")] };
const exceptions = { licenseListVersion: "3.27.0", releaseDate: "2025-07-01T00:00:00Z", exceptions: [exception("Classpath-exception-2.0"), exception("389-exception")] };

/** A root and an SPDX json folder holding `files`, run through the script. */
function run(files: Record<string, unknown>, extra: string[] = []) {
  const root = join(tmp, `r-${++n}`), json = join(root, "json");
  mkdirSync(json, { recursive: true });
  mkdirSync(dirname(join(root, FILE)), { recursive: true });
  for (const [name, body] of Object.entries(files)) writeFileSync(join(json, name), JSON.stringify(body, null, 2));
  const go = () => spawnSync(process.execPath, [SCRIPT, json, "--root", root, ...extra], { encoding: "utf8" });
  const r = go();
  return { status: r.status, out: r.stdout + r.stderr, again: go, written: () => readFileSync(join(root, FILE), "utf8") };
}

try {
  const first = run({ "licenses.json": licenses, "exceptions.json": exceptions });
  const body = first.status === 0 ? first.written() : "";
  const expectedTail = `  "licenses": [
    "Apache-2.0",
    "GPL-2.0",
    "GPL-2.0-only",
    "MIT"
  ],
  "deprecated": [
    "GPL-2.0"
  ],
  "exceptions": [
    "389-exception",
    "Classpath-exception-2.0"
  ]
}
`;
  t("a tiny release writes its identifiers sorted, one per line, with no name or URL",
    first.status === 0 && body.endsWith(expectedTail) && !body.includes("The MIT license") && !body.includes("example.invalid"), { out: first.out, body });
  const parsed = first.status === 0 ? JSON.parse(body) as SpdxLicenses : null;
  t("the header names the release, the day it came out and the reference the identifiers come from",
    parsed?.license_list_version === "3.27.0" && parsed.released === "2025-07-01" && parsed.source === "spdx-license-list", parsed);
  t("the run says what it wrote", /SPDX License List 3\.27\.0, 4 licenses \(1 deprecated\), 2 exceptions/.test(first.out), first.out);

  t("a rerun on the same release writes the same bytes", first.again().status === 0 && first.written() === body);
  const shuffled = run({
    "licenses.json": { ...licenses, licenses: [licenses.licenses[3], licenses.licenses[0], licenses.licenses[2], licenses.licenses[1]] },
    "exceptions.json": { ...exceptions, exceptions: [exceptions.exceptions[1], exceptions.exceptions[0]] },
  });
  t("the same release with its entries in another order writes the same bytes", shuffled.status === 0 && shuffled.written() === body, shuffled.out);

  const none = run({ "licenses.json": { ...licenses, licenses: [license("MIT")] }, "exceptions.json": exceptions });
  t("a release with nothing deprecated writes no deprecated list", none.status === 0 && !none.written().includes(`"deprecated":`), none.out);

  const noFile = run({ "licenses.json": licenses });
  t("a folder with no exceptions.json is refused, naming the file", noFile.status === 1 && /exceptions\.json: missing/.test(noFile.out), noFile.out);
  const noVersion = run({ "licenses.json": { licenses: licenses.licenses }, "exceptions.json": exceptions });
  t("a file with no licenseListVersion is refused", noVersion.status === 1 && /has no licenseListVersion/.test(noVersion.out), noVersion.out);
  const twoReleases = run({ "licenses.json": licenses, "exceptions.json": { ...exceptions, licenseListVersion: "3.26.0" } });
  t("two files from different releases are refused", twoReleases.status === 1 && /import one release at a time/.test(twoReleases.out), twoReleases.out);
  const noId = run({ "licenses.json": { ...licenses, licenses: [{ name: "Nameless" }] }, "exceptions.json": exceptions });
  t("an entry with no licenseId is refused, naming the entry", noId.status === 1 && /licenses\.json: entry 0 has no licenseId/.test(noId.out), noId.out);
  const notJson = join(tmp, "broken");
  mkdirSync(join(notJson, "json"), { recursive: true });
  writeFileSync(join(notJson, "json", "licenses.json"), "{not json");
  const broken = spawnSync(process.execPath, [SCRIPT, join(notJson, "json"), "--root", notJson], { encoding: "utf8" });
  t("a file that is not JSON is refused", broken.status === 1 && /not JSON/.test(broken.stdout + broken.stderr), broken.stdout + broken.stderr);
  const noDir = spawnSync(process.execPath, [SCRIPT], { encoding: "utf8" });
  t("the script with no folder prints its usage", noDir.status === 2 && /usage: node scripts\/import-spdx\.ts/.test(noDir.stdout + noDir.stderr), noDir.stdout + noDir.stderr);
} finally { rmSync(tmp, { recursive: true, force: true }); }

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
