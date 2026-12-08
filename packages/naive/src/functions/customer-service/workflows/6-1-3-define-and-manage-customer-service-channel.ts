// customer-service/6-1-3-define-and-manage-customer-service-channel as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-1-3-define-and-manage-customer-service-channel.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// What moved from prose into code: counting the cases each channel brought, how many of them were answered inside
// the policy's own first response target, and which contact reasons arrived through one channel alone, is
// arithmetic over the cases and the policy. The period is the time since this workflow last finished a run,
// because it is triggered by request and no record names a period of its own. Naive ships no share for "almost
// only", so the rule the body states is one channel alone.
//
// The other steps keep their engines: which channels stay open is the founder's, and the answer is written into
// the support policy, which a body never writes.

import { Effect } from "effect";
import { casesOf, counted, hoursBetween, policyOf, sinceLastRun, tally, targetFor } from "../workflow-rules.ts";
import { code, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";

/** What each channel brought in the period, how much of it was answered inside the policy's target, and the reasons that came through one channel alone. */
export const costEachChannel = Effect.fn("costEachChannel")(function* (ctx: StepContext) {
  const since = yield* sinceLastRun(ctx);
  const period = since ? `since the last finished run on ${since.slice(0, 10)}` : "over every case the business holds, because this workflow has not finished a run before";
  const cases = (yield* casesOf(ctx.dir)).filter((c) => !since || c.opened > since);
  if (!cases.length) return { ok: true, why: `no case was opened ${period}, so there is nothing to count` };
  const policy = yield* policyOf(ctx.dir);
  const lines = [...new Set(cases.map((c) => c.channel))].toSorted().map((channel) => {
    const own = cases.filter((c) => c.channel === channel);
    const answered = own.filter((c) => c.first_response);
    const target = targetFor(policy, channel)?.first_response_hours ?? null;
    const inside = target === null
      ? "and the policy sets it no first response target, so no share is counted"
      : `${answered.filter((c) => (hoursBetween(c.opened, c.first_response) ?? Number.POSITIVE_INFINITY) <= target).length} of the ${answered.length} it answered inside its ${target}-hour first response target`;
    const silent = own.length - answered.length;
    return `${channel} brought ${own.length}, ${inside}${silent ? `, ${silent} with no first reply` : ""}`;
  });
  const where = new Map<string, Set<string>>();
  for (const c of cases) where.set(c.reason ?? "no reason recorded", (where.get(c.reason ?? "no reason recorded") ?? new Set()).add(c.channel));
  const alone = [...where].filter(([, channels]) => channels.size === 1).map(([reason, channels]) => `${reason} only through ${[...channels][0]}`).toSorted();
  return {
    ok: true,
    why: `${cases.length} cases ${period}, by reason ${counted(tally(cases, (c) => c.reason ?? "no reason recorded"))}; ${lines.join("; ")}; `
      + (alone.length ? `reasons that arrived through one channel alone: ${alone.join(", ")}` : "no reason arrived through one channel alone")
      + " (Naive ships no share for \"almost only\", so the rule is one channel alone)",
  };
});

export default workflow({
  id: "6-1-3-define-and-manage-customer-service-channel",
  function: "customer-service",
  process: "6.1.3",
  title: "Define and manage customer service channel strategy",
  goal: "Each channel the venture answers is named in the support policy with its hours and its first response target, each channel it does not answer is named as closed with what it tells a customer, and the cases show what each channel costs.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "customers", "it/connections", "marketing/sitemap", "marketing/message"],
  steps: [
    generate("inventory-channels", { do: "List every way a customer can reach the venture today, from the site, the product, the published messages and the connected tools, and mark which ones are answered and which are not.", skill: "develop-customer-service-strategy" }),
    code("cost-each-channel", { do: "Count the cases each channel brought last period, the share answered inside the policy's target, and the reasons that arrive almost only through one channel.", skill: "develop-customer-service-strategy" }, costEachChannel),
    person("ask-which-stay-open", { do: "Ask the founder which channels stay open, which close and what a closed one should say, and draft the answer into the support policy with hours and a first response target for each open channel.", skill: "develop-customer-service-strategy", ask: true, writes: ["support/policy"], raises: ["public-commitment"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record the channel decision with the counts that support it, name the decisions it changes, and recommend to the growth lead which channel to close or automate first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "channels-named", kind: "review", check: "Does the policy name every open channel with its hours and first response target, and say plainly what a channel the venture does not answer tells a customer?", reviewer: "growth-lead" },
  ],
});
