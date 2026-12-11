// naive watch over a business folder: the read-back of a person's edited pages on every tick of the watch, not only
// before it starts (docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 4.2).
//
// The watch loop is the engine's (`watch` in packages/naive/src/engine/unattributed.ts), and the read-back is this
// layer's (`readPagesBack` in ./folders-read.ts), which the engine may not import. So the loop takes the read-back as
// the step it runs ahead of each scan, and this module is where the two meet. An edit made to a page while the watch
// runs is then a write through the router in the person's name before the scan reads the records, never a change
// that nobody explains and a decision filed about it.
//
// `naive watch` runs this for a business on the hidden layout whose folder has been rendered, unless it is given
// --once or --list, which read back once before their one scan as they did before.
//
// Usage:
//   node packages/naive/src/interfaces/watch-folders.ts <venture dir> [--every <duration>] [--json]

import { Duration, Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { runVenture } from "../core/effect/run.ts";
import { nowIso } from "../platform/clock.ts";
import { watch } from "../engine/unattributed.ts";
import { readPagesBack, report, type PagesRead } from "./folders-read.ts";

/** Whether one read did anything worth a line: a page read back, a question refused or a page with no recorded version. */
export const readSomething = (r: PagesRead): boolean => r.read.length > 0 || r.questions.length > 0 || r.unrecorded.length > 0;

/** The read-back as the watch's step before each scan; `said` hears each read that did something. */
export const readBackTick = (dir: string, said: (r: PagesRead) => void) =>
  readPagesBack(dir).pipe(Effect.tap((r) => Effect.sync(() => { if (readSomething(r)) said(r); })));

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const flag = (name: string): string | undefined => { const i = argv.indexOf(name); return i < 0 ? undefined : argv[i + 1]; };
  const [dir] = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--every");
  const json = argv.includes("--json");
  if (!dir) {
    console.error("usage: node packages/naive/src/interfaces/watch-folders.ts <venture dir> [--every <duration>] [--json]");
    process.exit(2);
  }
  await runVenture(dir, Effect.gen(function* () {
    const every = yield* Effect.fromOption(Duration.fromInput((flag("--every") ?? "1 minute") as Duration.Input)).pipe(Effect.mapError(() => new CannotRun({ message: `--every takes a duration such as "30 seconds" or "5 minutes"` })));
    yield* watch(dir, every, (r) => {
      const t = nowIso();
      if (typeof r === "string") console.error(`${t} ${r}`);
      else if (json) console.log(JSON.stringify({ at: t, ...r }));
      else for (const u of r.unattributed.filter((x) => x.filed)) console.log(`${t} ${u.file}: ${u.note}`);
    }, readBackTick(dir, (r) => {
      const t = nowIso();
      if (json) console.log(JSON.stringify({ at: t, read_back: { pages: r.pages, read: r.read.map((x) => ({ page: x.document, written: x.written, refused: x.refused, failed: x.failed })), questions: r.questions, rendered: r.rendered } }));
      else for (const line of report(r)) console.log(`${t} ${line}`);
    }));
  }));
}
