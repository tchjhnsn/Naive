// The venture a command runs on when none is named: the nearest venture record in the current
// directory or its parents, the way next finds the project it runs in (I-2). The record is
// venture.json at the top of the folder, or .naive/business.json on the hidden layout, which
// isVentureDir reads, so a command finds a business folder a person sees as well.

import { dirname, basename, resolve } from "node:path";
import { isVentureDir } from "../../core/venture-paths.ts";

export function findVenture(from: string = process.cwd()): string | null {
  for (let d = resolve(from); ; d = dirname(d)) {
    if (isVentureDir(d)) return d;
    if (dirname(d) === d) return null;
  }
}

/** The router's view of a venture directory: its workspace is the folder that holds it. */
export const asRouted = (dir: string): { workspace: string, venture: string } => ({ workspace: dirname(dir), venture: basename(dir) });
