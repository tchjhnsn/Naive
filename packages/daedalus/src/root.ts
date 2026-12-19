// The repository root's fixed list (EE-354, EE-361, D14). The root is the architecture graph itself, not a module, so
// what may sit there outside the three zones is a fixed list, root.json beside this file. The placement check reads it:
// a listed folder and every folder below it is outside the graph, a root file the list does not name fails, and a
// listed entry that is gone fails until it comes off. The list may only shrink, and preflight refuses a change that
// adds to it, so a new root entry is a decision, not an edit.
//
// EE-471 places the canonical Daedalus repository manifest at daedalus.manifest.json at the repo root, so every
// Daedalus-managed repository may carry that file without adding it to the shrink-only root.json baseline.

import { Schema } from "effect";

/** The list beside this file. */
export const ROOT_LIST = "packages/daedalus/src/root.json";

/** Canonical repository manifest permitted at the repo root by EE-471. */
export const DAEDALUS_MANIFEST = "daedalus.manifest.json";

export const RootList = Schema.Struct({
  says: Schema.String,
  /** Root folders outside the graph: none of them, nor any folder below them, is a module. */
  folders: Schema.Array(Schema.String),
  /** Files that may sit at the root. */
  files: Schema.Array(Schema.String),
});
export type RootList = typeof RootList.Type;

/** True when a folder is, or sits below, a folder the list keeps outside the graph. Pure. */
export function outsideGraph(folder: string, list: RootList): boolean {
  return list.folders.some((f) => folder === f || folder.startsWith(`${f}/`));
}

/** The root files the list does not name, and the listed folders and files that are gone. Pure. */
export function rootErrors(files: readonly string[], list: RootList): string[] {
  const atRoot = new Set(files.filter((f) => !f.includes("/")));
  const folders = new Set(files.filter((f) => f.includes("/")).map((f) => f.split("/")[0]!));
  const out = [...atRoot]
    .filter((f) => f !== DAEDALUS_MANIFEST && !list.files.includes(f))
    .map((f) => `${f}: a root file ${ROOT_LIST} does not name; move it into a zone (the list may only shrink)`);
  for (const f of list.files) if (!atRoot.has(f)) out.push(`${f}: listed in ${ROOT_LIST} but gone; take it off the list`);
  for (const f of list.folders) if (!folders.has(f)) out.push(`${f}/: listed in ${ROOT_LIST} but gone; take it off the list`);
  return out.sort();
}

/** The folders and files `head` adds to `base`: the list may only shrink, so any is a failure. Pure. */
export function rootAdded(base: RootList, head: RootList): string[] {
  return [...head.folders.filter((f) => !base.folders.includes(f)), ...head.files.filter((f) => !base.files.includes(f))];
}
