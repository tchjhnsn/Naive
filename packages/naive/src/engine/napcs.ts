// The NAPCS hierarchy as pure functions over packages/naive/src/functions/napcs.json (EE-293). NAPCS has six levels,
// each a fixed number of digits (section 2, subsection 3, division 5, group 7, subgroup 9, trilateral product 11), so a
// code's level is its length and its parent is its first digits at the level above. Nothing here reads a file:
// packages/naive/src/checks/check-napcs.ts holds the committed file to these rules.
import type { Napcs } from "../records/types/records.d.ts";

export type NapcsCode = Napcs["codes"][number];
export type NapcsLevel = NapcsCode["level"];

/** The six levels of NAPCS, by Census's names, with the digits a code of each level has. */
export const LEVELS: readonly { level: NapcsLevel, name: string, digits: number }[] = [
  { level: 1, name: "section", digits: 2 },
  { level: 2, name: "subsection", digits: 3 },
  { level: 3, name: "division", digits: 5 },
  { level: 4, name: "group", digits: 7 },
  { level: 5, name: "subgroup", digits: 9 },
  { level: 6, name: "trilateral product", digits: 11 },
];

/** The level a code stands for, or null for a string that is no NAPCS code (wrong length or not digits). */
export function levelOf(code: string): NapcsLevel | null {
  if (!/^\d+$/.test(code)) return null;
  return LEVELS.find((l) => l.digits === code.length)?.level ?? null;
}

/** A code's parent, its first digits at the level above, or null for a section or a string that is no code. */
export function parentOf(code: string): string | null {
  const level = levelOf(code);
  if (level === null || level === 1) return null;
  return code.slice(0, LEVELS[level - 2].digits);
}

/** Every code above a code, nearest first: 11101010101 gives 111010101, 1110101, 11101, 111, 11. */
export function ancestorsOf(code: string): string[] {
  const out: string[] = [];
  for (let p = parentOf(code); p !== null; p = parentOf(p)) out.push(p);
  return out;
}

/** The codes of a file directly under a code, in file order. */
export const childrenOf = (napcs: Napcs, code: string): NapcsCode[] => napcs.codes.filter((c) => parentOf(c.code) === code);

/** The file's entry for a code, or undefined when the file does not hold it. */
export const findCode = (napcs: Napcs, code: string): NapcsCode | undefined => napcs.codes.find((c) => c.code === code);
