// Business cells of the element anatomy (EE-302, A6).
// A part the venture's departments leave out, or a person's decision turns off, is not applicable and cites that.
// Counts on the coaching example match a committed fixture. The selectors are enumerate's.
// Goals, owners, role overlays, decision rights, artifacts, element effects and the run prover are read from a
// fixture venture in a temp dir, each cell before and after the record.
//   node packages/naive/src/engine/anatomy/business-test.ts
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, appendFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runPromise } from "../../core/effect/run.ts";
import { buildGraph } from "../element-graph.ts";
import type { GraphInput, GraphRole, GraphWorkflow } from "../element-graph.ts";
import type { AnatomyParts, AnatomyProfiles } from "../../records/types/records.d.ts";
import { complete } from "./cells.ts";
import { count, enumerate } from "./count.ts";
import { businessCells, countReport, gapCells, readFacts, type BusinessFacts } from "./business.ts";
import { resolve } from "../../records/routes/routes.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
const parts = JSON.parse(readFileSync(join(repo, "packages/naive/src/functions/anatomy-parts.json"), "utf8")) as AnatomyParts;
const profiles = JSON.parse(readFileSync(join(repo, "packages/naive/src/functions/anatomy-profiles.json"), "utf8")) as AnatomyProfiles;
const coaching = join(repo, "packages/naive/src/records/examples/coaching/ventures/steadfast");
const fixture = join(repo, "packages/naive/src/engine/fixtures/anatomy-coaching-count.json");

let fails = 0;
const t = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || detail === undefined ? "" : `  ${JSON.stringify(detail).slice(0, 800)}`}`);
  if (!ok) fails++;
};

const step = (id: string, extra: Partial<GraphWorkflow["steps"][number]> = {}): GraphWorkflow["steps"][number] => ({ id, do: id, engine: "generate", ...extra });
const roles: GraphRole[] = [
  { id: "seller", name: "Seller", kind: "agent", pcf: [{ id: "2.1", raci: "responsible" }], reads: [], artifacts: [{ record_type: "deal" }] },
];
const input: GraphInput = {
  elements: [
    { id: "2.0", name: "Sell", level: 1, parent: null },
    { id: "2.1", name: "Sell group", level: 2, parent: "2.0" },
    { id: "2.1.1", name: "Sell process", level: 3, parent: "2.1" },
    { id: "2.1.1.1", name: "Work the pipeline", level: 4, parent: "2.1.1" },
  ],
  functions: [{ id: "sell", category: "2.0" }],
  workflows: [{
    id: "pipeline", function: "sell", title: "Pipeline", trigger: { kind: "schedule", cadence: "weekly" }, reads: ["goals"],
    steps: [step("work", { activity: "2.1.1.1", writes: ["deals/[id]"], skill: "pipeline" })],
  }],
  records: { "deals/[id]": ["deal"], goals: ["goal"] },
  roles,
  skills: [{ id: "pipeline", function: "sell", elements: ["2.1"] }],
  tools: [{ id: "till", elements: ["2.1"] }],
};
const graph = buildGraph(input);

const facts = (over: Partial<BusinessFacts> = {}): BusinessFacts => ({
  venture: "acme",
  departments: [],
  ventureByPerson: false,
  assignments: [],
  assignmentsByPerson: false,
  workers: [],
  runs: [],
  connections: [],
  provenance: [],
  decisions: [],
  goals: [],
  requirements: [],
  owners: [],
  ownersByPerson: false,
  roles: [],
  classes: [],
  artifacts: [],
  elementStates: {},
  ...over,
});

const cell = (element: string, part: string, over?: Partial<BusinessFacts>) => {
  const report = businessCells(graph, element, parts, profiles, facts(over));
  return report?.cells.find((row) => row.part === part) ?? null;
};

const off = cell("2.1", "identity");
t("a function left out of departments switches identity off and cites departments", off?.state === "not-applicable" && off.reason.kind === "switched-off" && off.reason.by === "departments" && !("decision" in off.reason), off);

const decided = cell("2.1", "identity", { departments: ["sell"], decisions: [{ id: "drop-identity", part: "identity", element: "2.1" }] });
t("a person's decision switches that part off and cites the decision", decided?.state === "not-applicable" && decided.reason.kind === "switched-off" && decided.reason.by === "decision" && decided.reason.decision === "drop-identity", decided);

const kept = cell("2.0", "identity", { departments: ["sell"], decisions: [{ id: "drop-identity", part: "identity", element: "2.1" }] });
t("a decision for one element leaves the others on", kept?.state === "built" && kept.members[0]?.id === "2.0", kept);

const both = businessCells(graph, "2.1.1.1", parts, profiles, facts({ departments: [], decisions: [{ id: "drop-flow", part: "workflows", element: null }] }));
const bothIdentity = both?.cells.find((row) => row.part === "identity");
const bothFlow = both?.cells.find((row) => row.part === "workflows");
t("departments and a decision are cited on the parts each one switches off", bothIdentity?.state === "not-applicable" && bothIdentity.reason.kind === "switched-off" && bothIdentity.reason.by === "departments" && bothFlow?.state === "not-applicable" && bothFlow.reason.kind === "switched-off" && bothFlow.reason.by === "decision" && bothFlow.reason.decision === "drop-flow", { identity: bothIdentity, workflows: bothFlow });

const on = facts({
  departments: ["sell"],
  assignments: [{ element: "2.1.1.1", performer: "agent" }],
  workers: [{ id: "sell-worker-1", role: "sell-agent", status: "active", element: null }],
  runs: [{ workflow: "sell/pipeline", outcome: "done", verified: false }],
  connections: [{ id: "pay", status: "connected", functions: ["sell"] }],
  provenance: [
    { route: "deals/acme", entity: "deals/acme.json", person: true },
    { route: "it/connections/pay", entity: "it/connections/pay.json", person: true },
  ],
});
const activity = businessCells(graph, "2.1.1.1", parts, profiles, on);
const performer = activity?.cells.find((row) => row.part === "performer");
const flows = activity?.cells.find((row) => row.part === "workflows");
const routes = activity?.cells.find((row) => row.part === "inputs-and-outputs");
const records = activity?.cells.find((row) => row.part === "record-types");
t("an assignment is built, a done run is built, and a person's provenance verifies the route and the record", performer?.state === "built" && performer.members[0]?.id === "2.1.1.1" && flows?.state === "built" && flows.members[0]?.id === "sell/pipeline" && routes?.members.some((m) => m.id === "deals/[id]" && m.state === "verified") === true && records?.members.some((m) => m.id === "deal" && m.state === "verified") === true, { performer, flows, routes: routes?.members, records: records?.members });

const group = businessCells(graph, "2.1", parts, profiles, on);
const tools = group?.cells.find((row) => row.part === "applications-and-tools");
const skills = group?.cells.find((row) => row.part === "skills");
t("a connected tool a person wrote is verified, and the function's active worker verifies its skills", tools?.state === "verified" && tools.members[0]?.id === "till" && skills?.state === "verified" && skills.members[0]?.id === "pipeline", { tools: tools?.members, skills: skills?.members });

const category = businessCells(graph, "2.0", parts, profiles, on);
const workers = category?.cells.find((row) => row.part === "workers");
const lead = category?.cells.find((row) => row.part === "orchestrating-agent");
t("the category's orchestrating agent is the active function worker, and workers at that level cite not-at-level", lead?.state === "verified" && lead.members[0]?.id === "sell-worker-1" && workers?.state === "not-applicable" && workers.reason.kind === "not-at-level" && workers.members[0]?.state === "verified", { lead, workers });
const deployed = businessCells(graph, "2.1.1.1", parts, profiles, facts({ ...on, workers: [{ id: "sell-worker-1", role: "sell-agent", status: "active", element: "2.1.1.1" }] }));
const deployedWorkers = deployed?.cells.find((row) => row.part === "workers");
t("a worker whose element is the activity verifies that activity's workers cell", deployedWorkers?.state === "verified" && deployedWorkers.members[0]?.id === "sell-worker-1", deployedWorkers);

const signed = cell("2.1.1.1", "performer", { departments: ["sell"], assignments: [{ element: "2.1.1.1", performer: "person" }], assignmentsByPerson: true });
t("a person who wrote the assignments verifies the performer", signed?.state === "verified", signed);

const switched = cell("2.1", "identity");
const gaps = gapCells(switched ? [switched] : []);
t("a switched-off part is not a gap, because complete accepts not-applicable", switched !== null && complete(switched ? [switched] : []) && gaps.length === 0, { switched, gaps });

const counted = activity ? countReport("acme", 1, activity.cells, { part: "workflows" }) : null;
const listed = activity ? enumerate(activity.cells, { part: "workflows" }) : [];
t("count is enumerate's length, and the state selector is enumerate's too", counted?.count === listed.length && counted.count === count(activity?.cells ?? [], { part: "workflows" }) && counted.states.built === enumerate(activity?.cells ?? [], { part: "workflows", state: "built" }).length, counted);

const listedRoute = resolve("system/anatomy");
const oneRoute = resolve("system/anatomy/3.5.1.6");
t("system/anatomy and system/anatomy/[element] read and do not write", listedRoute.r?.kind === "command" && listedRoute.r.actions.includes("read") && !listedRoute.r.actions.includes("write") && listedRoute.r.script === "packages/naive/src/engine/anatomy/business.ts" && oneRoute.r?.route === "system/anatomy/[element]" && oneRoute.params.id === "3.5.1.6" && oneRoute.r.actions.includes("read") && !oneRoute.r.actions.includes("write"), { listed: listedRoute.r?.actions, one: oneRoute.params });

// The connection kind's statuses (EE-310): declared and failing are declared, connected is built or verified, revoked is no member.
const toolsWith = (status: string, person = false) => cell("2.1", "applications-and-tools", {
  departments: ["sell"],
  connections: [{ id: "pay", status, functions: ["sell"] }],
  provenance: person ? [{ route: "it/connections/pay", entity: "it/connections/pay.json", person: true }] : [],
});
const declaredTool = toolsWith("declared"), failingTool = toolsWith("failing"), connectedTool = toolsWith("connected"), revokedTool = toolsWith("revoked", true), plannedTool = toolsWith("planned");
t("a connection's status is the connection kind's: declared and failing are declared, connected is built, revoked and a pre-EE-310 word are no member",
  declaredTool?.state === "declared" && failingTool?.state === "declared" && connectedTool?.state === "built" && revokedTool?.state === "absent" && plannedTool?.state === "absent",
  { declaredTool, failingTool, connectedTool, revokedTool, plannedTool });

// A fixture venture in a temp dir, read through readFacts, against a small strategy graph.
const strategyInput: GraphInput = {
  elements: [
    { id: "1.0", name: "Strategy", level: 1, parent: null },
    { id: "1.1", name: "Define the business concept", level: 2, parent: "1.0" },
    { id: "1.1.1", name: "Assess the environment", level: 3, parent: "1.1" },
    { id: "1.1.1.1", name: "Set the goals", level: 4, parent: "1.1.1" },
    { id: "1.2", name: "Develop strategy", level: 2, parent: "1.0" },
    { id: "1.2.1", name: "Develop the mission", level: 3, parent: "1.2" },
    { id: "1.2.1.1", name: "Review the goals", level: 4, parent: "1.2.1" },
  ],
  functions: [{ id: "strategy", category: "1.0" }],
  workflows: [
    { id: "intake", function: "strategy", title: "Intake", trigger: { kind: "request" }, reads: [], steps: [step("goals", { activity: "1.1.1.1", writes: ["foundation/goals/[id]"] })] },
    { id: "review", function: "strategy", title: "Review", trigger: { kind: "request" }, reads: ["goals"], steps: [step("review", { activity: "1.2.1.1" })] },
  ],
  records: { "foundation/goals/[id]": ["goal"], goals: ["goal"] },
  roles: [
    { id: "strategist", name: "Strategist", kind: "agent", pcf: [{ id: "1.1", raci: "responsible" }], reads: [], artifacts: [] },
    { id: "writer", name: "Writer", kind: "agent", pcf: [{ id: "1.0", raci: "accountable" }], reads: [], artifacts: [{ document_kind: "one-pager" }] },
  ],
  documents: { "one-pager": [] },
  measures: [{ id: "revenue", elements: ["1.1"] }],
  decisionClasses: [{ id: "set-priorities", elements: ["1.0"] }],
};
const strategy = buildGraph(strategyInput);
const venture = mkdtempSync(join(tmpdir(), "naive-business-cells-"));
const put = (rel: string, value: unknown) => { mkdirSync(dirname(join(venture, rel)), { recursive: true }); writeFileSync(join(venture, rel), `${JSON.stringify(value, null, 2)}\n`); };
const line = (entity: string, route: string, person: boolean, activity = "write") =>
  appendFileSync(join(venture, "provenance.jsonl"), `${JSON.stringify({ at: "2026-12-01T00:00:00.000Z", entity, route, activity, agent: person ? { kind: "person", id: "p-ann" } : { kind: "agent", id: "strategy-agent" } })}\n`);
put("venture.json", { id: "acme", name: "Acme", phase: "discovery", departments: ["strategy"] });
// One read of the venture's facts per stage, and a cell of it by element and part.
const snap = async () => {
  const read = await runPromise(readFacts(venture, strategyInput));
  return (element: string, part: string) => businessCells(strategy, element, parts, profiles, read)?.cells.find((row) => row.part === part) ?? null;
};
const ids = (c: ReturnType<Awaited<ReturnType<typeof snap>>>) => (c?.members ?? []).map((m) => `${m.id}:${m.state}`);

try {
  const before = await snap();
  const goalsBefore = before("1.0", "goals-and-requirements");
  const measuresBefore = before("1.1", "measures");
  const outcomeBefore = before("1.1", "outcome");
  const ownerBefore = before("1.1", "accountable-owner");
  const rolesBefore = before("1.1", "roles");
  const classesBefore = before("1.0", "decision-classes");
  const docsBefore = before("1.0", "document-kinds");
  const feedsBefore = before("1.2.1.1", "feeds-and-depends-on");
  const flowBefore = before("1.1.1.1", "workflows");
  put("foundation/goals/grow.json", { id: "grow", statement: "Grow", owner: "strategy-agent", status: "active", measures: [{ id: "revenue", statement: "Revenue" }] });
  put("foundation/goals/maybe.json", { id: "maybe", statement: "Maybe", owner: "strategy", measures: [] });
  put("foundation/goals/gone.json", { id: "gone", statement: "Gone", owner: "strategy-agent", status: "dropped" });
  put("foundation/goals/theirs.json", { id: "theirs", statement: "Theirs", owner: "finance-agent", status: "active" });
  put("foundation/requirements/r1.json", { id: "r1", statement: "Holds", derives_from: ["grow/revenue"] });
  put("foundation/requirements/r2.json", { id: "r2", statement: "Theirs", derives_from: ["theirs"] });
  const open = await snap();
  const goalsAfter = open("1.0", "goals-and-requirements");
  t("goals-and-requirements: absent with no goal; an active goal of the function is built, a proposed one declared, a dropped one and another function's are no member, a requirement deriving from it is built",
    goalsBefore?.state === "absent" && goalsAfter?.state === "declared" && JSON.stringify(ids(goalsAfter)) === JSON.stringify(["foundation/goals/grow:built", "foundation/goals/maybe:declared", "foundation/requirements/r1:built"]),
    { goalsBefore, after: ids(goalsAfter) });
  const measuresOpen = open("1.1", "measures");
  const outcomeOpen = open("1.1", "outcome");
  put("foundation/goals/grow.json", { id: "grow", statement: "Grow", owner: "strategy-agent", status: "met", status_by: "p-ann", measures: [{ id: "revenue", statement: "Revenue" }], result: { measures: [{ id: "revenue", value: 12 }] } });
  const met = await snap();
  const measuresMet = met("1.1", "measures");
  const outcomeMet = met("1.1", "outcome");
  t("measures: absent with no goal, declared with no recorded result, verified once a result records it",
    measuresBefore?.state === "absent" && measuresOpen?.state === "declared" && measuresMet?.state === "verified" && JSON.stringify(ids(measuresMet)) === JSON.stringify(["grow/revenue:verified"]),
    { measuresBefore, open: ids(measuresOpen), met: ids(measuresMet) });
  t("outcome: a goal measure the outcome names is a member only once a result records it, and is verified",
    outcomeBefore?.state === "absent" && outcomeOpen?.state === "absent" && outcomeMet?.state === "verified" && JSON.stringify(ids(outcomeMet)) === JSON.stringify(["grow/revenue:verified"]),
    { outcomeBefore, open: ids(outcomeOpen), met: ids(outcomeMet) });

  put("operations/element-owners.json", { owners: { "1.1": { role: "strategy-agent" } } });
  const ownerNamed = (await snap())("1.1", "accountable-owner");
  line("operations/element-owners.json", "operations/element-owners", true);
  const ownerSigned = (await snap())("1.1", "accountable-owner");
  t("accountable-owner: an inherited owner is declared, one the venture names is built, and verified once a person wrote the file",
    ownerBefore?.state === "declared" && ownerNamed?.state === "built" && ownerSigned?.state === "verified" && ownerSigned.members[0]?.id === "strategy-agent",
    { before: ids(ownerBefore), named: ids(ownerNamed), signed: ids(ownerSigned) });

  put("governance/roles/strategist/role.json", { id: "strategist", name: "Strategist", kind: "agent", function: "strategy" });
  put("governance/roles/coach/role.json", { id: "coach", name: "Coach", kind: "agent", function: "strategy", pcf: [{ id: "1.1", raci: "consulted" }] });
  put("governance/roles/other/role.json", { id: "other", name: "Other", kind: "agent", function: "strategy", pcf: [{ id: "1.2", raci: "consulted" }] });
  const rolesKept = (await snap())("1.1", "roles");
  line("governance/roles/coach/role.json", "governance/roles/coach", true);
  line("governance/roles/strategist/role.json", "governance/roles/strategist", true);
  const rolesSigned = (await snap())("1.1", "roles");
  t("roles: absent with no overlay; an overlay that keeps a graph role or whose pcf names the element is built, and verified once a person wrote it",
    rolesBefore?.state === "absent" && rolesKept?.state === "built" && JSON.stringify(ids(rolesKept)) === JSON.stringify(["coach:built", "strategist:built"]) && rolesSigned?.state === "verified",
    { before: rolesBefore, kept: ids(rolesKept), signed: ids(rolesSigned) });

  put("governance/decision-rights.json", { register: "decision-rights", classes: [{ id: "set-priorities", description: "Set priorities", owner: "founder", level: "decide" }, { id: "other-class", description: "Other", owner: "founder", level: "decide" }] });
  const classesDefined = (await snap())("1.0", "decision-classes");
  put("governance/delegation.json", { register: "delegation", root: "founder", grants: [{ id: "founder-to-strategy", from: "founder", to: "strategy-agent", classes: ["set-priorities"], scope: "venture", may_redelegate: false, may_merge: false, expires: null }] });
  const classesGranted = (await snap())("1.0", "decision-classes");
  t("decision-classes: absent with no decision rights, built once the class is defined, verified once a live grant holds it",
    classesBefore?.state === "absent" && classesDefined?.state === "built" && JSON.stringify(ids(classesDefined)) === JSON.stringify(["set-priorities:built"]) && classesGranted?.state === "verified",
    { before: classesBefore, defined: ids(classesDefined), granted: ids(classesGranted) });

  put("artifacts/one-pager-reading-copy.json", { id: "one-pager-reading-copy", document_kind: "one-pager", format: "md" });
  put("artifacts/memo.json", { id: "memo", document_kind: "memo", format: "md", approved_by: "p-ann" });
  const docsBuilt = (await snap())("1.0", "document-kinds");
  put("artifacts/one-pager-reading-copy.json", { id: "one-pager-reading-copy", document_kind: "one-pager", format: "md", approved_by: "p-ann" });
  const docsApproved = (await snap())("1.0", "document-kinds");
  t("document-kinds: absent with no artifact, built for an artifact of a graph kind, verified once a person approved it; another kind is no member",
    docsBefore?.state === "absent" && docsBuilt?.state === "built" && JSON.stringify(ids(docsBuilt)) === JSON.stringify(["one-pager-reading-copy:built"]) && docsApproved?.state === "verified",
    { before: docsBefore, built: ids(docsBuilt), approved: ids(docsApproved) });

  line("foundation/goals/grow.json", "foundation/goals/grow", false);
  const feedsAfter = (await snap())("1.2.1.1", "feeds-and-depends-on");
  t("feeds-and-depends-on: absent while nothing upstream has a state, built once the element that feeds it is started by a live write",
    feedsBefore?.state === "absent" && feedsAfter?.state === "built" && JSON.stringify(ids(feedsAfter)) === JSON.stringify(["1.1.1.1:built"]),
    { before: feedsBefore, after: ids(feedsAfter) });

  mkdirSync(join(venture, ".naive"), { recursive: true });
  appendFileSync(join(venture, ".naive/workflow-runs.jsonl"), `${JSON.stringify({ workflow: "strategy/intake", outcome: "done", at: "2026-12-02T00:00:00.000Z", by: "strategy-agent", verified: true })}\n`);
  const flowAfter = (await snap())("1.1.1.1", "workflows");
  t("workflows: the run prover decides, so a done run whose line says verified but proves no step is built, not verified",
    flowBefore?.state === "absent" && flowAfter?.state === "built" && JSON.stringify(ids(flowAfter)) === JSON.stringify(["strategy/intake:built"]),
    { before: flowBefore, after: ids(flowAfter) });
} finally {
  rmSync(venture, { recursive: true, force: true });
}

const node = (args: string[]) => spawnSync("node", args, { encoding: "utf8", cwd: repo, maxBuffer: 64 * 1024 * 1024 });
const shown = node(["packages/naive/src/engine/anatomy/business.ts", coaching, "count", "--json"]);
const want = JSON.parse(readFileSync(fixture, "utf8")) as unknown;
const got = shown.status === 0 ? JSON.parse(shown.stdout) as unknown : null;
t("naive anatomy count on the coaching example matches the committed fixture", shown.status === 0 && JSON.stringify(got) === JSON.stringify(want), shown.stderr || got);

const via = node(["packages/naive/src/interfaces/cli/naive.ts", "anatomy", "count", "--venture", coaching, "--json"]);
t("naive anatomy count --json prints the same fixture", via.status === 0 && via.stdout.trim() === shown.stdout.trim(), via.stderr);

const read = node(["packages/naive/src/engine/anatomy/business.ts", coaching, "read", "--element", "1.0", "--json"]);
const readGot = read.status === 0 ? JSON.parse(read.stdout) as { element?: { id?: string }; layer?: string; cells?: { part: string; state: string; reason?: { by?: string } }[] } : null;
const readIdentity = readGot?.cells?.find((row) => row.part === "identity");
t("system/anatomy/[element] reads one element's business cells", read.status === 0 && readGot?.element?.id === "1.0" && readGot.layer === "business" && readIdentity?.state === "built", read.stderr || readIdentity);

const missing = node(["packages/naive/src/engine/anatomy/business.ts", coaching, "read", "--element", "99.9", "--json"]);
t("an element the graph does not have cannot be read", missing.status === 2, missing.stdout || missing.stderr);

console.log(fails ? `${fails} failed` : "business cells: all pass");
process.exitCode = fails ? 1 : 0;
