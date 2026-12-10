# coaching

## What this is

A whole box, filled in, so a reader can see what the graph looks like when it is populated.

The exemplar of a finished business folder: what a person's file system holds after running a business on Naive for most of a year. The business is invented. Steadfast Coaching is a one-person online strength coaching service for busy parents that grew to 58 clients and one contractor, and now stands in the Beachhead phase. Every name, client, number and date in it is fiction, and every record agrees with the others: the price a decision set is the price the offers charge, the clients the goals count are the clients the customer records list, and the requirement a postmortem led to is the one the check-in process enforces.

It holds 94 of the 138 record types a business can keep (`level: venture` in `../../data-model.json`), across all 12 functions the business runs. The other software example (`../software`) is smaller and covers a software product.

## Where things are

| Path | Holds |
|---|---|
| `workspace.json` | The workspace that holds the one business |
| `ventures/steadfast/venture.json` | Who the business is: its promise, industry (NAICS 611620), phase and the functions it runs |
| `ventures/steadfast/raw/`, `ideas/` | The founder's idea in her own words, the idea map and graph built from it, an interview note, and a triage of a later dump |
| `ventures/steadfast/foundation/` | The telos, goals, requirements, bets, the pre-registration that tested demand before anything was built, the problem tree, the customer profile, constraints, exit criteria and the target architecture |
| `ventures/steadfast/validation/` | Five interviews, the solution, pricing, product-market fit, go-to-market, plan, operations readiness and beta feedback |
| `ventures/steadfast/competitors/`, `markets/`, `industries/` | Three alternatives with their signals, and the market and industry cells |
| `ventures/steadfast/products/`, `product/` | The product card, its capabilities, two version scopes, the product anatomy answers and two bugs |
| `ventures/steadfast/service-delivery/`, `customers/`, `sales/`, `support/` | Offers, engagements, eight clients, two opportunities, the support policy and three cases |
| `ventures/steadfast/marketing/`, `operations/marketing/` | The brand, design system, sitemap, every page's words as message records, home page content and the site presence |
| `ventures/steadfast/money/`, `finance/` | Two accounts, the money summary, a month of spend and the year's budget |
| `ventures/steadfast/people/`, `governance/` | The people, founder profile and team plan; ownership, decision rights, delegation, publication policy, internal terms and exit |
| `ventures/steadfast/legal/`, `supply-chain/`, `assets/`, `it/` | Risks and obligations, suppliers and a purchase order, two fixed assets, and three connections |
| `ventures/steadfast/operations/` | Activity assignments, element owners, lead plans, the Fall Reset campaign time box, three meetings, four digital workers, the coaching team and two handoffs |
| `ventures/steadfast/capabilities/`, `evidence/`, `knowledge/`, `artifacts/` | Two processes, a postmortem, four evidence results, a judgment and an approved one-pager written for a partner, with its reading copy |
| `ventures/steadfast/views/` | Five saved views: the sales pipeline and the capabilities as boards, Maya's open decisions as a table, the goals as cards and the meetings by day. `naive obsidian` turns them into Bases views |
| `ventures/steadfast/decisions/` | Four decided decisions and one still open with two candidates (in-person workshops) |
| `ventures/steadfast/provenance.jsonl` | One baseline line per record, so each record's bytes can be proven against the log |

## Run and test

- `node packages/naive/src/checks/check-ventures.ts packages/naive/src/records/examples/coaching` and the other workspace checks (`check-goals`, `check-derivation`, `check-problems`, `check-telos`, `check-governance`, `check-team`, `check-validation`) pass, and `node test.ts` runs them.
- `node packages/naive/src/platform/check-records.ts packages/naive/src/records/examples/coaching/ventures/steadfast` validates every record against its schema.
- `node packages/naive/src/platform/check-provenance.ts packages/naive/src/records/examples/coaching/ventures/steadfast` checks the log's chain. The blob store (`.naive/`) is not committed, so a version's bytes can be read back only on a machine that ran the baseline.

## How it connects

It is read the way a real business is: the router, the CLI and every checker take its folder. `naive obsidian packages/naive/src/records/examples/coaching/ventures/steadfast --out <your vault>` writes it as Obsidian notes with Bases views, to see it the way a Notion workspace looks. The site can show it as the answer to what a finished Naive folder contains.

## Not built

- The 44 business record types it leaves out. Those a one-person coaching service would not keep: fund terms, fund thesis, deals, investors, raises, stakeholder updates, a board, a founder agreement and leases. Those added to Naive after it was written: the strategy building blocks (mission, vision, values, value proposition, market analysis, business model, SWOT and strategic initiatives), document passages and permission configurations. Master records it has no use for yet: parties, accounts (it keeps clients as customers), worker memory, data streams and a Product Anatomy input (its anatomy is the answers file alone). Machine logs: telemetry, traces, lint findings, judge answers, detector trials and the freshness log. Signals and recipes: signals, the signal log, recipes, eval plans, experiments and receptions. Releases, packages and the public assets register. Derived records: decision impact, where-used, activity and activity summaries. A detector of its own, because it follows every one of Naive's default lines. The venture core counts as held, because it has no file of its own and its fields are in `venture.json`.
- Its history is a baseline, not the writes that built it: every record entered the log at once, one `baseline` line each, so a record's history, a goal's history and a feature's status history show one version. A script that replays the writes in date order is not built. It would add little while the blob store (`.naive/`) is not committed, because an as-of read of a replayed version needs the bytes that store holds.
