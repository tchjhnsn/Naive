// external-relationships/12-3-2-report-audit-findings as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 12-3-2-report-audit-findings.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What has moved from prose into code since: whether
// anyone outside the founders reads a findings report is a rule over the board record and the investor records.
// Which investor agreement gives information rights is in no record, so the test says the step is not needed only
// when there is no board seat and no investor at all, which settles it for a venture that has neither.

import { Effect } from "effect";
import { consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { readRecord, recordsUnder } from "../../../engine/workflow-facts.ts";
import type { Board, DataMaster } from "../../../records/types/records.d.ts";

/** Somebody outside the founders reads a findings report: the venture has a board seat, or it has an investor. */
export const readsTheFindings = Effect.fn("readsTheFindings")(function* (ctx: StepContext) {
  const seats = ((yield* readRecord<Board>(ctx.dir, "governance/board.json"))?.boards ?? []).flatMap((b) => b.seats.map((s) => `${b.id}/${s.id}`));
  if (seats.length) return { holds: true, why: `the venture has ${seats.length} board seat${seats.length === 1 ? "" : "s"}: ${seats.join(", ")}` };
  const investors = (yield* recordsUnder<DataMaster>(ctx.dir, "investors")).map(({ record }) => record.id);
  if (investors.length) return { holds: true, why: `the venture has ${investors.length} investor record${investors.length === 1 ? "" : "s"}: ${investors.join(", ")}, one of which may hold information rights` };
  return { holds: false, why: "the venture has no board seat and no investor record, so nobody outside the founders reads a findings report" };
});

export default workflow({
  id: "12-3-2-report-audit-findings",
  function: "external-relationships",
  process: "12.3.2",
  title: "Report audit findings",
  goal: "Every audit or review finding since the last board report is on one page with what was checked, what failed, who owns the fix and its date, ordered by the cost of doing nothing, and the board hears it from the venture before it hears it elsewhere.",
  measures: ["compliance_met", "learning"],
  trigger: { kind: "request" },
  requires: { meetings: ["external-relationships/intake"] },
  reads: ["governance/board", "evidence", "legal/risks", "legal/obligations", "operations/handoff", "investor-relations/updates", "decisions/*"],
  steps: [
    person("collect-the-findings", { do: "Read the evidence records, the risk register and the obligations register and list every finding since the last board report, what was checked, what failed, the date it was found and who owns the fix, and ask the founder for any audit or review the records do not hold.", skill: "manage-relations-with-board-of-directors", ask: true, writes: ["operations/handoff/[id]"] }),
    generate("rate-each-finding", { do: "For each finding write what it costs if nothing changes and what the fix costs, taking the likelihood and impact ranges from the risk register where it holds them, order them by the cost of doing nothing, and soften nothing.", skill: "manage-relations-with-board-of-directors", writes: ["operations/handoff/[id]"] }),
    consider(generate("draft-the-report", { do: "Draft the update for the board audience whose lowlights are the findings in that order, each with its owner and the date its fix is due, and whose asks are only the decisions the board itself must take.", skill: "manage-relations-with-board-of-directors", writes: ["investor-relations/updates/[id]"] }), { why: "A board that hears a finding from the venture first can still help with it.", when: "The venture has a board record with at least one seat, or an investor whose agreement gives information rights." }, readsTheFindings),
    consider(person("ask-to-send", { do: "Raise the decision for the founder to approve and send the findings report, and set its status to sent only after the founder has sent it, with the date.", skill: "manage-relations-with-board-of-directors", writes: ["decisions/*", "investor-relations/updates/[id]"], raises: ["public-commitment"] }), { why: "Nothing goes to a board without the founder approving the exact words.", when: "A findings report has been drafted." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-relations-with-board-of-directors", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each unfixed finding bears on and add it there as evidence, and propose to the strategy lead which finding to fix first, worst cost of doing nothing first.", skill: "manage-relations-with-board-of-directors", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "findings-owned-and-ordered", kind: "review", check: "Does every finding name what was checked, what failed, its owner and the date the fix is due, and are they ordered by the cost of doing nothing?", reviewer: "strategy-lead" },
  ],
});
