// Per-function cells of the element anatomy (EE-302, A4). Pure. Members arrive as an argument, as they do for cellOf.
//
//   hierarchyParent("1.1.1.1")   // "1.1.1". "1.0" has none. The same split element-graph.ts uses for contains.
//   elementsUnder(elements, "1.0")
//   functionCells({ elements, parts, profiles, performer, layer, members })
//
// One cell per part of every element, through cellOf, so a level 4 or 5 rule whose outcome is inherited is
// not-applicable and cites that rule. Grades then roll up the parent links: a task into its activity, an activity
// into its process, a process into its process group, and a process group into its category. rollUp is the step,
// so a parent is complete only when its own grade and every child's rolled grade are complete.
// A coverage defect is returned, not thrown. A parent cycle is not complete.

import type { AnatomyProfiles, AnatomyProfilesPerformer } from "../../records/types/records.d.ts";
import { cellOf, grade, rollUp } from "./cells.ts";
import type { Cell, GradeName, Layer, Level, Member, RuleDefect } from "./cells.ts";

export type AnatomyElement = { id: string; level: Level; parent: string | null };

export type FunctionCellsInput = {
  elements: readonly AnatomyElement[];
  parts: readonly string[];
  profiles: AnatomyProfiles;
  performer: AnatomyProfilesPerformer;
  layer: Layer;
  /** Members for an element id and a part id. Absent means none. A profile reason still beats any members cellOf is given. */
  members?: (_element: string, _part: string) => readonly Member[];
};

export type ElementRoll = { element: string; level: Level; grade: GradeName; complete: boolean };

export type FunctionCells = { cells: Cell[]; rolls: ElementRoll[] };

/** The parent a hierarchy id names. "1.1" is under "1.0". "1.0" has none. An id with no dot has none. */
export function hierarchyParent(id: string): string | null {
  const parts = id.split(".");
  if (parts.length < 2) return null;
  if (parts.length === 2) return parts[1] === "0" ? null : `${parts[0]}.0`;
  return parts.slice(0, -1).join(".");
}

const categoryNumber = (id: string): string => {
  const dot = id.indexOf(".");
  return dot < 0 ? id : id.slice(0, dot);
};

/** The elements whose hierarchy id opens with the same number as the category, "1.0" and not "10.0". */
export function elementsUnder<T extends { readonly id: string }>(elements: readonly T[], categoryId: string): T[] {
  const number = categoryNumber(categoryId);
  return elements.filter((element) => categoryNumber(element.id) === number);
}

/** Hierarchy ids in numeric order (1.2 before 1.10), then any other id by name. */
const byHierarchy = (a: string, b: string): number => {
  const na = /^\d/.test(a);
  const nb = /^\d/.test(b);
  if (na !== nb) return na ? -1 : 1;
  if (!na) return a < b ? -1 : a > b ? 1 : 0;
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    if ((pa[i] ?? -1) !== (pb[i] ?? -1)) return (pa[i] ?? -1) - (pb[i] ?? -1);
  }
  return 0;
};

/**
 * Cells for the elements of one function, and a roll for each element.
 * Rolls are ordered from level 5 down to level 1, and by hierarchy id within a level.
 */
export function functionCells(input: FunctionCellsInput): FunctionCells | RuleDefect {
  const own = new Map<string, GradeName>();
  const cells: Cell[] = [];
  for (const element of input.elements) {
    const mine: Cell[] = [];
    for (const part of input.parts) {
      const cell = cellOf({
        element: element.id,
        level: element.level,
        performer: input.performer,
        part,
        layer: input.layer,
        members: input.members ? input.members(element.id, part) : [],
        profiles: input.profiles,
      });
      if ("_tag" in cell) return cell;
      mine.push(cell);
      cells.push(cell);
    }
    own.set(element.id, grade(mine).grade);
  }

  const ids = new Set(input.elements.map((element) => element.id));
  const kids = new Map<string, string[]>();
  for (const element of input.elements) {
    const parent = element.parent;
    if (!parent || !ids.has(parent)) continue;
    const list = kids.get(parent);
    if (list) list.push(element.id);
    else kids.set(parent, [element.id]);
  }
  for (const list of kids.values()) list.sort(byHierarchy);

  const done = new Map<string, { grade: GradeName; complete: boolean }>();
  const visit = (id: string, stack: ReadonlySet<string>): { grade: GradeName; complete: boolean } => {
    const cached = done.get(id);
    if (cached) return cached;
    if (stack.has(id)) return { grade: "absent", complete: false };
    const next = new Set(stack);
    next.add(id);
    const children = (kids.get(id) ?? []).map((child) => visit(child, next));
    const rolled = rollUp({ grade: own.get(id) ?? "absent" }, children);
    done.set(id, rolled);
    return rolled;
  };

  const rolls: ElementRoll[] = input.elements.map((element) => {
    const rolled = visit(element.id, new Set());
    return { element: element.id, level: element.level, grade: rolled.grade, complete: rolled.complete };
  });
  rolls.sort((a, b) => b.level - a.level || byHierarchy(a.element, b.element));
  return { cells, rolls };
}
