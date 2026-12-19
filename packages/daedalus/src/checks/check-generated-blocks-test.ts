// Unit tests for packages/daedalus/src/checks/check-generated-blocks.ts (EE-472).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Effect } from "effect";
import { MemoryFs, VentureFs } from "../../../naive/src/core/effect/fs.ts";
import { MANIFEST_PATH } from "./check-config-manifest.ts";
import { checkGeneratedBlocks, renderBlock } from "./check-generated-blocks.ts";

const sampleManifest = {
  owner: "MGNMTY",
  repo: "Demo",
  canonicalUrl: "https://github.com/MGNMTY/Demo",
  visibility: "private" as const,
  packages: [
    { name: "zeta", path: "packages/zeta", description: "Zeta pkg" },
    { name: "alpha", path: ".", sourcePath: "packages/alpha", description: "Alpha pkg" },
  ],
  plugin: {
    manifestPath: ".claude-plugin/plugin.json",
  },
  allowedTopLevelFolders: ["packages", "docs"],
};

const samplePlugin = {
  skills: ["./packages/alpha/skills/b", "./packages/alpha/skills/a"],
};

function makeFs(extra: Record<string, string>) {
  return MemoryFs({
    [`/r/${MANIFEST_PATH}`]: JSON.stringify(sampleManifest),
    "/r/.claude-plugin/plugin.json": JSON.stringify(samplePlugin),
    ...extra,
  });
}

test("fresh generated block passes with zero findings", async () => {
  const expected = renderBlock("repo-packages", sampleManifest, ["packages/alpha/skills/a", "packages/alpha/skills/b"])!;
  const doc = `# Repo\n\n<!-- generated:repo-packages start -->\n${expected}\n<!-- generated:repo-packages end -->\n`;
  const res = await Effect.runPromise(Effect.provide(checkGeneratedBlocks("/r"), makeFs({ "/r/README.md": doc })));
  assert.equal(res.blocksChecked, 1);
  assert.deepEqual(res.findings, []);
});

test("hand-edited block fails in check mode with diff, and --fix regenerates only bytes inside markers", async () => {
  const doc = [
    "# Intro prose before",
    "",
    "<!-- generated:repo-packages start -->",
    "| stale | row | here |",
    "<!-- generated:repo-packages end -->",
    "",
    "Trailing prose stays untouched.",
  ].join("\n");
  const layer = makeFs({ "/r/README.md": doc });

  const checked = await Effect.runPromise(Effect.provide(checkGeneratedBlocks("/r"), layer));
  assert.equal(checked.findings.length, 1);
  assert.equal(checked.findings[0]!.rule, "generated-block-drift");
  assert.ok(checked.findings[0]!.diff?.includes("- | stale | row | here |"));

  const fixed = await Effect.runPromise(
    Effect.provide(
      Effect.gen(function* () {
        const res = yield* checkGeneratedBlocks("/r", { fix: true });
        const fs = yield* VentureFs;
        // The generator (packages/daedalus/scripts/generate-blocks.ts) writes what fix mode returns; the check never writes.
        for (const w of res.rewrites) yield* fs.writeText(`/r/${w.file}`, w.content);
        const after = yield* fs.readText("/r/README.md");
        const rechecked = yield* checkGeneratedBlocks("/r");
        return { res, after, rechecked };
      }),
      layer,
    ),
  );
  assert.deepEqual(fixed.res.filesUpdated, ["README.md"]);
  assert.deepEqual(fixed.res.findings, []);
  assert.ok(fixed.after.startsWith("# Intro prose before\n\n<!-- generated:repo-packages start -->\n"));
  assert.ok(fixed.after.endsWith("<!-- generated:repo-packages end -->\n\nTrailing prose stays untouched."));
  assert.deepEqual(fixed.rechecked.findings, []);
});

test("unclosed marker, stray end marker, and unknown block id fail", async () => {
  const bad = [
    "<!-- generated:repo-top-level-folders end -->",
    "<!-- generated:does-not-exist start -->",
    "x",
    "<!-- generated:does-not-exist end -->",
    "<!-- generated:plugin-skills start -->",
    "missing end",
  ].join("\n");
  const res = await Effect.runPromise(Effect.provide(checkGeneratedBlocks("/r"), makeFs({ "/r/README.md": bad })));
  const rules = new Set(res.findings.map((f) => f.rule));
  assert.ok(rules.has("stray-end-marker"));
  assert.ok(rules.has("unknown-block-id"));
  assert.ok(rules.has("unclosed-marker"));
});

test("markers inside fenced code blocks are ignored", async () => {
  const doc = [
    "```markdown",
    "<!-- generated:repo-packages start -->",
    "example only",
    "<!-- generated:repo-packages end -->",
    "```",
  ].join("\n");
  const res = await Effect.runPromise(Effect.provide(checkGeneratedBlocks("/r"), makeFs({ "/r/README.md": doc })));
  assert.equal(res.blocksChecked, 0);
  assert.deepEqual(res.findings, []);
});
