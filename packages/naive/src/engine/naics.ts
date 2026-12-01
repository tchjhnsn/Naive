// The NAICS hierarchy as pure functions over packages/naive/src/functions/naics.json (EE-278). A code's level is its
// number of digits, and a range of two-digit codes (31-33) is a sector at level 2. A code's parent is its code less the
// last digit, except a three-digit code, whose parent is the sector whose code is its first two digits or whose range
// holds them, so 311 has 31-33 as its parent. The file's level 2 codes say which sectors are ranges, so nothing here
// names one. packages/naive/src/checks/check-naics.ts holds the file to these rules.
import type { Naics } from "../records/types/records.d.ts";

export type NaicsCode = Naics["codes"][number];

const RANGE = /^(\d{2})-(\d{2})$/;

/** The level a code stands for: 2 for a range, otherwise its number of digits. */
export const levelOf = (code: string): number => (RANGE.test(code) ? 2 : code.length);

/** The level 2 codes of a NAICS file, ranges included: what parentOf needs to place a three-digit code. */
export const sectorsOf = (naics: Naics): string[] => naics.codes.filter((c) => c.level === 2).map((c) => c.code);

/** The sector code that holds two digits: the code itself, or a range whose ends hold it. */
const sectorFor = (two: string, sectors: readonly string[]): string | undefined =>
  sectors.find((s) => {
    const m = RANGE.exec(s);
    return m ? Number(m[1]) <= Number(two) && Number(two) <= Number(m[2]) : s === two;
  });

/**
 * A code's parent, or null for a sector. A three-digit code whose two digits no sector holds gets those two digits,
 * which a file that lacks them reports as a missing parent.
 */
export function parentOf(code: string, sectors: readonly string[]): string | null {
  if (levelOf(code) === 2) return null;
  if (code.length > 3) return code.slice(0, -1);
  const two = code.slice(0, 2);
  return sectorFor(two, sectors) ?? two;
}

/** Every code above a code, nearest first: 111339 gives 11133, 1113, 111, 11. */
export function ancestorsOf(code: string, sectors: readonly string[]): string[] {
  const out: string[] = [];
  for (let p = parentOf(code, sectors); p !== null; p = parentOf(p, sectors)) out.push(p);
  return out;
}

/** The codes directly under a code, in file order. */
export function childrenOf(naics: Naics, code: string): NaicsCode[] {
  const sectors = sectorsOf(naics);
  return naics.codes.filter((c) => parentOf(c.code, sectors) === code);
}
