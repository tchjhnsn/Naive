// Tests the NAICS hierarchy helpers (EE-278, packages/naive/src/engine/naics.ts) on a small file with a plain sector
// and a ranged one, and then on the committed packages/naive/src/functions/naics.json: a code's level, its parent, its
// ancestors nearest first, and its children.
//
//   node packages/naive/src/engine/naics-test.ts

import { readFileSync } from "node:fs";
import { ancestorsOf, childrenOf, levelOf, parentOf, sectorsOf } from "./naics.ts";
import type { Naics } from "../records/types/records.d.ts";

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const small: Naics = { version: "2022", source: "census-naics-2022-codes", codes: [
  { code: "11", title: "Agriculture, Forestry, Fishing and Hunting", level: 2 },
  { code: "111", title: "Crop Production", level: 3 },
  { code: "112", title: "Animal Production and Aquaculture", level: 3 },
  { code: "1113", title: "Fruit and Tree Nut Farming", level: 4 },
  { code: "31-33", title: "Manufacturing", level: 2 },
  { code: "311", title: "Food Manufacturing", level: 3 },
  { code: "336", title: "Transportation Equipment Manufacturing", level: 3 },
] };
const sectors = sectorsOf(small);

t("a sector's level is 2, a range's too, and any other code's is its digits", levelOf("11") === 2 && levelOf("31-33") === 2 && levelOf("111") === 3 && levelOf("111339") === 6);
t("the sectors are the level 2 codes, ranges included", same(sectors, ["11", "31-33"]), sectors);
t("a sector has no parent", parentOf("11", sectors) === null && parentOf("31-33", sectors) === null);
t("a six-digit code's parent drops its last digit", parentOf("111339", sectors) === "11133");
t("a three-digit code's parent is its two-digit sector", parentOf("111", sectors) === "11");
t("a three-digit code under 31, 32 or 33 has the range as its parent", parentOf("311", sectors) === "31-33" && parentOf("325", sectors) === "31-33" && parentOf("336", sectors) === "31-33");
t("a three-digit code no sector holds gets its two digits, which a check then finds missing", parentOf("441", sectors) === "44");
t("picking 111339 implies 11133, 1113, 111 and 11, nearest first", same(ancestorsOf("111339", sectors), ["11133", "1113", "111", "11"]), ancestorsOf("111339", sectors));
t("a code under a range has the range as its last ancestor", same(ancestorsOf("336111", sectors), ["33611", "3361", "336", "31-33"]), ancestorsOf("336111", sectors));
t("a sector has no ancestors", ancestorsOf("31-33", sectors).length === 0);
t("a sector's children are its subsectors, in file order", same(childrenOf(small, "11").map((c) => c.code), ["111", "112"]));
t("a range's children are the subsectors under it", same(childrenOf(small, "31-33").map((c) => c.code), ["311", "336"]));
t("a code with no children has none", childrenOf(small, "1113").length === 0);

const naics = JSON.parse(readFileSync(new URL("../functions/naics.json", import.meta.url), "utf8")) as Naics;
const all = sectorsOf(naics);
t("the committed file has 20 sectors, three of them ranges", all.length === 20 && same(all.filter((s) => s.includes("-")), ["31-33", "44-45", "48-49"]), all);
t("in the committed file 111339 implies 11133, 1113, 111 and 11", same(ancestorsOf("111339", all), ["11133", "1113", "111", "11"]));
t("in the committed file Retail Trade (44-45) holds the subsectors 441 to 459", same(childrenOf(naics, "44-45").map((c) => c.code), ["441", "444", "445", "449", "455", "456", "457", "458", "459"]), childrenOf(naics, "44-45").map((c) => c.code));
t("in the committed file every code's ancestors are codes of the file", (() => { const codes = new Set(naics.codes.map((c) => c.code)); return naics.codes.every((c) => ancestorsOf(c.code, all).every((a) => codes.has(a))); })());

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("naics: parents, ancestors and children follow the codes, ranged sectors included");
