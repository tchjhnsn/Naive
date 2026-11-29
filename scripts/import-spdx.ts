// Writes the SPDX license list identifiers into packages/naive/src/functions/spdx-licenses.json (EE-264).
//
//   node scripts/import-spdx.ts <spdx json dir> [--root <dir>]
//
// <spdx json dir> is the json folder of one SPDX License List release, as SPDX publishes it at
// https://github.com/spdx/license-list-data (the tag vX.Y.Z of the release, folder json/). SPDX's files are not kept
// in this repository. The script reads two of them:
//   - licenses.json: licenseListVersion, releaseDate and every entry's licenseId and isDeprecatedLicenseId;
//   - exceptions.json: every entry's licenseExceptionId.
// It keeps the identifiers and nothing else (no license text, name, URL or other metadata), sorts them and writes one
// per line, so a rerun on the same release writes the same bytes. It refuses a folder missing a file it needs, a file
// missing a field it needs, two files from different releases, and a result that fails spdx-licenses.schema.json.
// --root writes into another copy of the repository (used by scripts/import-spdx-test.ts).

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { draft, FILE, format } from "../packages/naive/src/engine/generators/spdx-licenses.ts";

const args = process.argv.slice(2);
const opt = (n: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? undefined : args[i + 1]; };
const root = opt("root") ?? new URL("..", import.meta.url).pathname;
const dir = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--root");
const fail = (msg: string, code = 1): never => { console.error(msg); process.exit(code); };
if (!dir) fail("usage: node scripts/import-spdx.ts <spdx json dir> [--root <dir>]", 2);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** One of SPDX's JSON files, parsed, with the list it carries under `key`. */
function file(name: string, key: string): { version: string, released?: string, entries: Record<string, unknown>[] } {
  const path = join(dir as string, name);
  if (!existsSync(path)) fail(`${path}: missing; <spdx json dir> must be the json folder of an SPDX License List release`);
  let body: unknown;
  try { body = JSON.parse(readFileSync(path, "utf8")); } catch (e) { return fail(`${path}: not JSON (${(e as Error).message})`); }
  if (!isObject(body)) return fail(`${path}: not a JSON object`);
  const version = body.licenseListVersion;
  if (typeof version !== "string") return fail(`${path}: has no licenseListVersion`);
  const list = body[key];
  if (!Array.isArray(list)) return fail(`${path}: has no ${key} array`);
  const released = typeof body.releaseDate === "string" ? body.releaseDate.slice(0, 10) : undefined;
  return { version, released, entries: list.filter(isObject) };
}

/** Every entry's identifier under `key`, refusing an entry that carries none. */
function ids(entries: Record<string, unknown>[], key: string, name: string): string[] {
  return entries.map((e, i) => {
    const id = e[key];
    if (typeof id !== "string" || !id) return fail(`${name}: entry ${i} has no ${key}`);
    return id;
  });
}

const licenses = file("licenses.json", "licenses");
const exceptions = file("exceptions.json", "exceptions");
if (licenses.version !== exceptions.version) fail(`licenses.json is release ${licenses.version} and exceptions.json is release ${exceptions.version}: import one release at a time`);

const d = draft({
  license_list_version: licenses.version,
  released: licenses.released,
  licenses: ids(licenses.entries, "licenseId", "licenses.json"),
  deprecated: ids(licenses.entries.filter((e) => e.isDeprecatedLicenseId === true), "licenseId", "licenses.json"),
  exceptions: ids(exceptions.entries, "licenseExceptionId", "exceptions.json"),
});
if (!d.ok || !("draft" in d) || !d.draft) {
  for (const e of d.errors) console.error(`FAIL  ${e}`);
  process.exit(1);
}
writeFileSync(join(root, FILE), format(d.draft));
console.log(`wrote ${FILE}: SPDX License List ${d.draft.license_list_version}, ${d.draft.licenses.length} licenses (${d.draft.deprecated?.length ?? 0} deprecated), ${d.draft.exceptions.length} exceptions`);
