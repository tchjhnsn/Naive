// The release format, read without the router (C-12, I-17). A release is the venture's static shell (C-11): the
// confirmed records frozen in, and named holes for what stays live. build-release writes it
// (packages/naive/src/router/orchestration/releases.ts) and reads it back through here. Everything here reads
// <venture>/.release/ and nothing else, so a release can be read after the venture's records change, on a machine
// with no router, or handed to an investor as files. It never imports packages/naive/src/router/router.ts;
// packages/naive/src/engine/releases-test.ts checks that. naive start serves it over HTTP
// (packages/naive/src/interfaces/cli/start-release.ts).

import { existsSync, readFileSync } from "node:fs";
import { join, normalize } from "node:path";
import { ventureFile } from "../core/venture-paths.ts";

/** A route as a release holds it: in the release, a hole, or left out. */
export type ReleaseRoute = { route: string, in: string, kind?: string, why?: string, live?: unknown, collection?: string };
/** A named hole: what stays live, and where to read it. */
export type ReleaseHole = { kind: string, route?: string, route_template?: string, name?: string, why?: string, live?: unknown, file?: string, field?: string };
/** A frozen record in the release. */
export type ReleaseRecord = { file: string, record?: string, route?: string, route_template: string, id?: string, as_of?: string, confirmed_by?: string, withheld_fields?: string[], sha256?: string };
/** An open package in the release: what it froze, what stays live, and what it still lacks. */
export type ReleasePackage = { id: string, title?: string, releasable?: boolean, frozen: string[], holes: string[], gaps: string[], blockers?: string[], shell: number | null };
/** The release manifest, .release/release.json. */
export type ReleaseManifest = {
  release: string, venture: string, name?: string, phase?: string, built_at?: string, now?: string,
  routes: ReleaseRoute[], holes: ReleaseHole[], records: ReleaseRecord[], commands?: Record<string, { built_from: unknown, result: unknown }>,
  key?: unknown, left_out?: { file: string, why: string, fix?: string }[], withheld?: { private_records: number, private_folder_files: number },
  packages: ReleasePackage[], items: Record<string, string[]>, incremental?: { route: string, file: string, from: string, at: string }[],
  cache?: { key_hash: string, fresh: boolean, hits: number, misses: number, previous_key?: unknown },
};

export const RELEASE_DIR = ".release";
export const MANIFEST = ".release/release.json";
export const CARD = ".release/card.json";
export const RECORDS = ".release/records";

/** The release manifest of a venture, or null when it has none. */
export function readRelease(dir: string): ReleaseManifest | null {
  const f = ventureFile(dir, MANIFEST);
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
}

/** The frozen copy of one record in a release, as text, or null. */
export function frozenText(dir: string, file: string) {
  const rel = normalize(file);
  if (rel.startsWith("..") || rel.startsWith("/")) return null;
  const f = join(ventureFile(dir, RECORDS), rel);
  return existsSync(f) ? readFileSync(f, "utf8") : null;
}
