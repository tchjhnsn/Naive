// external-relationships/intake as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// intake.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What has moved from prose into code since: whether
// anyone holds the venture besides its founders is a rule over the cap table and the investor records, so the first
// update is a step to consider with a test. The other two `when`s each turn on what the founder means to do, which
// no record holds, so they stay sentences.

import { Effect } from "effect";
import { consider, generate, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { atOrAfter, phaseOf } from "../../../engine/workflow-facts.ts";
import { holdersBesidesFounders } from "../holders.ts";

/** The venture owes somebody an update: it is at Scale or later, or somebody besides its founders holds it. */
export const owesAnUpdate = Effect.fn("owesAnUpdate")(function* (ctx: StepContext) {
  const phase = yield* phaseOf(ctx.dir);
  if (atOrAfter(phase, "scale")) return { holds: true, why: `the business is in ${phase}, which is Scale or later` };
  const held = yield* holdersBesidesFounders(ctx.dir);
  if (held.length) return { holds: true, why: `${held.length} hold${held.length === 1 ? "s" : ""} the venture besides its founders: ${held.join("; ")}` };
  return { holds: false, why: `the business is in ${phase ?? "no phase"}, before Scale, and nobody holds equity, a SAFE or a note besides its founders` };
});

export default workflow({
  id: "intake",
  function: "external-relationships",
  title: "Learn the venture's investors and raise",
  goal: "Everyone who holds equity or has talked about investing is a record, the raise is drafted or declared absent, and every metric investors will see names the record it comes from.",
  measures: ["learning"],
  trigger: { kind: "intake" },
  requires: { records: ["foundation/problem", "foundation/goals"], meetings: ["strategy/intake"] },
  reads: ["venture", "investors", "investor-relations/raises", "investor-relations/updates", "governance/ownership", "purpose/money/summary"],
  steps: [
    generate("read-what-exists", { do: "Read the investor, raise, update and ownership records, and list what is missing, most needed first." }),
    consider(person("ask-investors", { do: "Ask who already holds equity, a SAFE or a note, and who the founder has talked to about investing, and record one investor record each.", ask: true, writes: ["investors/[id]"] }), { why: "Each holder of equity, a SAFE or a note needs a record.", when: "Anyone already holds equity, a SAFE or a note, or the founder has talked to someone about investing." }),
    consider(person("ask-raise", { do: "Ask whether the venture is raising or means to, and if so draft the raise with its ask, milestone and stop date for the founder to decide.", skill: "fundraise", ask: true, writes: ["investor-relations/raises/[id]"], raises: ["strategy-or-constitution"] }), { why: "A raise needs its ask, milestone and stop date before anyone is asked.", when: "The business is in Scale or later, or the founder is raising or means to." }),
    person("ask-metrics", { do: "Ask which metrics investors should see every month, and find the record each comes from.", ask: true }),
    consider(person("draft-first-update", { do: "If anyone holds equity or a SAFE, draft the first investor update for the founder to approve and send.", skill: "stakeholder-update", writes: ["investor-relations/updates/[id]"], raises: ["public-commitment"] }), { why: "People who hold equity or a SAFE expect regular updates.", when: "The business is in Scale or later, or anyone holds equity or a SAFE." }, owesAnUpdate),
    generate("summarize", { do: "Summarize for the strategy lead: investors, the raise if any, and the next outreach in order.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "nothing-sent-unapproved", kind: "review", check: "Is every update and material still a draft or approved by a person, and does every metric cite its source record?", reviewer: "strategy-lead" },
  ],
});
