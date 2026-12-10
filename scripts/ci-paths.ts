// Which pull request files start which CI jobs. The workflow shells call this and do not decide again.
//
//   node scripts/ci-paths.ts gate --labels "<names>" --actor "<login>" -- <file>...
//
// Prints docs_only, label (docs-only or code) and site, one key per line.

/** Files the site imports from naive-framework (file:..), as source paths. The site names the .mjs or .ts
 *  export. dist/ is not committed, so a change that can affect the build is the source file. */
export const SITE_SOURCES: readonly string[] = [
  "packages/naive/src/core/effect/run.ts",
  "packages/naive/src/engine/check-leaks.ts",
  "packages/naive/src/engine/foundation.ts",
  "packages/naive/src/engine/visibility.ts",
  "packages/naive/src/functions/departments.json",
  "packages/naive/src/functions/marketing-and-sales/marketing/copy.ts",
  "packages/naive/src/functions/marketing-and-sales/marketing/publish-build.ts",
  "packages/naive/src/records/data-model.json",
  "packages/naive/src/records/routes/routes.ts",
  "packages/naive/src/roles/web-and-digital-interface-designer/containers.json",
  "packages/naive/src/roles/web-and-digital-interface-designer/layout.ts",
];

/** Paths that start the Lean proof build. lake build reads this tree and nothing under terms/. */
export const LEAN_PATHS: readonly string[] = [
  "packages/naive/lean/**",
  ".github/workflows/lean.yml",
];

/** The bot that applies docs-only. A later code push drops that label. A person's label stays. */
export const DOCS_LABEL_BOT = "github-actions[bot]";

/** Scripts the docs job runs and the suite does not, plus the test beside each.
 *  The classifier itself stays out, so a change to it still runs the suite. */
export const DOCS_TOOLING: readonly string[] = [
  "scripts/doc-inventory.ts",
  "scripts/doc-inventory-test.ts",
  "scripts/docs-suite.ts",
  "scripts/docs-suite-test.ts",
];

const GENERATED = new Set([
  "docs/design/LAYERS_AND_KITS_2026-10-27.md",
  "packages/naive/src/terms/ontology.md",
]);

/** A file the docs job can check, so the suite does not have to. Generated pages the suite renders from
 *  code, and the site, are not in this set. */
export function isDocsPath(path: string): boolean {
  const file = path.replace(/^\.\//, "");
  if (file.startsWith("site/")) return false;
  if (file.startsWith("docs/reference/")) return false;
  if (GENERATED.has(file)) return false;
  if (DOCS_TOOLING.includes(file)) return true;
  if (file.startsWith("docs/")) return true;
  return file.endsWith(".md") || file.endsWith(".mdx");
}

/** True when a changed file is the website or a Naive file the site imports by name. */
export function touchesSite(files: readonly string[]): boolean {
  return files.some((file) => file.startsWith("site/") || SITE_SOURCES.includes(file));
}

export type PathLabel = "docs-only" | "code";

export interface Gate {
  readonly docsOnly: boolean;
  readonly label: PathLabel;
  readonly site: boolean;
}

/** docs-only skips the suite. run-ci forces it. A person's docs-only label skips it even when a file is code.
 *  The bot's label does not, once a file is code. An empty change runs the suite.
 *  label is the badge that matches the path this pull request takes. */
export function gateFor(files: readonly string[], labels: readonly string[], docsOnlyActor: string): Gate {
  const site = touchesSite(files);
  const runCi = labels.includes("run-ci");
  const labeled = labels.includes("docs-only");
  const docs = files.length > 0 && files.every(isDocsPath);
  const personLabel = labeled && docsOnlyActor !== DOCS_LABEL_BOT;
  const docsOnly = !runCi && (docs || personLabel);
  return { docsOnly, label: docsOnly ? "docs-only" : "code", site };
}

export interface Finding {
  readonly file: string;
  readonly line: number;
  readonly claim: string;
  readonly why: string;
}

export interface DesignReport {
  readonly errors: Finding[];
  readonly warnings: Finding[];
}

const PLAN = /\b(plan|plans|not built|to build|build order|this design adds|unimplemented|not yet|will need|files to update|unproven)\b/i;
const PATH = /`((?:\.github|packages|docs|scripts|schema|site|agents|frameworks)\/[^`\s]+)`/g;
const NODE_SCRIPT = /`node ((?:scripts|packages)\/[^`\s]+\.(?:ts|mjs))`/g;
const COMMAND = /(?:^|[\s`(|;&])(?:naive|mentura) ([a-z][a-z-]*)/g;
const EE = /\b(EE-\d+)\b/g;

/** A design doc the docs job holds to the code. The index and the generated layer page are checked elsewhere. */
export function isDesignDoc(path: string): boolean {
  return path.startsWith("docs/design/") && path.endsWith(".md") && !path.endsWith("/README.md")
    && path !== "docs/design/LAYERS_AND_KITS_2026-10-27.md";
}

/** Command names a CLI source admits, plus help and venture, which the docs checker already allows. */
export function commandNames(src: string): ReadonlySet<string> {
  const names = new Set<string>(["help", "venture"]);
  for (const match of src.matchAll(/cmd === "([a-z-]+)"/g)) names.add(match[1]);
  for (const match of src.matchAll(/\[((?:"[a-z-]+",?\s*)+)\]\.includes\(cmd\)/g)) {
    for (const name of match[1].matchAll(/"([a-z-]+)"/g)) names.add(name[1]);
  }
  return names;
}

/** Every repository path a design's prose names, including inside a plan section. The docs job
 *  resolves these before it judges, so the judge stays a pure function. */
export function citedPaths(text: string): readonly string[] {
  const found: string[] = [];
  let fence = false;
  for (const line of text.split("\n")) {
    if (/^\s*```/.test(line)) {
      fence = !fence;
      continue;
    }
    if (fence) continue;
    for (const match of line.matchAll(PATH)) {
      const path = cleanPath(match[1]);
      if (path !== null) found.push(path);
    }
    for (const match of line.matchAll(NODE_SCRIPT)) {
      const path = cleanPath(match[1]);
      if (path !== null) found.push(path);
    }
  }
  return found;
}

function cleanPath(raw: string): string | null {
  let path = raw.split("#")[0].split("?")[0].replace(/[),.;:]+$/, "");
  if (path.endsWith("/")) path = path.slice(0, -1);
  if (path === "" || /[*<{[\]$]/.test(path)) return null;
  return path;
}

/** Paths, commands, scripts and EE ids a changed design doc names. A plan heading may name what is not built yet.
 *  A design that names no file and has no plan heading is a warning. */
export function designReport(
  docs: readonly { file: string; text: string }[],
  exists: (path: string) => boolean,
  decisions: ReadonlySet<string>,
  commands: ReadonlySet<string>,
): DesignReport {
  const errors: Finding[] = [];
  const warnings: Finding[] = [];
  for (const doc of docs) {
    if (!isDesignDoc(doc.file)) continue;
    const lines = doc.text.split("\n");
    let fence = false;
    let plan: number | null = null;
    let sawPlan = false;
    let sawFile = false;
    lines.forEach((line, index) => {
      const lineNo = index + 1;
      if (/^\s*```/.test(line)) {
        fence = !fence;
        return;
      }
      const heading = /^(#{1,6}) /.exec(line);
      if (heading && !fence) {
        const level = heading[1].length;
        if (plan !== null && level <= plan) plan = null;
        if (PLAN.test(line)) {
          plan = level;
          sawPlan = true;
        }
        return;
      }
      if (fence || plan !== null || /not built/i.test(line)) return;
      for (const match of line.matchAll(PATH)) {
        const claim = match[1];
        const path = cleanPath(claim);
        if (path === null) continue;
        if (exists(path)) sawFile = true;
        else errors.push({ file: doc.file, line: lineNo, claim, why: "no such file in the repository" });
      }
      for (const match of line.matchAll(NODE_SCRIPT)) {
        const claim = match[1];
        const path = cleanPath(claim);
        if (path !== null && !exists(path)) errors.push({ file: doc.file, line: lineNo, claim: `node ${claim}`, why: "no such script" });
      }
      for (const match of line.matchAll(COMMAND)) {
        const claim = match[1];
        if (!commands.has(claim)) errors.push({ file: doc.file, line: lineNo, claim, why: "neither naive nor mentura has this command" });
      }
      for (const match of line.matchAll(EE)) {
        const claim = match[1];
        if (!decisions.has(claim)) errors.push({ file: doc.file, line: lineNo, claim, why: "no decision file docs/decisions/" + claim + ".json" });
      }
    });
    if (!sawPlan && !sawFile) {
      warnings.push({ file: doc.file, line: 1, claim: doc.file, why: "lists no file this design would update and has no plan heading" });
    }
  }
  return { errors, warnings };
}

function opt(name: string): string {
  const at = process.argv.indexOf(name);
  return at >= 0 ? process.argv[at + 1] ?? "" : "";
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dash = process.argv.indexOf("--");
  const files = (dash >= 0 ? process.argv.slice(dash + 1) : []).filter((file) => file !== "");
  const labels = opt("--labels").split(/\s+/).filter((label) => label !== "");
  const actor = opt("--actor");
  const gate = gateFor(files, labels, actor);
  process.stdout.write(`docs_only=${gate.docsOnly ? "true" : "false"}\nlabel=${gate.label}\nsite=${gate.site ? "true" : "false"}\n`);
}
