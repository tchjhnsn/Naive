// Unit tests for packages/daedalus/src/checks/check-config-manifest.ts (EE-471).
import { test } from "node:test";
import assert from "node:assert/strict";
import { Effect } from "effect";
import { MemoryFs } from "../../../naive/src/core/effect/fs.ts";
import { checkConfigManifest, MANIFEST_PATH } from "./check-config-manifest.ts";

function baseFiles(): Record<string, string> {
  return {
    [`/r/${MANIFEST_PATH}`]: JSON.stringify({
      owner: "MGNMTY",
      repo: "Demo",
      canonicalUrl: "https://github.com/MGNMTY/Demo",
      visibility: "private",
      packages: [
        { name: "demo-root", path: ".", sourcePath: "packages/core" },
        { name: "demo-kit", path: "packages/kit" },
      ],
      plugin: {
        manifestPath: ".claude-plugin/plugin.json",
        mcpConfigPath: "packages/core/plugin-mcp.json",
        marketplaceUrl: "https://github.com/MGNMTY/Demo",
      },
      allowedTopLevelFolders: [".claude-plugin", "packages"],
    }),
    "/r/package.json": JSON.stringify({
      name: "demo-root",
      version: "1.0.0",
      repository: { type: "git", url: "git+https://github.com/MGNMTY/Demo.git" },
      bin: { demo: "dist/packages/core/cli.mjs" },
      exports: { "./package.json": "./package.json", "./core/*": "./packages/core/*" },
      files: ["README.md", "dist/", "packages/core/cli.ts"],
    }),
    "/r/README.md": "# Demo\n",
    "/r/packages/core/cli.ts": "export {};\n",
    "/r/packages/kit/package.json": JSON.stringify({
      name: "demo-kit",
      version: "0.1.0",
      repository: { type: "git", url: "git+https://github.com/MGNMTY/Demo.git", directory: "packages/kit" },
    }),
    "/r/.claude-plugin/plugin.json": JSON.stringify({
      name: "demo",
      version: "1.0.0",
      repository: "https://github.com/MGNMTY/Demo",
      skills: ["./packages/core/skills/hello"],
      mcpServers: "./packages/core/plugin-mcp.json",
    }),
    "/r/packages/core/skills/hello/SKILL.md": "# Hello\n",
    "/r/packages/core/plugin-mcp.json": JSON.stringify({
      mcpServers: {
        demo: { command: "node", args: ["${CLAUDE_PLUGIN_ROOT}/packages/core/cli.ts", "mcp"] },
      },
    }),
  };
}

const runCheck = (files: Record<string, string>) =>
  Effect.runPromise(Effect.provide(checkConfigManifest("/r"), MemoryFs(files)));

test("valid manifest, folders, package.json and plugin.json pass with zero findings", async () => {
  const { manifest, findings } = await runCheck(baseFiles());
  assert.ok(manifest !== null);
  assert.deepEqual(findings, []);
});

test("missing daedalus.manifest.json fails with manifest-exists", async () => {
  const files = baseFiles();
  delete files[`/r/${MANIFEST_PATH}`];
  const { findings } = await runCheck(files);
  assert.equal(findings.length, 1);
  assert.equal(findings[0]!.rule, "manifest-exists");
});

test("unexpected top-level folder outside allowedTopLevelFolders fails", async () => {
  const files = baseFiles();
  files["/r/stray-folder/file.txt"] = "oops";
  const { findings } = await runCheck(files);
  assert.ok(findings.some((f) => f.rule === "top-level-folder-unexpected" && f.claim === "stray-folder/"));
});

test("package.json name mismatch, bad repository URL, missing bin and missing files entry all fail", async () => {
  const files = baseFiles();
  files["/r/package.json"] = JSON.stringify({
    name: "wrong-name",
    version: "1.0.0",
    repository: { type: "git", url: "https://github.com/Other/Wrong.git" },
    bin: { demo: "packages/core/missing-cli.ts" },
    files: ["does-not-exist.md"],
  });
  const { findings } = await runCheck(files);
  const rules = new Set(findings.map((f) => f.rule));
  assert.ok(rules.has("package-name-mismatch"));
  assert.ok(rules.has("package-repository-url"));
  assert.ok(rules.has("package-bin-target"));
  assert.ok(rules.has("package-files-entry"));
});

test("plugin.json version drift, broken skill path, and broken mcpServers arg target all fail", async () => {
  const files = baseFiles();
  files["/r/.claude-plugin/plugin.json"] = JSON.stringify({
    name: "demo",
    version: "0.9.0",
    repository: "https://github.com/MGNMTY/Demo",
    skills: ["./packages/core/skills/missing"],
    mcpServers: "./packages/core/plugin-mcp.json",
  });
  files["/r/packages/core/plugin-mcp.json"] = JSON.stringify({
    mcpServers: {
      demo: { command: "node", args: ["${CLAUDE_PLUGIN_ROOT}/packages/core/gone.ts"] },
    },
  });
  const { findings } = await runCheck(files);
  const rules = new Set(findings.map((f) => f.rule));
  assert.ok(rules.has("plugin-version-alignment"));
  assert.ok(rules.has("plugin-skill-path"));
  assert.ok(rules.has("plugin-mcp-arg-target"));
});
