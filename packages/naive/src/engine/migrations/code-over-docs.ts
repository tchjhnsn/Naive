// Migration code-over-docs (framework 0.5.0, EE-225): a venture created before the code-over-docs
// sentence has an AGENTS.md that does not carry it. naive upgrade adds the sentence. A file that
// already has it is left as it is, and a venture with no AGENTS.md is left as it is, because
// init-venture and the rules installer are what create that file.
//
// Every change goes through ctx (packages/naive/src/engine/upgrades.ts).

import { withCodeOverDocs } from "../../core/code-over-docs.ts";

/** The part of the upgrade context this migration uses. */
type Ctx = {
  read(_rel: string): string | null;
  write(_rel: string, _text: string, _opts?: { note?: string }): void;
  note(_msg: string): void;
};

export const id = "code-over-docs";
export const describe = "Adds the code-over-docs sentence to an AGENTS.md that lacks it (EE-225)";

export function apply(_dir: string, ctx: Ctx) {
  const text = ctx.read("AGENTS.md");
  if (text === null) { ctx.note("no AGENTS.md; left as it is"); return; }
  const next = withCodeOverDocs(text);
  if (next === null) { ctx.note("AGENTS.md already carries the code-over-docs sentence"); return; }
  ctx.write("AGENTS.md", next, { note: "added the code-over-docs sentence (EE-225)" });
  ctx.note("AGENTS.md now carries the code-over-docs sentence");
}
