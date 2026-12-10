// Writes docs/design/README.md from the title and date of each Markdown file under docs/design/.
//
//   node scripts/design-index.ts           rewrite the index
//   node scripts/design-index.ts --check   exit 1 when the committed index differs, writing nothing
//
// The title is the first heading. The date is the YYYY-MM-DD in the file name, else the created
// field of a leading frontmatter block. Handoffs and checked models are their own groups. Every
// other file is grouped by month. A rerun writes the same bytes.

import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { CannotRun } from "../packages/naive/src/core/effect/errors.ts";
import { VentureFs } from "../packages/naive/src/core/effect/fs.ts";
import { out } from "../packages/naive/src/core/effect/print.ts";
import { runMain } from "../packages/naive/src/core/effect/run.ts";

const DIR = "docs/design";
const INDEX = `${DIR}/README.md`;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export interface DesignDoc {
  readonly path: string;
  readonly title: string;
  readonly date: string | null;
  readonly group: "Handoffs" | "Checked models" | "Dated designs";
}

const DATE = /(20\d{2}-\d{2}-\d{2})/;

/** The title, the date, and the group of one design file. Pure. */
export function designDoc(path: string, text: string): DesignDoc {
  const base = path.slice(path.lastIndexOf("/") + 1);
  const front = text.startsWith("---\n") ? text.slice(4, text.indexOf("\n---\n")) : "";
  const body = front ? text.slice(text.indexOf("\n---\n") + 5) : text;
  const heading = body.split("\n").find((line) => line.startsWith("# "));
  const created = /^created:\s*(\d{4}-\d{2}-\d{2})/m.exec(front);
  const named = DATE.exec(base);
  const date = named?.[1] ?? created?.[1] ?? null;
  const group = path.includes("/models/") ? "Checked models"
    : base.startsWith("HANDOFF_") || base.startsWith("CLAUDE_HANDOFF") ? "Handoffs"
    : "Dated designs";
  return { path, title: heading ? heading.slice(2).trim() : base, date, group };
}

const byDate = (a: DesignDoc, b: DesignDoc): number => {
  const ad = a.date ?? "";
  const bd = b.date ?? "";
  if (ad !== bd) return ad < bd ? 1 : -1;
  return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
};

const link = (doc: DesignDoc): string => {
  const rel = doc.path.slice(`${DIR}/`.length);
  const when = doc.date ? `${doc.date} ` : "";
  return `- ${when}[${doc.title}](./${rel})`;
};

const monthOf = (date: string): string => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

/** The index page. Pure, so a rerun is the same bytes. */
export function renderIndex(docs: readonly DesignDoc[]): string {
  const handoffs = docs.filter((d) => d.group === "Handoffs").sort(byDate);
  const models = docs.filter((d) => d.group === "Checked models").sort(byDate);
  const dated = docs.filter((d) => d.group === "Dated designs").sort(byDate);
  const months: string[] = [];
  for (const doc of dated) {
    const label = doc.date ? monthOf(doc.date) : "Undated";
    if (!months.includes(label)) months.push(label);
  }
  const monthBlocks = months.map((label) => {
    const rows = dated.filter((d) => (d.date ? monthOf(d.date) : "Undated") === label).map(link);
    return `### ${label}\n\n${rows.join("\n")}`;
  });
  const sections = [
    handoffs.length ? `### Handoffs\n\n${handoffs.map(link).join("\n")}` : "",
    ...monthBlocks,
    models.length ? `### Checked models\n\n${models.map(link).join("\n")}` : "",
  ].filter((s) => s !== "");
  return `# Design

Up: [Naive](../../README.md)

## What this is

Dated designs, handoffs, and the reports of checked models. A dated design records what was true when it was written. The living docs are the READMEs, \`AGENTS.md\`, and each \`SKILL.md\`.

This index lists ${docs.length} files: ${dated.length} dated designs, ${handoffs.length} handoffs, and ${models.length} model reports.

\`\`\`mermaid
flowchart TD
  Index[docs/design index] --> Handoffs
  Index --> Dated[Dated designs by month]
  Index --> Models[Checked models]
\`\`\`

## Where things are

${sections.join("\n\n")}

## Run and test

- \`node scripts/design-index.ts\` rewrites this page from each file's title and date.
- \`node scripts/design-index.ts --check\` exits 1 when this page is not that render.

## How it connects

- Called by: a person regenerating the index after a design is added.
- Calls: nothing. The page is a list of links.
`;
}

const root = fileURLToPath(new URL("..", import.meta.url));

const designIndex = Effect.fnUntraced(function* (check: boolean): Effect.fn.Return<void, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const tree = yield* fs.listTree(join(root, DIR)).pipe(Effect.mapError((e) => new CannotRun({ message: `${DIR}: ${e.message}`, cause: e })));
  const paths = tree.filter((p) => p.endsWith(".md") && p !== "README.md").sort();
  const docs: DesignDoc[] = [];
  for (const rel of paths) {
    const text = yield* fs.readText(join(root, DIR, rel)).pipe(Effect.mapError((e) => new CannotRun({ message: `${DIR}/${rel}: ${e.message}`, cause: e })));
    docs.push(designDoc(`${DIR}/${rel}`, text));
  }
  const text = renderIndex(docs);
  const file = join(root, INDEX);
  if (check) {
    const committed = (yield* fs.exists(file)) ? yield* fs.readText(file).pipe(Effect.mapError((e) => new CannotRun({ message: `${INDEX}: ${e.message}`, cause: e }))) : "";
    if (committed !== text) return yield* new CannotRun({ message: `${INDEX} is stale: regenerate it with node scripts/design-index.ts` });
    yield* out(`${INDEX} matches the ${docs.length} design docs`);
    return;
  }
  yield* fs.writeText(file, text).pipe(Effect.mapError((e) => new CannotRun({ message: `${INDEX}: ${e.message}`, cause: e })));
  yield* out(`wrote ${INDEX}: ${docs.length} docs`);
});

if (import.meta.url === `file://${process.argv[1]}`) {
  await runMain(designIndex(process.argv.includes("--check")));
}
