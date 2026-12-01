// scripts/md-reflow.ts on a fixture holding every shape the reflow must handle: bullets, a nested bullet, a
// table, headings, a fenced code block, inline code spans with a period in them, an abbreviation, an initial,
// and sentences that would otherwise start a list of their own. Asserts the output line by line, that reflowing
// twice changes nothing, that joining each block's lines back with one space gives the input bytes, and that
// --check and --same pass on the reflowed file and fail on text they should refuse.
//
//   node scripts/md-reflow-test.ts
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as path } from "node:path";
import { fileURLToPath } from "node:url";
import { blocks, join, reflow } from "./md-reflow.ts";

const script = fileURLToPath(new URL("md-reflow.ts", import.meta.url));
const ok = (name: string) => console.log(`ok    ${name}`);

const fixture = `# Heading one

A paragraph. Its second sentence moves to its own line.

| Path | Holds |
|---|---|
| \`a.ts\` | One. Two. |

- A bullet. Its second sentence moves. Its third too.
- Code \`x.ts\` here. The span \`one. two\` holds a period. Done.
- An abbreviation, e.g. this one, holds the sentence together.
- Said by W. Edwards Deming. An initial holds too.
- A pin ([a.ts](a.ts#L1-L2)). It still splits.
- A sentence can end in a span \`like this.\` The split still happens.
- A closer (see above.) Next sentence.
- A list marker cannot open a line. - dash after a period.
- A number cannot open a line. 2. not a list.
  - A nested bullet. Its second sentence indents four.

## Heading two

\`\`\`js
const x = 1; // A comment. Another sentence.
\`\`\`

Last paragraph. Done.
`;

const expected = `# Heading one

A paragraph.
Its second sentence moves to its own line.

| Path | Holds |
|---|---|
| \`a.ts\` | One. Two. |

- A bullet.
  Its second sentence moves.
  Its third too.
- Code \`x.ts\` here.
  The span \`one. two\` holds a period.
  Done.
- An abbreviation, e.g. this one, holds the sentence together.
- Said by W. Edwards Deming.
  An initial holds too.
- A pin ([a.ts](a.ts#L1-L2)).
  It still splits.
- A sentence can end in a span \`like this.\`
  The split still happens.
- A closer (see above.)
  Next sentence.
- A list marker cannot open a line. - dash after a period.
- A number cannot open a line. 2. not a list.
  - A nested bullet.
    Its second sentence indents four.

## Heading two

\`\`\`js
const x = 1; // A comment. Another sentence.
\`\`\`

Last paragraph.
Done.
`;

const reflowed = reflow(fixture);
assert.equal(reflowed, expected);
ok("each sentence on its own line, continuations at the content column, headings, tables and code untouched");

// The splits the rules forbid: each line survives whole, so a failure names the rule that broke.
for (const [name, line] of [
  ["an abbreviation does not end a sentence", "- An abbreviation, e.g. this one, holds the sentence together."],
  ["an initial does not end a sentence", "- Said by W. Edwards Deming."],
  ["a period inside an inline code span does not end a sentence", "  The span `one. two` holds a period."],
  ["a continuation line may not start a list", "- A list marker cannot open a line. - dash after a period."],
  ["a continuation line may not start a numbered list", "- A number cannot open a line. 2. not a list."],
  ["a sentence inside a fenced code block is not split", "const x = 1; // A comment. Another sentence."],
  ["a table row is not split", "| `a.ts` | One. Two. |"],
] as [string, string][]) {
  assert.ok(reflowed.split("\n").includes(line), `${name}: ${line}`);
  ok(name);
}

assert.equal(reflow(reflowed), reflowed);
ok("reflowing twice changes nothing");

assert.equal(join(reflowed), fixture);
ok("joining each block's lines with one space gives the input bytes back");

assert.deepEqual(blocks(reflowed), blocks(fixture));
ok("the rendered text is the same text, block for block");

const dir = mkdtempSync(path(tmpdir(), "md-reflow-"));
const doc = path(dir, "doc.md");
const node = (...args: string[]) => spawnSync(process.execPath, [script, ...args], { cwd: dir, encoding: "utf8" });
const git = (...args: string[]) => spawnSync("git", ["-C", dir, "-c", "user.name=test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", ...args], { encoding: "utf8" });
try {
  writeFileSync(doc, fixture);
  git("init", "-q");
  git("add", "doc.md");
  git("commit", "-q", "-m", "fixture");

  assert.equal(node("--check", "doc.md").status, 1);
  ok("--check fails on a file that is not one sentence per line");

  assert.equal(node("doc.md").status, 0);
  assert.equal(readFileSync(doc, "utf8"), expected);
  assert.equal(node("--check", "doc.md").status, 0);
  ok("the writer reflows the file in place, and --check then passes");

  assert.equal(node("doc.md").status, 0);
  assert.equal(readFileSync(doc, "utf8"), expected);
  ok("a second write leaves the file alone");

  assert.equal(node("--same", "HEAD", "doc.md").status, 0);
  ok("--same passes: the reflowed file renders the committed text");

  writeFileSync(doc, expected.replace("Last paragraph.", "Last paragraphs."));
  const changed = node("--same", "HEAD", "doc.md");
  assert.equal(changed.status, 1);
  assert.match(changed.stderr, /block \d+/);
  ok("--same fails and names the block when a word changes");
} finally { rmSync(dir, { recursive: true, force: true }); }

console.log("pass  md-reflow: one sentence per line, the same words, the same rendered text");
