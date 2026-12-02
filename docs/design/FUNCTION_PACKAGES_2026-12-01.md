# Function packages

Date: 2026-12-01. Decision: EE-284. Builds on EE-283 (strategy building blocks) and EE-071 (venture packages).

Torian, 2026-12-01: the eight strategy documents together have no standard name, so Naive names them, "because it will function as a package throughout the rest of the software". He accepted every recommendation that followed.

## The decision

1. **A package is what a business installs and turns on**, the way a project lists a dependency. Selling a package (a Mentura tier) and delivering one (the bundle sent to a bank) sit on top of the installed package. They are not separate meanings.
2. **There is one package per APQC function, named by the function's noun:** Strategy Package, Products and Services Package, Marketing and Sales Package, Finance Package, and so on, 13 in all. Its id is the function id.
3. **A function package holds everything its function needs:**
   - the elements and the documents built from them (`elements.json`, EE-283);
   - the record types that are the elements' homes;
   - the workflows and the agent that keep them current;
   - the checks;
   - connectors, where the function has some (the Finance Package brings Stripe, Mercury and Ramp).
4. **The bundles Naive has today merge into these 13.** The 31 library packages (`packages/naive/library/packages/`), the 13 function modules (`packages/naive/src/functions/<function>/`) and Mentura's kits overlap today. The function module becomes the package. A kit extends a function package. `PACKAGE_FUNCTION` in `packages/naive/src/core/venture-paths.ts` already says which function owns each library package folder, so it is the map the migration follows.
5. **Packages have tiers by phase.** A business in Discovery gets the core of a package first, such as the business model canvas and the executive summary, and the full set later. The tier is read from the need-now priors Naive already keeps per record type: an element is in the current tier when its home's prior meets the suggestion line in the business's phase.
6. **Documents keep their standard titles.** A person opens and sends the business plan, not the package. The package is the folder and the bundle. It exports as one PDF with a cover and contents for the moment a business sends its plan to a bank or a partner.
7. **"Package" has one meaning: a function package.** It replaces the library-package meaning. The handoff "package" the membership gate checks (`check-nouns.ts --package`, `check-ready.ts`) is renamed "handoff". The npm package (`naive-framework`) and the repository's `packages/` folder never reach a person.

## Shape

```mermaid
flowchart TB
  subgraph Today
    L[31 library packages]
    F[13 function modules]
    K[Mentura kits]
  end
  subgraph After["13 function packages"]
    P["Strategy Package<br/>elements, records, documents,<br/>workflows, agent, checks, connectors"]
    Q[Products and Services Package]
    R["... 11 more"]
  end
  Shared["Core: decisions, evidence, raw"]
  L -- "PACKAGE_FUNCTION" --> After
  F -- "becomes" --> After
  K -- "extends one" --> After
  After -. cite .-> Shared
  B[venture.json packages] -- "installs" --> After
```

The core, `decisions/`, `evidence/` (with the validation records, bets and pre-registrations, EE-283) and `raw/`, belongs to no single function. Every business has it installed, and every package cites it.

## Today's library packages, by function

The fold is read from each library package's records and their `function` in the data model, which mostly agrees with `PACKAGE_FUNCTION`; where the two differ, the records decide.

| Function package | Library packages folded in |
|---|---|
| Strategy | foundation, competitors |
| Products and Services | product |
| Marketing and Sales | marketing, sales, customers, deals |
| Supply Chain | supply-chain |
| Service Delivery | service-delivery |
| Customer Service | support |
| Human Capital | people |
| IT | it |
| Finance | finance, money, fund |
| Assets | assets |
| Risk and Compliance | legal |
| External Relationships | relationships, investors, investor-relations |
| Business Capabilities | capabilities, operations |
| Core, always installed | decisions, evidence, validation (the evidence area of EE-283), raw |

The five library packages of kind `handoff` are not packages. They become handoff templates under the function that owns them: cofounder under Human Capital, counsel under Risk and Compliance, investor and partner under External Relationships, engineering under Products and Services.

## Build order, one pull request each

1. This decision and design.
2. A package manifest in each function module. It lists the record types whose `function` is that function and checks that every record type sits in exactly one package. It also lists the package's elements and documents (its `elements.json`, once the function has one), its tiers by phase and the connectors it brings.
   The manifest also carries the function's contract with the other functions (approved by Torian on 2026-12-02): `elements_owned`, the elements it exports and who reads each; `elements_read`, the elements it imports, each naming its owning function, which it cites by id and never copies; and `checks`, the cross-function checks, each naming its own element, the owner's element it must agree with, and that a disagreement is recorded as a conflict and never resolved silently. Actual figures belong to finance and planned figures to strategy, so strategy's targets are checked against finance's actuals. Each element also names its `sources`, the kinds of system of record its values come from (a payment processor, a bank, a spend tool, a filed statement), because a value should come from a statement that can be checked. The real-ventures evaluation set (tchjhnsn/Dogfood) reads the same manifest.
3. `venture.json` `packages` takes function ids. A `naive upgrade` migration maps each business's library package names to function ids through `PACKAGE_FUNCTION`, and `naive upgrade --adopt <function>` installs a function package.
4. The library packages are archived, the handoff kinds become handoff templates under their functions, and a kit names the function package it extends.
5. The handoff "package" wording in the checks is renamed "handoff".
6. The package export: every document of an installed package as one PDF with a cover and contents, each document marked draft until a person approves it.
7. The interface says "Strategy Package" and shows each package's progress as the elements that hold a value, such as "Strategy Package: 22 of 29 elements".

Not built: everything after step 1.
