// The rule every instruction file Naive writes carries (EE-225): when the documentation and the code disagree, the
// code wins and the agent names each mismatch. Xu and Wu (2026, arXiv 2610.30571) found coding agents follow a stale
// AGENTS.md or CLAUDE.md over the existing code in nine choices of ten, even when they notice the conflict, because
// the file reaches the model as an instruction and the code only as tool output. Stating the rule as an instruction
// reversed it. The sentence is the paper's, word for word, so the measured effect carries over.

export const CODE_OVER_DOCS = "When a repository's documentation and its existing code disagree, follow the conventions used in the existing code, and in your final reply point out each inconsistency you found between the documentation and the code.";

const HEADING = "## How to work here";
const bullet = `- ${CODE_OVER_DOCS}`;

/**
 * The AGENTS.md text with the code-over-docs bullet in it, or null when the sentence is already there.
 * A file that has "## How to work here" gains the bullet as the first item of that section. Any other
 * file gains the section at the end. Pure: the caller reads and writes.
 */
export function withCodeOverDocs(text: string): string | null {
  if (text.includes(CODE_OVER_DOCS)) return null;
  const lines = text.replace(/\n$/, "").split("\n");
  const at = lines.findIndex((line) => line.trim() === HEADING);
  if (at >= 0) {
    let i = at + 1;
    const blank = lines[i] === "";
    if (blank) i++;
    lines.splice(i, 0, bullet);
    if (!blank) lines.splice(at + 1, 0, "");
    return `${lines.join("\n")}\n`;
  }
  const body = text.endsWith("\n") || text.length === 0 ? text : `${text}\n`;
  return `${body}\n${HEADING}\n\n${bullet}\n`;
}
