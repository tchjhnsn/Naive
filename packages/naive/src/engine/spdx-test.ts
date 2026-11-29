// Tests the SPDX license expression parser (EE-264, packages/naive/src/engine/spdx.ts): every shape the SPDX grammar
// allows parses and names the identifiers it uses, and every shape it does not is refused with one plain reason. The
// identifiers are passed in, so the test runs on a handful and then once on the committed release, which is also where
// the deprecated list is read.
//
//   node packages/naive/src/engine/spdx-test.ts

import { readFileSync } from "node:fs";
import { licenseIds, parseLicenseExpression, type SpdxIds } from "./spdx.ts";
import type { SpdxLicenses } from "../records/types/records.d.ts";

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };

const ids: SpdxIds = {
  licenses: new Set(["MIT", "Apache-2.0", "GPL-2.0-only", "GPL-2.0-or-later", "GPL-2.0", "CC-BY-4.0", "BSD-3-Clause"]),
  exceptions: new Set(["Classpath-exception-2.0", "LLVM-exception"]),
  deprecated: new Set(["GPL-2.0"]),
};
const parse = (e: string) => parseLicenseExpression(e, ids);
const ok = (e: string) => { const r = parse(e); return r.ok ? r : null; };
const why = (e: string) => { const r = parse(e); return r.ok ? "" : r.error; };

// What SPDX allows.
t("one identifier parses and is named", ok("MIT")?.licenses.join() === "MIT", parse("MIT"));
t("a trailing + is the identifier with 'or later' on it", ok("GPL-2.0-only+")?.licenses.join() === "GPL-2.0-only", parse("GPL-2.0-only+"));
t("an identifier SPDX itself writes with + parses", ok("GPL-2.0")?.licenses.join() === "GPL-2.0", parse("GPL-2.0"));
t("OR names both licences, sorted and each once", ok("MIT OR Apache-2.0 OR MIT")?.licenses.join() === "Apache-2.0,MIT", parse("MIT OR Apache-2.0 OR MIT"));
t("AND names both licences", ok("MIT AND Apache-2.0")?.licenses.join() === "Apache-2.0,MIT", parse("MIT AND Apache-2.0"));
const withEx = ok("GPL-2.0-or-later WITH Classpath-exception-2.0");
t("WITH names the licence and the exception", withEx?.licenses.join() === "GPL-2.0-or-later" && withEx.exceptions.join() === "Classpath-exception-2.0", parse("GPL-2.0-or-later WITH Classpath-exception-2.0"));
t("parentheses group, and AND binds tighter than OR",
  ok("(MIT OR Apache-2.0) AND BSD-3-Clause")?.licenses.join() === "Apache-2.0,BSD-3-Clause,MIT" && ok("MIT OR Apache-2.0 AND BSD-3-Clause") !== null,
  parse("(MIT OR Apache-2.0) AND BSD-3-Clause"));
t("a group may hold a WITH", ok("(GPL-2.0-or-later WITH Classpath-exception-2.0) OR MIT")?.exceptions.join() === "Classpath-exception-2.0",
  parse("(GPL-2.0-or-later WITH Classpath-exception-2.0) OR MIT"));
t("nested parentheses parse", ok("((MIT))") !== null, parse("((MIT))"));
t("a LicenseRef is never looked up", ok("LicenseRef-polity-internal-1.0")?.licenses.join() === "LicenseRef-polity-internal-1.0", parse("LicenseRef-polity-internal-1.0"));
t("a DocumentRef before a LicenseRef parses", ok("DocumentRef-spdx-tool:LicenseRef-1") !== null, parse("DocumentRef-spdx-tool:LicenseRef-1"));
t("a LicenseRef may be joined to a real licence", ok("MIT AND LicenseRef-mine")?.licenses.join() === "LicenseRef-mine,MIT", parse("MIT AND LicenseRef-mine"));
t("whitespace around the operators does not matter", ok("MIT   OR\tApache-2.0") !== null, parse("MIT   OR\tApache-2.0"));

// A deprecated identifier still parses, and is reported.
t("a deprecated identifier parses and is named deprecated", ok("GPL-2.0")?.deprecated.join() === "GPL-2.0", parse("GPL-2.0"));
t("a live identifier is not named deprecated", ok("GPL-2.0-only")?.deprecated.length === 0, parse("GPL-2.0-only"));

// What SPDX does not allow.
t("an empty expression is refused", /empty license expression/.test(why("")) && /empty license expression/.test(why("   ")), why(""));
t("an unknown identifier is refused, naming it", /MIT-ish is not a license identifier/.test(why("MIT-ish")), why("MIT-ish"));
t("an identifier in the wrong case names the canonical one", /it is Apache-2\.0/.test(why("apache-2.0")), why("apache-2.0"));
t("an unknown exception is refused", /Nope-exception is not a license exception/.test(why("MIT WITH Nope-exception")), why("MIT WITH Nope-exception"));
t("an exception in the wrong case names the canonical one", /it is LLVM-exception/.test(why("MIT WITH llvm-exception")), why("MIT WITH llvm-exception"));
t("a lower case operator is refused, naming the capitals", /write the operator in capitals: OR/.test(why("MIT or Apache-2.0")), why("MIT or Apache-2.0"));
t("an expression that ends in an operator is refused", /ends with an identifier/.test(why("MIT AND")), why("MIT AND"));
t("an expression that starts with an operator is refused", /AND where an identifier was expected/.test(why("AND MIT")), why("AND MIT"));
t("WITH with nothing after it is refused", /WITH needs a license exception/.test(why("MIT WITH")), why("MIT WITH"));
t("WITH after a group is refused, with what to write instead", /WITH follows one identifier/.test(why("(MIT OR Apache-2.0) WITH LLVM-exception")), why("(MIT OR Apache-2.0) WITH LLVM-exception"));
t("a ( that is never closed is refused", /never closed/.test(why("(MIT OR Apache-2.0")), why("(MIT OR Apache-2.0"));
t("a ) with no ( is refused", /no \( before it/.test(why("MIT)")) && /no \( before it/.test(why(")MIT")), { a: why("MIT)"), b: why(")MIT") });
t("two licences with no operator between them are refused", /follows a complete expression/.test(why("MIT Apache-2.0")), why("MIT Apache-2.0"));
t("a character that is not part of an expression is refused, naming it", /"," is not part of a license expression/.test(why("MIT, Apache-2.0")), why("MIT, Apache-2.0"));
t("an empty group is refused", why("()").length > 0, why("()"));

// The committed release, read as the check reads it.
const FILE = new URL("../functions/spdx-licenses.json", import.meta.url).pathname;
const release = JSON.parse(readFileSync(FILE, "utf8")) as SpdxLicenses;
const real = licenseIds(release);
t("the committed release holds the identifiers the common licences use",
  ["MIT", "Apache-2.0", "GPL-3.0-or-later", "CC-BY-4.0", "AGPL-3.0-only", "0BSD"].every((l) => parseLicenseExpression(l, real).ok),
  release.license_list_version);
t("the committed release holds the exceptions a WITH uses", parseLicenseExpression("GPL-2.0-only WITH Classpath-exception-2.0", real).ok);
t("GPL-2.0 is deprecated in the committed release, and GPL-2.0-only is not", real.deprecated.has("GPL-2.0") && !real.deprecated.has("GPL-2.0-only"));
t("every deprecated identifier is also a license identifier", [...real.deprecated].every((d) => real.licenses.has(d)));
t("licenseIds reads one set per list", real.licenses.size === release.licenses.length && real.exceptions.size === release.exceptions.length);

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
