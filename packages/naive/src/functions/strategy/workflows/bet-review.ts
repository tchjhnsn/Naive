// strategy/bet-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// bet-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What has moved from prose into code since: whether
// there is anything to score is a rule, because a bet carries its prior and its resolution as fields.

import { Effect } from "effect";
import { consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { recordsUnder } from "../../../engine/workflow-facts.ts";
import type { Bet } from "../../../records/types/records.d.ts";

/** A bet carries both a prior and a resolution, so a Brier score can be worked out. */
export const scorableBets = Effect.fn("scorableBets")(function* (ctx: StepContext) {
  const bets = (yield* recordsUnder<Bet>(ctx.dir, "foundation/bets")).map(({ record }) => record);
  const scorable = bets.filter((b) => (b.confidence?.length ?? 0) > 0 && b.resolution);
  if (scorable.length) return { holds: true, why: `${scorable.length} of ${bets.length} bets carry both a prior and a resolution: ${scorable.map((b) => `${b.id} (${b.resolution?.outcome})`).join(", ")}` };
  return { holds: false, why: `none of the ${bets.length} bets carries both a prior and a resolution, so there is nothing to score` };
});

export default workflow({
  id: "bet-review",
  function: "strategy",
  title: "Register a bet, look for evidence against it, and bring the founder the resolution",
  goal: "Every live bet is written in the fixed form for its kind, registered before the search with the founder's own line, date and odds, tested by a pre-registration that names it, attacked by an agent that did not run the search, and either resolved by the founder or open as a decision with the evidence for and against.",
  measures: ["learning"],
  trigger: { kind: "event", route: "foundation/bets" },
  requires: { records: ["foundation/pre-registration"] },
  reads: ["foundation/bets", "foundation/pre-registration", "foundation/goals", "foundation/requirements", "validation/*", "evidence", "decisions/*"],
  steps: [
    generate("read-the-register", { do: "Read every bet with its status, the bets it rests on, the evidence for and against it, the odds on it and the pre-registrations that test it, and list the ones with a hole in them, the ones whose date has arrived and the ones nothing tests." }),
    person("write-the-claim", { do: "Rewrite each bet as one claim in the fixed form for its kind, naming the population, the measure, the comparator, the date and the source, and ask the founder for the line and the date rather than offering either. Leave what they have not given as a gap, split a sentence that joins several claims into several bets, and return a reason given for a bet as a premise of it, not a bet of its own.", skill: "bet-writing", ask: true, writes: ["foundation/bets/[id]"], raises: ["strategy-or-constitution"] }),
    person("pre-register-the-test", { do: "For each bet about to be tested, name the pre-registration that will test it and the bet's place in that plan's tests, so registering the plan fixes the claim the search was written against. The plan itself is written by strategy/intake's pre-register-the-first-test step or by the founder with naive prereg, and only the founder registers either; nothing an agent writes registers anything. A bet with no plan behind it stops here and is raised rather than searched.", skill: "pre-registration", ask: true, raises: ["strategy-or-constitution"] }),
    generate("search-for-and-against", { do: "Run the registered plan's method as it was written, with a set of queries aimed at evidence against, and record every item screened in or out as evidence on the bet with supports true or false, the source and the date it was read, with the counts found, screened and excluded. Append a deviation to the plan for anything done differently, and state the denominator or say it is unknown.", writes: ["foundation/bets/[id]"] }),
    judge("screen-evidence", { do: "Screen each evidence item the search appended to a bet in this run: does it bear on the claim, does it support it, contradict it or say nothing, and does a registered exclusion rule it out.", judge: { questions: "packages/naive/src/engine/bet-screen.questions.json", detector: "bet-screen" } }),
    generate("screen-evidence-write", { do: "For each evidence item the screen flagged, append a correcting entry with what the item shows and the entry it corrects in its note, or raise it to the founder as a decision, never editing or removing an entry and never resolving the bet.", writes: ["foundation/bets/[id]", "decisions/*"] }),
    generate("attack-the-premises", { do: "Attack each bet rather than defend it: run naive lint premises over the register, write the rival claim beside each bet and the observation that would tell them apart, write a pre-mortem that assumes the bet was wrong and says why, and answer each generated question or raise it as a decision. The agent that ran the search does not run this step, because the builder is not the verifier.", writes: ["foundation/bets/[id]", "decisions/*"], raises: ["set-priorities"] }),
    person("bring-the-resolution", { do: "For each bet whose date has arrived, bring the founder the registered claim unchanged, the evidence for and against with its grade, the premise findings still standing, the deviations, and what the record would be resolved as, with the registered claim's outcome and the verdict kept apart. Only the founder resolves a bet (naive bets resolve) and only the founder puts odds on one; a selection rule is never resolved by evidence.", raises: ["continue-or-stop"] }),
    consider(generate("score-the-odds", { do: "Once bets have resolved, report the Brier score of each prior and the mean (naive bets score), with the bets the venture worked to make true reported apart and never as foresight, and say plainly what the score does and does not say about the next bet." }), { why: "A score over several resolved bets is the only check on whether the odds the founder puts on a bet mean anything.", when: "At least one bet has both a prior and a resolved outcome." }, scorableBets),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "register-holds", kind: "conformance", check: "node packages/naive/src/checks/check-bets.ts \"$NAIVE_VENTURE\"" },
    { id: "evidence-against-was-looked-for", kind: "review", check: "Does every bet reviewed in this run name a rival and carry the queries aimed at evidence against it, and is every number in it one the founder set?", reviewer: "strategy-lead" },
  ],
});
