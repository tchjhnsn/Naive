// Business cells of the element anatomy (EE-302, A6).
// A part the venture's departments leave out, or a person's decision turns off, is not applicable and cites that.
// Counts on the coaching example match a committed fixture. The selectors are enumerate's.
//   node packages/naive/src/engine/anatomy/business-test.ts
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildGraph } from "../element-graph.ts";
import type { GraphInput, GraphRole, GraphWorkflow } from "../element-graph.ts";
import type { AnatomyParts, AnatomyProfiles } from "../../records/types/records.d.ts";
import { complete } from "./cells.ts";
import { count, enumerate } from "./count.ts";
import { businessCells, countReport, gapCells, type BusinessFacts } from "./business.ts";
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
