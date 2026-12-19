// The quick check: runs only the tests and checks a change touches, so a small change is checked in seconds or minutes, not the whole suite.
//
//   node packages/daedalus/scripts/quick-check.ts            # run what the change touches
//   node packages/daedalus/scripts/quick-check.ts --list     # print what it would run, and run nothing
//   node packages/daedalus/scripts/quick-check.ts --base <ref>   # compare with <ref> instead of origin/main
//
// The change is every file that differs from the base (committed, staged, unstaged or untracked). A step of `node test.ts` runs when
// one of its paths changed or its script names a changed file (an import, or a path it starts or reads), so a test runs when the code
// under it changes. ESLint runs on the changed files, the type gate when a .ts or .mjs file outside company/site/ changed, the docs claims check
// when a Markdown file changed, and a generated doc's stale check when the files it is rendered from changed. A checker, lint or gate
// that is added, renamed or removed runs every step that lists the checkers, which names no new file. A change under company/site/
// runs the site test that names it, the content check when the content changed, and the site build. CI runs the whole suite once,
// when a pull request is marked ready.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { availableParallelism } from "node:os";
import { basename, dirname, join, relative } from "node:path";
import { cheap, run, steps, type Step } from "../../../test.ts";

const root = join(dirname(new URL(import.meta.url).pathname), "../../..");
const args = process.argv.slice(2);
const listOnly = args.includes("--list");
const baseArg = args.indexOf("--base");

// The output of a command run at the root.
const output = (cmd: string, a: string[]) => spawnSync(cmd, a, { cwd: root, encoding: "utf8" });
const git = (...a: string[]) => {
  const r = output("git", a);
  return r.status === 0 ? r.stdout.split("\n").filter(Boolean) : null;
};

const base = baseArg >= 0 ? args[baseArg + 1] : git("rev-parse", "--verify", "-q", "origin/main") ? "origin/main" : "main";
// Mid-merge, the working tree holds every change the merge brings in, which would select most of the suite.
const merging = git("rev-parse", "-q", "--verify", "MERGE_HEAD");
if (merging?.length) { console.error("quick check: a merge is in progress; commit it first, then run the quick check"); process.exit(2); }
const committed = git("diff", "--name-only", `${base}...HEAD`);
if (!committed) { console.error(`quick check: cannot compare with ${base}; pass --base <ref>`); process.exit(2); }
const untracked = git("ls-files", "--others", "--exclude-standard") ?? [];
const changed = [...new Set([
  ...committed,
  ...(git("diff", "--name-only", "HEAD") ?? []),
  ...untracked,
])].filter((f) => !f.startsWith("tools/repos/")).sort();

if (!changed.length) { console.log(`quick check: nothing differs from ${base}`); process.exit(0); }

const isFile = (p: string) => { try { return statSync(join(root, p)).isFile(); } catch { return false; } };
const isDir = (p: string) => { try { return statSync(join(root, p)).isDirectory(); } catch { return false; } };
const code = (f: string) => /\.(ts|mts|mjs|js|cjs|tsx|jsx)$/.test(f);
const under = (f: string, ...prefixes: string[]) => prefixes.some((p) => f === p || f.startsWith(p.endsWith("/") ? p : `${p}/`));

// Does the script at `script` (repo-relative) name the file `f`: by its repo path, or by a relative path from the script's folder?
const cache = new Map<string, string>();
const read = (script: string) => {
  if (!cache.has(script)) cache.set(script, isFile(script) ? readFileSync(join(root, script), "utf8") : "");
  return cache.get(script) ?? "";
};
const names = (script: string, f: string) => {
  const text = read(script);
  if (!text) return false;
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
if (changed.some((f) => code(f) && !under(f, "company/site"))) add(cheap.find(([n]) => n.startsWith("types (tsc")) as Step);

// A generated doc's stale check, when a file it is rendered from changed.
const renderedFrom: [string, string[]][] = [
  ["packages/naive/src/terms/ontology.md", ["packages/naive/src/terms", "packages/naive/src/checks/check-nouns.ts"]],
  ["docs/reference/ROUTES.md", ["packages/naive/src/records", "packages/naive/src/functions", "packages/naive/library", "packages/naive/src/router"]],
  // The generator reads every decision file in the folder and names none of them, so the --check rule below would not select it.
  ["docs/decisions/", ["docs/decisions"]],
];
const needed = (step: Step) => {
  const sources = renderedFrom.find(([doc]) => step[0].includes(doc))?.[1];
  if (sources) return changed.some((f) => under(f, ...sources));
  if (step[0].startsWith("the compiled package")) return changed.some((f) => f === "packages/daedalus/scripts/build.ts" || f === "package.json");
  return step[2].includes("--check") && touches(step);
};
for (const step of cheap) if (needed(step)) add(step);

// The steps of `node test.ts` that touch the change.
for (const step of steps) if (touches(step)) add(step);

// A check that reads every source file of a scope names no path a step could match: the Effect foundation check
// reads SCOPE in packages/daedalus/src/checks/check-effect-foundation.ts, which these paths must stay in step with.
const effectFoundation = "packages/daedalus/src/checks/check-effect-foundation.ts";
if (changed.some((f) => code(f) && under(f, "packages/daedalus/src/checks", "packages/naive/src", "packages/naive/importers", "packages/naive/frameworks", "packages/daedalus/scripts", "scripts"))) {
  for (const step of steps) if (step[2][0] === effectFoundation) add(step);
}

// A test that lists every checker in its folder fails when one is added, renamed or removed, yet names no new file:
// the EE-095 bypass guard's registry, naive check's list and the rule map (CI caught this on 2026-12-15). Such a step's
// script lists a folder and picks the files whose names start with check-, and the bypass guard also lists gates.
const comeOrGone = [
  ...(git("diff", "--name-only", "--diff-filter=ADR", `${base}...HEAD`) ?? []),
  ...(git("diff", "--name-only", "--diff-filter=ADR", "HEAD") ?? []),
  ...untracked,
];
const listsCheckers = (script: string) => /readdirSync\(|\.list\(|listEntries\(/.test(read(script)) && /startsWith\(["'`]check-|\/\^\(?check/.test(read(script));
if (comeOrGone.some((f) => code(f) && under(f, "packages/naive/src") && /^(check|lint)-|gate/.test(basename(f)))) {
  for (const step of [...cheap, ...steps]) if (step[2].some((a) => code(a) && listsCheckers(a))) add(step);
}

// Data files no script names by path: the checks over the folder they sit in.
const dataChecks: [string, string[]][] = [
  ["packages/naive/src/records", ["packages/naive/src/records/validate.ts", "packages/naive/src/checks/check-data-model.ts", "packages/naive/src/records/record-types-test.ts"]],
  ["packages/naive/src/functions", ["packages/naive/src/checks/check-functions.ts", "packages/naive/src/checks/check-data-model.ts"]],
  ["packages/naive/src/terms", ["packages/naive/src/checks/check-nouns.ts", "packages/naive/src/terms/standards-test.ts", "packages/naive/src/terms/catalog-test.ts"]],
  ["packages/naive/src/roles", ["packages/naive/src/checks/check-roles.ts"]],
  ["company/agents", ["packages/naive/src/checks/check-roles.ts"]],
  ["packages/naive/src/phases", ["packages/naive/src/checks/check-phases.ts"]],
  ["docs/decisions", ["packages/daedalus/src/checks/check-decisions-test.ts", "packages/daedalus/src/checks/check-decisions.ts"]],
];
for (const [folder, scripts] of dataChecks) {
  if (!changed.some((f) => under(f, folder) && !code(f) && !/\.md$/.test(f))) continue;
  for (const step of steps) if (scripts.includes(step[2][0]) && step[2].length === 1) add(step);
}

// The design docs gates read every view and model folder under docs/master and name none of them, so a new model's
// configs or a view's runtime view would not select them (CI caught a new model no view named on 2026-12-17).
const designDocs = "packages/daedalus/src/checks/check-design-docs.ts";
if (changed.some((f) => under(f, "docs/master"))) for (const step of steps) if (step[2][0] === designDocs) add(step);

// The build-record check reads both build folders and names neither: a record added, moved or removed selects it.
const buildRecords = "packages/daedalus/src/builds.ts";
if (changed.some((f) => under(f, "docs/master/builds", "docs/master/daedalus/builds"))) {
  for (const step of steps) if (step[2][0] === buildRecords) add(step);
}

// The stack register check reads every tracked package.json and names none of them: a manifest or a Lean pin that
// changed runs it. The register and packages/daedalus/scripts/tla.ts it names by path, so the step selection above finds those.
const stackRegister = "packages/daedalus/scripts/check-stack-register.ts";
if (changed.some((f) => /(^|\/)(package\.json|lean-toolchain|lakefile\.toml)$/.test(f))) {
  for (const step of steps) if (step[2][0] === stackRegister) add(step);
}

// The adopted-standards check reads every Markdown file in docs/master and every record in the standards catalog, and names
// none of them, so a view's change or a record's change selects it here.
const adoptedStandards = "packages/naive/src/terms/standards/check-adopted.ts";
if (changed.some((f) => under(f, "docs/master", "packages/naive/src/terms/standards"))) {
  for (const step of steps) if (step[2][0] === adoptedStandards) add(step);
}

// The docs claims check, when a Markdown file changed.
if (changed.some((f) => /\.mdx?$/.test(f))) {
  add(["docs claim only what is built (check-docs-claims.ts)", "node", ["packages/daedalus/src/checks/check-docs-claims.ts"]]);
  add(["generated inventory blocks match manifest and disk (check-generated-blocks.ts)", "node", ["packages/daedalus/src/checks/check-generated-blocks.ts"]]);
}
if (changed.some((f) => f === "daedalus.manifest.json" || f.endsWith("/package.json") || f === "package.json" || f.startsWith(".claude-plugin/"))) {
  add(["canonical manifest and package/plugin metadata (check-config-manifest.ts)", "node", ["packages/daedalus/src/checks/check-config-manifest.ts"]]);
}

// A file added or renamed: the registry check (packages/daedalus/scripts/registries.json, D11), and the own checker of each registry that
// must cover it, since those checkers name no new file and the step selection above cannot find them. The check prints
// those checkers with --owed; it runs as its own process so this script imports nothing beyond test.ts.
const registryCheck = "packages/daedalus/scripts/check-registries.ts";
const added = [
  ...(git("diff", "--name-only", "--diff-filter=AR", `${base}...HEAD`) ?? []),
  ...(git("diff", "--name-only", "--diff-filter=AR", "HEAD") ?? []),
  ...untracked,
].filter((f) => !f.startsWith("tools/repos/"));
if (added.length && isFile(registryCheck)) {
  add(["the registry check: every new file is in each registry that must cover it (check-registries.ts)", "node", [registryCheck, "--base", base]]);
  const owedCheckers = output("node", [registryCheck, "--base", base, "--owed"]).stdout?.split("\n").filter(Boolean) ?? [];
  for (const check of owedCheckers) {
    if (plan.some(({ step }) => step[2][0] === check)) continue;
    add([...steps, ...cheap].find((st) => st[2][0] === check) ?? [`registry checker ${check}`, "node", [check]]);
  }
}

// The site: its own npm project. These are the site job's tests in .github/workflows/test.yml.
const siteTests = [
  "scripts/venture-facts-test.mjs", "scripts/canaries-test.mjs", "scripts/publish-build-test.mjs",
  "verification/site-templates/replay.mjs", "lib/waitlist-store-test.ts", "scripts/gate-pages-test.ts", "pr-review/pr-review-test.mjs",
];
const siteChanged = changed.filter((f) => under(f, "company/site"));
const site = join(root, "company/site");
if (siteChanged.length) {
  for (const t of siteTests) {
    const step: Step = [`site: ${t}`, "node", [t]];
    if (touches(step, "company/site/")) add(step, site);
  }
  if (siteChanged.some((f) => under(f, "company/site/content", "company/site/scripts/check-content.mjs"))) add(["site: content check (npm run check:content)", "npm", ["run", "check:content", "--silent"]], site);
  const tests = new Set(siteTests.map((t) => `company/site/${t}`));
  if (siteChanged.some((f) => !tests.has(f) && !under(f, "company/site/pr-review", "company/site/verification") && !/\.md$/.test(f) || under(f, "company/site/content"))) add(["site: build (npm run build)", "npm", ["run", "build", "--silent"]], site);
}

// The Lean proofs build with lake when it is installed; CI's lean job builds them otherwise.
const leanChanged = changed.some((f) => under(f, "packages/naive/lean"));
if (leanChanged && spawnSync("lake", ["--version"]).status === 0) add(["lean: lake build", "lake", ["build"]], join(root, "packages/naive/lean"));

// Changed code that no step names: said, so the author can decide.
const covered = (f: string) => plan.some(({ step, cwd }) => step[2].some((a) => (cwd === site ? `company/site/${a}` : a) === f) || (code(f) && names(cwd === site ? `company/site/${step[2][0]}` : step[2][0], f)));
const unnamed = changed.filter((f) => code(f) && isFile(f) && !covered(f) && !/-test\.|\/test\.ts$/.test(f));

console.log(`quick check: ${changed.length} changed file${changed.length === 1 ? "" : "s"} since ${base}, ${plan.length} step${plan.length === 1 ? "" : "s"}`);
if (listOnly) {
  for (const { name } of plan) console.log(`  ${name}`);
  if (unnamed.length) console.log(`no test names: ${unnamed.join(", ")}`);
  if (leanChanged && !plan.some(({ name }) => name.startsWith("lean"))) console.log("lean: lake is not installed here; CI's lean job builds the proofs");
  process.exit(0);
}

if (siteChanged.length && plan.some(({ cwd }) => cwd === site) && !existsSync(join(site, "node_modules"))) {
  console.error("quick check: company/site/node_modules is missing; run npm ci in company/site/ first");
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
const owed = spawnSync("node", ["packages/daedalus/src/checks/check-docs-claims.ts", "--readmes"], { cwd: root, input: changed.join("\n"), encoding: "utf8" }).stdout?.trim();
if (owed) console.log(`\nREADMEs next to changed code that this change does not update (docs-required asks for them or a "No docs change:" line):\n${owed}`);
console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
