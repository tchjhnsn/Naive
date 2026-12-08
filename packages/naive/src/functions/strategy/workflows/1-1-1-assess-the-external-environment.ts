// strategy/1-1-1-assess-the-external-environment as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 1-1-1-assess-the-external-environment.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What has moved from prose into code since: whether
// anything new has been heard since the last run is a rule over the interviews and the competitor signals. Whether
// what was heard names a change in how the customer works or buys is not a rule, so the test only settles the step
// when nothing at all has arrived since the last run; otherwise the agent reads what did. The two code steps write
// the industry record and research public figures, so they keep their engine.

import { Effect } from "effect";
import { VentureFs, readJson } from "../../../core/effect/fs.ts";
import { ventureFile } from "../../../core/venture-paths.ts";
import { code, consider, generate, judge, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { lastFinished, recordsUnder } from "../../../engine/workflow-facts.ts";
import type { ValidationInterview } from "../../../records/types/records.d.ts";

/** Something has been heard from the market since the last finished run: an interview, or a competitor signal. */
export const heardSinceLastRun = Effect.fn("heardSinceLastRun")(function* (ctx: StepContext) {
  const since = (yield* lastFinished(ctx))?.slice(0, 10) ?? null;
  const interviews = (yield* recordsUnder<ValidationInterview>(ctx.dir, "validation/interviews"))
    .map(({ record }) => record)
    .filter((i) => since === null || (typeof i.at === "string" && i.at.slice(0, 10) > since));
  if (interviews.length) return { holds: true, why: `${interviews.length} interview${interviews.length === 1 ? "" : "s"} ${since ? `since the last finished run on ${since}` : "so far"}: ${interviews.map((i) => i.id).join(", ")}` };
  const fs = yield* VentureFs;
  const root = ventureFile(ctx.dir, "competitors");
  const seen: string[] = [];
  if (yield* fs.exists(root)) {
    for (const name of (yield* fs.list(root)).toSorted()) {
      const file = `${root}/${name}/signals.json`;
      if (!(yield* fs.exists(file))) continue;
      const s = yield* readJson(file).pipe(Effect.orElseSucceed((): unknown => null));
      const last = s !== null && typeof s === "object" && "last_seen" in s && typeof s.last_seen === "string" ? s.last_seen : null;
      if (last && (since === null || last > since)) seen.push(`${name} (last seen ${last})`);
    }
  }
  if (seen.length) return { holds: true, why: `competitor signals ${since ? `since the last finished run on ${since}` : "so far"}: ${seen.join(", ")}` };
  return { holds: false, why: since ? `no interview and no competitor signal has arrived since the last finished run on ${since}` : "the venture holds no interview and no competitor signal" };
});

export default workflow({
  id: "1-1-1-assess-the-external-environment",
  function: "strategy",
  process: "1.1.1",
  title: "Assess the external environment",
  goal: "The venture has a current, cited picture of who else serves its customer, what the customer does instead, and the industry conditions it is betting on, and every finding is attached to the decision it bears on.",
  measures: ["learning"],
  trigger: { kind: "request" },
  requires: { meetings: ["strategy/intake"] },
  reads: ["venture", "decisions/*", "foundation/problem", "foundation/icp", "industries", "markets", "product", "purpose/competitor", "purpose/competitor-signals", "identity/venture-anatomy/industry", "validation/interviews"],
  steps: [
    generate("identify-competitors", { do: "Read the problem record and each customer profile, then list every company that serves the same customer with an offering that could replace the venture's, and write one competitor record each with its domain, offering, who it is for, its published price and every public source with the date you read it.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.1.1", writes: ["purpose/competitor/[id]"] }),
    generate("analyze-and-evaluate-competition", { do: "For each competitor that bears on an open decision, fill its record's does and does_not against the venture's product as `product` describes it today, mark every claim that rests only on the competitor's own words, and write the industry record's rivalry cell from how many of them chase the same customer.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.1.2", writes: ["purpose/competitor/[id]", "industries/[id]"] }),
    generate("identify-alternatives", { do: "List what the customer does today in place of the venture's offering, a spreadsheet, a person hired and doing nothing included, from the interview records, write each as a competitor record of kind alternative, and mark as a guess every one no interview names.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.1.3", writes: ["purpose/competitor/[id]"] }),
    generate("identify-economic-trends", { do: "Read public figures for what this customer spends and what it costs a new entrant to reach them, and write the industry record's buyer_power, capital_intensity and time_to_revenue_days cells with the status known or estimated, the source and the date each value was true.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.1.4", writes: ["industries/[id]"] }),
    generate("identify-political-and-regulatory-factors", { do: "List the laws, licences, filings and standards that bear on selling this offering to this customer in this place, write the industry record's regulation cell as none, light, licensed or heavy with the source behind it, and open a handoff to risk and compliance for anything that reads as an obligation the venture has not met rather than a fact about the industry.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.1.5", writes: ["operations/handoff/[id]", "industries/[id]"] }),
    consider(generate("identify-environmental-factors", { do: "Write what the venture's and its customers' operations do to energy, materials and waste where a buyer, a lender, a supplier or a regulator asks about it, cite the source for each claim, and put the result on the handoff as evidence, because no record type holds it.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.1.6" }), { why: "A buyer, a lender or a regulator can make an environmental answer a condition of sale, and inventing one later is worse than writing it now.", when: "A customer, a channel, a lender or a regulator has asked the venture about it." }),
    consider(judge("identify-environmental-factors-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }), { why: "A buyer, a lender or a regulator can make an environmental answer a condition of sale, and inventing one later is worse than writing it now.", when: "A customer, a channel, a lender or a regulator has asked the venture about it." }),
    consider(generate("identify-social-and-cultural-changes", { do: "Name the changes in how this customer works, buys and talks about the problem that would make the venture's offering more or less wanted, cite an interview or a public source for each, and put them on the handoff as evidence with the ones that only repeat the founder's hunch marked as such.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.1.7" }), { why: "A shift in how the customer works can end a product that still works, and it shows up in interviews before it shows up in revenue.", when: "An interview or a competitor signal since the last run names a change in how the customer works or buys." }, heardSinceLastRun),
    consider(judge("identify-social-and-cultural-changes-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }), { why: "A shift in how the customer works can end a product that still works, and it shows up in interviews before it shows up in revenue.", when: "An interview or a competitor signal since the last run names a change in how the customer works or buys." }, heardSinceLastRun),
    code("assess-new-technologies", { do: "List the technologies that could build this offering more cheaply, replace it outright or become a dependency, and write the industry record's clockspeed and threat_of_substitutes cells with the evidence and date behind each.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.1.8", writes: ["industries/[id]"] }),
    code("analyze-demographics", { do: "Count how many of the chosen customer profile exist, where they are and how fast that number is changing, from public figures only, and put the count and its source on the handoff, raising a decision when the number cannot support the goals the venture has written.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.1.9", raises: ["strategy-or-constitution"] }),
    consider(generate("evaluate-intellectual-property", { do: "List the patents, marks and licences the venture holds or would infringe and the ones competitors hold, write the industry record's threat_of_entrants cell from how far that keeps a new entrant out, and hand anything that looks like infringement to risk and compliance without judging it yourself.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.1.10", writes: ["operations/handoff/[id]", "industries/[id]"] }), { why: "A name or a method the venture cannot use is cheap to find now and expensive to find after launch.", when: "The venture is about to commit to a name, a method or a market where a competitor holds registered rights." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "For each finding, name the open decision or goal it confirms or changes, add it there as evidence with its source, and recommend to the strategy lead which part of the environment to look at next.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "environment-cited-and-dated", kind: "review", check: "Does every competitor record and every industry cell written in this run carry a public source, the date it was read and a status of known or estimated, with nothing written from memory?", reviewer: "strategy-lead" },
  ],
});
