# library

Up: [naive](../README.md)

## What this is

The venture package library (EE-070, EE-071, step 6). A venture package is a folder of records a venture adopts by function, such as foundation, people or money; `catalog.json` lists them. The library also holds the pattern library (EE-268), catalogs of building blocks a business can adopt into its Venture Anatomy Matrix.

## Where things are

| Path | Holds |
|---|---|
| [`packages/`](./packages) | One folder per venture package, each with its `package.json`. |
| [`catalog.json`](./packages/catalog.json) | The catalog beside the packages: every package a venture can adopt. |
| [`patterns/`](./patterns/README.md) | The pattern library (EE-268): catalogs of reusable building blocks, first the St. Gallen Business Model Navigator's 55 business model patterns. |

A package may carry `gate_rules`, which the venture's gate imports (unless `naive.config.json` `gate.packages` leaves the package out). The evidence package's `recipe-keeps-held` holds every agent write to `recipes/**` that is kept as a draft, so an agent's kept recipe becomes the tip without going live (autoresearch build plan item 6); only a person's `mentura accept recipes/<pattern>`, with its holdout check, writes it live (item 8).

Data packages hold master data a venture keeps without end, such as customers, investors and money. The competitors package ([`packages/naive/library/packages/competitors/`](./packages/competitors/README.md)) is one: it owns the competitor record types and ships open signal types and listeners in `signals/types/<id>/<version>.signal.json` and its manifest's `listeners` (signal library build item 6).

The finance package owns the spend register (`spend-register`, `finance/spend/[id]`, lead agents build item 2): one paid service per record, written only by the finance agent or a person. Its manifest gives the package a layer (`purpose`), as every package that owns a record type has. Since EE-290 it also owns the business's financial facts in the XBRL model (`financial-facts`, `finance/facts/[id]`: a concept, a value, a unit, a period, a member per dimension, a scenario and a cited source) and its extension taxonomy (`extension-taxonomy`, `finance/taxonomy`: its own members of the shared dimensions and its extension elements, each anchored to the shared concept it narrows), and lists [`packages/naive/src/checks/check-financial-facts.ts`](../src/checks/check-financial-facts.ts) among its checks. Since EE-291 it also owns the standard chart of accounts (`account-catalog`, `packages/naive/src/functions/finance/accounts.json`) and each business's own chart (`chart-of-accounts`, `finance/accounts`), with [`packages/naive/src/checks/check-chart-of-accounts.ts`](../src/checks/check-chart-of-accounts.ts).

The investor-relations package (function `external-relationships`) owns the raise (`raise`, `investor-relations/raises/[id]`: one fundraise with its ask, milestone, stop date, exemption, materials, target investors and meetings) and the stakeholder update (`stakeholder-update`, `investor-relations/updates/[id]`: one investor or board update). The capabilities package (function `capabilities`) owns the process catalog (`process`, `capabilities/processes/[id]`) and postmortems (`postmortem`, `capabilities/postmortems/[id]`). All four are written only by their function's agent or a person (writer function).

The raw package owns the raw record types: `raw-source` and `raw-text` (a founder-supplied source and its text), and, from raw triage build item 1 (`docs/design/RAW_TRIAGE_2026-11-09.md`), `raw-dump` (one capture per file at `raw/dump/<id>.md`) and `triage` (one triage run at `raw/triage/<id>.json`). All four are immutable once written.

The it package ([`packages/naive/library/packages/it/`](./packages/it/package.json)) is a data package the it function owns (lead agents build plan item 7): it owns the `connection` record type (`it/connections/<id>.json`, route `it/connections/[id]`), the capability cluster catalog, the language rubric (`language-rubric`, EE-189, the method record for judging which programming language fits a system) and the visibility rubric (`visibility-rubric`, EE-222, the method record for judging how much of an activity a kind of tool makes visible to the system), and gives the it function its first write routes.

The marketing package ([`packages/naive/library/packages/marketing/`](./packages/marketing/package.json)) also owns `publish-terms` (`marketing/publish-terms.json`, route `marketing/publish-terms`, EE-214): the names the publishing lint marks, so the function that owns the words sets its own terms without the whole config. It holds names only, never severities or waivers, which stay in `naive.config.json`.

The sales package ([`packages/naive/library/packages/sales/`](./packages/sales/package.json)) is a data package the marketing and sales function owns: it owns the `opportunity` record type (`sales/opportunities/<id>.json`, route `sales/opportunities/[id]`), the sales pipeline from lead to won or lost. The support package ([`packages/naive/library/packages/support/`](./packages/support/package.json)) is a data package the customer service function owns: it owns `support-policy` (`support/policy.json`, route `support/policy`) and `support-case` (`support/cases/<id>.json`, route `support/cases/[id]`), and gives the customer service function its first write routes.
The assets package ([`packages/naive/library/packages/assets/`](./packages/assets/package.json)) is a data package the assets function owns: it owns the `fixed-asset` record type (`assets/register/<id>.json`, route `assets/register/[id]`) and the `lease` record type (`assets/leases/<id>.json`, route `assets/leases/[id]`). The legal package owns the `risk` record type (`legal/risks/[id]`) and the `obligation` record type (`legal/obligations/[id]`) for the risk-and-compliance function, and the finance package owns `budget` (`finance/budget/[id]`) beside the spend register.

The operations package lists the record store's `packages/naive/src/platform/check-sources.ts` and `packages/naive/src/platform/check-where-used.ts` among its checks, for the source map and the where-used list it keeps optional.

The foundation package lists `packages/naive/src/records/validate.ts` among its checks: records are validated in JavaScript, with no Python. It also lists `packages/naive/src/checks/check-goals.ts` (EE-210), which checks the goal ledger it owns: the parents, successors, results and the requirements that derive from each goal.

The validation package also owns the validation plan (`validation-plan`, `validation/plan.json`, EE-156): the assumptions not yet demonstrated, each with the gate item it bears on, its test, the result that counts as passing and a date. The discovery gate's validation-plan item reads it. Its route is `validation/plan`.
