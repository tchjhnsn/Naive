// Mock data for the workspace prototype. Nothing here is read from a real business.
// Model: business > function (APQC level 1) > digital worker > artifacts.
// Executives run one or more functions and approve work; function workers do the work.

export const PHASES = ["Discovery", "Validation", "Beachhead", "Platform", "Scale"] as const;
export type Phase = (typeof PHASES)[number];

import departments from "naive-framework/src/functions/departments.json";

/** Naive's 13 functions, one per APQC level 1 category (packages/naive/src/functions/departments.json). */
export type FunctionId =
  | "strategy"
  | "products"
  | "marketing-and-sales"
  | "supply-chain"
  | "service-delivery"
  | "customer-service"
  | "human-capital"
  | "it"
  | "finance"
  | "assets"
  | "risk-and-compliance"
  | "external-relationships"
  | "capabilities";

export interface BusinessFunction {
  id: FunctionId;
  name: string;
  /** One line on what the function does for the business, like a repository's description. */
  description: string;
  /** The APQC Process Classification Framework level 1 category it maps to. */
  apqc: string;
}

export interface Deliverable {
  id: string;
  title: string;
  description: string;
  phase: Phase;
  fileName: string;
  preview: string;
  keywords: string[];
}

export interface Worker {
  id: string;
  name: string;
  kind: "executive" | "worker";
  /** A function worker belongs to one function. An executive runs every function listed. */
  functions: FunctionId[];
  blurb: string;
  catalog: Deliverable[];
}

export interface FileItem {
  id: string;
  name: string;
  fn: FunctionId;
  phase: Phase;
  ownerId: string;
  updated: string;
  body: string;
}

export interface Tool {
  id: string;
  name: string;
  fn: FunctionId;
  description: string;
}

export interface Business {
  id: string;
  name: string;
  /** Functions this business has turned on. The rest sit under More. */
  enabled: FunctionId[];
}

export const BUSINESSES: Business[] = [
  { id: "harbor", name: "Harbor Coffee Co.", enabled: ["strategy", "products", "marketing-and-sales", "finance"] },
  { id: "ledgerly", name: "Ledgerly", enabled: ["strategy", "products", "marketing-and-sales", "finance", "human-capital"] },
];

/** What each function does for this mock business, like a repository's description. */
const DESCRIPTIONS: Partial<Record<FunctionId, string>> = {
  strategy: "Who the customer is, what problem we solve, and the plan for the quarter.",
  products: "What we sell and how it works, from spec to signup flow.",
  "marketing-and-sales": "The words, pages and campaigns that bring customers in, and the outreach that turns them into accounts.",
  finance: "The books, the model, pricing and the token budget.",
  "service-delivery": "Roasting, packing and Monday deliveries.",
  "human-capital": "Hiring and supporting the people who work here.",
};

type Department = { id: FunctionId; label: string; apqc: { id: string; name: string }; governance: string };

/** Naive's functions as data: the label, the APQC category and, for this mock business, a description. */
export const FUNCTIONS: BusinessFunction[] = (departments as unknown as { departments: Department[] }).departments.map((d) => ({
  id: d.id,
  name: d.label,
  description: DESCRIPTIONS[d.id] ?? d.governance,
  apqc: `${d.apqc.id} ${d.apqc.name}`,
}));

const d = (
  id: string,
  title: string,
  description: string,
  phase: Phase,
  fileName: string,
  keywords: string[],
  preview: string,
): Deliverable => ({ id, title, description, phase, fileName, keywords, preview });

export const WORKERS: Worker[] = [
  // Executives
  {
    id: "ceo",
    name: "CEO",
    kind: "executive",
    functions: ["strategy"],
    blurb: "Runs Strategy and approves anything that changes the business plan.",
    catalog: [
      d("ceo-plan", "Quarterly plan", "Goals for the quarter, who owns each one, and how you'll know it worked.", "Validation", "quarterly-plan.md", ["plan", "quarter", "goals", "okr"], "Q1 goals\n1. 40 wholesale accounts (Sales)\n2. Launch the subscription page (Marketing)\n3. Gross margin above 62% (Finance)"),
    ],
  },
  {
    id: "cmo",
    name: "CMO",
    kind: "executive",
    functions: ["marketing-and-sales"],
    blurb: "Runs Marketing and Sales. Approves launches, campaigns and pricing pages.",
    catalog: [
      d("cmo-launch", "Launch plan", "Breaks a launch into tasks, assigns each to a worker, and tracks them to done.", "Beachhead", "launch-plan.md", ["launch", "campaign", "go to market", "gtm"], "Launch: subscription page\n- Homepage copy (Brand writer)\n- Landing page (Web designer)\n- Keyword list (SEO analyst)\n- Outreach list (Account researcher)"),
    ],
  },
  {
    id: "cfo",
    name: "CFO",
    kind: "executive",
    functions: ["finance"],
    blurb: "Runs Finance. Approves budgets, pricing and anything that spends money.",
    catalog: [
      d("cfo-budget", "Budget review", "Checks a proposed spend against runway and says yes, no, or what to cut.", "Validation", "budget-review.md", ["budget", "spend", "runway"], "Proposed: $4,200/mo ads\nRunway impact: 11.2 to 10.4 months\nRecommendation: approve at $3,000 for 60 days"),
    ],
  },
  // Strategy
  {
    id: "market-researcher",
    name: "Market researcher",
    kind: "worker",
    functions: ["strategy"],
    blurb: "Finds out who the customer is, what they use today, and what they'd pay.",
    catalog: [
      d("mr-interviews", "Customer interview guide", "Questions to ask in a first conversation, ordered so you learn the problem before pitching.", "Discovery", "interview-guide.md", ["interview", "customer", "questions"], "1. Walk me through the last time you bought coffee beans for the office.\n2. What did you use before that?\n3. What made you switch?"),
      d("mr-competitors", "Competitor map", "Who else solves this problem, what they charge, and where they're weak.", "Discovery", "competitor-map.md", ["competitor", "competition", "alternatives", "market"], "| Competitor | Price/lb | Weakness |\n| Bean Box | $18 | No wholesale |\n| Local roaster | $14 | No delivery |"),
      d("mr-sizing", "Market size estimate", "A bottom-up count of reachable customers and what they spend.", "Validation", "market-size.md", ["market size", "tam", "sizing"], "Offices of 20-200 people within 30 miles: 1,840\nAvg spend: $310/mo\nReachable revenue: $6.8M/yr"),
    ],
  },
  // Product
  {
    id: "product-manager",
    name: "Product manager",
    kind: "worker",
    functions: ["products"],
    blurb: "Turns what customers said into a scoped version you can build.",
    catalog: [
      d("pm-spec", "Version spec", "What's in this version, what's out, and how you'll test it.", "Validation", "version-spec.md", ["spec", "version", "scope", "requirements"], "Version 1: office subscription\nIn: weekly delivery, 3 roasts, pause anytime\nOut: custom blends, invoicing"),
      d("pm-roadmap", "Roadmap", "The next three versions and what each one has to prove.", "Beachhead", "roadmap.md", ["roadmap", "versions"], "V1 subscription (prove retention)\nV2 invoicing (prove offices pay on terms)\nV3 custom blends (prove upsell)"),
    ],
  },
  {
    id: "ux-designer",
    name: "UX designer",
    kind: "worker",
    functions: ["products"],
    blurb: "Designs the screens and flows customers use.",
    catalog: [
      d("ux-flow", "Signup flow", "Every screen from landing to first order, with what each one asks for.", "Validation", "signup-flow.md", ["flow", "signup", "onboarding", "screens"], "1. Pick office size\n2. Pick roasts\n3. Delivery day\n4. Pay"),
    ],
  },
  // Marketing
  {
    id: "brand-writer",
    name: "Brand writer",
    kind: "worker",
    functions: ["marketing-and-sales"],
    blurb: "Writes the words: homepage, emails, product descriptions.",
    catalog: [
      d("bw-homepage", "Homepage copy", "Headline, subhead and sections for the homepage, written for one customer.", "Beachhead", "homepage-copy.md", ["homepage", "copy", "headline", "website"], "Headline: Fresh coffee for your office, every Monday.\nSubhead: Roasted Friday, delivered Monday, paused anytime."),
      d("bw-email", "Welcome email series", "Three emails for a new customer's first two weeks.", "Beachhead", "welcome-emails.md", ["email", "welcome", "onboarding email"], "Email 1 (day 0): Your first bag ships Friday.\nEmail 2 (day 3): How to brew it.\nEmail 3 (day 10): Want a different roast?"),
    ],
  },
  {
    id: "web-designer",
    name: "Web designer",
    kind: "worker",
    functions: ["marketing-and-sales"],
    blurb: "Builds pages on your site and keeps them in the CMS.",
    catalog: [
      d("wd-landing", "Landing page", "A page for one offer, built in the CMS and ready to publish.", "Beachhead", "landing-page.md", ["landing page", "landing", "page", "website", "site"], "Sections: hero, how it works, roasts, pricing, FAQ\nStatus: draft in CMS"),
      d("wd-pricing", "Pricing page", "Plans side by side with what each includes.", "Beachhead", "pricing-page.md", ["pricing", "plans"], "Small office $89/mo | Mid office $199/mo | Large office $389/mo"),
    ],
  },
  {
    id: "seo-analyst",
    name: "SEO analyst",
    kind: "worker",
    functions: ["marketing-and-sales"],
    blurb: "Finds what customers search for and makes sure your pages show up.",
    catalog: [
      d("seo-keywords", "Keyword list", "Searches your customers make, how often, and which page should answer each.", "Beachhead", "keywords.md", ["keyword", "seo", "search"], "office coffee delivery (1.2k/mo) -> landing page\ncoffee subscription for office (480/mo) -> pricing"),
    ],
  },
  // Sales
  {
    id: "account-researcher",
    name: "Account researcher",
    kind: "worker",
    functions: ["marketing-and-sales"],
    blurb: "Builds lists of companies to sell to and finds the right person at each.",
    catalog: [
      d("ar-list", "Outreach list", "Fifty target accounts with a contact and a reason to reach out now.", "Beachhead", "outreach-list.md", ["outreach", "leads", "accounts", "prospects", "list"], "Acme Dental (42 staff) - office manager - just moved offices\nNorthside Law (65 staff) - ops lead - hiring fast"),
    ],
  },
  {
    id: "sales-writer",
    name: "Sales writer",
    kind: "worker",
    functions: ["marketing-and-sales"],
    blurb: "Writes cold emails, call scripts and proposals.",
    catalog: [
      d("sw-sequence", "Cold email sequence", "Four short emails to one account, each with one ask.", "Beachhead", "cold-sequence.md", ["cold email", "sequence", "outreach email"], "Email 1: Saw you moved offices. Want a free week of coffee for the new kitchen?"),
      d("sw-proposal", "Proposal", "A one-page offer for a specific account.", "Platform", "proposal.md", ["proposal", "quote", "offer"], "Northside Law: Mid office plan, $199/mo, first month free"),
    ],
  },
  // Finance
  {
    id: "financial-analyst",
    name: "Financial analyst",
    kind: "worker",
    functions: ["finance"],
    blurb: "Builds the model: revenue, costs, runway.",
    catalog: [
      d("fa-model", "Financial model", "Monthly revenue, costs and cash for the next 18 months.", "Validation", "financial-model.md", ["model", "forecast", "revenue", "runway", "cash"], "Month 6: 38 accounts, $7.6k MRR, burn $9.1k\nMonth 12: 92 accounts, $18.3k MRR, break-even"),
      d("fa-unit", "Unit economics", "What one customer costs to win and what they're worth.", "Validation", "unit-economics.md", ["unit economics", "cac", "ltv", "margin"], "CAC $240 | Gross margin 61% | LTV $2,180"),
    ],
  },
  {
    id: "bookkeeper",
    name: "Bookkeeper",
    kind: "worker",
    functions: ["finance"],
    blurb: "Keeps the books and sends invoices.",
    catalog: [
      d("bk-close", "Month-end close", "Reconciled accounts and a profit and loss for the month.", "Platform", "month-end.md", ["books", "close", "p&l", "invoice"], "November P&L\nRevenue $5,940 | COGS $2,310 | Gross profit $3,630"),
    ],
  },
  {
    id: "budget-allocator",
    name: "Budget allocator",
    kind: "worker",
    functions: ["finance"],
    blurb: "Splits the monthly token budget across functions and epics, and forecasts what each iteration and epic will need.",
    catalog: [
      d("ba-allocation", "Monthly allocation", "A proposed split of next month's token cap across functions and epics, with the factors behind each line.", "Platform", "token-allocation.md", ["allocation", "allocate", "token budget", "split"], "Marketing 1.5M (phase weight 0.30, epic WSJF 8.4)\nProduct 0.9M (phase weight 0.20)\nContingency: CMO 300k, CFO 150k, CEO 200k"),
      d("ba-forecast", "Epic forecast", "How many tokens an epic or iteration will need before it starts, from the stories in it and what similar stories used.", "Platform", "epic-forecast.md", ["forecast", "predict", "estimate", "tokens"], "Launch the office subscription\n7 stories x 150k average = 1.05M\nAllocated 1.2M. On track."),
    ],
  },
  // People (no executive: managed directly)
  {
    id: "recruiter",
    name: "Recruiter",
    kind: "worker",
    functions: ["human-capital"],
    blurb: "Writes job posts and screens candidates.",
    catalog: [
      d("rc-post", "Job post", "A post for one role with what the person will do in their first 90 days.", "Platform", "job-post.md", ["job", "hire", "hiring", "role"], "Delivery lead: own Monday routes for 60 offices"),
    ],
  },
];

export const FILES: FileItem[] = [
  { id: "f1", name: "interview-notes.md", fn: "strategy", phase: "Discovery", ownerId: "market-researcher", updated: "Nov 24", body: "12 interviews with office managers.\nTop problem: running out of coffee mid-week.\nThey order from a grocery delivery app today." },
  { id: "f2", name: "competitor-map.md", fn: "strategy", phase: "Discovery", ownerId: "market-researcher", updated: "Nov 25", body: "| Competitor | Price/lb | Weakness |\n| Bean Box | $18 | No wholesale |\n| Local roaster | $14 | No delivery |" },
  { id: "f3", name: "quarterly-plan.md", fn: "strategy", phase: "Validation", ownerId: "ceo", updated: "Nov 27", body: "Q1 goals\n1. 40 wholesale accounts\n2. Launch the subscription page\n3. Gross margin above 62%" },
  { id: "f4", name: "version-spec.md", fn: "products", phase: "Validation", ownerId: "product-manager", updated: "Nov 26", body: "Version 1: office subscription\nIn: weekly delivery, 3 roasts, pause anytime\nOut: custom blends, invoicing" },
  { id: "f5", name: "homepage-copy.md", fn: "marketing-and-sales", phase: "Beachhead", ownerId: "brand-writer", updated: "Nov 28", body: "Headline: Fresh coffee for your office, every Monday.\nSubhead: Roasted Friday, delivered Monday, paused anytime." },
  { id: "f6", name: "keywords.md", fn: "marketing-and-sales", phase: "Beachhead", ownerId: "seo-analyst", updated: "Nov 28", body: "office coffee delivery (1.2k/mo)\ncoffee subscription for office (480/mo)" },
  { id: "f7", name: "positioning.md", fn: "marketing-and-sales", phase: "Discovery", ownerId: "brand-writer", updated: "Nov 20", body: "For office managers who run out mid-week, Harbor is the coffee that shows up every Monday without anyone ordering it." },
  { id: "f8", name: "outreach-list.md", fn: "marketing-and-sales", phase: "Beachhead", ownerId: "account-researcher", updated: "Nov 27", body: "Acme Dental (42 staff) - office manager\nNorthside Law (65 staff) - ops lead" },
  { id: "f9", name: "financial-model.md", fn: "finance", phase: "Validation", ownerId: "financial-analyst", updated: "Nov 26", body: "Month 6: 38 accounts, $7.6k MRR\nMonth 12: 92 accounts, break-even" },
  { id: "f10", name: "pricing-test.md", fn: "finance", phase: "Discovery", ownerId: "financial-analyst", updated: "Nov 22", body: "Asked 12 offices what they'd pay. Median: $180/mo for 40 people." },
];

export const TOOLS: Tool[] = [
  { id: "cms", name: "CMS", fn: "marketing-and-sales", description: "Pages on your website. Web designer builds them here and you publish." },
  { id: "email", name: "Email campaigns", fn: "marketing-and-sales", description: "Sequences and newsletters, with send stats." },
  { id: "crm", name: "CRM", fn: "marketing-and-sales", description: "Accounts, contacts and where each deal stands." },
  { id: "ledger", name: "Ledger", fn: "finance", description: "Transactions, invoices and bank feeds." },
  { id: "board", name: "Decision log", fn: "strategy", description: "Every decision the business made, and why." },
  { id: "issues", name: "Issue tracker", fn: "products", description: "Bugs and requests, linked to the spec." },
  { id: "ats", name: "Applicant tracker", fn: "human-capital", description: "Open roles and candidates." },
];

export interface CmsPage {
  id: string;
  title: string;
  path: string;
  status: "Draft" | "Published";
}

export const CMS_PAGES: CmsPage[] = [
  { id: "p1", title: "Home", path: "/", status: "Published" },
  { id: "p2", title: "Subscription", path: "/subscribe", status: "Draft" },
  { id: "p3", title: "Pricing", path: "/pricing", status: "Draft" },
  { id: "p4", title: "About", path: "/about", status: "Published" },
];

export function fnName(id: FunctionId): string {
  return FUNCTIONS.find((f) => f.id === id)?.name ?? id;
}

export function worker(id: string): Worker {
  const w = WORKERS.find((x) => x.id === id);
  if (!w) throw new Error(`unknown worker ${id}`);
  return w;
}

/** Workers shown in a function's rail: its own workers first, then the executive who runs it. */
export function workersIn(fn: FunctionId): Worker[] {
  const own = WORKERS.filter((w) => w.kind === "worker" && w.functions.includes(fn));
  const execs = WORKERS.filter((w) => w.kind === "executive" && w.functions.includes(fn));
  return [...own, ...execs];
}

export function executives(): Worker[] {
  return WORKERS.filter((w) => w.kind === "executive");
}

/** A worker can reach the files and tools of every function it belongs to or runs. */
export function canAccess(w: Worker, fn: FunctionId): boolean {
  return w.functions.includes(fn);
}

// ---------------------------------------------------------------------------
// Teams, portfolio and iterations, after the Scaled Agile Framework (SAFe):
// epics move through a portfolio Kanban, split into features owned by teams,
// and features split into stories that roles commit to in an iteration. All teams
// share one iteration cadence (two weeks) inside a planning interval.
// Roles carry responsibilities and authorities (ISO 9001 clause 5.3) and a RACI per process.

export interface Team {
  id: string;
  name: string;
  kind: "standing" | "cross-functional";
  leadId: string;
  memberIds: string[];
}

export const TEAMS: Team[] = [
  { id: "marketing-team", name: "Marketing team", kind: "standing", leadId: "cmo", memberIds: ["brand-writer", "web-designer", "seo-analyst"] },
  { id: "sales-team", name: "Sales team", kind: "standing", leadId: "cmo", memberIds: ["account-researcher", "sales-writer"] },
  { id: "finance-team", name: "Finance team", kind: "standing", leadId: "cfo", memberIds: ["financial-analyst", "bookkeeper"] },
  { id: "product-team", name: "Product team", kind: "standing", leadId: "product-manager", memberIds: ["product-manager", "ux-designer"] },
  { id: "launch-team", name: "Subscription launch team", kind: "cross-functional", leadId: "cmo", memberIds: ["brand-writer", "web-designer", "seo-analyst", "account-researcher", "sales-writer", "financial-analyst"] },
];

export const PORTFOLIO_STATES = ["Funnel", "Reviewing", "Analyzing", "Portfolio backlog", "Implementing", "Done"] as const;
export type PortfolioState = (typeof PORTFOLIO_STATES)[number];

export interface Epic {
  id: string;
  title: string;
  /** SAFe's epic hypothesis statement, shortened: what we'll do and how we'll know it worked. */
  hypothesis: string;
  ownerId: string;
  proposedById: string;
  state: PortfolioState;
}

export interface Feature {
  id: string;
  epicId: string;
  title: string;
  teamId: string;
}

export type StoryStatus = "To do" | "In progress" | "Done";

export interface Story {
  id: string;
  featureId: string;
  title: string;
  assigneeId: string;
  status: StoryStatus;
}

export const ITERATION = { interval: 1, number: 2, of: 5, start: "Dec 1", end: "Dec 14", daysLeft: 6 };

export const EPICS: Epic[] = [
  { id: "e1", title: "Launch the office subscription", hypothesis: "If we sell a weekly office subscription, 40 offices sign up by end of Q1.", ownerId: "cmo", proposedById: "ceo", state: "Implementing" },
  { id: "e2", title: "Wholesale pricing review", hypothesis: "If we raise wholesale prices 8%, gross margin passes 62% with under 5% churn.", ownerId: "cfo", proposedById: "financial-analyst", state: "Analyzing" },
  { id: "e3", title: "Office manager referral program", hypothesis: "If office managers get a free month per referral, 25% of new offices come from referrals.", ownerId: "cmo", proposedById: "account-researcher", state: "Funnel" },
];

export const FEATURES: Feature[] = [
  { id: "ft1", epicId: "e1", title: "Subscription landing page", teamId: "launch-team" },
  { id: "ft2", epicId: "e1", title: "Outreach to 50 offices", teamId: "launch-team" },
  { id: "ft3", epicId: "e1", title: "Subscription pricing model", teamId: "launch-team" },
];

export const STORIES: Story[] = [
  { id: "s1", featureId: "ft1", title: "Write homepage and landing copy", assigneeId: "brand-writer", status: "Done" },
  { id: "s2", featureId: "ft1", title: "Build the landing page in the CMS", assigneeId: "web-designer", status: "In progress" },
  { id: "s3", featureId: "ft1", title: "Keyword list for the landing page", assigneeId: "seo-analyst", status: "Done" },
  { id: "s4", featureId: "ft2", title: "List 50 target offices with a contact", assigneeId: "account-researcher", status: "In progress" },
  { id: "s5", featureId: "ft2", title: "Write the four-email sequence", assigneeId: "sales-writer", status: "To do" },
  { id: "s6", featureId: "ft3", title: "Model three subscription tiers", assigneeId: "financial-analyst", status: "In progress" },
  { id: "s7", featureId: "ft1", title: "Pricing section for the landing page", assigneeId: "web-designer", status: "To do" },
];

export type RaciPart = "R" | "A" | "C" | "I";

export interface Responsibilities {
  /** Processes by APQC name, with this role's part in each. */
  raci: { process: string; part: RaciPart }[];
  /** Standing duties that recur whatever epic is running. */
  recurring: { duty: string; cadence: string; next: string }[];
  /** What this role may decide on its own. */
  authorities: string[];
}

const DEFAULT_RESPONSIBILITIES: Responsibilities = {
  raci: [],
  recurring: [],
  authorities: ["Draft work in its own function's files", "Hand work to any role directly"],
};

export const RESPONSIBILITIES: Record<string, Responsibilities> = {
  "web-designer": {
    raci: [
      { process: "Develop and manage marketing plans", part: "C" },
      { process: "Manage the website and digital channels", part: "R" },
      { process: "Develop pricing strategy", part: "I" },
    ],
    recurring: [
      { duty: "Check every live page for broken links and stale prices", cadence: "Weekly", next: "Dec 4" },
      { duty: "Site speed and accessibility report", cadence: "Monthly", next: "Dec 31" },
    ],
    authorities: ["Create and edit draft pages in the CMS", "Hand work to any role directly", "Publishing a page needs the CMO's approval"],
  },
  "brand-writer": {
    raci: [
      { process: "Develop and manage marketing plans", part: "C" },
      { process: "Develop and manage brand messaging", part: "R" },
      { process: "Manage the website and digital channels", part: "C" },
    ],
    recurring: [{ duty: "Newsletter to current customers", cadence: "Every two weeks", next: "Dec 9" }],
    authorities: ["Draft any copy", "Hand work to any role directly", "Public copy needs the CMO's approval"],
  },
  "account-researcher": {
    raci: [
      { process: "Identify and qualify prospects", part: "R" },
      { process: "Manage customer relationships", part: "C" },
    ],
    recurring: [{ duty: "Refresh the outreach list with new offices", cadence: "Weekly", next: "Dec 5" }],
    authorities: ["Add and update accounts in the CRM", "Hand work to any role directly"],
  },
  "financial-analyst": {
    raci: [
      { process: "Perform planning and management accounting", part: "R" },
      { process: "Develop pricing strategy", part: "C" },
    ],
    recurring: [{ duty: "Update the financial model with last month's actuals", cadence: "Monthly", next: "Dec 3" }],
    authorities: ["Change the model", "Hand work to any role directly", "Any spend needs the CFO's approval"],
  },
  cmo: {
    raci: [
      { process: "Develop and manage marketing plans", part: "A" },
      { process: "Manage the website and digital channels", part: "A" },
      { process: "Identify and qualify prospects", part: "A" },
    ],
    recurring: [{ duty: "Review the marketing and sales pipeline", cadence: "Weekly", next: "Dec 2" }],
    authorities: ["Approve or send back marketing and sales work", "Publish pages and campaigns", "Approve epics for Marketing and Sales"],
  },
  cfo: {
    raci: [
      { process: "Perform planning and management accounting", part: "A" },
      { process: "Develop pricing strategy", part: "A" },
    ],
    recurring: [{ duty: "Runway review", cadence: "Monthly", next: "Dec 1" }],
    authorities: ["Approve spend", "Approve pricing", "Approve epics for Finance"],
  },
  ceo: {
    raci: [{ process: "Define the business concept and long-term vision", part: "A" }],
    recurring: [{ duty: "Quarterly planning", cadence: "Quarterly", next: "Jan 2" }],
    authorities: ["Approve any epic", "Set the quarter's goals"],
  },
};

export function responsibilitiesOf(id: string): Responsibilities {
  return RESPONSIBILITIES[id] ?? DEFAULT_RESPONSIBILITIES;
}

export function teamsOf(id: string): Team[] {
  return TEAMS.filter((t) => t.leadId === id || t.memberIds.includes(id));
}

// ---------------------------------------------------------------------------
// People are the humans in the business. Digital workers are not people: they fill roles and
// are listed beside people, never among them.

export interface Person {
  id: string;
  name: string;
  title: string;
  /** What the person holds in the business: ownership, approval, or a role they fill themselves. */
  access: "Owner" | "Approver" | "Member" | "Invited";
  functions: FunctionId[];
}

export const PEOPLE: Person[] = [
  { id: "you", name: "You", title: "Founder", access: "Owner", functions: ["strategy", "products", "marketing-and-sales", "finance"] },
  { id: "accountant", name: "Outside accountant", title: "Reviews the books monthly", access: "Invited", functions: ["finance"] },
];
