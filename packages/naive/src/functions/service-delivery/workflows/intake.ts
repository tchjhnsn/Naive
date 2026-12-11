// service-delivery/intake as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// intake.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Its three steps to consider now carry the test that
// says whether their `when` holds, each a rule over the business's own records, so nothing judges those `when`s by
// reading prose. No step carries a code body: every step of this workflow is a person's or an agent's.
//
// Each `when` here is "the business is in Beachhead or later, or <something the records show>", and both halves are
// decidable, which is why these tests are written at all. A business with no venture record counts as not having
// reached a phase, so the test falls back to the records and never passes on a phase it could not read.

import { Effect } from "effect";
import { consider, generate, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { addDays } from "../../../platform/clock.ts";
import { engagements, offers, open, PHASE_UNKNOWN, phaseOf, reached, running, today } from "../workflow-records.ts";

/** The business is in Beachhead or later, or it already sells a service: an offer is offered, or an engagement runs. */
export const sellsAService = Effect.fn("sellsAService")(function* (ctx: StepContext) {
  const phase = yield* phaseOf(ctx.dir);
  const at = phase ?? PHASE_UNKNOWN;
  if (phase && reached(phase, "beachhead")) return { holds: true, why: `the business is in ${at}, Beachhead or later` };
  const offered = (yield* offers(ctx.dir)).filter((o) => o.status === "offered");
  const live = (yield* engagements(ctx.dir)).filter((e) => e.status === "active");
  if (!offered.length && !live.length) return { holds: false, why: `the business is in ${at} and sells no service yet: no offer is offered and no engagement is active` };
  return { holds: true, why: `the business is in ${at} and already sells a service: ${offered.length} offer${offered.length === 1 ? "" : "s"} offered and ${live.length} engagement${live.length === 1 ? "" : "s"} active` };
});

/** The business is in Beachhead or later, or a client engagement is running (active) or signed (it names the day it was signed). */
export const engagementRunningOrSigned = Effect.fn("engagementRunningOrSigned")(function* (ctx: StepContext) {
  const phase = yield* phaseOf(ctx.dir);
  const at = phase ?? PHASE_UNKNOWN;
  if (phase && reached(phase, "beachhead")) return { holds: true, why: `the business is in ${at}, Beachhead or later` };
  const all = yield* engagements(ctx.dir);
  const found = all.filter((e) => running(e) && (e.status === "active" || e.sow_signed != null));
  if (!found.length) return { holds: false, why: `the business is in ${at} and holds no engagement that is running or signed, of ${all.length} in all` };
  return { holds: true, why: `the business is in ${at} and ${found.length} engagement${found.length === 1 ? " is" : "s are"} running or signed: ${found.map((e) => e.id).join(", ")}` };
});

/** The business is in Beachhead or later, or an engagement it is still working has a deliverable due inside two weeks. */
export const deliverableDueSoon = Effect.fn("deliverableDueSoon")(function* (ctx: StepContext) {
  const phase = yield* phaseOf(ctx.dir);
  const at = phase ?? PHASE_UNKNOWN;
  if (phase && reached(phase, "beachhead")) return { holds: true, why: `the business is in ${at}, Beachhead or later` };
  // Two weeks from today, and every date already past, which needs the handoff more than a date still ahead does.
  const by = addDays(today(ctx.dir), 14);
  const due = (yield* engagements(ctx.dir)).filter(running).flatMap((e) => e.deliverables.filter((d) => open(d) && d.due != null && d.due <= by).map((d) => `${e.id}/${d.id} due ${d.due}`));
  if (!due.length) return { holds: false, why: `the business is in ${at} and no deliverable of an engagement it is still working is due on or before ${by}` };
  return { holds: true, why: `the business is in ${at} and ${due.length} deliverable${due.length === 1 ? " is" : "s are"} due on or before ${by}: ${due.join(", ")}` };
});

export default workflow({
  id: "intake",
  function: "service-delivery",
  title: "Learn the venture's services and engagements",
  goal: "Every service the venture sells is an offer, every running engagement has its deliverables with an acceptance test each, and every unsigned statement of work is named.",
  measures: ["revenue", "flow_and_lead_time"],
  trigger: { kind: "intake" },
  reads: ["venture", "foundation/telos", "product", "customers", "validation/pricing", "service-delivery/offers", "service-delivery/engagements", "operations/handoff"],
  steps: [
    generate("read-what-exists", { do: "Read the service offers, engagements, customers and handoffs, and list what is missing, most needed first." }),
    consider(person("ask-offers", { do: "Ask the founder which services the venture sells, with the outcome, what each includes and excludes and how it is priced, and draft one offer per service; any new or retired offer goes to the founder.", ask: true, writes: ["service-delivery/offers/[id]"], raises: ["strategy-or-constitution"] }), { why: "Each service the venture sells needs its scope and price written down.", when: "The business is in Beachhead or later, or the venture already sells a service." }, sellsAService),
    consider(person("ask-engagements", { do: "Ask which client engagements are running or signed, and write one engagement each with its deliverables, due dates and the acceptance test for each deliverable.", skill: "engagement-delivery", ask: true, writes: ["service-delivery/engagements/[id]"] }), { why: "Running engagements carry deliverables and dates the venture must meet.", when: "The business is in Beachhead or later, or a client engagement is running or signed." }, engagementRunningOrSigned),
    consider(generate("open-handoffs", { do: "Open a handoff for each deliverable due in the next two weeks, with the acceptance test as its done criteria, and list it on the engagement.", writes: ["operations/handoff/[id]", "service-delivery/engagements/[id]"] }), { why: "Deliverables due soon need someone working on them.", when: "The business is in Beachhead or later (handoffs from Validation), or an engagement has a deliverable due in the next two weeks." }, deliverableDueSoon),
    person("summarize", { do: "Tell the founder in one message which engagements run, what is due in the next two weeks, every deliverable without an acceptance test and any unsigned statement of work, raising the order of work to the product lead.", writes: ["decisions/*"], raises: ["set-priorities", "legal-or-terms"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-deliverable-testable", kind: "review", check: "Does every deliverable of every active engagement have an acceptance test the client can apply?", reviewer: "product-lead" },
  ],
});
