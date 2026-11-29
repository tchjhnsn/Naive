// Writes Nextra `_meta.js` files from each folder's `meta.json`, so sidebar order stays
// the content contract's `pages` array, and a docs page whose stage shows a badge (content/stages.json:
// New, Preview, Deprecated, Not built) gets it beside its title. Generated, and gitignored.
//
//   node scripts/nextra-meta.mjs

import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { parse } from "yaml";
import { BADGE_LABEL, badgesFor, stages } from "../lib/stages.ts";

const content = new URL("../content/", import.meta.url).pathname;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const docs = join(content, "docs");
const now = new Date();

function titleOf(file) {
  const text = readFileSync(file, "utf8");
  const end = text.indexOf("\n---\n", 4);
  return text.startsWith("---\n") && end > 0 ? parse(text.slice(4, end))?.title : undefined;
}

let written = 0;
for (const metaPath of walk(content).filter((file) => file.endsWith("meta.json"))) {
  const meta = JSON.parse(readFileSync(metaPath, "utf8"));
  if (!Array.isArray(meta.pages)) throw new Error(`${metaPath} has no pages array`);
  const dir = dirname(metaPath);
  const entries = {};
  for (const page of meta.pages) {
    if (typeof page !== "string" || page.startsWith("---")) throw new Error(`${metaPath} has a bad pages entry`);
    const folder = join(dir, page);
    if (statSync(folder, { throwIfNoEntry: false })?.isDirectory()) {
      const nested = JSON.parse(readFileSync(join(folder, "meta.json"), "utf8"));
      entries[page] = { title: nested.title };
    } else {
      const file = join(dir, `${page}.mdx`);
      const key = relative(docs, file).replace(/\.mdx$/, "");
      const badges = file.startsWith(docs) ? badgesFor(stages.pages[key], now) : [];
      const title = badges.length ? titleOf(file) : undefined;
      entries[page] = title ? { title: { text: title, badges: badges.slice(0, 1).map((b) => BADGE_LABEL[b]) } } : {};
    }
  }
  // The sidebar shows the first badge only (New before Preview). A badge needs a React element as
  // the title, so those entries are written as createElement calls.
  const body = JSON.stringify(entries, null, 2).replace(
    /\{\s*"text": ("(?:[^"\\]|\\.)*"),\s*"badges": (\[[^\]]*\])\s*\}/g,
    (_, text, badges) => `h("span", null, ${text}, ...${badges}.map((b) => h("span", { key: b, className: "sidebar-stage" }, b)))`,
  );
  const header = body.includes('h("span"') ? 'import { createElement as h } from "react";\n\n' : "";
  writeFileSync(join(dir, "_meta.js"), `${header}export default ${body}\n`);
  written++;
}
console.log(`nextra sidebar meta written (${written} folders)`);
