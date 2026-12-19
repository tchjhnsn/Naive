// The root's fixed list (EE-354, EE-361): the acceptance tests of build record root-allowlist.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Effect, Layer } from "effect";
import { MemoryFs } from "../../naive/src/core/effect/fs.ts";
import { ProcessFake } from "../../naive/src/core/effect/process.ts";
import { checkPlacement, moduleFolders, place, type Repository } from "./placement.ts";
import { outsideGraph, rootAdded, rootErrors, ROOT_LIST, type RootList } from "./root.ts";

const list: RootList = { says: "", folders: [".github", "docs"], files: ["README.md", "package.json"] };
const files = ["README.md", "package.json", ".github/workflows/t.yml", "docs/README.md", "docs/master/A0-x/README.md", "packages/README.md", "packages/a.ts"];

test("a listed folder and every folder below it is outside the graph; others are not", () => {
  assert.equal(outsideGraph(".github", list), true);
  assert.equal(outsideGraph("docs/master/A0-x", list), true);
  assert.equal(outsideGraph("packages", list), false);
  assert.equal(outsideGraph("docsite", list), false);
});

test("the placement walk finds no module inside a listed folder", () => {
  assert.deepEqual(moduleFolders(files, list), ["packages"]);
  const repo: Repository = { files, manifests: new Map(), views: new Set(["D14"]) };
  assert.deepEqual(place(repo, list).map((p) => p.path), ["packages"]);
});

test("a root file the list does not name fails, and a listed entry that is gone fails until it comes off", () => {
  assert.deepEqual(rootErrors(files, list), []);
  assert.deepEqual(rootErrors([...files, "daedalus.manifest.json"], list), []);
  const stray = rootErrors([...files, "notes.md"], list);
  assert.equal(stray.length, 1);
  assert.match(stray[0]!, /notes\.md/);
  const gone = rootErrors(files.filter((f) => f !== "package.json" && !f.startsWith(".github/")), list);
  assert.equal(gone.length, 2);
  assert.ok(gone.some((e) => e.includes("package.json")));
  assert.ok(gone.some((e) => e.includes(".github")));
});

test("the list may only shrink: rootAdded names what a change adds, and nothing for a removal", () => {
  assert.deepEqual(rootAdded(list, { ...list, files: ["README.md"] }), []);
  assert.deepEqual(rootAdded(list, { ...list, folders: [...list.folders, "scripts"], files: [...list.files, "x.ts"] }).sort(), ["scripts", "x.ts"]);
});

test("the check on a repository reports a stray root file beside its module errors", async () => {
  const fsLayer = MemoryFs({
    [`/r/${ROOT_LIST}`]: JSON.stringify(list),
    "/r/packages/daedalus/src/placement.json": JSON.stringify({ says: "", failing: { packages: "orphan" } }),
    "/r/docs/master/D14-x/README.md": "# D14",
  });
  const listing = [...files, "notes.md"].join("\n") + "\n";
  const git = ProcessFake((spec) => spec.command === "git" && spec.cwd === "/r" ? { status: 0, stdout: listing, stderr: "" } : { cannotRun: "unexpected" });
  const r = await Effect.runPromise(Effect.provide(checkPlacement("/r"), Layer.merge(fsLayer, git)));
  assert.deepEqual(r.placements.map((p) => p.path), ["packages"]);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0]!, /notes\.md/);
});
