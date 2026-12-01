#!/usr/bin/env node
// Checks that a venture's workflow runs prove what they claim (EE-227, packages/naive/src/engine/run-proof.ts). For
// each workflow the venture's run log names, and for each subject of a workflow that runs once per thing, the latest
// finished run must verify: every step proven by provenance
// lines it wrote under its own session, in its window, through the router, with its bytes in the blob store, or
// considered or reasoned where the step allows it. An older run that does not verify is reported and does not fail,
// because a later run has replaced it. A venture with no run log passes.
//
// It also checks the run log's hash chain (packages/naive/src/platform/run-chain.ts): a run line rewritten, removed or put
// in between after it was written fails the check, wherever it sits. Lines written before the chain began are counted
// and pass.
//
//   node packages/naive/src/checks/check-runs.ts <venture dir> [--json]
//
// Exit 0 when every latest run verifies and the chain holds, 1 when either fails, 2 when the logs cannot be read.

import { Effect } from "effect";
import { runMain } from "../core/effect/run.ts";
import { readRuns } from "../engine/due.ts";
import { chainText, checkRunChain } from "../platform/run-chain.ts";
import { runText, verifyRuns, type RunCheck } from "../engine/run-proof.ts";

/**
 * The latest finished run of each workflow, and the older ones. A workflow that runs once per thing (`subject`) is
 * counted per subject, so one experiment's verified run never stands for another's. Pure.
 */
export function latestRuns(all: readonly RunCheck[]): { latest: RunCheck[]; older: RunCheck[] } {
  const done = all.filter((r) => r.verdict !== "not-finished");
  const last = new Map<string, RunCheck>();
  for (const r of done) last.set(r.for ? `${r.workflow}#${r.for}` : r.workflow, r);
  const latest = [...last.values()];
  return { latest, older: done.filter((r) => !latest.includes(r)) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith("--"));
  if (!dir) { console.error("usage: node packages/naive/src/checks/check-runs.ts <venture dir> [--json]"); process.exit(2); }
  await runMain(Effect.map(Effect.all([verifyRuns(dir), readRuns(dir)]), ([all, lines]) => {
    const { latest, older } = latestRuns(all);
    const failing = latest.filter((r) => r.verdict !== "verified");
    const chain = checkRunChain(lines);
    if (args.includes("--json")) console.log(JSON.stringify({ ok: !failing.length && chain.ok, latest, older: older.map((r) => ({ run: r.run, workflow: r.workflow, ...(r.for ? { for: r.for } : {}), verdict: r.verdict })), chain }, null, 2));
    else {
      if (!chain.ok || chain.chained || chain.before_chain) console.log(chainText(chain));
      for (const r of failing) console.log(runText(r));
      const stale = older.filter((r) => r.verdict !== "verified").length;
      console.log(failing.length
        ? `${failing.length} of ${latest.length} latest runs do not prove what they claim`
        : `${latest.length} latest runs prove what they claim${stale ? ` (${stale} older runs do not, and later runs replaced them)` : ""}`);
    }
    if (failing.length || !chain.ok) process.exitCode = 1;
  }));
}
