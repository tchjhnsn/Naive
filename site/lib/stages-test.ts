// Tests the pure rules behind the changelog's rank and area and the docs' stage badges.
//   node lib/stages-test.ts

import assert from "node:assert/strict";
import { areasOf, defaultRank, lowest } from "./areas.ts";
import { badgesFor, daysSince } from "./stages.ts";

const now = new Date("2026-11-29T12:00:00Z");

// New lasts new_days from the since date, then drops off by itself; stable shows nothing else.
assert.deepEqual(badgesFor({ maturity: "preview", since: "2026-11-29" }, now, 30), ["new", "preview"]);
assert.deepEqual(badgesFor({ maturity: "stable", since: "2026-11-01" }, now, 30), ["new"]);
assert.deepEqual(badgesFor({ maturity: "stable", since: "2026-10-30" }, now, 30), []);
assert.deepEqual(badgesFor({ maturity: "stable" }, now, 30), []);
assert.deepEqual(badgesFor({ maturity: "preview", since: "2026-12-05" }, now, 30), ["preview"], "a future date is not New");
assert.deepEqual(badgesFor({ maturity: "deprecated", since: "2026-11-29", replaced_by: "naive x", removal: "2027-01-01" }, now, 30), ["deprecated"]);
assert.deepEqual(badgesFor({ maturity: "not-built" }, now, 30), ["not-built"]);
assert.deepEqual(badgesFor(undefined, now, 30), []);
assert.equal(daysSince("2026-11-28", now), 1);

// Areas come from changed paths, in stack order then beside it; docs name no area.
assert.deepEqual(
  areasOf([
    "packages/naive/src/interfaces/cli/naive.ts",
    "packages/naive/src/records/goal.schema.json",
    "packages/naive/lean/Naive/Gaps.lean",
    "agents/architect/role.json",
    "packages/naive/src/engine/README.md",
    "docs/decisions/decisions.json",
    "site/content/docs/changelog.mdx",
  ]),
  ["records", "roles", "interfaces", "proofs", "site"],
);
assert.deepEqual(areasOf(["README.md", "test.ts"]), []);
assert.equal(lowest(["engine", "records", "site"]), "records");
assert.equal(lowest(["site"]), null);

// The default rank reads the pull request title's type and the old group.
assert.equal(defaultRank("feat(engine)!: drop the old flag", "Changed", false), "breaking");
assert.equal(defaultRank("feat(engine): add x", "Added", true), "breaking");
assert.equal(defaultRank("feat(engine): add x", "Added", false), "feature");
assert.equal(defaultRank("feat(engine): change x", "Changed", false), "improvement");
assert.equal(defaultRank("fix(router): y", "Changed", false), "fix");
assert.equal(defaultRank("anything", "Fixed", false), "fix");
assert.equal(defaultRank("refactor(router): z", "Changed", false), "internal");
assert.equal(defaultRank("chore: bump", "Added", false), "internal");

console.log("stages and areas: all checks pass");
