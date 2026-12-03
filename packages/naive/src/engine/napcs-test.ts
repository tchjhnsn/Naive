// Tests the NAPCS hierarchy helpers (EE-293, packages/naive/src/engine/napcs.ts) on a small file that holds every level,
// and then on the committed packages/naive/src/functions/napcs.json: a code's level, its parent, its ancestors nearest
// first, its children and its entry.
//
//   node packages/naive/src/engine/napcs-test.ts

import { readFileSync } from "node:fs";
import { LEVELS, ancestorsOf, childrenOf, findCode, levelOf, parentOf } from "./napcs.ts";
import type { Napcs } from "../records/types/records.d.ts";

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Codes in the NAPCS shape; the titles above the trilateral products are this test's own, since the file does not hold them.
const small: Napcs = { version: "2022", source: "census-napcs-2022-trilateral-concordance", levels: [1, 2, 3, 4, 5, 6], codes: [
  { code: "11", title: "Section", level: 1 },
  { code: "111", title: "Subsection", level: 2 },
  { code: "11101", title: "Division", level: 3 },
  { code: "1110101", title: "Group", level: 4 },
  { code: "111010101", title: "Subgroup", level: 5 },
  { code: "11101010101", title: "Beef and veal, fresh and frozen whole carcass and half carcass", level: 6 },
  { code: "11101010102", title: "Pork, fresh and frozen whole carcass and half carcass, not canned or made into sausage", level: 6 },
  { code: "11101010201", title: "Beef and veal, fresh and frozen cuts", level: 6 },
] };

t("six levels, named as Census names them, with 2, 3, 5, 7, 9 and 11 digits", same(LEVELS.map((l) => [l.name, l.digits]), [["section", 2], ["subsection", 3], ["division", 5], ["group", 7], ["subgroup", 9], ["trilateral product", 11]]));
t("a code's level is the level its digits stand for", levelOf("11") === 1 && levelOf("111") === 2 && levelOf("11101") === 3 && levelOf("1110101") === 4 && levelOf("111010101") === 5 && levelOf("11101010101") === 6);
t("a string of another length, or not all digits, is no code", levelOf("1111") === null && levelOf("1") === null && levelOf("1110101010a") === null && levelOf("") === null);
t("a section has no parent, nor does a string that is no code", parentOf("11") === null && parentOf("1111") === null);
t("a trilateral product's parent is its first nine digits", parentOf("11101010101") === "111010101");
t("a division's parent is its first three digits", parentOf("11101") === "111");
t("11101010101 has 111010101, 1110101, 11101, 111 and 11 above it, nearest first", same(ancestorsOf("11101010101"), ["111010101", "1110101", "11101", "111", "11"]), ancestorsOf("11101010101"));
t("a section has no ancestors", ancestorsOf("11").length === 0);
t("a subgroup's children are its trilateral products, in file order", same(childrenOf(small, "111010101").map((c) => c.code), ["11101010101", "11101010102"]));
t("a code with no children has none", childrenOf(small, "11101010201").length === 0);
t("findCode gives the file's entry, or nothing for a code it lacks", findCode(small, "11101010201")?.title === "Beef and veal, fresh and frozen cuts" && findCode(small, "99999999999") === undefined);

const napcs = JSON.parse(readFileSync(new URL("../functions/napcs.json", import.meta.url), "utf8")) as Napcs;
t("the committed file holds the trilateral products alone", same(napcs.levels, [6]) && napcs.codes.every((c) => c.level === 6 && levelOf(c.code) === 6));
t("in the committed file 51301010102 is Published applications software", findCode(napcs, "51301010102")?.title === "Published applications software");
t("in the committed file the products under subgroup 513010101 are system and applications software", same(childrenOf(napcs, "513010101").map((c) => c.title), ["Published system software", "Published applications software"]), childrenOf(napcs, "513010101"));
t("every committed code's ancestors are 9, 7, 5, 3 and 2 digits", napcs.codes.every((c) => same(ancestorsOf(c.code).map((a) => a.length), [9, 7, 5, 3, 2])));

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("napcs: levels, parents, ancestors and children follow the digits");
