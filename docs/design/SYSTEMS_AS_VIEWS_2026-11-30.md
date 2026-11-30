# Business systems as views over one record store

Status: proposed, for Torian. Written 2026-11-30 from the project thread "Shape agent-first navigation for Mentura". It follows docs/design/WORKSPACE_KNOWLEDGE_REPOSITORIES_2026-11-30.md (PR #287).

## 1. What we are and are not building

| Layer | What it is | Built by us? |
|---|---|---|
| Naive | The framework and conventions: record types, schemas, the gate, provenance, the 13 functions, workflows | Yes |
| The record store | The platform underneath: a version-controlled record store, the business's system of record (G-041 in the vault) | Yes |
| Harnesses | What people work in: an IDE, a knowledge space, a CLI, chat | One: the team workspace |
| Agents | Digital workers shipped ready to use, plugged into any harness | Yes, through MCP, the Claude Code plugin and `NAIVE_AGENT_CMD` |

Decisions Torian accepted on 2026-11-30:

1. **No IDE.** Claude Code, Codex, Grok and Cursor are the IDEs. They reach Naive through its MCP server and plugin, and our agents plug into them.
2. **A solo founder needs nothing new.** An Obsidian vault, an IDE and Naive's agents are enough, because records are plain files in a folder. Keeping records readable in Obsidian is an explicit goal for that path.
3. **Teams get one workspace.** What no existing tool gives a team is one shared, governed record store with history, a gate on what agents may write, and views over it. That is the one harness we build.

```mermaid
flowchart TB
  subgraph Harnesses
    IDE[IDEs: Claude Code, Codex, Cursor]
    OBS[Obsidian vault, solo founder]
    WS[Team workspace: views, knowledge spaces]
  end
  AG[Digital workers] --> IDE
  AG --> WS
  IDE -->|MCP| N
  OBS -->|plain files| RS
  WS -->|HTTP API| N
  N[Naive: schemas, gate, workflows] --> RS[(Version-controlled record store)]
```

## 2. Does "the data is the product, everything else is a view" hold for every system?

Mostly, but not with views alone. Each familiar business system turns out to be five things over one record store:

| Part | What it is | Where it lives |
|---|---|---|
| Records | The data, with its schema | The record store |
| Invariants | Rules the data must always obey | The record store and its checks, never a view |
| Views | Ways of looking at the records | Saved views, generated on request |
| Workflows | Steps and states the work moves through | Naive's function workflows and statecharts |
| Actions | Changes with effects outside the store (send, pay, publish) | The gate and connectors, approved per decision class |

A view can show anything. It cannot keep a ledger balanced, stop a deal skipping a stage, or send an email. That is why the data, its rules and its workflows sit below the views.

| System | Records Naive has or needs | Views | Workflows | Actions outside the store | Invariants that cannot live in a view |
|---|---|---|---|---|---|
| CRM | party (#293), opportunity, customer, account | Pipeline board, account table, activity timeline | Lead to won or lost, follow-ups | Send email, book meetings | A stage can only move forward through its criteria |
| Knowledge management (KMS) | Documents rendered from records, pages, decisions, memory | Page tree, wiki, search, verified or stale | Knowledge-Centered Service: capture while working, scheduled review | Publish | Every section cites the record and field it came from |
| Project tracker | epic, feature, story, time box, goal | Kanban, iteration board, roadmap | Portfolio Kanban, iterations | Notify | A story belongs to one feature in one iteration |
| Service desk | support case, bug | Queue, SLA board | Triage, escalation, resolution | Reply to customer, refund | A refund needs the refunds authority |
| Applicant tracking and HR | people, role, worker, team (in progress) | Candidate pipeline, org chart, team pages | Hiring, onboarding, worker statechart | Offer letters | Only a person activates a worker |
| CMS | marketing message, marketing content, site pages | Page list, editor, preview | Copy gate, publication ladder | Publish to the site | Public words need a person (public commitment) |
| Finance | spend, money account, budget, invoice (needed) | Ledger, budget vs actual, runway | Month-end close, approvals | Pay, invoice | Debits equal credits; spend over authority is refused |
| Supplier management | supplier, party | Approved supplier list | Supplier approval, review due | Purchase orders | A supplier is approved by a person before use |
| Token budget | allocation, spend, contingency (prototype) | Budget page, spend by worker | Monthly allocation, top-up rule in code | None | Nothing passes the business cap |

So the concept holds in this form: the data and its rules are the product, workflows and actions are shared machinery, and each "system" is a starter set of views and workflows over the same records. A business never migrates between systems, because there is only one store.

## 3. The broader category

| Established term | Who defines it | What it says | Fit |
|---|---|---|---|
| Enterprise resource planning (ERP) | Gartner coined it; SAP and Oracle describe it | One integrated system across business functions on a shared database, the single source of truth for the modules | Closest. Our modules share one store across all 13 functions |
| Composable ERP | Gartner | An ERP assembled from modular building blocks over APIs, after its 2013 "postmodern ERP" breaking up the monolith | Close. Our systems are composed from views and workflows |
| System of record vs system of engagement | Geoffrey Moore (2011) | The authoritative core, versus the decentralized tools people interact through | The record store is the system of record; the workspace, IDEs and chat are systems of engagement |
| Low-code application platform (LCAP) | Gartner | Platforms for building applications quickly from models and prebuilt components, now with generative AI | Describes the view-building layer, not the store |
| Work OS | monday.com, a vendor term | A platform where teams build custom workflow apps | Same shape, but a vendor's own category |

Recommendation: describe it with established terms, not a new slogan. It is a **composable ERP built on a version-controlled record store**: one system of record for every function, with each business system composed from views and workflows, and digital workers doing much of the work. ERP carries weight from large vendors, so the product's public wording can lead with what a founder gets rather than the category, while the architecture documents use these terms.

## 4. What follows

1. Each "system" ships as a starter pack: its record types, its saved views and its workflows, all data, so the AI can extend it and a person can edit it.
2. Invariants are enforced where the data lives (schemas, cross-file checks, the gate), never in a view.
3. Actions with outside effects always go through the gate and a connector, with a decision class per action (Naive's existing `public-commitment`, `spend-money`, `legal-or-terms`).
4. Missing record types to add when a system is built: invoice and ledger entry (finance), candidate (applicant tracking), knowledge page (KMS), activity (CRM).

## Sources

- [TechTarget, ERP definition](https://www.techtarget.com/enterprise-software/definition/ERP-enterprise-resource-planning) and [Oracle, What is ERP](https://www.oracle.com/au/erp/what-is-erp/)
- [TechTarget, postmodern to composable ERP](https://www.techtarget.com/searcherp/podcast/Evolution-of-postmodern-ERP-to-composable-ERP-explained) and [Gartner ERP glossary](https://www.gartner.com/en/information-technology/glossary/enterprise-resource-planning-erp)
- [TechTarget, systems of engagement (Moore, 2011)](https://techtarget.com/searchcio/definition/systems-of-engagement)
- [Gartner, enterprise low-code application platforms](https://www.gartner.com/reviews/market/enterprise-low-code-application-platform)
- [monday.com, Work OS](https://monday.com/work-operating-system)
- Naive: data-model.json, documents.json, the gate's decision classes, and PRs #287 to #294.
