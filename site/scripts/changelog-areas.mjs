// Fills content/changelog-areas.json: for each pull request the changelog links, its title and
// the parts of Naive's architecture it touched, read from the files it changed. The writer runs it
// after adding entries; the build reads the committed file and never calls GitHub.
//
//   node scripts/changelog-areas.mjs            add the pull requests the file lacks
//   node scripts/changelog-areas.mjs --all      read every one again
//
// Needs the gh CLI signed in to a token that can read the repository.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { areasOf } from "../lib/areas.ts";

const repo = "tchjhnsn/Naive";
const changelog = new URL("../content/docs/changelog.mdx", import.meta.url);
const target = new URL("../content/changelog-areas.json", import.meta.url);
const all = process.argv.includes("--all");

const text = readFileSync(changelog, "utf8");
const prs = [...new Set([...text.matchAll(/\bpr=\{(\d+)\}|pull\/(\d+)/g)].map((m) => Number(m[1] ?? m[2])))].sort((a, b) => a - b);
let known = {};
try { known = JSON.parse(readFileSync(target, "utf8")); } catch { known = {}; }

const gh = (path) => JSON.parse(execFileSync("gh", ["api", "--paginate", "--slurp", path], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));

let added = 0;
for (const pr of prs) {
  if (!all && known[pr]) continue;
  const [info] = gh(`repos/${repo}/pulls/${pr}`);
  const files = gh(`repos/${repo}/pulls/${pr}/files?per_page=100`).flat().map((f) => f.filename);
  known[pr] = { title: info.title, areas: areasOf(files) };
  added++;
  process.stdout.write(`#${pr} ${known[pr].areas.join(", ") || "(no area)"}\n`);
}

const sorted = Object.fromEntries(Object.keys(known).map(Number).sort((a, b) => a - b).map((k) => [k, known[k]]));
writeFileSync(target, `${JSON.stringify(sorted, null, 2)}\n`);
console.log(`changelog areas: ${added} read, ${Object.keys(sorted).length} in the file`);
