// Tests syncing an append-only log between working copies (packages/naive/src/core/log-sync.ts): the host re-chains a
// copy's own lines keeping what each was, a pull imports another copy's lines once each and never its own, and a line
// whose block was edited is refused. Pure, so it runs with no venture.
//
//   node packages/naive/src/core/log-sync-test.ts

import { lineHash } from "./line-hash.ts";
import { importableLines, lineOriginProblem, ownLinesAfter, rechainLines, type LogLine } from "./log-sync.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail?: unknown) => { console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

/** A copy's own log, chained as the timeline chains it. */
const chain = (bodies: Record<string, unknown>[], start = 1): LogLine[] => {
  let prev = "genesis";
  return bodies.map((b, i) => {
    const fields = { ...b, seq: start + i, timeline_key: `k${start + i}`, prev };
    const hash = lineHash(prev, fields);
    prev = hash;
    return { ...fields, hash };
  });
};

const west = chain([{ workflow: "strategy/intake", outcome: "done", at: "2026-12-08T10:00:00Z" }, { workflow: "products/intake", outcome: "done", at: "2026-12-08T11:00:00Z" }]);
expect("a copy's own lines after a hash are the ones the host lacks", ownLinesAfter(west, west[0]?.hash as string).length === 1 && ownLinesAfter(west, undefined).length === 2);
const host = rechainLines("genesis", west, "wc-west");
expect("the host re-chains a copy's lines onto its own log", host.ok && host.lines.length === 2 && host.lines[1]?.prev === host.lines[0]?.hash);
const lines = host.ok ? host.lines : [];
expect("each re-chained line keeps what it was, and its original hash checks from the line alone", lines.every((l) => lineOriginProblem(l) === null));
expect("a line already re-chained is not re-chained twice", !rechainLines("genesis", lines, "wc-east").ok);
const edited = [{ ...west[0], outcome: "failed" }] as LogLine[];
expect("a line whose hash does not match its content refuses the batch", !rechainLines("genesis", edited, "wc-west").ok);

const east = chain([{ workflow: "finance/intake", outcome: "done", at: "2026-12-08T09:00:00Z" }]);
const plan = importableLines(east, lines, "wc-east");
expect("a pull appends another copy's lines, without their place in the host's chain", plan.append.length === 2 && plan.append.every((l) => !("hash" in l) && !("prev" in l) && "rechained_from" in l));
expect("each appended line's timeline key names its origin, so appending it twice takes one key", plan.keys[0] === `sync:${west[0]?.hash}`);
expect("a copy never imports its own lines", importableLines(west, lines, "wc-west").append.length === 0 && importableLines(west, lines, "wc-west").mine === 2);

// After the import, east's log holds the lines with its own chain; the next pull brings the same lines again.
let prev = east.at(-1)?.hash as string;
const imported: LogLine[] = plan.append.map((b, i) => { const fields = { ...b, seq: 10 + i, timeline_key: plan.keys[i], prev }; const hash = lineHash(prev, fields); prev = hash; return { ...fields, hash }; });
expect("a line imported keeps a block that checks after the timeline gives it this log's place", imported.every((l) => lineOriginProblem(l) === null));
const again = importableLines([...east, ...imported], lines, "wc-east");
expect("a second pull appends nothing twice", again.append.length === 0 && again.held === 2);
const tampered = [{ ...lines[0], outcome: "skipped" }] as LogLine[];
expect("a line whose block no longer names what it was is refused", importableLines(east, tampered, "wc-east").refused.length === 1);
expect("a line with no block is refused, because nothing proves where it came from", importableLines(east, west, "wc-east").refused.length === 2);

if (failed) { console.log(`\n${failed} failing`); process.exit(1); }
console.log("\nall passing");
