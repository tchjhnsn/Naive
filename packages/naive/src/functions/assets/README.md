# assets

Up: [functions](../README.md)

## What this is

In the box this module is one function node of the 13, the root of the APQC elements beneath it (process group, process and activity) and the home of the workflows that perform them and the records they write.

The assets and facilities function (APQC 10.0, Acquire, Construct, and Manage Assets). Its governance side is purchase approval; its operations side is equipment, property and leases. This module holds the skills, templates and frameworks Naive ships for it (EE-118 step 7). A function exists even when it ships nothing yet (EE-115), so the folder is here either way.

## Where things are

Every workflow listed below has a TypeScript module beside its JSON, `workflows/<id>.ts`, which is the source the JSON is
generated from (`node scripts/workflow-json.ts`, [`../../engine/workflow-module.ts`](../../engine/workflow-module.ts)).

One of the function's 29 steps to consider carries a test in code, so the runner settles it by rule instead of leaving the
sentence to a person. The rule is in [`workflow-rules.ts`](workflow-rules.ts), which sits beside the workflows and not
among them because `node scripts/workflow-json.ts` reads every `.ts` file under `workflows/` as a workflow module. It asks
whether anything on record needs servicing: an asset in the register beyond a computer or a phone, an asset still under
warranty today, or a live lease that names the cover it requires. A step whose test does not hold is settled as not
needed, by rule, with why. The other 28 state a `when` that nothing in the records answers, so they stay a sentence a
person or the function's agent reads (EE-181).

None of the function's 10 code steps carries a body yet, so each one still goes to its engine. Three of them write a
record or raise a decision class, and a code body answers rather than writes, so those stay with the agent and the
router. Three are research outside the business, the property market, the resale value of an item and the reporting a
government requires, which is a generate step rather than a rule. The rest ask for a construction plan and its resources,
a safety data sheet and the paperwork a disposal needs, and this function owns only the fixed asset and the lease, so a
rule would have nothing to read. The nearest miss is `check-warranties-and-life` in `workflows/monthly-asset-review.ts`:
flagging a warranty that ends within 60 days or a life that has run out is arithmetic over the register, but the step
raises a spend decision and no record holds the cost of a repair or a replacement. Each one is a record type to add or an
engine to change, not a body to write.

[`workflows/assets-code-test.ts`](workflows/assets-code-test.ts) runs the rule against the coaching example venture and
against records written for the test, and checks that the shipped JSON is still the module's definition.

| Path | Holds |
|---|---|
| [function.json](./function.json) | The function's manifest: purpose, intake workflow, measures and capability clusters |
| [record-types.json](./record-types.json) | The record types this function defines as data (F-record-types): `work-order` (`assets/work-orders/[id]`), `maintenance-plan` (`assets/plans/[id]`), `permit` (`assets/permits/[id]`), `hazardous-substance` (`assets/hazardous-substances/[id]`), `waste-manifest` (`assets/waste-manifests/[id]`), `access-grant` (`assets/access/[id]`), `property-option` (`assets/property-options/[id]`). `node scripts/record-catalog.ts` generates each one's schema, transitions block, data-model entry, route and need-now priors; edit this file, never the generated ones. |
| [agent.md](./agent.md) | The assets agent's instructions |
| [decisions.json](./decisions.json) | The decision matrix |
| [workflows/intake.json](./workflows/intake.json) | Workflow: learn the venture's equipment and space. Its steps for records need-now suggests only after Discovery, or never, are steps to consider that name the phase they start in (check-functions.ts). |
| [workflows/monthly-asset-review.json](./workflows/monthly-asset-review.json) | Workflow: review equipment custody and lease dates each month |
| [skills/asset-register](./skills/asset-register) | Skill: keep the asset register (`assets/register/[id]`): what to register, custody and disposal |
| [skills/lease-review](./skills/lease-review) | Skill: abstract a lease into `assets/leases/[id]`, flag hard-to-exit terms and raise notice dates in time |
| [templates/research-program.md](./templates/research-program.md) | Template: the function's starter research program (autoresearch). Init and `naive upgrade` copy it to a venture's `programs/assets.md` once, when the venture lists this function in venture.json departments and has no program; the copy is then the founder's, and only a person writes it |

Each workflow names its `goal`, what one run must make true, and the telos measure kinds it moves, which are a subset of this function's in `function.json`; `agent.md` names what the agent works toward, the routes it writes, what to do when it does not know, and when to load each skill in this module (EE-215). `node packages/naive/src/checks/check-functions.ts` fails on any drift between the three.

Each workflow's done criterion `records-valid` runs `node packages/naive/src/platform/check-records.ts "$NAIVE_VENTURE"`: it validates the business's records, the folder the handoff runner names in `NAIVE_VENTURE`, not Naive's own.

## APQC processes

One workflow per APQC level 3 process of this function's category (10.0, Acquire, Construct, and Manage Assets), named by its hierarchy id and carrying that id in its `process` field, and one skill per level 2 process group, which every step of that group's workflows names. They run on request, after the founder has walked [intake](./workflows/intake.json) in a meeting. APQC names are verbatim from the Process Classification Framework 8.0 (`packages/naive/src/functions/pcf.json`).

| Process | APQC name | Workflow | Skill |
|---|---|---|---|
| 10.1.1 | Develop property strategy and long term vision | [10-1-1-develop-property-strategy-and-long-term-vision.json](./workflows/10-1-1-develop-property-strategy-and-long-term-vision.json) | [plan-and-acquire-assets](./skills/plan-and-acquire-assets) |
| 10.1.2 | Plan facility | [10-1-2-plan-facility.json](./workflows/10-1-2-plan-facility.json) | [plan-and-acquire-assets](./skills/plan-and-acquire-assets) |
| 10.1.3 | Provide workspace and facilities | [10-1-3-provide-workspace-and-facilities.json](./workflows/10-1-3-provide-workspace-and-facilities.json) | [plan-and-acquire-assets](./skills/plan-and-acquire-assets) |
| 10.1.4 | Manage facilities operations | [10-1-4-manage-facilities-operations.json](./workflows/10-1-4-manage-facilities-operations.json) | [plan-and-acquire-assets](./skills/plan-and-acquire-assets) |
| 10.2.1 | Manage capital program for assets | [10-2-1-manage-capital-program-for-assets.json](./workflows/10-2-1-manage-capital-program-for-assets.json) | [design-and-construct-assets](./skills/design-and-construct-assets) |
| 10.2.2 | Design and plan asset construction | [10-2-2-design-and-plan-asset-construction.json](./workflows/10-2-2-design-and-plan-asset-construction.json) | [design-and-construct-assets](./skills/design-and-construct-assets) |
| 10.2.3 | Schedule and perform construction work | [10-2-3-schedule-and-perform-construction-work.json](./workflows/10-2-3-schedule-and-perform-construction-work.json) | [design-and-construct-assets](./skills/design-and-construct-assets) |
| 10.2.4 | Manage asset construction | [10-2-4-manage-asset-construction.json](./workflows/10-2-4-manage-asset-construction.json) | [design-and-construct-assets](./skills/design-and-construct-assets) |
| 10.3.1 | Plan asset maintenance | [10-3-1-plan-asset-maintenance.json](./workflows/10-3-1-plan-asset-maintenance.json) | [maintain-assets](./skills/maintain-assets) |
| 10.3.2 | Manage asset maintenance | [10-3-2-manage-asset-maintenance.json](./workflows/10-3-2-manage-asset-maintenance.json) | [maintain-assets](./skills/maintain-assets) |
| 10.3.3 | Perform asset maintenance | [10-3-3-perform-asset-maintenance.json](./workflows/10-3-3-perform-asset-maintenance.json) | [maintain-assets](./skills/maintain-assets) |
| 10.4.1 | Develop exit strategy | [10-4-1-develop-exit-strategy.json](./workflows/10-4-1-develop-exit-strategy.json) | [manage-asset-end-of-life](./skills/manage-asset-end-of-life) |
| 10.4.2 | Decommission productive assets | [10-4-2-decommission-productive-assets.json](./workflows/10-4-2-decommission-productive-assets.json) | [manage-asset-end-of-life](./skills/manage-asset-end-of-life) |
| 10.4.3 | Perform sale or trade | [10-4-3-perform-sale-or-trade.json](./workflows/10-4-3-perform-sale-or-trade.json) | [manage-asset-end-of-life](./skills/manage-asset-end-of-life) |
| 10.4.4 | Manage take-back centers | [10-4-4-manage-take-back-centers.json](./workflows/10-4-4-manage-take-back-centers.json) | [manage-asset-end-of-life](./skills/manage-asset-end-of-life) |
| 10.4.5 | Dismantle assets | [10-4-5-dismantle-assets.json](./workflows/10-4-5-dismantle-assets.json) | [manage-asset-end-of-life](./skills/manage-asset-end-of-life) |
| 10.4.6 | Track parts | [10-4-6-track-parts.json](./workflows/10-4-6-track-parts.json) | [manage-asset-end-of-life](./skills/manage-asset-end-of-life) |
| 10.4.7 | Recycle parts | [10-4-7-recycle-parts.json](./workflows/10-4-7-recycle-parts.json) | [manage-asset-end-of-life](./skills/manage-asset-end-of-life) |
| 10.4.8 | Ship hazardous material | [10-4-8-ship-hazardous-material.json](./workflows/10-4-8-ship-hazardous-material.json) | [manage-asset-end-of-life](./skills/manage-asset-end-of-life) |
| 10.4.9 | Provide government reporting | [10-4-9-provide-government-reporting.json](./workflows/10-4-9-provide-government-reporting.json) | [manage-asset-end-of-life](./skills/manage-asset-end-of-life) |
| 10.4.10 | Perform abandonment | [10-4-10-perform-abandonment.json](./workflows/10-4-10-perform-abandonment.json) | [manage-asset-end-of-life](./skills/manage-asset-end-of-life) |
| 10.4.11 | Perform waste and hazardous goods management | [10-4-11-perform-waste-and-hazardous-goods-management.json](./workflows/10-4-11-perform-waste-and-hazardous-goods-management.json) | [manage-asset-end-of-life](./skills/manage-asset-end-of-life) |

## Engines (EE-254)

Every step of these workflows names its `engine`, what decides its output: code, judge, generate or person. Each `feed-decisions` step is a judge match of findings to open decisions followed by `feed-decisions-write`, which writes them up; a step whose words cite records is followed by a judge step that checks the citations. The engines were filled by `node scripts/fill-engines.ts` as a first pass for a person to review; the rules, and what `node packages/naive/src/checks/check-functions.ts` refuses, are in [the functions README](../README.md). Since EE-253 a shared judge step names its questions by path: each `feed-decisions` step reads [`feed-decisions.questions.json`](../../engine/feed-decisions.questions.json) under the `feed-decisions` detector, and a citation check, where a workflow has one, reads [`citation-check.questions.json`](../../engine/citation-check.questions.json), so the questions live in one file and `node packages/naive/src/checks/check-judges.ts` checks them.
