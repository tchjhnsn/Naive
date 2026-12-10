// The CI path gate: docs-only skips the suite, the site job starts only for the website and the
// files it imports, and a changed design doc is held to the code outside its plan headings.
//
//   node scripts/docs-suite-test.ts

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { readFileSync } from "node:fs";
import {
  DOCS_LABEL_BOT, LEAN_PATHS, SITE_SOURCES, commandNames, designReport, gateFor, isDocsPath, touchesSite,
} from "./ci-paths.ts";

const repo = new URL("..", import.meta.url).pathname;
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => {
  console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 400)}`}`);
  if (!ok) failed++;
};

t("a source file is not docs", !isDocsPath("packages/naive/src/engine/loop.ts"));
t("a workflow is not docs", !isDocsPath(".github/workflows/test.yml"));
t("a decision record is docs", isDocsPath("docs/decisions/EE-300.json"));
t("the debt ledger is docs", isDocsPath("docs/debt/not-built/abc.json"));
t("a design doc is docs", isDocsPath("docs/design/INDUSTRIAL_STACK_2026-12-06.md"));
t("a readme is docs", isDocsPath("packages/naive/src/engine/README.md"));
t("the generated routes page is not docs", !isDocsPath("docs/reference/ROUTES.md"));
t("the generated layer page is not docs", !isDocsPath("docs/design/LAYERS_AND_KITS_2026-10-27.md"));
t("the site is not docs", !isDocsPath("site/content/marketing/index.mdx"));

const industrial = [
  "docs/design/INDUSTRIAL_STACK_2026-12-06.md",
  "docs/design/INDUSTRIAL_STACK_PLAN_2026-12-06.md",
  "docs/design/README.md",
];
t("a design-only change skips the suite", gateFor(industrial, [], "").docsOnly);
t("a design-only change does not build the site", !gateFor(industrial, [], "").site);
t("run-ci forces the suite", !gateFor(industrial, ["run-ci"], "").docsOnly);
t("a person's docs-only label skips the suite", gateFor(["packages/naive/src/engine/loop.ts"], ["docs-only"], "tchjhnsn").docsOnly);
t("the bot's docs-only label does not hide a code change", !gateFor(["packages/naive/src/engine/loop.ts"], ["docs-only"], DOCS_LABEL_BOT).docsOnly);
t("the bot label is removed once code lands", gateFor(["packages/naive/src/engine/loop.ts"], ["docs-only"], DOCS_LABEL_BOT).label === "code");
t("an all-docs change is labeled docs-only", gateFor(["README.md"], [], "").label === "docs-only");
t("a code change is labeled code", gateFor(["packages/naive/src/engine/loop.ts"], [], "").label === "code");
t("run-ci on docs is labeled code", gateFor(["README.md"], ["run-ci"], "").label === "code");
t("a person's docs-only label keeps that label", gateFor(["packages/naive/src/engine/loop.ts"], ["docs-only"], "tchjhnsn").label === "docs-only");
t("an empty change runs the suite", !gateFor([], [], "").docsOnly);
t("an empty change is labeled code", gateFor([], [], "").label === "code");

t("the inventory script is docs", isDocsPath("scripts/doc-inventory.ts"));
t("the inventory test is docs", isDocsPath("scripts/doc-inventory-test.ts"));
t("the design check script is docs", isDocsPath("scripts/docs-suite.ts"));
t("the design check test is docs", isDocsPath("scripts/docs-suite-test.ts"));
t("the classifier script is not docs", !isDocsPath("scripts/ci-paths.ts"));
t("a script the suite also runs is not docs", !isDocsPath("scripts/decisions.ts"));
const architecture = ["AGENTS.md", "docs/master/MASTER_ARCHITECTURE.md", "scripts/doc-inventory.ts"];
t("the architecture map and its inventory script skip the suite", gateFor(architecture, [], "").docsOnly);
t("that pull request is labeled docs-only", gateFor(architecture, [], "").label === "docs-only");
t("a package file beside the inventory script runs the suite", !gateFor([...architecture, "packages/naive/src/engine/loop.ts"], [], "").docsOnly);

t("the site tree starts the site job", touchesSite(["site/app/page.tsx"]));
t("a file the site imports starts the site job", touchesSite(["packages/naive/src/engine/visibility.ts"]));
t("an unrelated source file does not start the site job", !touchesSite(["packages/naive/src/engine/loop.ts", "test.ts"]));
for (const file of SITE_SOURCES) t(`${file} is a real file`, existsSync(join(repo, file)));

const workflow = readFileSync(join(repo, ".github/workflows/lean.yml"), "utf8");
const paths = [...workflow.matchAll(/"([^"]+)"/g)].map((match) => match[1]).filter((path) => path.includes("/") || path.startsWith("."));
const leanListed = paths.filter((path) => path.startsWith("packages/naive/lean") || path.endsWith("lean.yml") || path.includes("terms"));
t("lean.yml names the lean paths and nothing under terms", JSON.stringify(leanListed.sort()) === JSON.stringify([...LEAN_PATHS].sort()), leanListed);

const exists = (path: string) => path === "packages/naive/src/engine/loop.ts";
const decisions = new Set(["EE-300"]);
const commands = commandNames('if (cmd === "position") {}\n');
const design = [
  "# A design",
  "",
  "The loop is `packages/naive/src/engine/loop.ts`.",
  "Run `naive position`.",
  "See EE-300.",
  "",
  "## What this design adds",
  "",
  "Add `packages/naive/src/engine/not-here.ts` and EE-999.",
  "Run `naive not-a-command`.",
  "",
  "## What exists",
  "",
  "Missing `packages/naive/src/engine/gone.ts` and EE-404.",
  "Run `naive gone`.",
].join("\n");
const report = designReport([{ file: "docs/design/EXAMPLE.md", text: design }], exists, decisions, commands);
const claims = report.errors.map((error) => error.claim);
t("a plan heading may name what is not built", !claims.includes("packages/naive/src/engine/not-here.ts") && !claims.includes("EE-999") && !claims.includes("not-a-command"));
t("a path outside the plan must exist", claims.includes("packages/naive/src/engine/gone.ts"));
t("an EE id outside the plan must exist", claims.includes("EE-404"));
t("a command outside the plan must exist", claims.includes("gone"));
t("a real path is not an error", !claims.includes("packages/naive/src/engine/loop.ts"));

const bare = designReport([{ file: "docs/design/BARE.md", text: "# Note\n\nNo files.\n" }], exists, decisions, commands);
t("a design with no files and no plan warns", bare.warnings.length === 1 && bare.errors.length === 0);

const run = spawnSync(process.execPath, ["scripts/ci-paths.ts", "gate", "--labels", "", "--actor", "", "--", "README.md"], { cwd: repo, encoding: "utf8" });
t("the gate command prints docs_only", run.status === 0 && run.stdout.includes("docs_only=true") && run.stdout.includes("label=docs-only") && run.stdout.includes("site=false"), run.stdout);
const testWorkflow = readFileSync(join(repo, ".github/workflows/test.yml"), "utf8");
t("the docs job runs the tooling test and the inventory link check", testWorkflow.includes("node scripts/docs-suite-test.ts") && testWorkflow.includes("node scripts/doc-inventory.ts --check-links"));
t("classify applies docs-only or code", testWorkflow.includes("want=docs-only") && testWorkflow.includes("drop=docs-only") && testWorkflow.includes('--add-label "$want"') && testWorkflow.includes('--remove-label "$drop"'));

if (failed > 0) {
  console.error(`${failed} failed`);
  process.exit(1);
}
console.log("pass  ci paths");
