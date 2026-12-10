# customer-service

Up: [functions](../README.md)

## What this is

In the box this module is one function node of the 13, the root of the APQC elements beneath it (process group, process and activity) and the home of the workflows that perform them and the records they write.

The customer service function (APQC 6.0, Manage Customer Service). Its governance side is support policies and refunds authority; its operations side is support channels, help content, customer feedback. This module holds the skills, templates and frameworks Naive ships for it (EE-118 step 7). A function exists even when it ships nothing yet (EE-115), so the folder is here either way.

## Where things are

Every workflow listed below has a TypeScript module beside its JSON, `workflows/<id>.ts`, which is the source the JSON is
generated from (`node scripts/workflow-json.ts`, [`../../engine/workflow-module.ts`](../../engine/workflow-module.ts)). `node scripts/workflow-module.ts` wrote the ones
that were JSON alone, and a step with no code body and no test goes to its engine as before.

The rules those modules run are in [`workflow-rules.ts`](./workflow-rules.ts) beside this file, and
[`workflows/customer-service-code-test.ts`](./workflows/customer-service-code-test.ts) runs each of them on an in-memory
business for a case that holds and one that does not. Of this function's 16 code steps, 3 carry a body: `cost-each-channel`
counts what each channel brought and how much of it was answered inside the support policy's own first response target,
`analyze-complaints` counts the complaints by their recorded cause and the days each took to redress, and
`weekly-contact-review`'s `measure` counts the week's cases by reason, per customer record, against the policy's targets and
for repeat contacts. The other 13 carry none. Five of them record something on a case or a handoff (`validate-claim` and
`close-claim`, `ensure-quality`, `identify-common-complaints`, `send-to-product`), and a code body writes no record: a write
goes through the router like any other step's, and no router entry is open to a body, so those steps keep their agents.
Four need judgment the arithmetic cannot give, so they should become judge or generate steps rather than carry a body:
`count-what-customers-need` and `analyze-service-data` name what a count implies, `forecast-volume` forecasts from a trend
plus what is planned, and `analyze-complaint-data` names where the handling lost the customer. Four more name something no
record holds: support time per contact (`track-utilization`), who a recall reached (`count-reach` and `gather-the-numbers`),
and which case is a warranty claim and how many units were sold (`report-warranty-metrics`).

Six of the 24 steps to consider carry a test, so the runner settles them by rule instead of asking: whether any tool is
connected (6.1.6), whether a person has authorized a refund (6.2.4), whether the venture records its spending (6.3.2),
whether customers are answered on more than one channel (6.5.3), and the two intake questions that turn on the phase and the
cases. A test says a step is not needed only when its `when` is certainly false; where no record can answer part of a `when`
the test holds and the step goes to its engine. The intake's `ask-refunds` carries none for that reason: whether the venture
already takes payment is in no record this workflow reads.

| Path | Holds |
|---|---|
| [function.json](./function.json) | The manifest: purpose, intake, measures, capability clusters |
| [record-types.json](./record-types.json) | The record types this function defines as data (F-record-types): `survey` (`support/surveys/[id]`), `survey-response` (`support/survey-responses/[id]`), `recall` (`support/recalls/[id]`), `return-authorisation` (`support/returns/[id]`). `node scripts/record-catalog.ts` generates each one's schema, transitions block, data-model entry, route and need-now priors; edit this file, never the generated ones. |
| [agent.md](./agent.md) | The customer service agent's instructions |
| [decisions.json](./decisions.json) | The decision matrix |
| [workflows/intake.json](./workflows/intake.json) | Workflow: learn how the venture supports its customers. Its steps for records need-now suggests only after Discovery, or never, are steps to consider that name the phase they start in (check-functions.ts). |
| [workflows/case-triage.json](./workflows/case-triage.json) | Workflow: triage each new support case |
| [workflows/weekly-contact-review.json](./workflows/weekly-contact-review.json) | Workflow: review contact reasons and response times each week |
| [skills/support-triage](./skills/support-triage) | Skill: classify a contact (ISO 10002 for complaints), escalate what a person must decide, draft the reply, and count contact reasons so causes are removed |
| [templates/research-program.md](./templates/research-program.md) | Template: the function's starter research program (autoresearch). Init and `naive upgrade` copy it to a venture's `programs/customer-service.md` once, when the venture lists this function in venture.json departments and has no program; the copy is then the founder's, and only a person writes it |

Each workflow names its `goal`, what one run must make true, and the telos measure kinds it moves, which are a subset of this function's in `function.json`; `agent.md` names what the agent works toward, the routes it writes, what to do when it does not know, and when to load each skill in this module (EE-215). `node packages/naive/src/checks/check-functions.ts` fails on any drift between the three.

Each workflow's done criterion `records-valid` runs `node packages/naive/src/platform/check-records.ts "$NAIVE_VENTURE"`: it validates the business's records, the folder the handoff runner names in `NAIVE_VENTURE`, not Naive's own.

## APQC processes

Every level 3 process of APQC category 6.0, Manage Customer Service, has one workflow named by its hierarchy id, which names the process in its `process` field and runs on request once the founder has walked [the intake](./workflows/intake.json) in a meeting. Each process group has one skill, which every step of its workflows loads.

| Process | APQC name | Workflow | Skill |
|---|---|---|---|
| **6.1** | **Develop customer service strategy** | | [develop-customer-service-strategy](./skills/develop-customer-service-strategy) |
| 6.1.1 | Define customer service requirements across the enterprise | [6-1-1-define-customer-service-requirements-across-the.json](./workflows/6-1-1-define-customer-service-requirements-across-the.json) | `develop-customer-service-strategy` |
| 6.1.2 | Define customer service experience | [6-1-2-define-customer-service-experience.json](./workflows/6-1-2-define-customer-service-experience.json) | `develop-customer-service-strategy` |
| 6.1.3 | Define and manage customer service channel strategy | [6-1-3-define-and-manage-customer-service-channel.json](./workflows/6-1-3-define-and-manage-customer-service-channel.json) | `develop-customer-service-strategy` |
| 6.1.4 | Define customer service policies and procedures | [6-1-4-define-customer-service-policies-and-procedures.json](./workflows/6-1-4-define-customer-service-policies-and-procedures.json) | `develop-customer-service-strategy` |
| 6.1.5 | Establish target service level for each customer segment | [6-1-5-establish-target-service-level-for-each-customer.json](./workflows/6-1-5-establish-target-service-level-for-each-customer.json) | `develop-customer-service-strategy` |
| 6.1.6 | Identify and define customer service strategy integrations | [6-1-6-identify-and-define-customer-service-strategy.json](./workflows/6-1-6-identify-and-define-customer-service-strategy.json) | `develop-customer-service-strategy` |
| **6.2** | **Plan and manage customer service contacts** | | [plan-and-manage-customer-service-contacts](./skills/plan-and-manage-customer-service-contacts) |
| 6.2.1 | Plan and manage customer service work force | [6-2-1-plan-and-manage-customer-service-work-force.json](./workflows/6-2-1-plan-and-manage-customer-service-work-force.json) | `plan-and-manage-customer-service-contacts` |
| 6.2.2 | Manage customer service problems, requests, and inquiries | [6-2-2-manage-customer-service-problems-requests-and.json](./workflows/6-2-2-manage-customer-service-problems-requests-and.json) | `plan-and-manage-customer-service-contacts` |
| 6.2.3 | Manage customer complaints | [6-2-3-manage-customer-complaints.json](./workflows/6-2-3-manage-customer-complaints.json) | `plan-and-manage-customer-service-contacts` |
| 6.2.4 | Process returns | [6-2-4-process-returns.json](./workflows/6-2-4-process-returns.json) | `plan-and-manage-customer-service-contacts` |
| 6.2.5 | Report incidents and risks to regulatory bodies | [6-2-5-report-incidents-and-risks-to-regulatory-bodies.json](./workflows/6-2-5-report-incidents-and-risks-to-regulatory-bodies.json) | `plan-and-manage-customer-service-contacts` |
| **6.3** | **Service products after sales** | | [service-products-after-sales](./skills/service-products-after-sales) |
| 6.3.1 | Register products | [6-3-1-register-products.json](./workflows/6-3-1-register-products.json) | `service-products-after-sales` |
| 6.3.2 | Process warranty claims | [6-3-2-process-warranty-claims.json](./workflows/6-3-2-process-warranty-claims.json) | `service-products-after-sales` |
| 6.3.3 | Manage supplier recovery | [6-3-3-manage-supplier-recovery.json](./workflows/6-3-3-manage-supplier-recovery.json) | `service-products-after-sales` |
| 6.3.4 | Service products | [6-3-4-service-products.json](./workflows/6-3-4-service-products.json) | `service-products-after-sales` |
| **6.4** | **Manage product recalls and regulatory audits** | | [manage-product-recalls-and-regulatory-audits](./skills/manage-product-recalls-and-regulatory-audits) |
| 6.4.1 | Initiate recall | [6-4-1-initiate-recall.json](./workflows/6-4-1-initiate-recall.json) | `manage-product-recalls-and-regulatory-audits` |
| 6.4.2 | Assess the likelihood and consequences of occurrence of any hazards | [6-4-2-assess-the-likelihood-and-consequences-of.json](./workflows/6-4-2-assess-the-likelihood-and-consequences-of.json) | `manage-product-recalls-and-regulatory-audits` |
| 6.4.3 | Manage recall related communications | [6-4-3-manage-recall-related-communications.json](./workflows/6-4-3-manage-recall-related-communications.json) | `manage-product-recalls-and-regulatory-audits` |
| 6.4.4 | Submit regulatory reports | [6-4-4-submit-regulatory-reports.json](./workflows/6-4-4-submit-regulatory-reports.json) | `manage-product-recalls-and-regulatory-audits` |
| 6.4.5 | Monitor and audit recall effectiveness | [6-4-5-monitor-and-audit-recall-effectiveness.json](./workflows/6-4-5-monitor-and-audit-recall-effectiveness.json) | `manage-product-recalls-and-regulatory-audits` |
| 6.4.6 | Manage recall termination | [6-4-6-manage-recall-termination.json](./workflows/6-4-6-manage-recall-termination.json) | `manage-product-recalls-and-regulatory-audits` |
| **6.5** | **Evaluate customer service operations and customer satisfaction** | | [evaluate-customer-service-operations-and-customer](./skills/evaluate-customer-service-operations-and-customer) |
| 6.5.1 | Measure customer satisfaction with customer problems, requests, and inquiries handling | [6-5-1-measure-customer-satisfaction-with-customer.json](./workflows/6-5-1-measure-customer-satisfaction-with-customer.json) | `evaluate-customer-service-operations-and-customer` |
| 6.5.2 | Measure customer satisfaction with customer- complaint handling and resolution | [6-5-2-measure-customer-satisfaction-with-customer.json](./workflows/6-5-2-measure-customer-satisfaction-with-customer.json) | `evaluate-customer-service-operations-and-customer` |
| 6.5.3 | Measure customer satisfaction with products and services | [6-5-3-measure-customer-satisfaction-with-products-and.json](./workflows/6-5-3-measure-customer-satisfaction-with-products-and.json) | `evaluate-customer-service-operations-and-customer` |
| 6.5.4 | Evaluate and manage warranty performance | [6-5-4-evaluate-and-manage-warranty-performance.json](./workflows/6-5-4-evaluate-and-manage-warranty-performance.json) | `evaluate-customer-service-operations-and-customer` |
| 6.5.5 | Evaluate recall performance | [6-5-5-evaluate-recall-performance.json](./workflows/6-5-5-evaluate-recall-performance.json) | `evaluate-customer-service-operations-and-customer` |

## Engines (EE-254)

Every step of these workflows names its `engine`, what decides its output: code, judge, generate or person. Each `feed-decisions` step is a judge match of findings to open decisions followed by `feed-decisions-write`, which writes them up; a step whose words cite records is followed by a judge step that checks the citations. The engines were filled by `node scripts/fill-engines.ts` as a first pass for a person to review; the rules, and what `node packages/naive/src/checks/check-functions.ts` refuses, are in [the functions README](../README.md). Since EE-253 a shared judge step names its questions by path: each `feed-decisions` step reads [`feed-decisions.questions.json`](../../engine/feed-decisions.questions.json) under the `feed-decisions` detector, and a citation check, where a workflow has one, reads [`citation-check.questions.json`](../../engine/citation-check.questions.json), so the questions live in one file and `node packages/naive/src/checks/check-judges.ts` checks them. `case-triage` `classify` and `route` run `triageCase` in [`packages/naive/src/engine/case-triage.ts`](../../engine/case-triage.ts) (EE-258), one request per case through the judge seam: a severity Score on the bug scale, a Choice over the policy's contact reasons (or the default list when the policy has none), a Choice over the venture's live and building capabilities, its open bugs and none, a same issue, related or different Choice for each of at most three nearest other cases, one Noul per `escalate_when` rule, and a Choice of defect, buying interest or neither. It writes nothing: it returns the answers and a proposed case, with each field set only from an answer at or above the yes line, for the agent or a person to write through the router. An escalation rule that is not a clear no goes to a person, who decides it. With no judge it proposes no change and sends every escalation rule to a person.
