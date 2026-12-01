# Build or integrate: which business systems Naive builds and which it connects

Status: proposed, for Torian. Written 2026-11-30 from the project thread "Shape agent-first navigation for Mentura", after Torian asked who Naive's competitors are in the ERP category and which of their capabilities Naive should rebuild. It follows docs/design/SYSTEMS_AS_VIEWS_2026-11-30.md (PR #295), which describes the whole as a composable ERP built on a version-controlled record store.

## 1. The rule

**Integrate where the value is a regulated rail or a network. Build where the value is the data model.**

| Integrate | Build |
|---|---|
| What makes it valuable is outside software: a licence, a bank or card network, tax and payroll rules for many places that change every year, a counterparty's network | What makes it valuable is the shape of the records, their rules and the workflows over them |
| Moving money, issuing cards, payroll, tax calculation and filing, bank feeds, e-signature, email and calendar delivery, video calls | Customers and deals (CRM), projects and work, knowledge, people records, decisions, strategy, experiments, the views over all of them |
| The outside system is the system of record for what it owns, and Naive reads it, links it and governs decisions about it | Naive's record store is the system of record, and an outside tool is at most an import source or a two-way sync |

Two tests decide a case that is not obvious:

1. **Could a small team build it correctly in weeks with agents, and keep it correct with no licence or network?** If yes, it is a data-model system: build it. If keeping it correct needs a licence, a bank relationship, or tracking law in many places, integrate.
2. **If this data lived outside the store, would the business stop having one store?** Customer, work and knowledge data are what every function reads. Keeping them outside breaks Naive's main difference, so build them. Card transactions or payroll runs are read by finance and summarized; mastering them elsewhere costs nothing structural.

A third case: **a system Naive will build later but a business already uses**. Naive connects to it first (import, then sync), and the business moves when Naive's version is good enough. That is how Naive treats Attio, HubSpot, Linear, Notion or Jira.

## 2. Naive already has the machinery

Nothing new is needed to express this rule. Naive's existing pieces are:

| Piece | What it gives | Where |
|---|---|---|
| Source-of-truth matrix (EE-042) | Names the system of record and owner for each record type, attribute and context. An outside system can be the system of record for a record type or a single field | `packages/naive/src/store/connectors/resolve.ts`, `<venture>/knowledge/sources.json` |
| Connection record | The eight-point connection contract per outside system: what it is authoritative for, sync direction, least-privilege access, signed events, external ids, actions needing a person with their decision class, idempotency and reconciliation, and the exit plan | `packages/naive/src/records/connection.schema.json`, checked by `check-connections.ts` |
| Capability clusters | Which business capability each connection fills | `packages/naive/src/functions/it/capability-clusters.json` |
| Decision classes | Sending, paying and signing need a person (`public-commitment`, `spend-money`, `legal-or-terms`) | `<venture>/governance/decision-rights.json`; the gate and delegation |
| Framework and platform split (EE-041) | Connectors that reach a vendor belong to the app that hosts Naive (the platform), not to the offline framework | `packages/naive/src/store/connectors/index.ts` (`registerConnector`) |

So "integrate" in Naive means: a connection record says what the outside system is authoritative for and what needs a person, the source map names it as system of record, and a platform connector does the reading and writing. "Build" means: record types, invariants, workflows and starter views in the framework.

## 3. How the ERP field splits under the rule

| Capability | ERP vendors that sell it | Naive | Why |
|---|---|---|---|
| Customers, deals, accounts (CRM) | Dynamics 365, NetSuite, Odoo, Attio, HubSpot, Salesforce | Build | Views over party and opportunity records (#293, SYSTEMS_AS_VIEWS). Connect Attio and HubSpot for import and sync |
| Projects, work, time boxes | Odoo, NetSuite, Linear, Jira | Build | Already records (epic, feature, story, time box) |
| Knowledge | Confluence, Notion | Build | Documents rendered from records (WORKSPACE_KNOWLEDGE_REPOSITORIES) |
| People records, roles, teams, workers | Workday, Rippling, Dynamics | Build | Already records; teams follow Team Topologies |
| Payments, invoices, subscriptions, revenue data | Stripe; ERPs integrate it too | Integrate: **Stripe** | Card network and licences. Validation's `payments` capability (P6) points here |
| Cards, spend, bill pay, reimbursements | Ramp, Brex, Expensify | Integrate: **Ramp** | Card issuing and bank partners. Ramp transactions become `finance/spend` records with Ramp as system of record |
| Bank balances and transactions | Every ERP, through aggregators | Integrate: **Plaid** or the bank's feed | Bank network |
| General ledger and close | NetSuite, Intacct, QuickBooks, Xero, Rillet, Campfire, DualEntry | Integrate now (QuickBooks or Xero export), build later | The ledger is data, but auditors and accountants must trust it. Build ledger entries and invoices as Naive's first real ERP pack, with export kept for the accountant |
| Payroll | Gusto, Rippling, Deel, Workday | Integrate | Payroll law in every place a business employs people |
| Sales tax and VAT | Avalara, Stripe Tax, Anrok | Integrate | Rates and nexus rules in thousands of places, changing constantly |
| E-signature | DocuSign, Dropbox Sign | Integrate | Legal validity and audit trails others already certify |
| Email, calendar, booking, calls | Google Workspace, Microsoft 365, Calendly, Cal.com, Zoom, Google Meet | Integrate | Delivery networks. These carry the conversation loop (design PHASES_SUBPHASES_AND_PLAYBOOKS, section 4) |
| Procurement, suppliers, purchase orders | SAP Ariba, Coupa, Ramp | Build the records (supplier, purchase order already exist), integrate payment | The records are data; paying the supplier is a rail |
| Inventory, manufacturing, warehousing | SAP, Infor, Epicor, Odoo | Not now | Outside the ventures Naive serves first |

## 4. Integration order

| Order | Integration | Why first | Unlocks or feeds |
|---|---|---|---|
| 1 | Stripe | Validation's experiments that take money (presale, mock sale, crowdfunding) need it | `payments` capability (V2), revenue as validation evidence (already named in decisions.json) |
| 2 | Calendly or Cal.com, Google Workspace or Microsoft 365, Zoom or Meet | The conversation loop writes the interviews Discovery's D3 checkpoint counts | `booking` capability (D3), meetings and transcripts (P7) |
| 3 | Ramp | Spend is the first finance record a running venture produces in volume | `finance/spend` with Ramp as system of record; the token and money budget |
| 4 | Plaid or bank feeds; QuickBooks or Xero export | Cash position, and an accountant who can work today | Runway, month-end close until Naive's ledger exists |
| 5 | Attio and HubSpot import and sync | Teams already on a CRM can adopt Naive without moving first | Party and opportunity records |
| 6 | Payroll (Gusto, Rippling or Deel) and tax (Stripe Tax or Avalara) | Only once there are employees or tax nexus | People and finance records |

Each integration ships as: a connection record template (the eight-point contract filled for that vendor), its source-map rules, a platform connector passing the connector contract suite, and the decision classes for its actions. A connector existing never grants permission to act. The connection record says what is allowed.

## 5. Companies to watch

- **Attio** is the closest company to Naive's idea: a flexible data model with objects, lists and views, plus AI, starting from CRM. Naive competes with it and does not depend on it, because customer data mastered in Attio would mean the business no longer has one store. Naive offers an Attio connector for import and two-way sync. Watch for Attio moving beyond CRM toward the whole business.
- **Ramp** is a partner: it moves the money and Naive owns the records and decisions around it. Watch its moves into procurement, accounts payable and treasury, which overlap Naive's finance and supply-chain records. The line to hold: the purchase order, supplier approval and spend decision are Naive records; the payment is Ramp's.
- **Rippling** builds many products over one employee record (its "compound startup" strategy). It is the nearest example of one store across functions, centred on people instead of the whole business.
- **Odoo and ERPNext** are open-source ERPs whose data models are public. Naive may study their data models and behaviour. It does not copy their code, which is under copyleft licences (Odoo Community under LGPL v3, ERPNext under GPL v3).

## 6. What follows

1. A decision in Naive's ledger adopting the rule in section 1, once Torian accepts this document.
2. P6's capability registry names Stripe's connection as what the `payments` capability acts through, and the booking connections for `booking`.
3. A connection record template per integration in section 4, in order, each with its source-map rules.
4. Finance's first ERP pack: ledger entry and invoice record types, with QuickBooks and Xero export, as the step that makes "ERP" a public claim (SYSTEMS_AS_VIEWS, section 4).

## Sources

- Naive: EE-037 (federated knowledge layer), EE-041 (framework and platform), EE-042 (source-of-truth matrix), `connection.schema.json`, `capability-clusters.json`, `docs/design/SYSTEMS_AS_VIEWS_2026-11-30.md`, `docs/design/PHASES_SUBPHASES_AND_PLAYBOOKS_2026-11-30.md`.
- Competitor records in the Mentura venture (`k-base/competitors/`), written 2026-11-30 from public sources.
- [Odoo licensing](https://www.odoo.com/documentation/master/legal/licenses.html); [ERPNext licence (GPL v3)](https://github.com/frappe/erpnext/blob/develop/LICENSE).
