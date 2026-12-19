// Validates the canonical repository manifest (daedalus.manifest.json, EE-471), allowed top-level folders,
// and package.json / plugin.json / plugin-mcp.json metadata against the manifest and the live filesystem.
//
//   node packages/daedalus/src/checks/check-config-manifest.ts [--root <dir>] [--json]
//
// Read-only. Exits 0 when every check passes, 1 on any finding. Zero waiver lists (EE-473).

import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Effect, Schema } from "effect";
import { CannotRun } from "../../../naive/src/core/effect/errors.ts";
import { readJson, VentureFs } from "../../../naive/src/core/effect/fs.ts";
import { describe, runMain } from "../../../naive/src/core/effect/run.ts";

/** Canonical manifest file at the repository root (EE-471). */
export const MANIFEST_PATH = "daedalus.manifest.json";

/** Non-tracked or build output top-level directories ignored by allowedTopLevelFolders. */
const IGNORED_TOP_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  "out",
  "coverage",
  "target",
  ".next",
  ".cache",
  ".turbo",
]);

export const PackageEntry = Schema.Struct({
  name: Schema.String,
  path: Schema.String,
  sourcePath: Schema.optional(Schema.String),
  description: Schema.optional(Schema.String),
});
export type PackageEntry = typeof PackageEntry.Type;

export const PluginConfig = Schema.Struct({
  manifestPath: Schema.String,
  mcpConfigPath: Schema.optional(Schema.String),
  marketplaceUrl: Schema.optional(Schema.String),
});
export type PluginConfig = typeof PluginConfig.Type;

export const DaedalusManifest = Schema.Struct({
  owner: Schema.String,
  repo: Schema.String,
  canonicalUrl: Schema.String,
  visibility: Schema.Literals(["public", "private"]),
  packages: Schema.Array(PackageEntry),
  plugin: Schema.optional(PluginConfig),
  allowedTopLevelFolders: Schema.Array(Schema.String),
});
export type DaedalusManifest = typeof DaedalusManifest.Type;

export interface ManifestFinding {
  readonly file: string;
  readonly rule: string;
  readonly claim: string;
  readonly expected: string;
}

const decodeManifest = Schema.decodeUnknownSync(DaedalusManifest);

const normalizeRepoUrl = (raw: string): string =>
  raw.trim().replace(/^git\+/, "").replace(/\.git$/, "").replace(/\/+$/, "");

const isRecord = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

const parseGitignoreDirs = (text: string): Set<string> => {
  const dirs = new Set<string>();
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#") || line.startsWith("!")) continue;
    const stripped = line.replace(/^\//, "").replace(/\/$/, "");
    if (!stripped.includes("/") && !/[*?[\]]/.test(stripped)) dirs.add(stripped);
  }
  return dirs;
};

/** Checks whether a target path exists on disk, allowing a dist/ .mjs target to resolve to its .ts source before build. */
const targetExists = Effect.fnUntraced(function* (baseDir: string, relTarget: string) {
  const fs = yield* VentureFs;
  const clean = relTarget.replace(/^\.\//, "");
  if (yield* fs.exists(join(baseDir, clean))) return true;
  if (clean.startsWith("dist/") && clean.endsWith(".mjs")) {
    const src = clean.slice("dist/".length).replace(/\.mjs$/, ".ts");
    if (yield* fs.exists(join(baseDir, src))) return true;
  }
  if (clean.startsWith("dist/") && clean.endsWith(".d.ts")) {
    const src = clean.slice("dist/".length).replace(/\.d\.ts$/, ".ts");
    if (yield* fs.exists(join(baseDir, src))) return true;
  }
  return false;
});

/** Collects string target paths from a package.json exports field. */
function collectExportTargets(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectExportTargets(item, out);
  } else if (isRecord(value)) {
    for (const v of Object.values(value)) collectExportTargets(v, out);
  }
  return out;
}

/** Reads and validates daedalus.manifest.json, top-level folders, package.json files, and plugin.json metadata. */
export const checkConfigManifest = Effect.fnUntraced(function* (
  root: string,
): Effect.fn.Return<{ readonly manifest: DaedalusManifest | null; readonly findings: readonly ManifestFinding[] }, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const findings: ManifestFinding[] = [];
  const manifestFile = join(root, MANIFEST_PATH);

  if (!(yield* fs.exists(manifestFile))) {
    findings.push({
      file: MANIFEST_PATH,
      rule: "manifest-exists",
      claim: MANIFEST_PATH,
      expected: "canonical repository manifest must exist at repo root (EE-471)",
    });
    return { manifest: null, findings };
  }

  const rawManifest = yield* readJson(manifestFile).pipe(
    Effect.mapError((e) => new CannotRun({ message: `${MANIFEST_PATH}: ${describe(e)}`, cause: e })),
  );

  let manifest: DaedalusManifest;
  try {
    manifest = decodeManifest(rawManifest);
  } catch (e) {
    findings.push({
      file: MANIFEST_PATH,
      rule: "manifest-schema",
      claim: MANIFEST_PATH,
      expected: `valid DaedalusManifest schema: ${e instanceof Error ? e.message : String(e)}`,
    });
    return { manifest: null, findings };
  }

  // 1. Canonical identity checks
  if (!manifest.owner.trim()) {
    findings.push({ file: MANIFEST_PATH, rule: "manifest-identity", claim: "owner", expected: "non-empty owner" });
  }
  if (!manifest.repo.trim()) {
    findings.push({ file: MANIFEST_PATH, rule: "manifest-identity", claim: "repo", expected: "non-empty repo" });
  }
  const normCanonical = normalizeRepoUrl(manifest.canonicalUrl);
  if (!normCanonical.startsWith("https://") || !normCanonical.endsWith(`/${manifest.owner}/${manifest.repo}`)) {
    findings.push({
      file: MANIFEST_PATH,
      rule: "manifest-identity",
      claim: manifest.canonicalUrl,
      expected: `https://.../${manifest.owner}/${manifest.repo}`,
    });
  }

  // 2. Allowed top-level folders check
  const gitignorePath = join(root, ".gitignore");
  const ignoredFromGit = (yield* fs.exists(gitignorePath))
    ? parseGitignoreDirs(yield* fs.readText(gitignorePath).pipe(Effect.catch(() => Effect.succeed(""))))
    : new Set<string>();
  const allowedSet = new Set(manifest.allowedTopLevelFolders);
  const topEntries = yield* fs.listEntries(root).pipe(
    Effect.mapError((e) => new CannotRun({ message: `list ${root}: ${describe(e)}`, cause: e })),
  );
  const actualDirs = new Set(
    topEntries
      .filter((e) => e.isDirectory && !IGNORED_TOP_DIRS.has(e.name) && !ignoredFromGit.has(e.name))
      .map((e) => e.name),
  );
  for (const dir of [...actualDirs].sort()) {
    if (!allowedSet.has(dir)) {
      findings.push({
        file: MANIFEST_PATH,
        rule: "top-level-folder-unexpected",
        claim: `${dir}/`,
        expected: `listed in allowedTopLevelFolders or removed`,
      });
    }
  }
  for (const allowed of manifest.allowedTopLevelFolders) {
    if (!actualDirs.has(allowed) && !(yield* fs.isDirectory(join(root, allowed)))) {
      findings.push({
        file: MANIFEST_PATH,
        rule: "top-level-folder-missing",
        claim: `${allowed}/`,
        expected: "declared allowedTopLevelFolders entry must exist on disk",
      });
    }
  }

  // 3. Package metadata validation
  let rootVersion: string | null = null;
  const seenPkgNames = new Set<string>();
  for (const pkgEntry of manifest.packages) {
    if (seenPkgNames.has(pkgEntry.name)) {
      findings.push({
        file: MANIFEST_PATH,
        rule: "manifest-duplicate-package",
        claim: pkgEntry.name,
        expected: "each package name in manifest.packages must be unique",
      });
    }
    seenPkgNames.add(pkgEntry.name);

    const pkgDir = pkgEntry.path === "." ? root : join(root, pkgEntry.path);
    const pkgJsonRel = pkgEntry.path === "." ? "package.json" : `${pkgEntry.path}/package.json`;
    const pkgJsonAbs = join(pkgDir, "package.json");

    if (pkgEntry.sourcePath && !(yield* fs.isDirectory(join(root, pkgEntry.sourcePath)))) {
      findings.push({
        file: MANIFEST_PATH,
        rule: "package-source-path",
        claim: pkgEntry.sourcePath,
        expected: "declared sourcePath directory must exist on disk",
      });
    }

    if (!(yield* fs.exists(pkgJsonAbs))) {
      findings.push({
        file: pkgJsonRel,
        rule: "package-json-missing",
        claim: pkgJsonRel,
        expected: `package.json must exist for declared package ${pkgEntry.name}`,
      });
      continue;
    }

    const pkgRaw = yield* readJson(pkgJsonAbs).pipe(
      Effect.mapError((e) => new CannotRun({ message: `${pkgJsonRel}: ${describe(e)}`, cause: e })),
    );
    if (!isRecord(pkgRaw)) {
      findings.push({ file: pkgJsonRel, rule: "package-json-object", claim: pkgJsonRel, expected: "JSON object" });
      continue;
    }

    if (pkgRaw.name !== pkgEntry.name) {
      findings.push({
        file: pkgJsonRel,
        rule: "package-name-mismatch",
        claim: String(pkgRaw.name ?? ""),
        expected: pkgEntry.name,
      });
    }

    if (pkgEntry.path === "." && typeof pkgRaw.version === "string") {
      rootVersion = pkgRaw.version;
    }

    // repository URL and directory check
    if (pkgRaw.repository !== undefined) {
      const repoUrl = typeof pkgRaw.repository === "string"
        ? pkgRaw.repository
        : isRecord(pkgRaw.repository) && typeof pkgRaw.repository.url === "string"
          ? pkgRaw.repository.url
          : "";
      if (normalizeRepoUrl(repoUrl) !== normCanonical) {
        findings.push({
          file: pkgJsonRel,
          rule: "package-repository-url",
          claim: repoUrl,
          expected: normCanonical,
        });
      }
      if (isRecord(pkgRaw.repository) && pkgEntry.path !== ".") {
        if (pkgRaw.repository.directory !== pkgEntry.path) {
          findings.push({
            file: pkgJsonRel,
            rule: "package-repository-directory",
            claim: String(pkgRaw.repository.directory ?? ""),
            expected: pkgEntry.path,
          });
        }
      }
    }

    // bin targets
    if (typeof pkgRaw.bin === "string") {
      if (!(yield* targetExists(pkgDir, pkgRaw.bin))) {
        findings.push({ file: pkgJsonRel, rule: "package-bin-target", claim: pkgRaw.bin, expected: "existing file or built source" });
      }
    } else if (isRecord(pkgRaw.bin)) {
      for (const [binName, target] of Object.entries(pkgRaw.bin)) {
        if (typeof target !== "string" || !(yield* targetExists(pkgDir, target))) {
          findings.push({
            file: pkgJsonRel,
            rule: "package-bin-target",
            claim: `bin.${binName} -> ${String(target)}`,
            expected: "existing file or built source",
          });
        }
      }
    }

    // exports targets
    if (pkgRaw.exports !== undefined) {
      for (const target of collectExportTargets(pkgRaw.exports)) {
        const clean = target.replace(/^\.\//, "");
        if (clean.includes("*")) {
          const prefix = clean.split("*")[0]!.replace(/\/$/, "");
          if (prefix && !prefix.startsWith("dist/") && !(yield* fs.exists(join(pkgDir, prefix)))) {
            findings.push({
              file: pkgJsonRel,
              rule: "package-exports-target",
              claim: target,
              expected: `export prefix ${prefix} must exist on disk`,
            });
          }
          if (prefix && prefix.startsWith("dist/")) {
            const srcPrefix = prefix.slice("dist/".length);
            if (srcPrefix && !(yield* fs.exists(join(pkgDir, srcPrefix))) && !(yield* fs.exists(join(pkgDir, prefix)))) {
              findings.push({
                file: pkgJsonRel,
                rule: "package-exports-target",
                claim: target,
                expected: `export prefix ${prefix} (or source ${srcPrefix}) must exist on disk`,
              });
            }
          }
        } else if (!(yield* targetExists(pkgDir, target))) {
          findings.push({
            file: pkgJsonRel,
            rule: "package-exports-target",
            claim: target,
            expected: "existing export target file",
          });
        }
      }
    }

    // files list (non-negated, non-wildcard, non-dist entries)
    if (Array.isArray(pkgRaw.files)) {
      for (const entry of pkgRaw.files) {
        if (typeof entry !== "string") continue;
        if (entry.startsWith("!") || entry.includes("*")) continue;
        const clean = entry.replace(/\/$/, "");
        if (clean === "dist") continue;
        if (!(yield* fs.exists(join(pkgDir, clean)))) {
          findings.push({
            file: pkgJsonRel,
            rule: "package-files-entry",
            claim: entry,
            expected: "declared package files entry must exist on disk",
          });
        }
      }
    }
  }

  // 4. Plugin metadata validation (.claude-plugin/plugin.json + plugin-mcp.json)
  if (manifest.plugin) {
    const pluginRel = manifest.plugin.manifestPath;
    const pluginAbs = join(root, pluginRel);
    if (!(yield* fs.exists(pluginAbs))) {
      findings.push({
        file: pluginRel,
        rule: "plugin-manifest-missing",
        claim: pluginRel,
        expected: "declared plugin manifest must exist on disk",
      });
    } else {
      const pluginRaw = yield* readJson(pluginAbs).pipe(
        Effect.mapError((e) => new CannotRun({ message: `${pluginRel}: ${describe(e)}`, cause: e })),
      );
      if (!isRecord(pluginRaw)) {
        findings.push({ file: pluginRel, rule: "plugin-manifest-object", claim: pluginRel, expected: "JSON object" });
      } else {
        if (typeof pluginRaw.repository !== "string" || normalizeRepoUrl(pluginRaw.repository) !== normCanonical) {
          findings.push({
            file: pluginRel,
            rule: "plugin-repository-url",
            claim: String(pluginRaw.repository ?? ""),
            expected: normCanonical,
          });
        }
        if (rootVersion !== null && pluginRaw.version !== rootVersion) {
          findings.push({
            file: pluginRel,
            rule: "plugin-version-alignment",
            claim: String(pluginRaw.version ?? ""),
            expected: rootVersion,
          });
        }
        if (Array.isArray(pluginRaw.skills)) {
          for (const s of pluginRaw.skills) {
            if (typeof s !== "string") continue;
            const clean = s.replace(/^\.\//, "");
            if (!(yield* fs.exists(join(root, clean)))) {
              findings.push({
                file: pluginRel,
                rule: "plugin-skill-path",
                claim: s,
                expected: "declared plugin skill directory must exist on disk",
              });
            }
          }
        }
        if (typeof pluginRaw.mcpServers === "string") {
          const mcpRel = pluginRaw.mcpServers.replace(/^\.\//, "");
          if (manifest.plugin.mcpConfigPath && mcpRel !== manifest.plugin.mcpConfigPath) {
            findings.push({
              file: pluginRel,
              rule: "plugin-mcp-path-mismatch",
              claim: mcpRel,
              expected: manifest.plugin.mcpConfigPath,
            });
          }
          const mcpAbs = join(root, mcpRel);
          if (!(yield* fs.exists(mcpAbs))) {
            findings.push({
              file: pluginRel,
              rule: "plugin-mcp-missing",
              claim: mcpRel,
              expected: "declared plugin mcpServers config must exist on disk",
            });
          } else {
            const mcpRaw = yield* readJson(mcpAbs).pipe(
              Effect.mapError((e) => new CannotRun({ message: `${mcpRel}: ${describe(e)}`, cause: e })),
            );
            if (isRecord(mcpRaw) && isRecord(mcpRaw.mcpServers)) {
              for (const [serverName, cfg] of Object.entries(mcpRaw.mcpServers)) {
                if (!isRecord(cfg) || !Array.isArray(cfg.args)) continue;
                for (const arg of cfg.args) {
                  if (typeof arg !== "string") continue;
                  const prefix = "${CLAUDE_PLUGIN_ROOT}/";
                  if (arg.startsWith(prefix)) {
                    const target = arg.slice(prefix.length);
                    if (!(yield* fs.exists(join(root, target)))) {
                      findings.push({
                        file: mcpRel,
                        rule: "plugin-mcp-arg-target",
                        claim: `${serverName}: ${arg}`,
                        expected: `${target} must exist on disk`,
                      });
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  return { manifest, findings };
});

export function formatFindings(findings: readonly ManifestFinding[]): string {
  return findings.map((f) => `${f.file}: ${f.rule}: ${f.claim} (expected ${f.expected})`).join("\n");
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const argv = process.argv.slice(2);
  const rootIdx = argv.indexOf("--root");
  const root = rootIdx >= 0 && argv[rootIdx + 1] ? argv[rootIdx + 1]! : new URL("../../../..", import.meta.url).pathname;
  const asJson = argv.includes("--json");

  void runMain(
    Effect.gen(function* () {
      const { findings } = yield* checkConfigManifest(root);
      if (asJson) {
        process.stdout.write(`${JSON.stringify({ findings }, null, 2)}\n`);
      } else if (findings.length > 0) {
        process.stdout.write(`${formatFindings(findings)}\nFAIL  ${findings.length} configuration manifest finding(s)\n`);
      } else {
        process.stdout.write(`pass  ${MANIFEST_PATH}, top-level folders, package.json and plugin.json metadata valid\n`);
      }
      if (findings.length > 0) process.exitCode = 1;
    }),
  );
}
