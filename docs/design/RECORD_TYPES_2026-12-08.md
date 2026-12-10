# Naive's missing record types: the full list

From the 64 lines the debt triage gave this feature (main a7bc237). About 200 names in the function skills collapse to 89 record types, because one standard concept often covers several names (one `incident` for IT, risk and service delivery; one `policy` for fifteen kinds of policy). Each type gets a schema, a route, a generator and, unless it is a dated fact, a lifecycle on the graph machine.

## Lifecycle shapes (each model-checked once, each type picks one)

- **document**: draft -> in-review -> approved -> superseded | retired (approve, retire: a person)
- **case**: open -> in-progress -> resolved -> closed; resolved -> in-progress on reopen; open|in-progress -> withdrawn (close: a person)
- **request**: draft -> submitted -> approved | rejected; approved -> fulfilled | cancelled (approve, reject: a person)
- **commitment**: draft -> issued -> settled | disputed -> settled | void (issue, void: a person, an outside commitment)
- **program**: proposed -> active <-> on-hold -> completed | cancelled (activate, cancel: a person)
- **register**: proposed -> active -> retired (activate, retire: a person)
- **run**: planned -> running -> completed | failed; completed needs a person's approval where money or people move
- **fact**: no status: a dated observation or line that is appended, never moved

## The types, by owning function


### assets

| Type | Lifecycle | Standard | Covers |
|---|---|---|---|
| `access-grant` | register | ISO 27001 A.7.2 | facilities access list, issued key or fob |
| `hazardous-substance` | register | GHS rev 10 SDS | hazardous material inventory, safety data sheet |
| `maintenance-plan` | document | ISO 55001, EN 13306 | maintenance policy, maintenance target, capital plan |
| `permit` | request | ICC building permit fields | permission or permit |
| `property-option` | register | OSCRE | property shortlist |
| `waste-manifest` | commitment | US EPA Form 8700-22 | disposal manifest |
| `work-order` | request | ISO 55000, ISO 14224 | work order, maintenance request, job history (derived), construction schedule items, defect list (as items) |

### capabilities

| Type | Lifecycle | Standard | Covers |
|---|---|---|---|
| `benchmark-comparison` | fact | APQC Open Standards Benchmarking | benchmark record (named apart from the eval benchmark type) |
| `knowledge-article` | document | KCS v6 | support knowledge article |
| `measure` | register | ISO/IEC 15939 | measure, IT measure, sales measure, scorecards (as views), CS metrics, maturity score, capture rate |
| `measure-reading` | fact | ISO/IEC 15939, XBRL fact | measure series, time series, process baseline, IT measure reading |
| `project` | program | ISO 21502, ISO 21504 (portfolio field) | capital project, fit-out project, IT project, portfolio, project plan, move plan, milestone (part), cost-to-date (field) |
| `stakeholder` | register | ISO 21502 4.4 | stakeholder register |

### customer-service

| Type | Lifecycle | Standard | Covers |
|---|---|---|---|
| `recall` | case | ISO 10393 | product recall |
| `return-authorisation` | request | UBL 2.3 ReceiptAdvice | return or RMA, return authorisation |
| `survey` | program | ISO 20252, NPS | satisfaction survey |
| `survey-response` | fact | ISO 20252 | score record, survey answers |

### external-relationships

| Type | Lifecycle | Standard | Covers |
|---|---|---|---|
| `advocacy-position` | document | US LDA disclosure fields | lobbying position, political risk assessment (as a risk link) |
| `board-meeting` | program | Robert's Rules, Model Business Corporation Act 8.20 | board meeting, minutes (field) |
| `contract` | commitment | OASIS LegalRuleML, UBL Contract | contract register, service contract, employment agreement, lender covenant (terms), take-back route terms |
| `ip-asset` | register | WIPO ST.96 | intellectual property register |
| `legal-matter` | case | LEDES matter, UTBMS | matter file for outside counsel, dispute, litigation |
| `partner` | register | W3C ORG membership, party role | partner or alliance, analyst, publication, government body, standards body, trade group, outlet, media list entry (all as a role on a party) |
| `press-release` | commitment | Schema.org NewsArticle | press release |

### finance

| Type | Lifecycle | Standard | Covers |
|---|---|---|---|
| `customs-declaration` | commitment | WCO Data Model 3.x, HS 2022 | customs declaration, tariff classification, duty calculation, preference claim |
| `exchange-rate` | fact | ISO 4217, ECB reference rates | exchange rate, currency exposure (derived) |
| `expense-claim` | request | UBL 2.3 ExpenseReport | expense claim, receipt (attached), card statement line |
| `financial-instrument` | register | ISO 10962 CFI, ISO 17442 LEI | loan, investment, hedge, letter of credit, credit card |
| `financial-statement` | document | XBRL, IFRS 18 | financial statement, translated statement |
| `forecast` | document | XBRL scenario dimension | cash forecast, demand forecast, sales forecast, sales budget (scenario), master production schedule (kind) |
| `fraud-case` | case | ACFE fraud tree | fraud case |
| `invoice` | commitment | UBL 2.3 Invoice, EN 16931 | invoice, supplier bill, carrier invoice, receivable (derived), payment plan (installments field) |
| `journal-entry` | commitment | XBRL GL | journal entry, ledger entry, general ledger (as the set), trial balance (derived), conversion |
| `ledger-account` | register | XBRL US GAAP taxonomy, SIE | chart of accounts, cost-driver catalogue (account dimension), internal entity account |
| `pay-run` | run | HR Open Standards PayrollInstruction | pay run, payslip (lines), earnings and deductions |
| `payment` | request | ISO 20022 pain.001, camt.054 | payment, payment approval, receipt (incoming), reclaim |
| `tax-registration` | register | UBL PartyTaxScheme | tax, tax registration |
| `trade-screening` | fact | US EAR 744, OFAC SDN | screening result, export control determination |

### human-capital

| Type | Lifecycle | Standard | Covers |
|---|---|---|---|
| `org-unit` | register | W3C ORG | organisation chart |
| `shift-schedule` | document | ISO 8601 intervals | workforce schedule, resource plan, workplace plan (fields) |
| `skill` | register | O*NET, ESCO | skills taxonomy |
| `timesheet` | request | HR Open Standards TimeCard | timesheet |
| `training-plan` | document | ISO 10015 | training plan |
| `training-record` | fact | ISO 10015, xAPI | training record, who was trained on what, training test results |

### it

| Type | Lifecycle | Standard | Covers |
|---|---|---|---|
| `architecture-principle` | register | TOGAF 10 principles | architecture principle |
| `change-request` | request | ISO/IEC 20000-1 8.5.1 | change request, change record, deployment window, rollout group (fields) |
| `configuration-item` | register | ISO/IEC 20000-1 8.2.6, SPDX SBOM | configuration item, dependency inventory, delivery system inventory |
| `incident` | case | ISO/IEC 20000-1 8.6.1, ITIL 4 | IT incident, security incident, service delivery interruption, risk incident |
| `service` | register | ISO/IEC 20000-1 8.2.4 | service catalog, IT service catalog entry, operating schedule (field) |
| `service-request` | request | ISO/IEC 20000-1 8.6.2 | IT request queue |
| `software-release` | run | ISO/IEC 20000-1 8.5.3 | release (a deployed version, not Naive's frozen release shell) |
| `venture-data-model` | document | ISO/IEC 11179 | the business's own data model (SAD 1B gate hole) |

### marketing-and-sales

| Type | Lifecycle | Standard | Covers |
|---|---|---|---|
| `campaign` | program | Schema.org Event, UTM | promotion or campaign, trade program, communication calendar (scheduled items) |
| `channel` | register | Schema.org Channel | channel record |
| `customer-journey` | document | ISO 9241-210 | customer journey |
| `interaction` | fact | Schema.org CommunicateAction | contact log, community log, communication log, sales visit, coverage log |
| `loyalty-program` | program | Schema.org ProgramMembership | loyalty program |
| `market-study` | document | ISO 20252 | market study, trend, environmental factors, social and cultural change, demographic counts |
| `marketing-plan` | document | AMA marketing plan | marketing plan, go-to-market plan, budget line (proposed, finance owns budget) |
| `price-list` | document | UBL 2.3 Catalogue price | pricing policy, package (bundle price) |
| `quote` | commitment | UBL 2.3 Quotation | proposal or quote, received quote (direction field), request for quotation (as an outgoing request) |
| `sales-order` | commitment | UBL 2.3 Order | order, delivery order |
| `segment` | register | ISO 20252 | segment |

### risk-and-compliance

| Type | Lifecycle | Standard | Covers |
|---|---|---|---|
| `audit` | program | ISO 19011 | board audit, internal or external audit, compliance scorecard source |
| `audit-finding` | case | ISO 19011 6.4.8 | compliance finding, IT compliance finding |
| `authority-notice` | case | SBR | tax authority notice, regulator correspondence |
| `continuity-plan` | document | ISO 22301 8.4 | continuity plan (IT and risk), runbook, recovery objective (RTO, RPO fields) |
| `control` | register | COSO 2013, ISO 27001 Annex A | internal control, IT control |
| `control-test` | fact | COSO monitoring, ISO 19011 | control test, IT control dated test result |
| `corrective-action` | program | ISO 9001 10.2 | remediation plan (finance and risk), timeline |
| `exercise` | run | ISO 22301 8.5 | continuity test result |
| `filing` | commitment | XBRL, SBR | tax return, payroll tax filing, government filing, regulatory filing, financial filing, filed return, filing deadline (due field) |
| `legal-hold` | program | EDRM, FRCP 37(e) | litigation hold, legal hold |
| `policy` | document | ISO 37301 5.2, ISO 27001 5.2 | treasury, accounting, budget, risk, security, ethics, labour, pricing, partner, delivery service, maintenance, KM, compliance rules, regulatory procedures, IT strategy statement, internal strategy statement, risk tolerance (as a policy limit) |
| `policy-exception` | request | ISO 27001 A.5.1 | architecture exception, standards exception |

### service-delivery

| Type | Lifecycle | Standard | Covers |
|---|---|---|---|
| `service-level` | document | ISO/IEC 20000-1 8.3.3 | service level target, internal SLA, service level or availability promise |

### strategy

| Type | Lifecycle | Standard | Covers |
|---|---|---|---|
| `corporate-transaction` | program | ABA Model Stock Purchase Agreement | deal or due diligence (M&A), restructuring comparison |
| `research-synthesis` | document | ISO 20252 | research synthesis (SAD 0B gate hole) |

### supply-chain

| Type | Lifecycle | Standard | Covers |
|---|---|---|---|
| `bill-of-materials` | document | ISO 10303-242, ISA-95 | bill of materials, parts list |
| `inspection` | fact | ISO 2859, ISO 9001 8.6 | test result, acceptance standard (spec field), test procedure, commissioning result, equipment calibration |
| `inventory-item` | register | GS1 GTIN, UBL Item | inventory position (field), parts list entry, hazardous material inventory (flag) |
| `lot` | register | GS1 batch/lot | lot, lot history |
| `procurement-plan` | document | CIPS category management | procurement or category plan, distribution or materials plan |
| `production-order` | run | ISA-95 work order | production order, run record |
| `requisition` | request | UBL 2.3 Order (requested) | requisition |
| `shipment` | run | GS1 EPCIS, UBL Despatch Advice | shipment, delivery outcome |
| `stock-count` | fact | GS1 EPCIS ObjectEvent | stock count |

### shared

| Type | Lifecycle | Standard | Covers |
|---|---|---|---|
| `element-retirement` | commitment | APQC PCF | an element's retirement, so element-state can derive retired |
| `instruction-file` | register | AGENTS.md convention | instruction file the instruction steward proposes to delete |

## Lines that are stale, not missing types

- AGENTS.md 716, checks/README 136, strategy skills 87 and 127 (mission, vision): mission and vision exist (EE-283); fix the sentences
- strategy skill 103 (initiative): strategic-initiative exists; portfolio and project plan move to project
- engine/README 176 (cluster, connection, IT tool): capability-cluster and connection exist; fix the sentence
- engine/README 169 (licence on other records, enforcement at write): not a record type; goes to V1 router admission
- strategy README 52 (remap catalog kinds): not a record type; strategy remap item
- capabilities manage-content 81 (content item, inventory, audit log): marketing-content exists and provenance is the audit log; fix the sentence
- customer journey persona: persona is foundation/icp; no new type
