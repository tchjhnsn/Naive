// marketing-and-sales/3-2-4-define-and-manage-channel-strategy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-2-4-define-and-manage-channel-strategy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. One step to consider now carries a test:
// how many channels the venture reaches buyers through is a count of the channel each opportunity records. The
// other three keep their prose `when`, because each turns on something no record holds: whether a chosen channel
// runs through another company, and whether the venture sells through an outlet, a marketplace or an app store.
// No step here is code.

import { Effect } from "effect";
import { opportunities } from "../workflow-records.ts";
import { consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";

/** The venture reaches buyers through more than one channel, counted from the opportunities. */
export const moreThanOneChannel = Effect.fn("moreThanOneChannel")(function* (ctx: StepContext) {
  const named = (yield* opportunities(ctx.dir)).map((o) => (o.channel ?? "").trim()).filter((c) => c.length > 0);
  const channels = [...new Set(named)].toSorted();
  if (channels.length < 2) return { holds: false, why: channels.length ? `every opportunity that names a channel names the same one, ${channels[0]}` : "no opportunity names the channel it came through" };
  return { holds: true, why: `buyers arrive through ${channels.length} channels: ${channels.join(", ")}` };
});

export default workflow({
  id: "3-2-4-define-and-manage-channel-strategy",
  function: "marketing-and-sales",
  process: "3.2.4",
  title: "Define and manage channel strategy",
  goal: "The channels the venture uses to reach each target segment are chosen by the founder, each with its objective, its role in the buyer's path and the capability it needs, and the order to build them in is written down.",
  measures: ["revenue", "usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "foundation/icp", "foundation/constraints", "markets", "customers", "sales/opportunities", "validation/go-to-market", "marketing/sitemap", "marketing/message", "governance/publication-policy", "finance/budget", "people/team-plan", "decisions/*"],
  steps: [
    generate("determine-channels-to-be-supported", { do: "List the channels that could reach each target segment, drop the ones the records show the venture cannot staff or pay for and say why, and record the shortlist with the segment each channel reaches and where the venture's existing opportunities came from.", skill: "develop-marketing-strategy", activity: "3.2.4.1", writes: ["operations/handoff/[id]"] }),
    generate("establish-channel-objectives", { do: "Write for each shortlisted channel the one number it must deliver, such as replies, qualified opportunities or signups per month, the cost per unit that would make it worth keeping, and the date the result is judged.", skill: "develop-marketing-strategy", activity: "3.2.4.2", writes: ["operations/handoff/[id]"] }),
    generate("determine-channel-role-and-fit-with-target-segments", { do: "Say for each channel which step of the buyer's path it serves, becoming aware, evaluating, buying or staying, and which segment it fits, citing the source field of the opportunities that actually arrived through it.", skill: "develop-marketing-strategy", activity: "3.2.4.3", writes: ["operations/handoff/[id]"] }),
    judge("determine-channel-role-and-fit-with-target-segments-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    person("select-channels-for-target-segments", { do: "Bring the founder and the growth lead the shortlist with each channel's objective, cost and fit, ask which three to test now and which to leave, and record their choice; you never pick a channel.", skill: "develop-marketing-strategy", activity: "3.2.4.4", ask: true, raises: ["set-priorities"] }),
    generate("identify-required-channel-capabilities", { do: "List what each chosen channel needs before it can run, such as a page, a list, a tool, a credential or a budget line, and open a handoff to the function that owns each missing piece.", skill: "develop-marketing-strategy", activity: "3.2.4.5", writes: ["operations/handoff/[id]"], raises: ["defer-or-route"] }),
    consider(generate("evaluate-channel-attributes-and-potential-partners", { do: "For a channel that runs through another company, compare the candidates on reach into the segment, cost, terms and who ends up owning the customer relationship, from public sources only, and never contact one yourself.", skill: "develop-marketing-strategy", activity: "3.2.4.6", writes: ["operations/handoff/[id]"] }), { why: "A channel owned by someone else can take the customer relationship with it, and that is hard to undo.", when: "A chosen channel runs through another company, a marketplace or a reseller." }),
    consider(generate("orchestrate-seamless-customer-experience-across-supported-channels", { do: "Write how the same buyer is recognised across the chosen channels: which record holds them, which channel answers first and how fast, what each channel may promise, where a handover happens and what must never be asked twice, and plan the site's part of it in the sitemap.", skill: "develop-marketing-strategy", activity: "3.2.4.7" }), { why: "A buyer who tells the venture the same thing twice, or hears two different promises, stops trusting it.", when: "The venture reaches buyers through more than one channel." }, moreThanOneChannel),
    generate("develop-and-manage-execution-roadmap", { do: "Put the chosen channels in the order they will be built, with what each needs first, who does it, the date it starts and the test that decides whether it continues, and recommend the order to the growth lead.", skill: "develop-marketing-strategy", activity: "3.2.4.8", writes: ["operations/handoff/[id]"], raises: ["set-priorities"] }),
    consider(generate("define-and-manage-channel-store-format-strategy", { do: "Describe each place the venture appears as a storefront, such as an app store listing, a marketplace page or a physical outlet, say what it shows and what it may not, and record the listing or page in the sitemap.", skill: "develop-marketing-strategy", activity: "3.2.4.9" }), { why: "A storefront is a page the venture does not control, and what it shows there is a public commitment.", when: "The venture sells through a physical outlet, a marketplace or an app store." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-marketing-strategy", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add each channel's objective, cost and result to the decision it bears on as evidence, and tell the growth lead which channel to stop and which to keep, cheapest qualified opportunity first.", skill: "develop-marketing-strategy", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "channels-chosen-and-bounded", kind: "review", check: "Does every channel the venture is testing have one number it must deliver, a date it is judged on and a named segment, and did the founder choose it?", reviewer: "growth-lead" },
  ],
});
