// Version scopes (EE-264): what one version of a product ships, as a record. The product vision says where the
// product is going; a version scope says which part of it this version carries, what it leaves out and why. The
// version is a Semantic Versioning 2.0.0 string, so the number is the promise.
//
// This module holds the pure rules only, so the router, the check and the generator apply the same list and nothing
// here reads a venture:
//
//   isSemver(v)                       whether a string is a Semantic Versioning 2.0.0 version
//   statusOf(scope)                   where a scope stands
//   STATUSES, COMMITTED               the statuses, and the ones in which a person stands behind the cut
//   COMMITMENT_FIELDS                 the fields only a person writes
//   versionScopeCommits(stored, in)   whether a write commits what a version ships
//
// Only a person commits one (the rule EE-058 states for a decision and EE-210 for a goal). An agent drafts and
// revises a proposed cut freely; the router holds any write that commits, ships or supersedes a scope as a draft
// whatever the gate says (versionScopeCommits, wired in packages/naive/src/router/router.ts), so a person accepting
// the draft is the person's act. What crosses records (ids the venture lacks, an id both in and out, a version that
// is not SemVer, two committed scopes for one version, a shipped scope whose capability is not live) is checked by
// packages/naive/src/checks/check-ventures.ts.

import { readSchema } from "../records/index.ts";
import type { VersionScope } from "../records/types/records.d.ts";

/** Where a venture keeps its version scopes, as a logical path. */
export const VERSIONS = "product/versions";
/** The record type's id in packages/naive/src/records/data-model.json. */
export const RECORD = "version-scope";

export type VersionStatus = VersionScope["status"];
/** Every status, in the order a version moves through them. */
export const STATUSES: readonly VersionStatus[] = ["proposed", "committed", "shipped", "superseded"];
/** The statuses in which a person stands behind the cut: one version of a product has at most one scope in them. */
export const COMMITTED: readonly VersionStatus[] = ["committed", "shipped"];
/** The fields that say what a person stands behind. Only a person writes them. */
export const COMMITMENT_FIELDS: readonly (keyof VersionScope)[] = ["status", "committed_by", "committed_at", "shipped_at", "superseded_by"];

// The Semantic Versioning 2.0.0 pattern is read from the record's own schema, so the schema and the code cannot
// drift. It is read once, on the first call, because most callers never need it.
let semver: RegExp | null = null;
const pattern = (): RegExp => semver ??= new RegExp((readSchema(RECORD) as { properties: { version: { pattern: string } } }).properties.version.pattern);

/** Whether a value is a Semantic Versioning 2.0.0 version (1.4.0, 2.0.0-rc.1, 1.0.0+build.5). */
export const isSemver = (v: unknown): v is string => typeof v === "string" && pattern().test(v);

/** Where a scope stands. A record the schema has passed always says. */
export const statusOf = (s: Pick<Partial<VersionScope>, "status">): VersionStatus => s.status ?? "proposed";

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Whether a write commits what a version ships: it changes a field that says what a person stands behind. A new
 * record that is merely proposed, with nobody named, commits nothing, so an agent may draft a cut. Pure.
 */
export function versionScopeCommits(stored: Partial<VersionScope> | null, input: Partial<VersionScope>): boolean {
  if (!stored) return COMMITMENT_FIELDS.some((f) => f === "status" ? statusOf(input) !== "proposed" : input[f] !== undefined);
  return COMMITMENT_FIELDS.some((f) => f === "status" ? statusOf(input) !== statusOf(stored) : !same(input[f], stored[f]));
}
