// Counting the members of element-anatomy cells (EE-302, A2). Pure. count is the length of what enumerate returns.
//
//   enumerate(cells, { category: "3.0", part: "identity", layer: "framework" })
//   count(cells, { state: "not-applicable" })
//
// A selector field that is omitted matches every cell. category is a level 1 hierarchy id such as "3.0", and it
// matches an element whose id starts with the same number, so "3.0" matches "3.5.1.6" and not "12.1".
// state matches the cell's state. not-applicable counts cells rather than members, one entry per cell with member null.
// Every other state lists the members of the matching cells, so an absent cell, which has no members, lists nothing.

import type { Cell, CellState, Layer, Level, Member } from "./cells.ts";

export type Selector = {
  element?: string;
  category?: string;
  level?: Level;
  part?: string;
  layer?: Layer;
  state?: CellState;
};

export type CountEntry = {
  element: string;
  part: string;
  layer: Layer;
  member: Member | null;
};

/** The number an APQC hierarchy id opens with. "3.5.1.6" and "3.0" are both "3". */
const firstNumber = (id: string): string => {
  const dot = id.indexOf(".");
  return dot < 0 ? id : id.slice(0, dot);
};

/** True when the cell matches every selector field that is set. enumerate and the business gaps use this. */
export const selected = (cell: Cell, selector: Selector): boolean => {
  if (selector.element !== undefined && cell.element !== selector.element) return false;
  if (selector.category !== undefined && firstNumber(cell.element) !== firstNumber(selector.category)) return false;
  if (selector.level !== undefined && cell.level !== selector.level) return false;
  if (selector.part !== undefined && cell.part !== selector.part) return false;
  if (selector.layer !== undefined && cell.layer !== selector.layer) return false;
  if (selector.state !== undefined && cell.state !== selector.state) return false;
  return true;
};

/** One entry per member of every matching cell, in cell order then member order. */
export function enumerate(cells: readonly Cell[], selector: Selector): CountEntry[] {
  const entries: CountEntry[] = [];
  for (const cell of cells) {
    if (!selected(cell, selector)) continue;
    if (selector.state === "not-applicable") {
      entries.push({ element: cell.element, part: cell.part, layer: cell.layer, member: null });
      continue;
    }
    for (const member of cell.members) entries.push({ element: cell.element, part: cell.part, layer: cell.layer, member });
  }
  return entries;
}

/** How many entries enumerate would return. */
export const count = (cells: readonly Cell[], selector: Selector): number => enumerate(cells, selector).length;
