# coaching

## What this is

The exemplar of a finished business folder: what a person's file system holds after running a business on Naive for most of a year. The business is invented. Steadfast Coaching is a one-person online strength coaching service for busy parents that grew to 58 clients and one contractor, and now stands in the Beachhead phase. Every name, client, number and date in it is fiction, and every record agrees with the others: the price a decision set is the price the offers charge, the clients the goals count are the clients the customer records list, and the requirement a postmortem led to is the one the check-in process enforces.

It holds 89 of the 140 record types a business can keep (`level: venture` in `../../data-model.json`), across all 12 functions the business runs. The other software example (`../software`) is smaller and covers a software product.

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
| `ventures/steadfast/money/`, `finance/` | Two accounts, the money summary, a month of spend, the year's budget, the extension taxonomy (members of the shared dimensions and one extension element), a quarter of financial facts (EE-290), enough for the four standard statements to render with every figure a reported fact (EE-299), and Steadfast's own chart of accounts, 20 accounts on a cash basis mapped onto the standard chart (EE-291) |
| `ventures/steadfast/people/`, `governance/` | The people, founder profile and team plan; ownership, decision rights, delegation, publication policy, internal terms and exit |
| `ventures/steadfast/legal/`, `supply-chain/`, `assets/`, `it/` | Risks and obligations, suppliers and a purchase order, two fixed assets, and three connections |
| `ventures/steadfast/operations/` | Activity assignments, element owners, lead plans, the Fall Reset campaign time box, three meetings, four digital workers, the coaching team and two handoffs |
| `ventures/steadfast/capabilities/`, `evidence/`, `knowledge/`, `artifacts/` | Two processes, a postmortem, four evidence results, a judgment and an approved one-pager with its reading copy |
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

- The 42 business record types it leaves out: those a coaching service would not keep (fund terms, deals, investors, raises, board, leases), the newest master records (parties, worker memory), the machine logs (telemetry, traces, lint findings, judge answers), signals and recipes, releases and packages, and a few derived records (decision impact, where-used, freshness log, activity summaries).
- Its history is a baseline, not the writes that built it: every record entered the log at once.
