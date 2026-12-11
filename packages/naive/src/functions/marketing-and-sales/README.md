# marketing-and-sales

Up: [functions](../README.md)

## What this is

In the box this module is one function node of the 13, the root of the APQC elements beneath it (process group, process and activity) and the home of the workflows that perform them and the records they write.

The marketing and sales function (APQC 3.0, Market and Sell Products and Services). Its governance side is brand guidelines and the publication policy; its operations side is the marketing website (EE-044), campaigns, marketing assets, the sales pipeline. This module holds the skills, templates and frameworks Naive ships for it (EE-118 step 7). A function exists even when it ships nothing yet (EE-115), so the folder is here either way.

## Where things are

Every workflow listed below has a TypeScript module beside its JSON, `workflows/<id>.ts`, which is the source the JSON is
generated from (`node scripts/workflow-json.ts`, [`../../engine/workflow-module.ts`](../../engine/workflow-module.ts)). A module holds a code step's body as
an Effect program and a step to consider's `when` as an Effect test, so nothing judges either by reading prose.

This function has 23 code steps and 50 steps to consider. Three code steps carry a body: the order history in
[3-4-1](./workflows/3-4-1-develop-sales-forecast.json), which lists every opportunity with its value, stage, source
and dates, says which months the records cover and names the gaps; what the records can count about a customer in
[3-4-5](./workflows/3-4-5-establish-customer-management-measures.json); and the leads and replies since an open
campaign opened in [campaign-daily-review](./workflows/campaign-daily-review.json). Five steps to consider carry a
test: five records to group, more than one channel, a named customer, a business already selling, and a
serviceable market that is not unknown.

The other 20 code steps carry no body, for three reasons. Seven write a record, which a code body cannot do,
because it settles its step as nothing to record and the router is out of a module's reach
([`../../engine/workflow-module.ts`](../../engine/workflow-module.ts), `scripts/dependency-rules.json`): the five
whose JSON declares `writes`, and `identify-market-segments` and `determine-target-segments`, whose sentences say
to write on the market record while their JSON declares no `writes`, which is a drift worth settling. Six end in a
recommendation or a proposal to a person, so a body that settled them would skip the recommendation. Seven count
something no record holds: an opportunity names no product or offer, so revenue per product and the charge against
a list price cannot be counted; the money records are accounts rather than payments received, so there is no
revenue by period; the customer master record holds id, name, summary and party, so there is no date a
relationship began; and there is no partner, order, loyalty program or packaging record at all.

The 45 steps to consider with a prose `when` turn on something no record holds, most often a partner (12 of them),
an intention such as being about to publish, or a word with no line behind it such as enough or material: the
partner ones are the nine of [3-4-2](./workflows/3-4-2-develop-sales-partner-alliance-relationships.json) and the
three of [3-5-5](./workflows/3-5-5-manage-sales-partners-and-alliances.json), and Naive has no partner record at
all. Two more are rules the workflow cannot read, because the record is outside its declared `reads`: `competitive-pricing` would
need the venture's own price, which is on the service offers, and the publish step of `site-documents` would need
the artifact a person approved. The readers the bodies and tests share are in
[workflow-records.ts](./workflow-records.ts), beside the workflows and not in them, because every `.ts` file in
`workflows/` must be a workflow module (`node scripts/workflow-json.ts`); they are a copy of the service delivery
readers, because a function module imports only `core` and `engine` and never another function.

| Path | Holds |
|---|---|
| [function.json](./function.json) | The manifest: purpose, intake, measures, capability clusters |
| [record-types.json](./record-types.json) | The record types this function defines as data (F-record-types): `interaction` (`customers/interactions/[id]`), `campaign` (`marketing/campaigns/[id]`), `marketing-plan` (`marketing/plans/[id]`), `channel` (`marketing/channels/[id]`), `price-list` (`sales/price-lists/[id]`), `loyalty-program` (`customers/loyalty-programs/[id]`), `quote` (`sales/quotes/[id]`), `sales-order` (`sales/orders/[id]`), `segment` (`marketing/segments/[id]`), `market-study` (`marketing/market-studies/[id]`), `customer-journey` (`marketing/customer-journeys/[id]`). `node scripts/record-catalog.ts` generates each one's schema, transitions block, data-model entry, route and need-now priors; edit this file, never the generated ones. |
| [agent.md](./agent.md) | The marketing and sales agent's instructions |
| [decisions.json](./decisions.json) | The decision matrix |
| [workflow-records.ts](./workflow-records.ts) | The readers the workflow modules share: the records in one logical folder, the business's phase, its opportunities, customers, interviews and support cases, and today in its own zone |
| [workflows/marketing-and-sales-code-test.ts](./workflows/marketing-and-sales-code-test.ts) | Tests every body and test the modules carry, on a copy of the coaching example business held in memory, for a case that holds and a case that does not, and holds each shipped JSON to its module |
| [workflows/intake.json](./workflows/intake.json) | Workflow: learn who the venture sells to and where each sale stands. It waits on a live ICP and a live product card (EE-217), so nothing is sold before there is something to sell and someone to sell it to. Its pipeline step names APQC activity 3.5.1.2 Identify/receive leads/opportunities (EE-168). Its steps for records need-now suggests only after Discovery, or never, are steps to consider that name the phase they start in (check-functions.ts). Its summarize step writes decisions, so the decision it raises is the evidence the run proof reads. |
| [workflows/campaign-daily-review.json](./workflows/campaign-daily-review.json) | Workflow: review an open campaign each day. Its trigger is daily `during` a campaign (EE-186), so it is due only while a campaign that covers it is open (`operations/time-box/[id]`): it counts responses against the campaign's goal, writes an opportunity and drafts a reply for each new lead, and proposes one change to the growth lead when responses fall short |
| [workflows/weekly-pipeline-review.json](./workflows/weekly-pipeline-review.json) | Workflow: review the sales pipeline each week. It waits on a live ICP (EE-217). Its stage check names APQC activity 3.5.1.6 Manage opportunity pipeline (EE-168). Its `competitive-pricing` step is one to consider (EE-181): compare the price with each competitor's published price, APQC activity 3.3.3.11 Conduct competitive pricing review, when the venture has a price and a competitor publishes one |
| [workflows/site-copy.json](./workflows/site-copy.json) | Workflow: write a page's words as records and have the founder approve them before anything is designed (EE-216). On request: the gap report, the two paths, one open decision per element with two or three options, the founder's choice, the handoff to the builder, then the publish check |
| [marketing/copy.ts](./marketing/copy.ts) | A page's words as records (EE-216): the element catalogue from the sitemap and the matrix, each element's state and the state of every record it cites, `naive copy gaps`, `check`, `draft --propose` and `one-shot`, and the copy gate the publish build runs first. The element id rule it re-exports as `elementId` lives in `packages/naive/src/core/message-element.ts`, so the layout role reads the same ids. Before a decision is filed, `draft` checks each candidate's cites (EE-260, `packages/naive/src/engine/citations.ts`) and writes what it found into the candidate's why; the person still chooses. With the model cascade on (EE-263, `cascade.sites.copy-draft` in `naive.config.json`), the cheap command drafts first, the judge checks each candidate field by field, and only an element with a field that does not pass, a draft that fails its schema, or no judge, consent or answer is drafted again by the stronger command; each candidate's why names the model that drafted it |
| [marketing/copy-test.ts](./marketing/copy-test.ts) | Its test: the gap report, the gate refusing a build, drafting through a stand-in harness, a person deciding and merging each element, and the one-shot path. Section 6 replays the failure paths of `docs/design/models/copy/Copy.tla`: a section planned or the one-shot choice taken back while a build runs refuses that build before its record, a decided element not yet merged is named with `mentura merge`, and a withdrawn element is asked again under `copy-<element>-2` only when `--element` names it |
| [workflows/site-documents.json](./workflows/site-documents.json) | Workflow: read the settled site copy as one document before anyone builds a page (EE-218). Triggered by a request, and it runs after `site-copy`, whose copy records are what it reads. Its steps are the document ladder in order: render the `site-copy` document kind, the catalog's name for the site's words as one reading copy (`naive render site-copy`), fill every hole it shows by writing the record rather than the sentence, and hand the printed copy to a person. Building the interactive page and publishing the site are steps to consider, each held until a person approved the rung below, and publishing raises `public-commitment`, a one-way door the founder approves. Its done criteria run `node packages/naive/src/checks/check-documents.ts` over the venture A hole names a record outside this function's reach, so filling it is a handoff to the function that owns it or a decision. |
| [marketing/canaries-test.ts](./marketing/canaries-test.ts) | Its test |
| [marketing/fixtures](./marketing/fixtures) | A folder |
| [marketing/leaks-test.ts](./marketing/leaks-test.ts) | The publishing gate test: field visibility, leak canaries and internal terms. Its public variant sits in `marketing/content/` and names its audience, an id from the audience catalog (EE-303), as `packages/naive/src/engine/check-public.ts` requires of every content file |
| [marketing/publish-build-test.ts](./marketing/publish-build-test.ts) | Its test |
| [marketing/publish-build.ts](./marketing/publish-build.ts) | The publish build: gate, compile, build, leak check and sha256 of each output |
| [marketing/site](./marketing/site) | Site presence: read a venture's website, judge which pages say what with Jev, and score how present its public records are, weighed by who the site must speak to now and  |
| [skills/brand-pillar](./skills/brand-pillar) | Skill: Provide Brand pillar context: teams, roles, Tier 1 deliverables (identity, voice, asset library, foreshadowing invariants, version-identities), cross-pillar overlap zone |
| [skills/pipeline-review](./skills/pipeline-review) | Skill: keep the sales pipeline true: MEDDIC qualification, stage evidence, leads with no reply, deals with no next step, and the win-loss reason of each closed deal |
| [skills/site-copy](./skills/site-copy) | Skill: write a public page's words as records before anything is designed: name the records that are missing, offer two or three options per element with the records each one cites, ask the founder which they want, and build only from the elements they approved |
| [skills/publication-policy](./skills/publication-policy) | Skill: Help a venture decide where it publishes and who may publish what there: its channels (website, docs site, social, newsletter, app store, press, investor update, regulato |
| [templates/marketing-brand.md](./templates/marketing-brand.md) | Template: brand |
| [templates/public-assets.md](./templates/public-assets.md) | Template: public assets |
| [templates/research-program.md](./templates/research-program.md) | Template: the function's starter research program (autoresearch). Init and `naive upgrade` copy it to a venture's `programs/marketing-and-sales.md` once, when the venture lists this function in venture.json departments and has no program; the copy is then the founder's, and only a person writes it |

Each workflow names its `goal`, what one run must make true, and the telos measure kinds it moves, which are a subset of this function's in `function.json`; `agent.md` names what the agent works toward, the routes it writes, what to do when it does not know, and when to load each skill in this module (EE-215). `node packages/naive/src/checks/check-functions.ts` fails on any drift between the three.

Each workflow's done criterion `records-valid` runs `node packages/naive/src/platform/check-records.ts "$NAIVE_VENTURE"`: it validates the business's records, the folder the handoff runner names in `NAIVE_VENTURE`, not Naive's own.

## APQC processes

Every level 3 process of APQC category 3.0, Market and Sell Products and Services, has a workflow of its own named by its hierarchy id, which the file carries in its `process` field (EE-226). Each runs on request, after the founder has walked [workflows/intake.json](./workflows/intake.json) in a meeting, and each step names the skill of its process group. `node packages/naive/src/checks/check-pcf-coverage.ts --function marketing-and-sales --gaps` reports the coverage.

| Process | APQC name | Workflow | Skill |
|---|---|---|---|
| 3.1.1 | Perform customer and market intelligence analysis | [3-1-1-perform-customer-and-market-intelligence-analysis.json](./workflows/3-1-1-perform-customer-and-market-intelligence-analysis.json) | [understand-markets-customers-and-capabilities](./skills/understand-markets-customers-and-capabilities) |
| 3.1.2 | Evaluate and prioritize market opportunities | [3-1-2-evaluate-and-prioritize-market-opportunities.json](./workflows/3-1-2-evaluate-and-prioritize-market-opportunities.json) | [understand-markets-customers-and-capabilities](./skills/understand-markets-customers-and-capabilities) |
| 3.2.1 | Define offering and customer value proposition | [3-2-1-define-offering-and-customer-value-proposition.json](./workflows/3-2-1-define-offering-and-customer-value-proposition.json) | [develop-marketing-strategy](./skills/develop-marketing-strategy) |
| 3.2.2 | Develop and manage brands | [3-2-2-develop-and-manage-brands.json](./workflows/3-2-2-develop-and-manage-brands.json) | [develop-marketing-strategy](./skills/develop-marketing-strategy) |
| 3.2.3 | Define pricing strategy | [3-2-3-define-pricing-strategy.json](./workflows/3-2-3-define-pricing-strategy.json) | [develop-marketing-strategy](./skills/develop-marketing-strategy) |
| 3.2.4 | Define and manage channel strategy | [3-2-4-define-and-manage-channel-strategy.json](./workflows/3-2-4-define-and-manage-channel-strategy.json) | [develop-marketing-strategy](./skills/develop-marketing-strategy) |
| 3.2.5 | Analyze and manage channel performance | [3-2-5-analyze-and-manage-channel-performance.json](./workflows/3-2-5-analyze-and-manage-channel-performance.json) | [develop-marketing-strategy](./skills/develop-marketing-strategy) |
| 3.2.6 | Develop marketing communication strategy | [3-2-6-develop-marketing-communication-strategy.json](./workflows/3-2-6-develop-marketing-communication-strategy.json) | [develop-marketing-strategy](./skills/develop-marketing-strategy) |
| 3.2.7 | Design and manage customer loyalty program | [3-2-7-design-and-manage-customer-loyalty-program.json](./workflows/3-2-7-design-and-manage-customer-loyalty-program.json) | [develop-marketing-strategy](./skills/develop-marketing-strategy) |
| 3.3.1 | Establish goals, objectives, and measures for products/services by channel/segment | [3-3-1-establish-goals-objectives-and-measures-for.json](./workflows/3-3-1-establish-goals-objectives-and-measures-for.json) | [develop-and-manage-marketing-plans](./skills/develop-and-manage-marketing-plans) |
| 3.3.2 | Establish marketing budgets | [3-3-2-establish-marketing-budgets.json](./workflows/3-3-2-establish-marketing-budgets.json) | [develop-and-manage-marketing-plans](./skills/develop-and-manage-marketing-plans) |
| 3.3.3 | Develop and manage pricing | [3-3-3-develop-and-manage-pricing.json](./workflows/3-3-3-develop-and-manage-pricing.json) | [develop-and-manage-marketing-plans](./skills/develop-and-manage-marketing-plans) |
| 3.3.4 | Develop and manage promotional activities | [3-3-4-develop-and-manage-promotional-activities.json](./workflows/3-3-4-develop-and-manage-promotional-activities.json) | [develop-and-manage-marketing-plans](./skills/develop-and-manage-marketing-plans) |
| 3.3.5 | Track customer management measures | [3-3-5-track-customer-management-measures.json](./workflows/3-3-5-track-customer-management-measures.json) | [develop-and-manage-marketing-plans](./skills/develop-and-manage-marketing-plans) |
| 3.3.6 | Analyze and respond to customer insight | [3-3-6-analyze-and-respond-to-customer-insight.json](./workflows/3-3-6-analyze-and-respond-to-customer-insight.json) | [develop-and-manage-marketing-plans](./skills/develop-and-manage-marketing-plans) |
| 3.3.7 | Develop and manage packaging strategy | [3-3-7-develop-and-manage-packaging-strategy.json](./workflows/3-3-7-develop-and-manage-packaging-strategy.json) | [develop-and-manage-marketing-plans](./skills/develop-and-manage-marketing-plans) |
| 3.3.8 | Develop go-to-market strategy | [3-3-8-develop-go-to-market-strategy.json](./workflows/3-3-8-develop-go-to-market-strategy.json) | [develop-and-manage-marketing-plans](./skills/develop-and-manage-marketing-plans) |
| 3.3.9 | Manage product marketing material | [3-3-9-manage-product-marketing-material.json](./workflows/3-3-9-manage-product-marketing-material.json) | [develop-and-manage-marketing-plans](./skills/develop-and-manage-marketing-plans) |
| 3.4.1 | Develop sales forecast | [3-4-1-develop-sales-forecast.json](./workflows/3-4-1-develop-sales-forecast.json) | [develop-sales-strategy](./skills/develop-sales-strategy) |
| 3.4.2 | Develop sales partner/alliance relationships | [3-4-2-develop-sales-partner-alliance-relationships.json](./workflows/3-4-2-develop-sales-partner-alliance-relationships.json) | [develop-sales-strategy](./skills/develop-sales-strategy) |
| 3.4.3 | Establish overall sales budgets | [3-4-3-establish-overall-sales-budgets.json](./workflows/3-4-3-establish-overall-sales-budgets.json) | [develop-sales-strategy](./skills/develop-sales-strategy) |
| 3.4.4 | Establish sales goals and measures | [3-4-4-establish-sales-goals-and-measures.json](./workflows/3-4-4-establish-sales-goals-and-measures.json) | [develop-sales-strategy](./skills/develop-sales-strategy) |
| 3.4.5 | Establish customer management measures | [3-4-5-establish-customer-management-measures.json](./workflows/3-4-5-establish-customer-management-measures.json) | [develop-sales-strategy](./skills/develop-sales-strategy) |
| 3.5.1 | Manage leads/opportunities | [3-5-1-manage-leads-opportunities.json](./workflows/3-5-1-manage-leads-opportunities.json) | [develop-and-manage-sales-plans](./skills/develop-and-manage-sales-plans) |
| 3.5.2 | Manage customers and accounts | [3-5-2-manage-customers-and-accounts.json](./workflows/3-5-2-manage-customers-and-accounts.json) | [develop-and-manage-sales-plans](./skills/develop-and-manage-sales-plans) |
| 3.5.3 | Develop and manage sales proposals, bids, and quotes | [3-5-3-develop-and-manage-sales-proposals-bids-and-quotes.json](./workflows/3-5-3-develop-and-manage-sales-proposals-bids-and-quotes.json) | [develop-and-manage-sales-plans](./skills/develop-and-manage-sales-plans) |
| 3.5.4 | Manage sales orders | [3-5-4-manage-sales-orders.json](./workflows/3-5-4-manage-sales-orders.json) | [develop-and-manage-sales-plans](./skills/develop-and-manage-sales-plans) |
| 3.5.5 | Manage sales partners and alliances | [3-5-5-manage-sales-partners-and-alliances.json](./workflows/3-5-5-manage-sales-partners-and-alliances.json) | [develop-and-manage-sales-plans](./skills/develop-and-manage-sales-plans) |
| 3.5.6 | Perform sales at physical outlets | [3-5-6-perform-sales-at-physical-outlets.json](./workflows/3-5-6-perform-sales-at-physical-outlets.json) | [develop-and-manage-sales-plans](./skills/develop-and-manage-sales-plans) |
| 3.5.7 | Perform field sales | [3-5-7-perform-field-sales.json](./workflows/3-5-7-perform-field-sales.json) | [develop-and-manage-sales-plans](./skills/develop-and-manage-sales-plans) |
| 3.5.8 | Perform digital sales | [3-5-8-perform-digital-sales.json](./workflows/3-5-8-perform-digital-sales.json) | [develop-and-manage-sales-plans](./skills/develop-and-manage-sales-plans) |

## Engines (EE-254)

Every step of these workflows names its `engine`, what decides its output: code, judge, generate or person. Each `feed-decisions` step is a judge match of findings to open decisions followed by `feed-decisions-write`, which writes them up; a step whose words cite records is followed by a judge step that checks the citations. The engines were filled by `node scripts/fill-engines.ts` as a first pass for a person to review; the rules, and what `node packages/naive/src/checks/check-functions.ts` refuses, are in [the functions README](../README.md). Since EE-253 a shared judge step names its questions by path: each `feed-decisions` step reads [`feed-decisions.questions.json`](../../engine/feed-decisions.questions.json) under the `feed-decisions` detector, and a citation check, where a workflow has one, reads [`citation-check.questions.json`](../../engine/citation-check.questions.json), so the questions live in one file and `node packages/naive/src/checks/check-judges.ts` checks them.

Since EE-263 `weekly-pipeline-review` checks each opportunity's stage criteria with a judge step, `check-stages`, followed by `check-stages-write`, with the stage age left to code, and `campaign-daily-review` screens new leads with `screen-leads` before `answer-leads`, so a lead screened out gets no drafted reply (`packages/naive/src/engine/weekly-judges.ts`).

## Time

Code here reads business time from the one clock, `packages/naive/src/platform/clock.ts` (`now`, `nowMs`, `nowIso`), so `NAIVE_NOW` pins it for a simulation or a test, and reads `wallClock()` only for elapsed time, timeouts, lock staleness and unique names (EE-281). `node packages/naive/src/checks/check-clock.ts` fails on a direct read of the system clock.

## Runtime view: copy to publish

How a public page's words go from nothing to a built page: `naive copy gaps`, `naive copy draft --propose`, a person's decision and merge, the copy gate (`naive copy check`), and the publish build, `node packages/naive/src/functions/marketing-and-sales/marketing/publish-build.ts <channel> <venture dir>`, whose stage 0 is that gate.
Everything here runs on the laptop, in the person's own process, against the business folder. Nothing holds a lock across the steps, so a person, an agent or the site planner may write while a build runs.

### State model checked first

`docs/design/models/copy/Copy.tla` models two elements, the sitemap that plans the first and may plan the second, each element's decision (none, open, decided, merged, withdrawn) and record (none or live), the one-shot decision `site-copy-one-shot` (none, decided, reopened), and one build that runs the copy gate at stage 0 and writes its record at stage 5. TLC checked two rules the code states:

- `RecordTrue`: the build record tells the truth when it is written. Its mode is the mode then in force, a record that says approved has no unapproved element, and a per-element record has every planned element live.
- `AdviceWorks`: for a planned element with no record, the step the gate names can be taken.

On the code as it was, TLC broke both (`Copy.cfg`; `CopyRecord.cfg` checks `RecordTrue` alone). The shortest path for `AdviceWorks` (3 states):

1. `naive copy draft --propose` files `copy-<element>`, open, with options.
2. A person decides it (`mentura decide`) and has not run `mentura merge` yet. The element has no record, so the gate called it missing and named `naive copy draft --element <element> --propose`, and draft refused with "reopen it first", a step that throws the person's choice away.

A longer path breaks the same rule: a person withdraws `copy-<element>`, and because a withdrawn decision is absorbing and draft used one fixed id, no draft could ever ask about that element again.

The shortest path for `RecordTrue` (6 states):

1. `naive copy draft --propose` files `copy-<element>`, so an element is unapproved.
2. A person chooses the one-shot path (`naive copy one-shot --by <person>`) while that element is unapproved.
3. A build starts. Stage 0 passes in one-shot mode.
4. While the builders run, the person takes it back (`mentura reopen site-copy-one-shot --by <person>`).
5. Stage 5 writes a record that says one-shot, built from words no one approved, after the person said no. A longer path does the same with the site planner adding a section during a per-element build, which left a record saying approved while a planned element had no record.

The fix, in two places. `publish-build.ts` runs the copy gate again before it writes the record and refuses at the copy stage when the gate fails or names a different mode or a different set of unapproved elements. `copy.ts` reads an element's latest decision (`lastDecision`): a decided decision not yet merged is named with `mentura merge <decision>` by the gate and by draft, and a withdrawn one is asked again under `copy-<element>-2` (and on) only when a person names the element with `--element`, so a draft over every element leaves the person's withdrawal alone. With that, TLC finds no broken rule (`CopyFixed.cfg`, 4,004 distinct states). `marketing/copy-test.ts` replays the four paths in its section 6, each failing on the code before the fix: `node packages/naive/src/functions/marketing-and-sales/marketing/copy-test.ts`.

### The element on the venture graph

Each element's state is the node kind `copy-element` on the venture graph's one machine (EE-300), in [`packages/naive/src/engine/kinds/copy-element.ts`](../../engine/kinds/copy-element.ts), translated from `CopyFixed.cfg`: `missing`, `held` (an agent's draft of its record waits at the gate), `undecided` (its decision is open or deferred), `decided` (a person answered and `mentura merge` has not run), `withdrawn` (a person withdrew its decision) and `live`, the only done state and so the only one that passes the gate.
`copy.ts` reads the business folder as the kind's events (`elementFacts`, an Effect over `VentureFs`, then `elementStatus`), the gate names each element's next step from that state, and draft asks the kind's `transition` before it files a decision: a decided element has no `draft` row, so draft is refused and names `mentura merge`, and a withdrawn element is drafted only on the `named` guard, which files `copy-<element>-<n>`.
There is one way to find an element's decision: `decisionIndex` reads every decision record once and matches each to the record it decides (`decides.path`, else the file it decides by convention, the rule `undecidedFor` in `packages/naive/src/engine/decisions.ts` reads), so a decision of any id open over `marketing/message/<element>.json` reads undecided, the gate says to decide it, and a draft adds its options there instead of filing a second question; `decisionFor` in the kind names the decision a status is about.
Every function of `copy.ts` that reads the folder is an Effect over `VentureFs` that fails with Naive's tagged errors, and only the entry points run one: the `naive copy` CLI through `runMain`, and `publish-build.ts`, which is sync, through `runSync` at its two copy stages.
The agent harness is asked through the process service (`NaiveProcess` in `packages/naive/src/core/effect/process.ts`), so a hosted run is refused there and `copy-test.ts` stands in for it and reads what the harness was handed. The decision doors and the agent brief are sync and are wrapped in `Effect.sync` where they are called.
Who decides stays on the decision kind; this kind only hears that it happened, as reactions the projector fires.
It does not overlap the document rung (`packages/naive/src/engine/kinds/document.ts`): an element is one message record and its decision, a rung is an artifact built from many records, and a message record going live or changing is what the rung hears as `bound-record-changed`.
Not built: nothing logs the element's events, so its state is read back from the folder on each call, and the door does not admit a message record's write through the kind.

### 1. Draft, choose, merge

- Trigger: a person or the `site-copy` workflow runs `naive copy draft --propose`.
- Steps: the gap report reads the sitemap (`operations/marketing/sitemap.json`) and the matrix's chrome; each element missing or undecided gets one decision at `marketing/message/decisions/<element>.decision.json`, open, class `public-commitment`, with the harness's options added as candidates (each checked against `marketing-message.schema.json` and its cites checked first). A person runs `mentura decide copy-<element> --by <person> --answer <option>`, then `mentura merge copy-<element> --by <person>`, which writes `marketing/message/<element>.json` live.
- Authority: the agent drafts options, never decides; only a person decides and merges.
- Failure path: no harness files the decision with no options and prints the prompt; a candidate that fails the schema is not filed; a decided, unmerged decision is named with `mentura merge`.
- Ends when every planned element's record is live.

### 2. The copy gate and the build

- Trigger: `naive copy check`, or the publish build for a channel.
- Steps: stage 0 runs the gate (`gate` in `marketing/copy.ts`); stages 1 to 4 run the public check, the channel's builders and the verify step; the gate runs again; stage 5 writes `generated/publish-build.<channel>.json` under the output folder with `copy.mode`, `copy.approved` and `copy.unapproved`.
- Authority: no actor passes the gate; only the records and a person's one-shot decision do.
- Failure path: a planned element with no live record refuses at stage 0 and names each element and its next step; a change while the builders ran refuses before the record with "the text changed while the pages were built".
- Ends with a build record, or a refusal naming its stage.

### 3. One-shot, and taking it back

- Trigger: a person runs `naive copy one-shot --by <person> [--why <text>]`.
- Steps: `decisions/site-copy-one-shot.decision.json` is filed if missing and decided with answer `one-shot`, the person's name, time and reason; every build after it passes stage 0 and, while any element is unapproved, records `copy.approved: false` naming those elements. `mentura reopen site-copy-one-shot --by <person>` sets it open again, and the gate asks for the text. Past Validation the reopen needs `--override` and `--why`.
- Authority: only a person; an agent or a name that is no person of the venture is refused before anything is written.
- Failure path: a reopen during a build refuses that build before its record.
- Ends when the person reopens it or every element is live.

### 4. A withdrawn element, asked again

- Trigger: a person runs `mentura withdraw copy-<element> --by <person>` to decline every option.
- Steps: the element reads missing; `naive copy draft --propose` over every element reports it and files nothing; `naive copy draft --element <element> --propose` files `copy-<element>-2`, open, beside the withdrawn one, which stays as it was.
- Authority: the person withdraws and the person decides; the agent only drafts.
- Ends when a later decision is merged, or the sitemap drops the section.

```mermaid
sequenceDiagram
  autonumber
  actor P as Person
  participant C as naive copy (copy.ts)
  participant H as NAIVE_AGENT_CMD
  participant D as marketing/message/decisions
  participant M as marketing/message
  participant B as publish-build.ts
  C->>H: prompt for each missing or undecided element
  H-->>C: two or three candidates each
  C->>D: copy-<element>, open, with candidates (copy-<element>-2 after a withdrawal, named only)
  P->>D: mentura decide, then mentura merge
  D->>M: <element>.json live
  B->>C: stage 0: gate
  alt an element not live and not one-shot
    C-->>B: refused, each element named with its next step
  else passes
    B->>B: public check, builders, verify
    B->>C: gate again
    alt changed while the builders ran
      C-->>B: refused at the copy stage
    else unchanged
      B->>B: generated/publish-build.<channel>.json with copy.mode and copy.approved
    end
  end
```

What the model does not cover, and what the code does not do yet:

- A decision reopened over an element whose record is live leaves the element live, so the gate still passes on the earlier words; the code says so on purpose (`stateOf`), and the model checks no rule against it.
- A change after the second gate run and before the record is written is not caught; the window is the time it takes to write one file.
- The builders read the business while it may change, and the second gate run checks only the copy, not the facts a builder read (not built).
- A one-shot build where every element is live records `copy.approved: true`, because the record says whether the words were approved, not which path was chosen; `copy.mode` still says one-shot.
- Held drafts (an agent's write the gate held), the document ladder of `naive render`, and publishing itself are outside the model. Publishing reads the build record and needs the publication policy and a person's `public-commitment` approval.
