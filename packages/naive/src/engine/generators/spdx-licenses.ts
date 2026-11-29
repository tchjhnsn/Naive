// Record generator for the SPDX license list (EE-264), packages/naive/src/functions/spdx-licenses.json. The
// identifiers are SPDX's, so the generator never adds one by hand: draft takes one release's license identifiers, the
// ones it marks deprecated and its license exception identifiers, as scripts/import-spdx.ts reads them from the JSON
// files SPDX publishes. It sorts and dedupes each list and refuses a deprecated identifier the release does not list
// as a license. format writes one identifier per line, so the same release always gives the same bytes and a newer
// release gives a diff a person can read.
import { cli, questions, schemaOf, validate } from "./generate.ts";
import type { SpdxLicenses } from "../../records/types/records.d.ts";

export const record = "spdx-licenses";
export const FILE = "packages/naive/src/functions/spdx-licenses.json";
export const SOURCE = "spdx-license-list";
export const NOTE = "The identifiers of one SPDX License List release (EE-264): every license identifier, the ones SPDX marks deprecated, and every license exception identifier. It holds no license text, name or URL. packages/naive/src/engine/spdx.ts parses a product's or an artifact's license expression against it, and packages/naive/src/checks/check-authorship.ts fails an identifier that is not here. Written by scripts/import-spdx.ts.";

export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q) => !["source", "note"].includes(q.field)),
  derived: { source: "the reference id for the SPDX License List", note: "what the file holds and what it does not", order: "every list sorted, each identifier once" } });

const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sorted = (ids: readonly string[] = []) => [...new Set(ids)].sort(byString);

export function draft(a: { license_list_version?: string, released?: string, licenses?: string[], deprecated?: string[], exceptions?: string[] }) {
  if (!a.license_list_version) return { ok: false, record, errors: ["the list needs the SPDX License List release it was imported from, such as 3.27.0"] };
  const licenses = sorted(a.licenses), deprecated = sorted(a.deprecated), exceptions = sorted(a.exceptions);
  const known = new Set(licenses);
  const errors = deprecated.filter((id) => !known.has(id)).map((id) => `${id} is marked deprecated but is not one of the release's license identifiers`);
  const rec: SpdxLicenses = { license_list_version: a.license_list_version, ...(a.released ? { released: a.released } : {}),
    source: SOURCE, note: NOTE, licenses, ...(deprecated.length ? { deprecated } : {}), exceptions };
  const v = validate(record, rec);
  return { ok: v.ok && !errors.length, record, file: FILE, draft: rec, errors: [...v.errors, ...errors] };
}

/** The file's bytes: the header as indented JSON, then one identifier per line, in the order given. */
export function format(rec: SpdxLicenses): string {
  const { licenses, deprecated, exceptions, ...header } = rec;
  const head = JSON.stringify(header, null, 2).slice(0, -2);
  const list = (ids: readonly string[]) => (ids.length ? `[\n${ids.map((id) => `    ${JSON.stringify(id)}`).join(",\n")}\n  ]` : "[]");
  const middle = deprecated === undefined ? "" : `  "deprecated": ${list(deprecated)},\n`;
  return `${head},\n  "licenses": ${list(licenses)},\n${middle}  "exceptions": ${list(exceptions)}\n}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
