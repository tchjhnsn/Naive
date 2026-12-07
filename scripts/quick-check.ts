// The quick check: runs only the tests and checks a change touches, so a small change is checked in seconds or minutes, not the whole suite.
//
//   node scripts/quick-check.ts            # run what the change touches
//   node scripts/quick-check.ts --list     # print what it would run, and run nothing
//   node scripts/quick-check.ts --base <ref>   # compare with <ref> instead of origin/main
//
// The change is every file that differs from the base (committed, staged, unstaged or untracked). A step of `node test.ts` runs when
// one of its paths changed or its script names a changed file (an import, or a path it starts or reads), so a test runs when the code
// under it changes. ESLint runs on the changed files, the type gate when a .ts or .mjs file outside site/ changed, the docs claims check
// when a Markdown file changed, and a generated doc's stale check when the files it is rendered from changed. A change under site/
// runs the site test that names it, the content check when the content changed, and the site build. CI runs the whole suite once,
// when a pull request is marked ready.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join, relative } from "node:path";
import { cheap, run, steps, type Step } from "../test.ts";

const root = join(dirname(new URL(import.meta.url).pathname), "..");
const args = process.argv.slice(2);
const listOnly = args.includes("--list");
const baseArg = args.indexOf("--base");

const git = (...a: string[]) => {
  const r = spawnSync("git", a, { cwd: root, encoding: "utf8" });
  return r.status === 0 ? r.stdout.split("\n").filter(Boolean) : null;
};

const base = baseArg >= 0 ? args[baseArg + 1] : git("rev-parse", "--verify", "-q", "origin/main") ? "origin/main" : "main";
// Mid-merge, the working tree holds every change the merge brings in, which would select most of the suite.
const merging = git("rev-parse", "-q", "--verify", "MERGE_HEAD");
if (merging?.length) { console.error("quick check: a merge is in progress; commit it first, then run the quick check"); process.exit(2); }
const committed = git("diff", "--name-only", `${base}...HEAD`);
if (!committed) { console.error(`quick check: cannot compare with ${base}; pass --base <ref>`); process.exit(2); }
const changed = [...new Set([
  ...committed,
  ...(git("diff", "--name-only", "HEAD") ?? []),
  ...(git("ls-files", "--others", "--exclude-standard") ?? []),
])].filter((f) => !f.startsWith("repos/")).sort();

if (!changed.length) { console.log(`quick check: nothing differs from ${base}`); process.exit(0); }

const isFile = (p: string) => { try { return statSync(join(root, p)).isFile(); } catch { return false; } };
const isDir = (p: string) => { try { return statSync(join(root, p)).isDirectory(); } catch { return false; } };
const code = (f: string) => /\.(ts|mts|mjs|js|cjs|tsx|jsx)$/.test(f);
const under = (f: string, ...prefixes: string[]) => prefixes.some((p) => f === p || f.startsWith(p.endsWith("/") ? p : `${p}/`));

// Does the script at `script` (repo-relative) name the file `f`: by its repo path, or by a relative path from the script's folder?
const cache = new Map<string, string>();
const names = (script: string, f: string) => {
  if (!isFile(script)) return false;
  if (!cache.has(script)) cache.set(script, readFileSync(join(root, script), "utf8"));
  const text = cache.get(script) ?? "";
  let rel = relative(dirname(script), f);
  if (!rel.startsWith(".")) rel = `./${rel}`;
  // A root file named alone ("test.ts") is too common a string to count; its path from the script still counts.
  const forms = [...(f.includes("/") ? [f] : []), rel, rel.replace(/\.ts$/, ".mjs"), rel.replace(/\.mjs$/, ".ts")];
  return forms.some((form) => text.includes(`"${form}"`) || text.includes(`'${form}'`) || text.includes(`\`${form}\``));
};

// A step touches the change when a path it names changed, a changed file sits under a folder it names, or its script names a changed file.
const touches = ([, , stepArgs]: Step, prefix = "") => {
  const paths = stepArgs.filter((a) => !a.startsWith("-")).map((a) => prefix + a);
  const script = paths.find((p) => code(p));
  return changed.some((f) => paths.some((p) => p === f || (isDir(p) && under(f, p))) || (script !== undefined && names(script, f)));
};

const plan: { name: string, step: Step, cwd: string }[] = [];
const add = (step: Step, cwd = root) => { if (!plan.some((p) => p.name === step[0] && p.cwd === cwd)) plan.push({ name: step[0], step, cwd }); };

// ESLint on the changed files, and the type gate when Naive's own code changed.
const lintable = changed.filter((f) => code(f) && isFile(f) && !under(f, "dist"));
if (lintable.length) add([`eslint on ${lintable.length} changed file${lintable.length === 1 ? "" : "s"}`, "npx", ["eslint", "--no-warn-ignored", ...lintable]]);
if (changed.some((f) => code(f) && !under(f, "site"))) add(cheap.find(([n]) => n.startsWith("types (tsc")) as Step);

// A generated doc's stale check, when a file it is rendered from changed.
const renderedFrom: [string, string[]][] = [
  ["packages/naive/src/terms/ontology.md", ["packages/naive/src/terms", "packages/naive/src/checks/check-nouns.ts"]],
  ["docs/design/LAYERS_AND_KITS", ["packages/naive/src/records", "packages/naive/src/functions", "packages/naive/library", "packages/naive/src/checks/check-data-model.ts"]],
  ["docs/reference/ROUTES.md", ["packages/naive/src/records", "packages/naive/src/functions", "packages/naive/library", "packages/naive/src/router"]],
  // The generator reads every decision file in the folder and names none of them, so the --check rule below would not select it.
  ["docs/decisions/decisions.json", ["docs/decisions"]],
];
const needed = (step: Step) => {
  const sources = renderedFrom.find(([doc]) => step[0].includes(doc))?.[1];
  if (sources) return changed.some((f) => under(f, ...sources));
  if (step[0].startsWith("the compiled package")) return changed.some((f) => f === "scripts/build.ts" || f === "package.json");
  return step[2].includes("--check") && touches(step);
};
for (const step of cheap) if (needed(step)) add(step);

// The steps of `node test.ts` that touch the change.
for (const step of steps) if (touches(step)) add(step);

// A check that reads every source file of a scope names no path a step could match: the Effect foundation check
// reads SCOPE in packages/naive/src/checks/check-effect-foundation.ts, which these paths must stay in step with.
const effectFoundation = "packages/naive/src/checks/check-effect-foundation.ts";
if (changed.some((f) => code(f) && under(f, "packages/naive/src", "scripts", "frameworks"))) {
  for (const step of steps) if (step[2][0] === effectFoundation) add(step);
}

// Data files no script names by path: the checks over the folder they sit in.
const dataChecks: [string, string[]][] = [
  ["packages/naive/src/records", ["packages/naive/src/records/validate.ts", "packages/naive/src/checks/check-data-model.ts", "packages/naive/src/records/record-types-test.ts"]],
  ["packages/naive/src/functions", ["packages/naive/src/checks/check-functions.ts", "packages/naive/src/checks/check-data-model.ts"]],
  ["packages/naive/src/terms", ["packages/naive/src/checks/check-nouns.ts"]],
  ["packages/naive/src/roles", ["packages/naive/src/checks/check-roles.ts"]],
  ["agents", ["packages/naive/src/checks/check-roles.ts"]],
  ["packages/naive/src/phases", ["packages/naive/src/checks/check-phases.ts"]],
  ["docs/decisions", ["packages/naive/src/checks/check-decisions-test.ts"]],
];
for (const [folder, scripts] of dataChecks) {
  if (!changed.some((f) => under(f, folder) && !code(f) && !/\.md$/.test(f))) continue;
  for (const step of steps) if (scripts.includes(step[2][0]) && step[2].length === 1) add(step);
}

// The docs claims check, when a Markdown file changed.
if (changed.some((f) => /\.mdx?$/.test(f))) add(["docs claim only what is built (check-docs-claims.ts)", "node", ["packages/naive/src/checks/check-docs-claims.ts"]]);

// The site: its own npm project. These are the site job's tests in .github/workflows/test.yml.
const siteTests = [
  "scripts/venture-facts-test.mjs", "scripts/canaries-test.mjs", "scripts/publish-build-test.mjs",
  "verification/site-templates/replay.mjs", "lib/waitlist-store-test.ts", "scripts/gate-pages-test.ts", "pr-review/pr-review-test.mjs",
];
const siteChanged = changed.filter((f) => under(f, "site"));
const site = join(root, "site");
if (siteChanged.length) {
  for (const t of siteTests) {
    const step: Step = [`site: ${t}`, "node", [t]];
    if (touches(step, "site/")) add(step, site);
  }
  if (siteChanged.some((f) => under(f, "site/content", "site/scripts/check-content.mjs"))) add(["site: content check (npm run check:content)", "npm", ["run", "check:content", "--silent"]], site);
  const tests = new Set(siteTests.map((t) => `site/${t}`));
  if (siteChanged.some((f) => !tests.has(f) && !under(f, "site/pr-review", "site/verification") && !/\.md$/.test(f) || under(f, "site/content"))) add(["site: build (npm run build)", "npm", ["run", "build", "--silent"]], site);
}

// The Lean proofs build with lake when it is installed; CI's lean job builds them otherwise.
const leanChanged = changed.some((f) => under(f, "packages/naive/lean"));
if (leanChanged && spawnSync("lake", ["--version"]).status === 0) add(["lean: lake build", "lake", ["build"]], join(root, "packages/naive/lean"));

// Changed code that no step names: said, so the author can decide.
const covered = (f: string) => plan.some(({ step, cwd }) => step[2].some((a) => (cwd === site ? `site/${a}` : a) === f) || (code(f) && names(cwd === site ? `site/${step[2][0]}` : step[2][0], f)));
const unnamed = changed.filter((f) => code(f) && isFile(f) && !covered(f) && !/-test\.|\/test\.ts$/.test(f));

console.log(`quick check: ${changed.length} changed file${changed.length === 1 ? "" : "s"} since ${base}, ${plan.length} step${plan.length === 1 ? "" : "s"}`);
if (listOnly) {
  for (const { name } of plan) console.log(`  ${name}`);
  if (unnamed.length) console.log(`no test names: ${unnamed.join(", ")}`);
  if (leanChanged && !plan.some(({ name }) => name.startsWith("lean"))) console.log("lean: lake is not installed here; CI's lean job builds the proofs");
  process.exit(0);
}

if (siteChanged.length && plan.some(({ cwd }) => cwd === site) && !existsSync(join(site, "node_modules"))) {
  console.error("quick check: site/node_modules is missing; run npm ci in site/ first");
  process.exit(2);
}

let failed = 0;
const workers = Math.max(1, Math.floor(Number(process.env.TEST_WORKERS) || availableParallelism()));
// The site build writes files other site steps read, so it runs alone, last.
const isBuild = (name: string) => name.startsWith("site: build") || name.startsWith("lean:");
const report = (name: string, { ok, output }: { ok: boolean, output: string }) => {
  if (!ok) failed++;
  console.log(`${ok ? "pass" : "FAIL"}  ${name}`);
  if (!ok) console.log(output.trim().split("\n").filter((l) => /FAIL|✗|error|Error|not /.test(l)).slice(0, 12).map((l) => `      ${l}`).join("\n"));
};
const runAll = async (list: typeof plan, size: number) => {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, list.length) }, async () => {
    while (next < list.length) {
      const p = list[next++];
      report(p.name, await run(p.step, p.cwd));
    }
  }));
};
await runAll(plan.filter(({ name }) => !isBuild(name)), workers);
await runAll(plan.filter(({ name }) => isBuild(name)), 1);

if (unnamed.length) console.log(`\nno test names: ${unnamed.join(", ")}`);
if (leanChanged && !plan.some(({ name }) => name.startsWith("lean"))) console.log("lean: lake is not installed here; CI's lean job builds the proofs");
const owed = spawnSync("node", ["packages/naive/src/checks/check-docs-claims.ts", "--readmes"], { cwd: root, input: changed.join("\n"), encoding: "utf8" }).stdout?.trim();
if (owed) console.log(`\nREADMEs next to changed code that this change does not update (docs-required asks for them or a "No docs change:" line):\n${owed}`);
console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
