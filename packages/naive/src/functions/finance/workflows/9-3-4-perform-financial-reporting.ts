// finance/9-3-4-perform-financial-reporting as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-3-4-perform-financial-reporting.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// Two steps to consider carry a test, because their `when` names a record: the board statements read the board
// record, and the filings read the holders in the ownership record and the filing obligations. Every other step
// keeps the engine the JSON declared and carries no body, because its sentence either writes a record, which a
// code body may not do, or states a fact no record of this business holds.

import { Effect } from "effect";
import { consider, generate, judge, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { readRecord, recordsIn } from "../workflow-rules.ts";
import type { Board, Obligation, Ownership } from "../../../records/types/records.d.ts";

/** A holder of equity who is not of the venture: an investor, an advisor, or anyone else it does not employ. */
const OUTSIDE = new Set(["investor", "advisor", "other"]);

/** The test of "the venture has a board recorded in its board record". */
export const hasABoard = Effect.fn("hasABoard")(function* (ctx: StepContext) {
  const record = yield* readRecord<Board>(ctx.dir, "governance/board.json");
  const boards = Array.isArray(record?.boards) ? record.boards : [];
  if (!boards.length) return { holds: false, why: "the board record holds no board, so no board reads these statements" };
  const named = boards.map((b) => `${b.id} (${b.kind}, ${b.seats.length} seat${b.seats.length === 1 ? "" : "s"})`).join(", ");
  return { holds: true, why: `the board record holds ${boards.length} board${boards.length === 1 ? "" : "s"}: ${named}` };
});

/** The test of "the venture has outside shareholders or a filing obligation recorded in its legal obligations". */
export const outsideHoldersOrAFiling = Effect.fn("outsideHoldersOrAFiling")(function* (ctx: StepContext) {
  const ownership = yield* readRecord<Ownership>(ctx.dir, "governance/ownership.json");
  const outside = (Array.isArray(ownership?.holders) ? ownership.holders : []).filter((h) => OUTSIDE.has(h.kind));
  const filings = (yield* recordsIn<Obligation>(ctx.dir, "legal/obligations"))
    .map((o) => o.record)
    .filter((o) => o.kind === "filing" && o.status !== "not-applicable");
  const found = [
    outside.length ? `${outside.length} holder${outside.length === 1 ? "" : "s"} who are not of the venture (${outside.map((h) => `${h.id}, ${h.kind}`).join("; ")})` : "",
    filings.length ? `${filings.length} filing obligation${filings.length === 1 ? "" : "s"} (${filings.map((o) => o.id).join(", ")})` : "",
  ].filter(Boolean);
  if (found.length) return { holds: true, why: `the business records ${found.join(" and ")}` };
  return { holds: false, why: "every holder in the ownership record is of the venture and no obligation is a filing, so nothing is owed to anyone outside it" };
});

export default workflow({
  id: "9-3-4-perform-financial-reporting",
  function: "finance",
  process: "9.3.4",
  title: "Perform financial reporting",
  goal: "The period's statements and the one-page money report are written from the reconciled records with every figure citing its source, and anything that must leave the venture is prepared for the founder to send.",
  measures: ["cost_or_time_saved", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["finance/spend", "finance/budget", "money", "purpose/money/summary", "governance/ownership", "governance/board", "investors", "investor-relations/updates", "foundation/goals", "product", "customers", "legal/obligations"],
  steps: [
    generate("unit-statements", { do: "Draft the period's income statement, balance sheet and cash flow from the reconciled accounts, the spend register and the budget, each line citing the records behind it and each estimate marked as an estimate.", skill: "perform-general-accounting-and-reporting", activity: "9.3.4.1" }),
    judge("unit-statements-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    consider(generate("consolidated-statements", { do: "Draft the combined statements across the entities with the transactions between them removed, and show each entity's own figures beside the combined ones.", skill: "perform-general-accounting-and-reporting", activity: "9.3.4.2" }), { why: "Combined statements are the only view that shows what the whole venture earned and owes.", when: "The venture has more than one legal entity whose results are reported together." }),
    generate("management-reporting", { do: "Write the one-page money report for the founder and the finance lead, cash, burn, runway, revenue and margin with what changed since last period, the reason for each move and the goal it bears on, and put its figures into the money summary. Set source to records and as_of to the time you write it, and leave synced_at out, since it is only for a summary that came from a sync.", skill: "perform-general-accounting-and-reporting", activity: "9.3.4.3", writes: ["purpose/money/summary"] }),
    consider(generate("cost-management-reporting", { do: "Report cost by category and by product across the whole venture, each figure set against its budget line with the variance named and explained.", skill: "perform-general-accounting-and-reporting", activity: "9.3.4.4" }), { why: "Cost by product against its budget line is where an overrun shows up before the bank balance does.", when: "The venture reports costs for more than one product, line of business or entity." }),
    consider(generate("board-statements", { do: "Prepare the statements and notes a board meeting needs from the period's reports, say plainly which figures are unaudited, and hand them to the founder to circulate.", skill: "perform-general-accounting-and-reporting", activity: "9.3.4.5" }), { why: "A board reads statements, and unaudited figures must say so.", when: "The venture has a board recorded in its board record." }, hasABoard),
    consider(generate("filings-and-shareholder-reports", { do: "Assemble the figures a quarterly or annual filing or a shareholder report needs with the records behind each, and hand them to the founder and their accountant, who file and sign.", skill: "perform-general-accounting-and-reporting", activity: "9.3.4.6" }), { why: "A filing deadline is one of the few dates the venture cannot renegotiate.", when: "The venture has outside shareholders or a filing obligation recorded in its legal obligations." }, outsideHoldersOrAFiling),
    consider(generate("regulatory-reports", { do: "Assemble each regulatory return the venture owes from the reconciled records, list what is still missing to complete it, and hand it to the founder to submit.", skill: "perform-general-accounting-and-reporting", activity: "9.3.4.7" }), { why: "A regulator's return asks for figures in its own shape, not the venture's.", when: "A regulator requires a financial return from the venture." }),
    consider(generate("legal-and-management-consolidation", { do: "Show the same period on both bases, by legal entity and by the way the venture is actually run, and reconcile the two so the difference is a stated list.", skill: "perform-general-accounting-and-reporting", activity: "9.3.4.8" }), { why: "When the legal entities and the way the venture is run differ, two sets of figures exist and both get quoted.", when: "The venture's legal entities and the way it manages itself do not line up." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the period's report to the open decision each finding bears on, and raise to the finance lead the one thing in the figures that most needs a decision this period.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "statements-cite-records", kind: "review", check: "Does every figure in the period's statements and the one-page report cite the reconciled record it came from, and is everything that leaves the venture sent by the founder?", reviewer: "finance-lead" },
  ],
});
