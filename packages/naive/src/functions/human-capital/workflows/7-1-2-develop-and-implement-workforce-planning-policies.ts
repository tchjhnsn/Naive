// human-capital/7-1-2-develop-and-implement-workforce-planning-policies as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-1-2-develop-and-implement-workforce-planning-policies.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What has moved from prose into code since: who works
// on the venture besides its founders, and whether the team plan holds a lead role, are rules over the people
// record, the founder records and the team plan. A role of the plan is a lead when its id ends in `-lead`, which is
// how Naive names a lead role. The plan is read from either place the route serves it. The code step keeps its
// engine: see the README.

import { Effect } from "effect";
import { code, consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { nonFounders, peopleOf, readRecord } from "../../../engine/workflow-facts.ts";
import type { TeamPlan } from "../../../records/types/records.d.ts";

/** Somebody besides the founders works on the venture, so there is somebody to develop. */
export const someoneBesidesTheFounders = Effect.fn("someoneBesidesTheFounders")(function* (ctx: StepContext) {
  const others = yield* nonFounders(ctx.dir);
  if (others.length) return { holds: true, why: `${others.length} person${others.length === 1 ? "" : "s"} besides the founders: ${others.map((p) => `${p.id} (${p.role})`).join(", ")}` };
  const people = yield* peopleOf(ctx.dir);
  return { holds: false, why: `the venture records ${people.length} ${people.length === 1 ? "person" : "people"} and every one of them is a founder` };
});

/** Two or more people besides the founders, or a lead role in the team plan, so there is somebody to lead. */
export const someoneToLead = Effect.fn("someoneToLead")(function* (ctx: StepContext) {
  const others = yield* nonFounders(ctx.dir);
  if (others.length >= 2) return { holds: true, why: `${others.length} people besides the founders: ${others.map((p) => p.id).join(", ")}` };
  const plan = (yield* readRecord<TeamPlan>(ctx.dir, "people/team-plan.json")) ?? (yield* readRecord<TeamPlan>(ctx.dir, "operations/team-plan.json"));
  const leads = (plan?.roles ?? []).filter((r) => r.id.endsWith("-lead"));
  if (leads.length) return { holds: true, why: `the team plan holds ${leads.length} lead role${leads.length === 1 ? "" : "s"}: ${leads.map((r) => `${r.id} (${r.status})`).join(", ")}` };
  return { holds: false, why: `${others.length} person${others.length === 1 ? "" : "s"} besides the founders and no lead role in the team plan` };
});

/** More than two people, so some of them may be doing similar work. */
export const moreThanTwoPeople = Effect.fn("moreThanTwoPeople")(function* (ctx: StepContext) {
  const people = yield* peopleOf(ctx.dir);
  if (people.length > 2) return { holds: true, why: `the venture records ${people.length} people: ${people.map((p) => p.id).join(", ")}` };
  return { holds: false, why: `the venture records ${people.length} ${people.length === 1 ? "person" : "people"}, so no two of them are a job family` };
});

export default workflow({
  id: "7-1-2-develop-and-implement-workforce-planning-policies",
  function: "human-capital",
  process: "7.1.2",
  title: "Develop and implement workforce planning, policies, and strategies",
  goal: "The venture has a workforce plan the founder decided on, pay, benefits and policies drafted only for roles that exist, a job description for each role the plan keeps, and every unsettled piece standing as an open decision.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["venture", "people", "people/team-plan", "people/founders", "foundation/goals", "foundation/telos", "foundation/constraints", "operations/activity-assignments", "capabilities/processes", "governance/decision-rights", "governance/delegation", "governance/internal-terms", "finance/budget", "purpose/money/summary", "legal/obligations", "decisions/*"],
  steps: [
    person("perform-strategic-workforce-planning", { do: "Project quarter by quarter against `foundation/goals` how much work each function will carry and what will do it, agent or person, write it as a proposed change to `people/team-plan` for the founder, since only a person writes that plan, and after each quarter record where the last projection was wrong and by how much.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.1", raises: ["set-priorities"] }),
    consider(person("develop-total-compensation-strategy", { do: "Draft what the venture would pay a person in each planned role as cash, as equity and as benefits, with public comparable ranges cited and dated, plus what it would pay on an early end of the engagement, and hand the founder the choice, because pay commits money and equity commits ownership.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.2", raises: ["spend-money", "ownership-or-control"] }), { why: "Pay ranges drafted before a role is open are a guess that later anchors a real offer.", when: "The founder has approved an open person role or is renegotiating an existing engagement." }),
    consider(generate("develop-succession-plan", { do: "For each thing only one person can do, name what happens to it if that person stops, and record the one written step, a procedure, an access grant or a handover note, that would let someone else pick it up.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.3" }), { why: "A venture of one founder has a single point of failure in almost everything, and naming the few that would actually sink it is worth an hour.", when: "The founder asks, or someone other than the founders holds work nobody else can do." }),
    consider(generate("develop-leadership-programs", { do: "Write what growing into a lead role would mean in this venture, which competencies and which decision rights from `governance/delegation` it adds, for the roles the plan says the venture will need.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.4" }), { why: "A path into leading matters once more than one person does the work.", when: "The venture has at least two people other than the founders, or a lead role is in the plan." }, someoneToLead),
    consider(generate("develop-dei-plan", { do: "Draft how the venture will widen where it looks for people and keep selection to evidence of the work, with the specific channels it would add, and hand it to the founder, whose statement it is.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.5", raises: ["public-commitment"] }), { why: "A plan for how the venture looks for people is worth writing when it starts looking.", when: "The founder has approved an open person role." }),
    consider(generate("implement-dei-plan", { do: "Apply the plan the founder adopted to each open search and record, in counts only, where the role was posted, how many applied from each channel and how many advanced at each step, with nothing inferred about any individual.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.6" }), { why: "Counts show whether widening the search actually widened it, and only a run search produces them.", when: "A search is open and the founder has adopted the plan." }),
    generate("design-talent-acquisition-program", { do: "Write the venture's way of filling a role once, the brief, where to look, how candidates are screened, who talks to them, what the work sample is and how long each step takes, so the next search reuses it instead of inventing it.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.7" }),
    consider(generate("design-talent-development-program", { do: "Write how someone already here gains what the next piece of work needs: which competencies the plan will demand, how each is practised on real work, and what the venture will pay for.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.8" }), { why: "Development matters once the venture has someone to develop.", when: "Someone other than the founders works on the venture." }, someoneBesidesTheFounders),
    consider(generate("develop-other-hr-programs", { do: "Draft any further people programme the founder names that the other steps do not cover, with its purpose, its cost and the obligation it creates, and say if an existing programme already covers it.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.9" }), { why: "A programme nobody asked for is work the venture will not use.", when: "The founder names a people programme the other steps do not cover." }),
    person("develop-hr-policies", { do: "Draft the few policies the venture actually needs now, each in one page: hours and availability, expenses, confidentiality and assignment of what people make, and acceptable use of the venture's accounts and models, and hand them to the founder, because a policy binds the venture.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.10", raises: ["legal-or-terms"] }),
    code("administer-hr-policies", { do: "Keep the adopted policies in one place with the date each was adopted and who it applies to, and flag every policy the venture's actual practice no longer matches, quoting both.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.11" }),
    consider(person("plan-employee-benefits", { do: "Separate the benefits the law requires where the venture employs someone from the ones it would choose, cost each one per person per year against `finance/budget`, and put the list to the founder.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.12", raises: ["spend-money", "legal-or-terms"] }), { why: "Benefits planning follows employment, and a venture with only contractors has little to plan.", when: "The venture employs someone or the founder has decided to." }),
    generate("develop-workforce-strategy-models", { do: "Write the two or three shapes the venture's workforce could take, agents only, agents with contractors, or agents with employees, each with its monthly cost, how fast it can change size, and the obligations it carries.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.13" }),
    generate("implement-workforce-strategy-models", { do: "Once the founder has chosen a shape, record which roles it creates, in which order, on what terms, and hand the first one to the requisition workflow with its cost and its agent alternative attached.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.14", raises: ["set-priorities"] }),
    consider(judge("manage-job-families", { do: "Group the roles the plan names into families with a level in each, so that pay ranges and expectations are comparable across roles instead of negotiated one at a time.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Group the roles the plan names into families with a level in each, so that pay ranges and expectations are comparable across roles instead of negotiated one at a time." }], detector: "step-criteria" }, skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.15" }), { why: "Families are a tool for comparing many roles, and a handful of roles are better compared directly.", when: "The venture has more than two people doing similar work." }, moreThanTwoPeople),
    generate("maintain-job-descriptions", { do: "For each role the plan keeps, write what the role is for, what it decides, what it must be able to do, what it is measured by and why an agent cannot do it, and update the description whenever the work changes.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.2.16" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-human-resources-hr-planning", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach each drafted plan, policy, range and description to the open decision it belongs to, open a decision for every one the founder must adopt, and recommend to the strategy lead which of them to settle first.", skill: "develop-and-manage-human-resources-hr-planning", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "plan-and-policies-decided", kind: "review", check: "Is every pay range, policy and planned role either adopted by the founder or open as a decision with its cost and its obligations named?", reviewer: "strategy-lead" },
  ],
});
