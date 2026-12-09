// marketing-and-sales/campaign-daily-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// campaign-daily-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What moved from prose into code: counting the leads
// and the replies since the campaign opened, by channel, is arithmetic over the opportunities and the open campaign
// time box. The comparison the step asks for is the counts set beside the campaign's goal, because that goal is one
// sentence a person wrote and nothing parses a pace out of it; whether the campaign is falling short is judged in
// propose-change, which is where the step that acts on it already sits.

import { Effect } from "effect";
import { opportunities } from "../workflow-records.ts";
import { openBox } from "../../../engine/due.ts";
import { readTimeBoxes } from "../../../engine/time-box-exit.ts";
import { now } from "../../../platform/clock.ts";
import { code, generate, judge, workflow, type StepContext } from "../../../engine/workflow-module.ts";

/** The leads and the replies since the open campaign opened, by channel, set beside the campaign's goal. */
export const countResponses = Effect.fn("countResponses")(function* (ctx: StepContext) {
  const at = now().toISOString();
  const all = yield* readTimeBoxes(ctx.dir);
  const covering = openBox(all, ctx.workflow, at, "campaign");
  // openBox answers with the part of a time box it reads, so the record itself is looked up again for its goal.
  const box = covering ? all.find((b) => b.id === covering.id) : undefined;
  if (!box) return { ok: false, why: `no campaign time box covering ${ctx.workflow} is open on ${at.slice(0, 10)}, so there is no campaign to count leads since` };
  const since = box.starts;
  const leads = (yield* opportunities(ctx.dir)).filter((o) => o.created >= since);
  const replied = leads.filter((o) => o.first_response);
  const byChannel = new Map<string, { leads: number; replied: number }>();
  for (const o of leads) {
    const key = o.channel ?? "no channel recorded";
    const seen = byChannel.get(key) ?? { leads: 0, replied: 0 };
    byChannel.set(key, { leads: seen.leads + 1, replied: seen.replied + (o.first_response ? 1 : 0) });
  }
  // Sorted by code point rather than by locale, so the sentence reads the same whatever locale the run has.
  const channels = [...byChannel.keys()].toSorted().map((k) => {
    const v = byChannel.get(k) ?? { leads: 0, replied: 0 };
    return `${k} ${v.leads} lead${v.leads === 1 ? "" : "s"}, ${v.replied} answered`;
  });
  const goal = box.goal ? `the campaign's goal is "${box.goal}"` : "the campaign records no goal to set them against";
  return {
    ok: true,
    why: `since the campaign ${box.id} opened on ${since.slice(0, 10)}: ${leads.length} lead${leads.length === 1 ? "" : "s"}, ${replied.length} answered${channels.length ? `, by channel ${channels.join("; ")}` : ""}. Beside them, ${goal}`,
  };
});

export default workflow({
  id: "campaign-daily-review",
  function: "marketing-and-sales",
  title: "Review an open campaign each day",
  goal: "Every lead the open campaign brought in has an opportunity and a reply sent or drafted, and the campaign is compared with the pace its goal needs.",
  measures: ["revenue", "usage_or_adoption"],
  trigger: { kind: "schedule", cadence: "daily", during: "campaign" },
  reads: ["operations/time-box/[id]", "sales/opportunities", "foundation/icp", "governance/publication-policy"],
  steps: [
    code("count-responses", { do: "Count the leads and replies that came in since the campaign started, by channel, and compare them with the campaign's goal.", skill: "pipeline-review" }, countResponses),
    judge("screen-leads", { do: "Screen each new lead with no first response: is it a prospective buyer, and does it ask for an answer right away.", judge: { questions: "packages/naive/src/engine/lead-screen.questions.json", detector: "lead-screen" } }),
    generate("answer-leads", { do: "For each new lead with no first response that the screen did not screen out, write the opportunity and draft the reply for the founder to send.", skill: "pipeline-review", writes: ["sales/opportunities/[id]"], raises: ["public-commitment"] }),
    generate("propose-change", { do: "When responses fall short of the goal's pace, propose to the growth lead one change to the message or the channel for tomorrow.", raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-lead-answered", kind: "review", check: "Does every lead that came in during the campaign have an opportunity and a reply sent or drafted?", reviewer: "growth-lead" },
  ],
});
