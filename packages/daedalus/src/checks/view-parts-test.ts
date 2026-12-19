// Acceptance tests for view part files (EE-416: an oversized view is split by section). Frozen: a builder fills the
// bodies in check-design-docs-baseline.ts, check-not-built.ts and check-context-budgets.ts until these pass, and never
// edits this file. Every check that reads views through readViews then reads a view's part files too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Effect } from "effect";
import { MemoryFs } from "../../../naive/src/core/effect/fs.ts";
import { joinParts, MASTER, readViewsAt, viewParts } from "./check-design-docs-baseline.ts";
import { inScope } from "./check-not-built.ts";
import { budgetOf } from "./check-context-budgets.ts";

test("a view's parts are the .md files beside its README, by name, never the README or another kind of file", () => {
  assert.deepEqual(viewParts(["README.md", "runtime.md", "argument-graph.md", "interface.json", "notes.txt", "kinds"]), ["argument-graph.md", "runtime.md"]);
  assert.deepEqual(viewParts(["README.md", "interface.json"]), []);
  assert.deepEqual(viewParts([]), []);
});

test("a view's text is its README, then each part after one blank line, in the order given", () => {
  assert.equal(joinParts("# B6\n", []), "# B6\n");
  assert.equal(joinParts("# B6\n", [{ file: "a.md", text: "## Models\n" }, { file: "b.md", text: "## Quality\n" }]), "# B6\n\n## Models\n\n## Quality\n");
  assert.equal(joinParts("# B6", [{ file: "a.md", text: "## Models" }]), "# B6\n\n## Models");
});

test("readViewsAt joins each view's parts into its text and lists them; a subfolder and a non-view folder are skipped", async () => {
  const files = {
    [`/r/${MASTER}/B6-decisions/README.md`]: "# Decisions\n",
    [`/r/${MASTER}/B6-decisions/argument-graph.md`]: "## Models\n",
    [`/r/${MASTER}/B6-decisions/interface.json`]: "{}",
    [`/r/${MASTER}/B6-decisions/kinds/decision.json`]: "{}",
    [`/r/${MASTER}/B7-routes/README.md`]: "# Routes\n",
    [`/r/${MASTER}/models/x/README.md`]: "# model\n",
  };
  const views = await Effect.runPromise(Effect.provide(readViewsAt("/r/"), MemoryFs(files)));
  assert.deepEqual(views.map((v) => v.id), ["B6", "B7"]);
  const b6 = views[0]!;
  assert.equal(b6.file, `${MASTER}/B6-decisions/README.md`);
  assert.deepEqual(b6.parts, [`${MASTER}/B6-decisions/argument-graph.md`]);
  assert.equal(b6.text, "# Decisions\n\n## Models\n");
  assert.deepEqual(views[1]!.parts, []);
  assert.equal(views[1]!.text, "# Routes\n");
});

test("a view's part file is a living doc for the not-built ledger; a file in a model folder or deeper is not", () => {
  assert.equal(inScope(`${MASTER}/B6-decisions/argument-graph.md`), true);
  assert.equal(inScope(`${MASTER}/B6-decisions/README.md`), true);
  assert.equal(inScope(`${MASTER}/models/mechanism-binding/notes.md`), false);
  assert.equal(inScope(`${MASTER}/B6-decisions/kinds/notes.md`), false);
  assert.equal(inScope(`${MASTER}/B6-decisions/interface.json`), false);
});

test("a view's part file has a view's budget, 32 KB", () => {
  assert.equal(budgetOf(`${MASTER}/B6-decisions/argument-graph.md`), 32 * 1024);
  assert.equal(budgetOf(`${MASTER}/B6-decisions/README.md`), 32 * 1024);
  assert.equal(budgetOf(`${MASTER}/models/mechanism-binding/notes.md`), null);
});
