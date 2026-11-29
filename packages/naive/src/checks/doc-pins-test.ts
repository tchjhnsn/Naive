#!/usr/bin/env node
// Cases for packages/naive/src/checks/doc-pins.ts: one per change of a pinned claim's state, on lines held in memory.
import { findPins, formatLock, hashLines, matchEntries, repin, stateOf, type LockEntry, type Pin } from "./doc-pins.ts";

let failed = 0;
const check = (name: string, good: boolean, detail = "") => { if (!good) failed++; console.log(`${good ? "pass" : "FAIL"}  ${name}${good ? "" : `\n  ${detail}`}`); };

const code = Array.from({ length: 10 }, (_, i) => `export const v${i + 1} = ${i + 1};`);
const doc = "# A\n\nThe third to fifth values count up ([a.ts](src/a.ts#L3-L5)).\n";
const [pin] = findPins("README.md", doc);
const entry = (p: Pin, file: string[]): LockEntry => ({ doc: p.doc, claim: p.claim, target: p.target, lines: p.lines, sha256: hashLines(file.slice(p.lines[0] - 1, p.lines[1])), confirmed: { by: "T", at: "2026-11-29T00:00:00Z", commit: null } });
const locked = entry(pin, code);

check("a pin names its doc line, target and range", pin.docLine === 3 && pin.target === "src/a.ts" && pin.lines.join() === "3,5", JSON.stringify(pin));
check("a pin in a nested doc resolves from the doc's folder", findPins("src/README.md", "[a](a.ts#L1)")[0]?.target === "src/a.ts");
check("fenced code, inline code, web links, absolute links and plain links are not pins",
  findPins("README.md", "```md\n[x](a.ts#L1)\n```\n`[y](a.ts#L1)` [z](https://e.com/a.ts#L1) [w](/a.ts#L1) [v](a.ts)\n").length === 0);
check("a pin outside the repository is not read", findPins("README.md", "[x](../a.ts#L1)").length === 0);
check("no lock entry is unlocked", stateOf(pin, undefined, code).kind === "unlocked");
check("unchanged lines are fresh", stateOf(pin, locked, code).kind === "fresh");
const shifted = ["// one", "// two", ...code];
const moved = stateOf(pin, locked, shifted);
check("lines pushed down are moved, and found where they went", moved.kind === "moved" && moved.lines.join() === "5,7", JSON.stringify(moved));
check("an edit inside the lines is stale", stateOf(pin, locked, code.map((l) => l.replace("v4 = 4", "v4 = 40"))).kind === "stale");
check("a deleted file is broken", stateOf(pin, locked, null).kind === "broken");
check("a file cut short of the range is broken", stateOf(pin, locked, code.slice(0, 1)).kind === "broken");
check("trailing spaces and CRLF leave a claim fresh", stateOf(pin, locked, code.map((l) => `${l}  \r`)).kind === "fresh");
check("indentation makes a claim stale", stateOf(pin, locked, code.map((l, i) => i === 3 ? `  ${l}` : l)).kind === "stale");
const [reworded] = findPins("README.md", "Middle values grow ([a.ts](src/a.ts#L3-L5)).");
check("a reworded claim still answers to its entry", matchEntries([reworded], [locked]).get(reworded) === locked);
const [other] = findPins("README.md", "Other ([b.ts](src/b.ts#L3-L5)).");
check("a pin on another file does not take the entry", !matchEntries([other], [locked]).has(other));
check("repin rewrites only the link's lines", repin(doc.split("\n")[2], pin, [5, 7]) === "The third to fifth values count up ([a.ts](src/a.ts#L5-L7)).");
check("repin writes one line as a single anchor", repin(doc.split("\n")[2], pin, [4, 4]).includes("(src/a.ts#L4)"));
check("repinning leaves the claim's hash alone", findPins("README.md", repin(doc.split("\n")[2], pin, [5, 7]))[0].claim === pin.claim);
check("the lock is sorted with one entry per line", formatLock([{ ...locked, target: "src/b.ts" }, locked]).split("\n")[1].includes('"src/a.ts"') && formatLock([]) === "[]\n");

console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
