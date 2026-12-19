// Bundles the spike Worker: the door (router) plus Strategy 1.1.1's program, for workerd.
//
// Three shims stand in for ports Naive has not made yet, so the spike can show what else breaks:
// 1. import.meta.url in every Naive source file becomes file:///tmp/repo/<its path>, because a bundle has one URL.
// 2. The repo data files a Node run of 1.1.1 reads (traced in fs-trace-node.txt) ship as Text modules under
//    /bundle/repo, because the bundle has no repo tree and some modules read them at import.
// 4. The filesystem connector is imported statically (see the plugin).
// 3. Every CLI block (`if (import.meta.url === file://argv[1])`) is turned off, see the plugin.
import { build, transform } from "esbuild";
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = new URL("../..", import.meta.url).pathname;
const trace = readFileSync(new URL("fs-trace-node.txt", import.meta.url), "utf8").split("\n");
const files: Record<string, string> = {};
const dirs = new Set<string>();
for (const line of trace) {
  const [op, raw] = line.split(" ");
  const p = raw?.startsWith("file://") ? decodeURIComponent(raw.slice(7)) : raw;
  if (!p || p.startsWith("/tmp/biz") || !p.startsWith(ROOT)) continue;
  const rel = relative(ROOT, p);
  if (rel.startsWith("node_modules") || rel.startsWith("dist/") || /\.(ts|mjs|js)$/.test(rel)) continue;
  if (!existsSync(p)) continue;
  if (statSync(p).isDirectory()) {
    dirs.add(rel);
    if (op === "readdirSync") for (const e of readdirSync(p)) {
      const q = join(p, e);
      if (statSync(q).isDirectory()) dirs.add(join(rel, e)); else if (!e.endsWith(".ts")) files[join(rel, e)] = readFileSync(q, "utf8");
    }
  } else files[rel] = readFileSync(p, "utf8");
}
mkdirSync(new URL("dist", import.meta.url), { recursive: true });
// Each repo data file ships as a Text module, so workerd serves it read-only at /bundle/repo/<path>, readable at
// module scope (several Naive modules read JSON when imported, before any request has a /tmp).
for (const [rel, body] of Object.entries(files)) {
  const out = new URL(`dist/repo/${rel}`, import.meta.url);
  mkdirSync(new URL(".", out), { recursive: true });
  writeFileSync(out, body);
}
console.log(`repo files embedded: ${Object.keys(files).length} files, ${dirs.size} dirs, ${Object.values(files).reduce((n, s) => n + s.length, 0)} bytes`);

/**
 * Turns every top-level CLI guard off: an `if (` at the start of a line whose condition reads process.argv[1] and
 * import.meta (nine spellings in Naive today) becomes `if (false)`. Left in, a block's top-level await makes the module
 * async, and an import cycle between async modules (decisions and impact) deadlocks the bundle at start.
 */
const offMain = (src: string): string => {
  let out = "", i = 0;
  for (;;) {
    const at = src.indexOf("\nif (", i);
    if (at < 0) return out + src.slice(i);
    let j = at + 5, depth = 1;
    while (depth && j < src.length) { const c = src[j++]; if (c === "(") depth++; else if (c === ")") depth--; }
    const cond = src.slice(at + 5, j - 1);
    out += src.slice(i, at) + (cond.includes("process.argv[1]") && cond.includes("import.meta") ? "\nif (false)" : src.slice(at, j));
    i = j;
  }
};

const result = await build({
  entryPoints: [new URL("src/worker.ts", import.meta.url).pathname],
  bundle: true, format: "esm", platform: "neutral", target: "es2024", minify: false, metafile: true,
  mainFields: ["module", "main"], conditions: ["workerd", "worker", "import"],
  external: ["node:*", "cloudflare:*"],
  outfile: new URL("dist/worker.js", import.meta.url).pathname,
  loader: { ".json": "json" },
  plugins: [{
    name: "import-meta-url",
    setup(b) {
      b.onLoad({ filter: /\/naive\/(packages|scripts)\/.*\.ts$/ }, async (args) => {
        const rel = relative(ROOT, args.path);
        let src = offMain(readFileSync(args.path, "utf8"))
          // A module's CLI block never runs in a Worker; left in, its top-level await makes the module async, and an
          // import cycle between async modules (decisions and impact) deadlocks the bundle at start.
          .replaceAll("import.meta.url", JSON.stringify(`file:///bundle/repo/${rel}`))
          .replaceAll("import.meta.dirname", JSON.stringify(`/bundle/repo/${rel.split("/").slice(0, -1).join("/")}`));
        // 4. The connector registry imports a connector module by a path it reads from JSON at run time, which no bundle
        // can follow. The spike imports the filesystem connector statically and puts it in the registry's cache.
        if (rel === "packages/naive/src/store/connectors/index.ts") {
          src = `import * as __filesystem from "./filesystem.ts";\n${src}`
            .replace("const cache = new Map<string, unknown>();", `const cache = new Map<string, unknown>([["packages/naive/src/store/connectors/filesystem.ts", __filesystem]]);`);
        }
        // minifySyntax drops the `if (false)` blocks, and with them the top-level awaits.
        const out = await transform(src, { loader: "ts", minifySyntax: true, sourcefile: rel });
        return { contents: out.code, loader: "js" };
      });
    },
  }],
});
const out = readFileSync(new URL("dist/worker.js", import.meta.url));
console.log(`worker.js: ${out.length} bytes, ${Object.keys(result.metafile.inputs).length} modules`);
writeFileSync(new URL("dist/meta.json", import.meta.url), JSON.stringify(result.metafile));
