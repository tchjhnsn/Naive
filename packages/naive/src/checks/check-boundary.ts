// The boundary between Naive and the apps that use it (EE-041, EE-118). Naive is the framework: it
// works offline, with no account and no named vendor, like Next.js. Mentura's console and platform
// (hosting, vendor connectors, integrations) live in another repository and depend on Naive by version,
// never the other way round.
//
//   1. No code names an app's module. An import (static, dynamic or require) or a string literal in
//      code that names a path under one of APP_FOLDERS fails, and so does a relative import that leaves
//      the repository. A relative path that names a file in this repository is Naive's own, such as
//      packages/naive/src/platform, the record store unit (docs/design/TOP_DOWN_REORGANIZATION_2026-11-30.md,
//      R4), so it passes. Comments are not code. An app hands Naive its modules by configuration instead:
//      an environment variable such as NAIVE_JUDGE_CMD, or a hook it calls such as registerConnector
//      (packages/naive/src/store/connectors/index.ts).
//   2. Every connector the registry names (packages/naive/src/records/layers/knowledge/tooling/integrations.json) is a module in this
//      repository that works offline and names no vendor: no fetch, no node:http, node:https or
//      node:net, and no credentials. A vendor connector is the app's, registered at run time.
//
//   node packages/naive/src/checks/check-boundary.ts        (EE_ROOT=<dir> checks another copy)
//
// It reads the tree through VentureFs (EE-125), which lists a folder in name order, and the CLI runs that one
// Effect at the edge.

import { Effect } from "effect";
import { dirname, join, relative, resolve } from "node:path";
import type { IoError, NotFound, ParseError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import type { Integration } from "../records/types/records.d.ts";

type Read = IoError | NotFound | ParseError;

/** Folders of the apps that depend on Naive; none of them is in this repository. */
export const APP_FOLDERS = ["platform", "console"];
// repos/ is vendored reference source (AGENTS.md, Vendored repositories), never imported by Naive; dist/ is the compiled copy (EE-159).
const SKIP = /^(\.git|node_modules|\.next|_pagefind|out|generated|preserved|repos|dist)$/;
const CODE = /\.(mjs|cjs|js|jsx|ts|tsx|mts|cts)$/;

// Comments dropped, line by line: a line that starts a comment (//, /* or a block comment's *), and a
// trailing comment after whitespace. A URL in a string keeps its // because a colon comes before it.
const code = (src: string) => src.split("\n").map((l) => /^\s*(\/\/|\/\*|\*)/.test(l) ? "" : l.replace(/\s\/\/\s.*$/, "")).join("\n");

const app = APP_FOLDERS.join("|");
// A literal that is an app path: optional ./ or ../ segments, then the app folder and a slash.
const LITERAL = new RegExp(`(["'\`])((?:\\.{1,2}/)*(?:${app})/[^"'\`\\s]*)\\1`, "g");
const SPEC = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)(["'`])([^"'`]+)\1/gm;
const NET = /\bfetch\s*\(|["']node:(https?|net|tls|dgram)["']/;

/** Every code file under d, skipping the folders SKIP names. */
const codeUnder = Effect.fnUntraced(function* (d: string): Effect.fn.Return<string[], never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: string[] = [];
  for (const name of yield* fs.list(d).pipe(Effect.orElseSucceed((): string[] => []))) {
    if (SKIP.test(name)) continue;
    if (yield* fs.isDirectory(join(d, name))) out.push(...(yield* codeUnder(join(d, name))));
    else if (CODE.test(name)) out.push(join(d, name));
  }
  return out;
});

/** What crosses the boundary, with how many code files and registry connectors were read. */
export const checkBoundary = Effect.fn("checkBoundary")(function* (root: string): Effect.fn.Return<{ errors: string[], files: number, connectors: number }, Read, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const errors: string[] = [];
  let files = 0;
  for (const f of yield* codeUnder(root)) {
    files++;
    const rel = relative(root, f);
    const src = code(yield* fs.readText(f));
    for (const m of src.matchAll(LITERAL)) {
      const at = resolve(dirname(f), m[2]);
      const own = m[2].startsWith(".") && !relative(root, at).startsWith("..") && (yield* fs.exists(at));
      if (!own) errors.push(`${rel} names ${m[2]}: Naive never names an app's module; take it by configuration`);
    }
    for (const m of src.matchAll(SPEC)) {
      const spec = m[2];
      if (!spec.startsWith(".")) continue;
      const out = relative(root, resolve(dirname(f), spec));
      if (out.startsWith("..")) errors.push(`${rel} imports ${spec}, outside the repository: Naive never imports an app's code`);
    }
  }

  // 2. Connectors in the registry.
  const regFile = join(root, "packages/naive/src/records/layers/knowledge/tooling/integrations.json");
  const reg = (yield* fs.exists(regFile))
    ? ((yield* readJson(regFile)) as Integration[]).filter((t): t is Integration & { connector: NonNullable<Integration["connector"]> } => Boolean(t.connector))
    : [];
  for (const t of reg) {
    const abs = resolve(root, t.connector.module);
    if (relative(root, abs).startsWith("..") || !(yield* fs.exists(abs))) { errors.push(`integration ${t.id}: connector module ${t.connector.module} is not in this repository`); continue; }
    if (NET.test(yield* fs.readText(abs))) errors.push(`integration ${t.id}: ${t.connector.module} reaches the network, so it belongs to the app, which registers it`);
    if (t.credentials?.length) errors.push(`integration ${t.id}: a Naive connector needs no credentials (it names ${t.credentials.join(", ")}), so it belongs to the app, which registers it`);
  }
  return { errors, files, connectors: reg.length };
});

const root = resolve(process.env.EE_ROOT ?? new URL("../../../..", import.meta.url).pathname);
await runMain(Effect.map(checkBoundary(root), ({ errors, files, connectors }) => {
  if (errors.length) { for (const e of errors) console.error(e); process.exitCode = 1; return; }
  console.log(`${files} code files name no app module (${APP_FOLDERS.join(", ")}); ${connectors} connector(s) in the registry work offline.`);
}));
