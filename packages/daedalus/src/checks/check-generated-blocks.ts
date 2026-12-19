// Generates and drift-checks marker-delimited inventory blocks in tracked Markdown files (EE-472).
//
// Delimiters (EE-472):
//   <!-- generated:<block-id> start -->
//   ...
//   <!-- generated:<block-id> end -->
//
//   node packages/daedalus/src/checks/check-generated-blocks.ts [--root <dir>] [--json]   read-only drift check, exit 1 on any finding
//   node packages/daedalus/scripts/generate-blocks.ts [--root <dir>]                     rewrite only marker-bounded spans
//
// The check never writes: --fix regeneration is the generator script, outside src/checks, so the direct-writes list
// (packages/naive/src/platform/direct-writes.json, which may only shrink) gains no entry.

import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Effect, Schema } from "effect";
import { CannotRun } from "../../../naive/src/core/effect/errors.ts";
import { readJson, VentureFs } from "../../../naive/src/core/effect/fs.ts";
import { describe, runMain } from "../../../naive/src/core/effect/run.ts";
import { DaedalusManifest, MANIFEST_PATH } from "./check-config-manifest.ts";

const START_RE = /^\s*<!--\s*generated:([a-z0-9-]+)\s+start\s*-->\s*$/;
const END_RE = /^\s*<!--\s*generated:([a-z0-9-]+)\s+end\s*-->\s*$/;
const FENCE_RE = /^\s*(?:```|~~~)/;

const SKIP_DIRS = new Set(["node_modules", "dist", ".git"]);

const decodeManifest = Schema.decodeUnknownSync(DaedalusManifest);

export interface BlockFinding {
  readonly file: string;
  readonly line: number;
  readonly rule: string;
  readonly blockId: string;
  readonly message: string;
  readonly diff?: string;
}

export interface GeneratedBlocksResult {
  readonly filesScanned: number;
  readonly blocksChecked: number;
  readonly filesUpdated: readonly string[];
  /** In fix mode, the files whose marker spans changed, with their regenerated text; the caller writes them. */
  readonly rewrites: readonly { readonly file: string; readonly content: string }[];
  readonly findings: readonly BlockFinding[];
}

/** Deterministic Markdown renderers keyed by block id. Pure. */
export function renderBlock(
  blockId: string,
  manifest: DaedalusManifest,
  pluginSkills: readonly string[],
): string | null {
  if (blockId === "repo-packages") {
    const rows = [...manifest.packages]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((p) => {
        const pathCell = p.sourcePath ? `\`${p.path}\` (\`${p.sourcePath}\`)` : `\`${p.path}\``;
        return `| \`${p.name}\` | ${pathCell} | ${p.description ?? ""} |`;
      });
    return ["| Package | Path | Description |", "|---|---|---|", ...rows].join("\n");
  }
  if (blockId === "repo-top-level-folders") {
    const rows = [...manifest.allowedTopLevelFolders]
      .sort((a, b) => a.localeCompare(b))
      .map((f) => `| \`${f}/\` |`);
    return ["| Top-level folder |", "|---|", ...rows].join("\n");
  }
  if (blockId === "plugin-skills") {
    const sorted = [...pluginSkills].sort((a, b) => a.localeCompare(b));
    return sorted.length ? sorted.map((s) => `- \`${s}\``).join("\n") : "_None declared._";
  }
  return null;
}

/** Compact line diff for a drifted generated block. Pure. */
export function blockDiff(actual: string, expected: string): string {
  const aLines = actual ? actual.split("\n") : [];
  const eLines = expected ? expected.split("\n") : [];
  const out: string[] = [];
  const max = Math.max(aLines.length, eLines.length);
  for (let i = 0; i < max; i++) {
    const a = aLines[i];
    const e = eLines[i];
    if (a === e) continue;
    if (a !== undefined) out.push(`- ${a}`);
    if (e !== undefined) out.push(`+ ${e}`);
  }
  return out.join("\n");
}

/** Checks or fixes generated blocks in a single Markdown document. Pure. */
export function processMarkdown(
  relPath: string,
  content: string,
  manifest: DaedalusManifest,
  pluginSkills: readonly string[],
): { readonly nextContent: string; readonly blocksChecked: number; readonly findings: readonly BlockFinding[] } {
  const lines = content.split("\n");
  const findings: BlockFinding[] = [];
  const outLines: string[] = [];
  let blocksChecked = 0;
  let inFence = false;
  let active: { readonly id: string; readonly startLine: number; readonly body: string[] } | null = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const lineNo = i + 1;

    if (FENCE_RE.test(line)) {
      inFence = !inFence;
      if (active) active.body.push(line);
      else outLines.push(line);
      continue;
    }

    if (!inFence) {
      const startMatch = line.match(START_RE);
      if (startMatch) {
        const id = startMatch[1]!;
        if (active) {
          findings.push({
            file: relPath,
            line: lineNo,
            rule: "nested-marker",
            blockId: id,
            message: `nested start marker for "${id}" while "${active.id}" (line ${active.startLine}) is still open`,
          });
          active.body.push(line);
        } else {
          active = { id, startLine: lineNo, body: [] };
          outLines.push(line);
        }
        continue;
      }

      const endMatch = line.match(END_RE);
      if (endMatch) {
        const id = endMatch[1]!;
        if (!active) {
          findings.push({
            file: relPath,
            line: lineNo,
            rule: "stray-end-marker",
            blockId: id,
            message: `end marker for "${id}" has no matching start marker`,
          });
          outLines.push(line);
          continue;
        }
        if (active.id !== id) {
          findings.push({
            file: relPath,
            line: lineNo,
            rule: "mismatched-marker",
            blockId: id,
            message: `end marker for "${id}" does not match open start marker "${active.id}" (line ${active.startLine})`,
          });
          outLines.push(...active.body, line);
          active = null;
          continue;
        }

        blocksChecked++;
        const expected = renderBlock(active.id, manifest, pluginSkills);
        const actual = active.body.join("\n");
        if (expected === null) {
          findings.push({
            file: relPath,
            line: active.startLine,
            rule: "unknown-block-id",
            blockId: active.id,
            message: `unknown generated block id "${active.id}"`,
          });
          outLines.push(...active.body, line);
        } else if (actual !== expected) {
          findings.push({
            file: relPath,
            line: active.startLine,
            rule: "generated-block-drift",
            blockId: active.id,
            message: `generated block "${active.id}" is out of date; run node packages/daedalus/scripts/generate-blocks.ts to regenerate`,
            diff: blockDiff(actual, expected),
          });
          outLines.push(...expected.split("\n"), line);
        } else {
          outLines.push(...active.body, line);
        }
        active = null;
        continue;
      }
    }

    if (active) active.body.push(line);
    else outLines.push(line);
  }

  if (active) {
    findings.push({
      file: relPath,
      line: active.startLine,
      rule: "unclosed-marker",
      blockId: active.id,
      message: `start marker for "${active.id}" has no matching end marker`,
    });
    outLines.push(...active.body);
  }

  return { nextContent: outLines.join("\n"), blocksChecked, findings };
}

const walkMarkdown = Effect.fnUntraced(function* (
  root: string,
  relDir = "",
): Effect.fn.Return<string[], CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const absDir = relDir ? join(root, relDir) : root;
  const entries = yield* fs.listEntries(absDir).pipe(
    Effect.mapError((e) => new CannotRun({ message: `list ${absDir}: ${describe(e)}`, cause: e })),
  );
  const out: string[] = [];
  for (const e of entries) {
    if (SKIP_DIRS.has(e.name) || e.name.startsWith(".")) continue;
    const rel = relDir ? `${relDir}/${e.name}` : e.name;
    if (rel === "tools/repos" || rel.startsWith("tools/repos/")) continue;
    if (e.isDirectory) {
      const nested = yield* walkMarkdown(root, rel);
      out.push(...nested);
    } else if (e.name.endsWith(".md")) {
      out.push(rel);
    }
  }
  return out;
});

/** Runs the generated-block drift check across all tracked Markdown files. In fix mode it returns the regenerated
 *  text of each changed file in `rewrites` and writes nothing; scripts/generate-blocks.ts writes them. */
export const checkGeneratedBlocks = Effect.fnUntraced(function* (
  root: string,
  options: { readonly fix?: boolean } = {},
): Effect.fn.Return<GeneratedBlocksResult, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const manifestAbs = join(root, MANIFEST_PATH);
  const rawManifest = yield* readJson(manifestAbs).pipe(
    Effect.mapError((e) => new CannotRun({ message: `${MANIFEST_PATH}: ${describe(e)}`, cause: e })),
  );
  let manifest: DaedalusManifest;
  try {
    manifest = decodeManifest(rawManifest);
  } catch (e) {
    return yield* new CannotRun({ message: `${MANIFEST_PATH}: ${e instanceof Error ? e.message : String(e)}`, cause: e });
  }

  let pluginSkills: string[] = [];
  if (manifest.plugin) {
    const pluginAbs = join(root, manifest.plugin.manifestPath);
    if (yield* fs.exists(pluginAbs)) {
      const pluginRaw = yield* readJson(pluginAbs).pipe(
        Effect.mapError((e) => new CannotRun({ message: `${manifest.plugin!.manifestPath}: ${describe(e)}`, cause: e })),
      );
      if (pluginRaw !== null && typeof pluginRaw === "object" && Array.isArray((pluginRaw as Record<string, unknown>).skills)) {
        pluginSkills = ((pluginRaw as Record<string, unknown>).skills as unknown[])
          .filter((s): s is string => typeof s === "string")
          .map((s) => s.replace(/^\.\//, ""));
      }
    }
  }

  const mdFiles = yield* walkMarkdown(root);
  const findings: BlockFinding[] = [];
  const filesUpdated: string[] = [];
  const rewrites: { file: string; content: string }[] = [];
  let blocksChecked = 0;

  for (const rel of mdFiles) {
    const abs = join(root, rel);
    const content = yield* fs.readText(abs).pipe(
      Effect.mapError((e) => new CannotRun({ message: `${rel}: ${describe(e)}`, cause: e })),
    );
    if (!content.includes("<!-- generated:")) continue;

    const result = processMarkdown(rel, content, manifest, pluginSkills);
    blocksChecked += result.blocksChecked;

    if (options.fix) {
      const structuralErrors = result.findings.filter((f) => f.rule !== "generated-block-drift");
      findings.push(...structuralErrors);
      if (result.nextContent !== content && structuralErrors.length === 0) {
        rewrites.push({ file: rel, content: result.nextContent });
        filesUpdated.push(rel);
      }
    } else {
      findings.push(...result.findings);
    }
  }

  return { filesScanned: mdFiles.length, blocksChecked, rewrites, filesUpdated, findings };
});

export function formatBlockFindings(findings: readonly BlockFinding[]): string {
  return findings
    .map((f) => `${f.file}:${f.line}: ${f.rule} [${f.blockId}]: ${f.message}${f.diff ? `\n${f.diff}` : ""}`)
    .join("\n");
}

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const argv = process.argv.slice(2);
  const rootIdx = argv.indexOf("--root");
  const root = rootIdx >= 0 && argv[rootIdx + 1] ? argv[rootIdx + 1]! : new URL("../../../..", import.meta.url).pathname;
  const asJson = argv.includes("--json");

  void runMain(
    Effect.gen(function* () {
      if (argv.includes("--fix")) {
        process.stdout.write("check-generated-blocks.ts is read-only; regenerate with node packages/daedalus/scripts/generate-blocks.ts\n");
        process.exitCode = 2;
        return;
      }
      const result = yield* checkGeneratedBlocks(root);
      if (asJson) {
        process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
      } else if (result.findings.length > 0) {
        process.stdout.write(`${formatBlockFindings(result.findings)}\nFAIL  ${result.findings.length} generated-block finding(s)\n`);
      } else {
        process.stdout.write(`pass  ${result.blocksChecked} generated block(s) across ${result.filesScanned} Markdown files fresh\n`);
      }
      if (result.findings.length > 0) process.exitCode = 1;
    }),
  );
}
