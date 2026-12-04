// Tests the element graph (EE-188): the edges built from a small fixture, the derived feeds and their evidence,
// upstream and downstream, unfed and unread routes, determinism over input order, the shipped function modules, and
// the command. Then roles (EE-234): role and document nodes, raci, produces and reads edges, the derived depends-on with
// its evidence, cycles, the role view and the role Mermaid, and naive graph --role. Then the graph narrowed to the
// functions a business lists, and naive graph --venture.
import { spawnSync } from "node:child_process";
import { runSync } from "../core/effect/run.ts";
import { buildGraph, downstream, elementOf, functionMermaid, narrowTo, partNeighbours, roleCycles, roleMermaid, roleView, shippedInput, toJson, unfed, unread, upstream } from "./element-graph.ts";
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { GraphDecisionClass, GraphInput, GraphMeasure, GraphRole, GraphSkill, GraphTool, GraphWorker, GraphWorkflow } from "./element-graph.ts";
import { loadRoles } from "../roles/roles.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 800)}`}`); if (!ok) failed++; };

const step = (id: string, extra: Partial<GraphWorkflow["steps"][number]> = {}): GraphWorkflow["steps"][number] => ({ id, do: id, engine: "generate", ...extra });
const fixture: GraphInput = {
  elements: [
    { id: "1.0", name: "Plan", level: 1, parent: null },
    { id: "1.1", name: "Plan group", level: 2, parent: "1.0" },
    { id: "1.1.1", name: "Plan process", level: 3, parent: "1.1" },
    { id: "1.1.1.1", name: "Set goals", level: 4, parent: "1.1.1" },
    { id: "1.1.1.2", name: "Unused", level: 4, parent: "1.1.1" },
    { id: "2.0", name: "Sell", level: 1, parent: null },
    { id: "2.1", name: "Sell group", level: 2, parent: "2.0" },
    { id: "2.1.1", name: "Sell process", level: 3, parent: "2.1" },
    { id: "2.1.1.1", name: "Work the pipeline", level: 4, parent: "2.1.1" },
    { id: "2.1.1.2", name: "Close deals", level: 4, parent: "2.1.1" },
    { id: "call-buyers", name: "Call buyers.", level: 3, parent: "2.1" },
    { id: "3.0", name: "Serve", level: 1, parent: null },
  ],
  functions: [{ id: "plan", category: "1.0" }, { id: "sell", category: "2.0" }, { id: "serve", category: "3.0" }],
  workflows: [
    { id: "goals", function: "plan", title: "Goals", trigger: { kind: "schedule", cadence: "monthly" }, reads: ["goals", "inbox"],
      steps: [step("set", { activity: "1.1.1.1", writes: ["goals/[id]"] }), step("note", { writes: ["notes/[id]"] })] },
    { id: "pipeline", function: "sell", title: "Pipeline", trigger: { kind: "schedule", cadence: "weekly" }, reads: ["goals", "deals"],
      steps: [step("work", { activity: "2.1.1.1", writes: ["deals/[id]"] }), step("close", { activity: "2.1.1.2" }), step("call", { activity: "call-buyers" })] },
    { id: "won", function: "serve", title: "Won deals", trigger: { kind: "event", route: "deals/[id]" }, reads: [], steps: [step("start")] },
  ],
  records: { "goals": ["goal"], "goals/[id]": ["goal"], "deals": ["deal"], "deals/[id]": ["deal"], "notes/[id]": ["note"] },
};
const g = buildGraph(fixture);
const json = toJson(g);
const has = (from: string, to: string, kind: string) => json.edges.some((e) => e.from === from && e.to === to && e.kind === kind);

expect("only functions, the activities steps name and their ancestors become element nodes", json.nodes.filter((n) => n.kind === "element").map((n) => n.id).join() === "1.0,1.1,1.1.1,1.1.1.1,2.0,2.1,2.1.1,2.1.1.1,2.1.1.2,3.0,call-buyers", json.nodes.map((n) => n.key));
expect("the PCF hierarchy and a catalog activity under its process group are contains edges", has("element:1.1.1", "element:1.1.1.1", "contains") && has("element:2.1", "element:call-buyers", "contains") && has("element:1.0", "element:1.1", "contains"));
expect("a workflow belongs to its function's category and performs its steps' activities, naming the step", has("workflow:sell/pipeline", "element:2.0", "belongs-to") && json.edges.some((e) => e.kind === "performs" && e.from === "workflow:sell/pipeline" && e.to === "element:call-buyers" && e.step === "call"));
expect("steps write, workflows read, an event trigger listens, and a route resolves to its record type", json.edges.some((e) => e.kind === "writes" && e.from === "workflow:plan/goals" && e.to === "route:goals/[id]" && e.step === "set") && has("workflow:sell/pipeline", "route:goals", "reads") && has("workflow:serve/won", "route:deals/[id]", "listens") && has("route:goals", "record:goal", "resolves") && has("route:goals/[id]", "record:goal", "resolves"));

const planDown = downstream(g, "plan");
expect("a function feeds another when what it writes resolves to a record type the other reads, with the evidence", planDown.length === 1 && planDown[0].element.id === "2.0" && planDown[0].evidence.length === 1
  && JSON.stringify(planDown[0].evidence[0]) === JSON.stringify({ writer: "plan/goals", step: "set", wrote: "goals/[id]", reader: "sell/pipeline", read: "goals", via: "read", record: "goal" }), planDown);
const serveUp = upstream(g, "3.0");
expect("an event trigger on a written route is a feed by trigger", serveUp.length === 1 && serveUp[0].element.id === "2.0" && serveUp[0].evidence[0].via === "trigger" && serveUp[0].evidence[0].step === "work", serveUp);
expect("feeds join elements of the same level: activity to activity, and no activity to a function", downstream(g, "1.1.1.1").map((n) => n.element.id).join() === "2.1.1.1,2.1.1.2" && upstream(g, "2.1.1.1").map((n) => n.element.id).join() === "1.1.1.1" && upstream(g, "2.0").map((n) => n.element.id).join() === "1.0");
expect("a workflow reading what it wrote itself is not a feed, even between two of its activities", !json.edges.some((e) => e.kind === "feeds" && e.from === e.to) && upstream(g, "plan").length === 0 && upstream(g, "2.1.1.2").map((n) => n.element.id).join() === "1.1.1.1" && upstream(g, "call-buyers").map((n) => n.element.id).join() === "1.1.1", upstream(g, "call-buyers"));
expect("a function id names its category, and an unknown id names nothing", elementOf(g, "sell")?.id === "2.0" && elementOf(g, "1.1.1.2") === undefined && upstream(g, "nope").length === 0);
expect("a route read that no workflow writes is unfed, with its readers", JSON.stringify(unfed(g)) === JSON.stringify([{ route: "inbox", records: [], by: ["plan/goals"] }]), unfed(g));
expect("a route written that no workflow reads is unread, with its writing steps", JSON.stringify(unread(g)) === JSON.stringify([{ route: "notes/[id]", records: ["note"], by: ["plan/goals#note"] }]), unread(g));

const shuffled: GraphInput = { ...fixture, elements: [...fixture.elements].reverse(), functions: [...fixture.functions].reverse(), workflows: [...fixture.workflows].reverse() };
expect("the same input in another order gives the same graph", JSON.stringify(toJson(buildGraph(shuffled))) === JSON.stringify(json));
expect("the function feeds graph prints as Mermaid, left to right, labelled with the record types", (() => { const m = functionMermaid(g); return m.startsWith("flowchart LR") && m.includes('"plan"') && m.includes('-->|"goal"|') && m.includes('-->|"deal"|'); })(), functionMermaid(g));

// Roles (EE-234).
expect("no roles leave the graph exactly as the workflows make it", JSON.stringify(toJson(buildGraph({ ...fixture, roles: [], documents: {} }))) === JSON.stringify(json));
const roles: GraphRole[] = [
  { id: "planner", name: "Planner", kind: "agent", pcf: [{ id: "1.1.1.1", raci: "responsible" }, { id: "1.0", raci: "accountable" }, { id: "1.1.1.2", raci: "consulted" }, { id: "9.9", raci: "informed" }],
    reads: ["deal"], artifacts: [{ record_type: "goal" }, { document_kind: "plan-memo" }] },
  { id: "seller", name: "Seller", kind: "agent", pcf: [{ id: "2.1", raci: "responsible" }], reads: ["goal"], artifacts: [{ record_type: "deal" }] },
  { id: "writer", name: "Writer", kind: "either", pcf: [], reads: [], artifacts: [{ record_type: "note" }, { document_kind: "pitch" }] },
  { id: "founder", name: "Founder", kind: "person", pcf: [{ id: "3.0", raci: "accountable" }], reads: ["note"], artifacts: [] },
];
const withRoles: GraphInput = { ...fixture, roles, documents: { "plan-memo": ["deal"], "pitch": ["goal", "note"] } };
const rg = buildGraph(withRoles);
const rj = toJson(rg);
const rhas = (from: string, to: string, kind: string) => rj.edges.some((e) => e.from === from && e.to === to && e.kind === kind);
expect("each role is a node with its kind, and each document kind a role produces is a node", rj.nodes.some((n) => n.kind === "role" && n.id === "writer" && n.role_kind === "either") && rj.nodes.filter((n) => n.kind === "document").map((n) => n.id).join() === "pitch,plan-memo");
expect("a role's pcf links are raci edges naming the part; an element only a role names joins the graph, and an unknown id is left out",
  rj.edges.some((e) => e.kind === "raci" && e.from === "role:planner" && e.to === "element:1.1.1.1" && e.raci === "responsible") && rj.edges.some((e) => e.kind === "raci" && e.to === "element:1.1.1.2" && e.raci === "consulted")
  && has("element:1.0", "element:1.1", "contains") && rhas("element:1.1.1", "element:1.1.1.2", "contains") && !rj.nodes.some((n) => n.id === "9.9"));
expect("a role produces its record types and document kinds, reads its record types, and a document kind reads its sources",
  rhas("role:seller", "record:deal", "produces") && rhas("role:planner", "document:plan-memo", "produces") && rhas("role:planner", "record:deal", "reads") && rhas("document:pitch", "record:note", "reads") && rhas("document:pitch", "record:goal", "reads"));
const depends = (a: string) => roleView(rg, a)!.depends_on.map((n) => `${n.role.id}:${n.evidence.map((d) => `${d.record}${d.document ? `@${d.document}` : ""}`).join("+")}`).join(" ");
expect("A depends on B when A reads a record type B produces, or produces a document rendered from one, naming the evidence", depends("planner") === "seller:deal+deal@plan-memo" && depends("seller") === "planner:goal" && depends("founder") === "writer:note", [depends("planner"), depends("seller"), depends("founder")]);
expect("a role reading what it produces itself is no dependency, through a document it produces either", depends("writer") === "planner:goal@pitch" && !rj.edges.some((e) => e.kind === "depends-on" && e.from === e.to), depends("writer"));
expect("depends-on is the role's view both ways", roleView(rg, "planner")!.depended_on_by.map((n) => n.role.id).join() === "seller,writer" && roleView(rg, "nope") === undefined);
const pv = roleView(rg, "planner")!;
expect("the role view gives its elements by RACI part, its artifacts with a document's sources, and its reads", pv.elements.responsible.map((e) => e.id).join() === "1.1.1.1" && pv.elements.accountable.map((e) => e.id).join() === "1.0" && pv.elements.informed.length === 0
  && JSON.stringify(pv.artifacts) === JSON.stringify([{ kind: "record", id: "goal" }, { kind: "document", id: "plan-memo", records: ["deal"] }]) && pv.reads.join() === "deal", pv);
expect("a cycle of depends-on is reported, not refused", JSON.stringify(roleCycles(rg)) === JSON.stringify([["planner", "seller"]]) && roleCycles(g).length === 0, roleCycles(rg));
const rshuffled: GraphInput = { ...withRoles, roles: [...roles].reverse().map((r) => ({ ...r, pcf: [...r.pcf].reverse(), artifacts: [...r.artifacts].reverse() })) };
expect("the same roles in another order give the same graph", JSON.stringify(toJson(buildGraph(rshuffled))) === JSON.stringify(rj));
expect("the role depends-on graph prints as Mermaid labelled with the record types, or only around one role", (() => {
  const all = roleMermaid(rg), near = roleMermaid(rg, "founder");
  return all.startsWith("flowchart LR") && all.includes('-->|"deal"|') && all.includes('"writer"') && near.includes('"founder"') && near.includes('"writer"') && !near.includes('"seller"');
})(), roleMermaid(rg, "founder"));
expect("roles change no feed and no route between elements", JSON.stringify(rj.edges.filter((e) => e.kind === "feeds")) === JSON.stringify(json.edges.filter((e) => e.kind === "feeds")) && JSON.stringify(unfed(rg)) === JSON.stringify(unfed(g)) && JSON.stringify(unread(rg)) === JSON.stringify(unread(g)));

// The shipped function modules.
const input = runSync(shippedInput());
const shipped = buildGraph(input);
expect("the shipped graph builds the same twice", JSON.stringify(toJson(buildGraph(input))) === JSON.stringify(toJson(shipped)) && JSON.stringify(toJson(buildGraph(runSync(shippedInput())))) === JSON.stringify(toJson(shipped)));
expect("every one of the 13 functions is an element node", toJson(shipped).nodes.filter((n) => n.kind === "element" && n.level === 1).length === 13);
const toPipeline = upstream(shipped, "3.5.1.6").find((n) => n.element.id === "1.1.1.1");
expect("identifying competitors (1.1.1.1) feeds managing the pipeline (3.5.1.6) through the competitor record", toPipeline !== undefined && toPipeline.evidence.some((f) => f.writer === "strategy/competitor-review" && f.step === "identify-competitors" && f.reader === "marketing-and-sales/weekly-pipeline-review" && f.record === "competitor"), toPipeline);
expect("strategy feeds marketing and sales, and finance feeds it through spend", downstream(shipped, "strategy").some((n) => n.element.function === "marketing-and-sales") && upstream(shipped, "it").some((n) => n.element.function === "finance" && n.evidence.some((f) => f.record === "spend-register")));
expect("venture.json is read by every intake and written by no workflow", unfed(shipped).find((r) => r.route === "venture")?.by.filter((w) => String(w).endsWith("/intake")).length === 13);

const library = [...loadRoles().keys()].sort();
expect("every role in the library is a role node of the shipped graph", toJson(shipped).nodes.filter((n) => n.kind === "role").map((n) => n.id).join() === library.join() && library.length > 0);
expect("the four leads are accountable for their portfolio categories in the shipped graph", roleView(shipped, "product-lead")!.elements.accountable.some((e) => e.function === "products") && roleView(shipped, "strategy-lead")!.elements.accountable.some((e) => e.function === "strategy"));
expect("every document kind maps to the record types its sections read", input.documents?.["adr"]?.join() === "decision-record" && input.documents?.["one-pager"]?.includes("validation-problem") === true, input.documents);

// The command.
const naive = (...args: string[]) => spawnSync("node", ["packages/naive/src/interfaces/cli/naive.ts", "graph", ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
const out = naive("--element", "3.5.1.6", "--json");
expect("naive graph --element --json gives the element with its upstream and downstream", out.status === 0 && JSON.parse(out.stdout).element.id === "3.5.1.6" && JSON.parse(out.stdout).upstream.length > 0, out.stderr);
const fnOut = naive("--function", "it", "--json");
expect("naive graph --function adds the function's unfed reads", fnOut.status === 0 && JSON.parse(fnOut.stdout).unfed.some((r: { route: string }) => r.route === "venture"), fnOut.stderr);
expect("naive graph --mermaid prints the function feeds graph", naive("--mermaid").stdout.startsWith("flowchart LR"));
expect("an unknown function or element cannot run", naive("--function", "nope").status === 2 && naive("--element", "99.9").status === 2 && naive("stray").status === 2);
const roleOut = naive("--role", "product-lead", "--json");
const rv = roleOut.status === 0 ? JSON.parse(roleOut.stdout) : null;
expect("naive graph --role --json gives the role, its dependencies both ways, its elements, artifacts and the library's cycles", rv?.role?.id === "product-lead" && Array.isArray(rv.depends_on) && Array.isArray(rv.depended_on_by) && rv.elements.accountable.length === 4 && Array.isArray(rv.artifacts) && Array.isArray(rv.cycles), roleOut.stderr);
expect("naive graph --role prints the role and --mermaid its depends-on graph", /^product-lead \(agent\) Product lead/.test(naive("--role", "product-lead").stdout) && naive("--role", "product-lead", "--mermaid").stdout.startsWith("flowchart LR"));
expect("an unknown role, a role with no id, or a role with a function cannot run", naive("--role", "nope").status === 2 && naive("--role").status === 2 && naive("--role", "builder", "--function", "it").status === 2);


// Narrowed to the functions a business lists.
const nj = toJson(buildGraph(narrowTo(withRoles, ["plan", "sell"])));
const ids = (kind: string) => nj.nodes.filter((n) => n.kind === kind).map((n) => n.id).join();
expect("narrowed, an unlisted function's category, workflows and the routes only they read leave the graph", !nj.nodes.some((n) => n.id === "3.0") && ids("workflow") === "plan/goals,sell/pipeline" && !nj.edges.some((e) => e.kind === "listens"), ids("workflow"));
expect("narrowed, a role keeps only its links under listed functions, a role linked only elsewhere leaves, and a role linked to none stays",
  ids("role") === "planner,seller,writer" && !nj.edges.some((e) => e.kind === "raci" && e.to === "element:3.0"), ids("role"));
expect("narrowed to every function, the graph is the same", JSON.stringify(toJson(buildGraph(narrowTo(withRoles, ["plan", "sell", "serve"])))) === JSON.stringify(rj));
const business = (departments: string[]) => { const d = mkdtempSync(join(tmpdir(), "graph-venture-")); writeFileSync(join(d, "venture.json"), JSON.stringify({ id: "b", departments })); return d; };
const two = business(["strategy", "products"]);
const vOut = naive("--venture", two, "--json");
const vj = vOut.status === 0 ? JSON.parse(vOut.stdout) : null;
const fns = vj ? [...new Set(vj.nodes.filter((n: { kind: string }) => n.kind === "workflow").map((n: { function: string }) => n.function))].sort().join() : "";
expect("naive graph --venture keeps only the workflows of the functions the business lists", fns === "products,strategy", [fns, vOut.stderr]);
expect("naive graph --venture refuses a function the business does not list and a business that lists none", naive("--venture", two, "--function", "it").status === 2 && naive("--venture", business([]), "--json").status === 2);

// Anatomy kinds (EE-302). Each new edge is broken by taking its source off a copy.
const goals = fixture.workflows[0];
const anatomy: GraphInput = {
  ...fixture,
  workflows: [
    { ...goals, measures: ["pace"], process: "1.1.1", steps: [step("set", { activity: "1.1.1.1", writes: ["goals/[id]"], skill: "planning", raises: ["stop"] }), ...goals.steps.slice(1)] },
    ...fixture.workflows.slice(1),
  ],
  skills: [
    { id: "plan/vision", function: "plan", name: "vision", process_group: "1.1" },
    { id: "plan/planning", function: "plan", name: "planning", process_group: null },
  ] satisfies GraphSkill[],
  measures: [{ function: "plan", id: "clarity" }, { function: "plan", id: "pace" }] satisfies GraphMeasure[],
  decisionClasses: [{ function: "plan", id: "go" }] satisfies GraphDecisionClass[],
  tools: [
    { id: "board", title: "Board", function: "plan", process_groups: ["1.1"] },
    { id: "home", title: "Home", function: null, process_groups: [] },
  ] satisfies GraphTool[],
  roles: [{ id: "planner", name: "Planner", kind: "agent", pcf: [{ id: "1.1.1.1", raci: "responsible" }], reads: [], artifacts: [], portfolio: ["plan"] }],
  workers: [
    { id: "plan-worker-a", role: "plan-agent", status: "active" },
    { id: "plan-worker-b", role: "planner", status: "active", element: "1.1.1.1" },
    { id: "plan-worker-c", role: "plan-agent", status: "ended" },
  ] satisfies GraphWorker[],
};
const ag = toJson(buildGraph(anatomy));
const ahas = (from: string, to: string, kind: string) => ag.edges.some((e) => e.from === from && e.to === to && e.kind === kind);
expect("a skill's process group and a step's skill are uses edges, and a step can name a skill the frontmatter list does not", ahas("element:1.1", "skill:plan/vision", "uses") && ahas("element:1.1.1.1", "skill:plan/planning", "uses"));
expect("function.json measures land on the category, and a workflow's measures land on its process", ahas("element:1.0", "measure:plan/clarity", "measures") && ahas("element:1.1.1", "measure:plan/pace", "measures") && !ahas("element:1.1.1.1", "measure:plan/pace", "measures"));
expect("decisions.json raises from the category, and a step raises from the activity it performs", ahas("element:1.0", "decision-class:go", "raises") && ahas("element:1.1.1.1", "decision-class:stop", "raises"));
expect("a tool is used by each process group it names, and a universal tool by every category", ahas("element:1.1", "tool:board", "uses") && ahas("element:1.0", "tool:home", "uses") && ahas("element:2.0", "tool:home", "uses") && ahas("element:3.0", "tool:home", "uses"));
expect("an active function agent orchestrates its category, a lead's worker does too, and a worker's element is deployed-for", ahas("worker:plan-worker-a", "element:1.0", "orchestrates") && ahas("worker:plan-worker-b", "element:1.0", "orchestrates") && ahas("worker:plan-worker-b", "element:1.1.1.1", "deployed-for"));
expect("an ended worker is a node and orchestrates nothing, and practice and control are never built", ag.nodes.some((n) => n.kind === "worker" && n.id === "plan-worker-c") && !ag.edges.some((e) => e.from === "worker:plan-worker-c") && !ag.nodes.some((n) => n.kind === "practice" || n.kind === "control") && !ag.edges.some((e) => e.kind === "follows" || e.kind === "governed-by"));
const gone = (over: Partial<GraphInput>, from: string, to: string, kind: string) => !toJson(buildGraph({ ...anatomy, ...over })).edges.some((e) => e.from === from && e.to === to && e.kind === kind);
expect("dropping a skill's process group drops that uses edge", gone({ skills: anatomy.skills!.map((s) => (s.id === "plan/vision" ? { ...s, process_group: null } : s)) }, "element:1.1", "skill:plan/vision", "uses"));
expect("dropping a step's skill drops that uses edge", gone({ workflows: anatomy.workflows.map((w) => (w.id === "goals" ? { ...w, steps: w.steps.map((s) => (s.id === "set" ? { ...s, skill: undefined } : s)) } : w)) }, "element:1.1.1.1", "skill:plan/planning", "uses"));
expect("dropping a function.json measure drops that measures edge", gone({ measures: anatomy.measures!.filter((m) => m.id !== "clarity") }, "element:1.0", "measure:plan/clarity", "measures"));
expect("dropping a workflow's measures drops that measures edge", gone({ workflows: anatomy.workflows.map((w) => (w.id === "goals" ? { ...w, measures: [] } : w)) }, "element:1.1.1", "measure:plan/pace", "measures"));
expect("dropping a decisions.json class drops that raises edge", gone({ decisionClasses: [] as GraphDecisionClass[] }, "element:1.0", "decision-class:go", "raises"));
expect("dropping a step's raises drops that raises edge", gone({ workflows: anatomy.workflows.map((w) => (w.id === "goals" ? { ...w, steps: w.steps.map((s) => (s.id === "set" ? { ...s, raises: [] } : s)) } : w)) }, "element:1.1.1.1", "decision-class:stop", "raises"));
expect("dropping a tool's process group drops that uses edge", gone({ tools: anatomy.tools!.map((t) => (t.id === "board" ? { ...t, process_groups: [] } : t)) }, "element:1.1", "tool:board", "uses"));
expect("dropping a universal tool drops its uses edges", gone({ tools: anatomy.tools!.filter((t) => t.id !== "home") }, "element:1.0", "tool:home", "uses"));
expect("an ended function agent no longer orchestrates", gone({ workers: anatomy.workers!.map((w) => (w.id === "plan-worker-a" ? { ...w, status: "ended" } : w)) }, "worker:plan-worker-a", "element:1.0", "orchestrates"));
expect("a worker with no element is not deployed-for", gone({ workers: anatomy.workers!.map((w) => (w.id === "plan-worker-b" ? { id: w.id, role: w.role, status: w.status } : w)) }, "worker:plan-worker-b", "element:1.1.1.1", "deployed-for"));
expect("a worker whose role is not a lead and not a function agent does not orchestrate", gone({ workers: anatomy.workers!.map((w) => (w.id === "plan-worker-b" ? { ...w, role: "stranger" } : w)), roles: anatomy.roles }, "worker:plan-worker-b", "element:1.0", "orchestrates"));
const ashuffled: GraphInput = {
  ...anatomy,
  skills: [...anatomy.skills!].reverse(),
  measures: [...anatomy.measures!].reverse(),
  decisionClasses: [...anatomy.decisionClasses!].reverse(),
  tools: [...anatomy.tools!].reverse().map((t) => ({ ...t, process_groups: [...t.process_groups].reverse() })),
  workers: [...anatomy.workers!].reverse(),
  functions: [...anatomy.functions].reverse(),
};
expect("the same anatomy input in another order gives the same graph", JSON.stringify(toJson(buildGraph(ashuffled))) === JSON.stringify(ag));
expect("part neighbours of an element are the anatomy edges both ways", partNeighbours(buildGraph(anatomy), "1.1.1.1").map((n) => `${n.edge} ${n.direction} ${n.node.kind}:${n.node.id}`).join() === "raises out decision-class:stop,uses out skill:plan/planning,deployed-for in worker:plan-worker-b".split(",").sort().join(), partNeighbours(buildGraph(anatomy), "1.1.1.1"));
expect("no workers in the input leaves the framework graph without worker nodes", !toJson(buildGraph({ ...anatomy, workers: undefined })).nodes.some((n) => n.kind === "worker"));
const shippedNear = partNeighbours(shipped, "3.5.1.6").map((n) => `${n.edge} ${n.node.kind}:${n.node.id}`).sort();
expect("managing the pipeline uses the skills its steps name, raises the class they raise, and is measured by the workflow that names no process", shippedNear.includes("uses skill:marketing-and-sales/pipeline-review") && shippedNear.includes("uses skill:marketing-and-sales/develop-and-manage-sales-plans") && shippedNear.includes("raises decision-class:domain-fact") && shippedNear.includes("measures measure:marketing-and-sales/revenue"), shippedNear);
expect("the shipped framework graph has skills, measures, decision classes and tools, and no worker, practice or control", ["skill", "measure", "decision-class", "tool"].every((k) => toJson(shipped).nodes.some((n) => n.kind === k)) && !toJson(shipped).nodes.some((n) => n.kind === "worker" || n.kind === "practice" || n.kind === "control"));
const fixtureFile = new URL("../../test/verification/element-graph-3.5.1.6.json", import.meta.url);
const fixtureText = readFileSync(fixtureFile, "utf8");
expect("naive graph --element 3.5.1.6 --json matches the committed fixture", out.stdout === fixtureText, out.stderr.slice(0, 400));
const fixtureJson = out.status === 0 ? JSON.parse(out.stdout) as { neighbours?: { node: { kind: string } }[] } : null;
expect("the fixture includes the new neighbours", Array.isArray(fixtureJson?.neighbours) && ["skill", "measure", "decision-class"].every((k) => fixtureJson.neighbours!.some((n) => n.node.kind === k)));
const staffed = business(["strategy"]);
mkdirSync(join(staffed, "operations/workers"), { recursive: true });
writeFileSync(join(staffed, "operations/workers/strategy-worker-1.json"), JSON.stringify({ id: "strategy-worker-1", role: "strategy-agent", status: "active" }));
writeFileSync(join(staffed, "operations/workers/strategy-worker-2.json"), JSON.stringify({ id: "strategy-worker-2", role: "strategy-agent", status: "active", element: "1.1.1.1" }));
const staffedOut = naive("--venture", staffed, "--element", "1.0", "--json");
const staffedJson = staffedOut.status === 0 ? JSON.parse(staffedOut.stdout) as { neighbours?: { edge: string, node: { kind: string, id: string } }[] } : null;
expect("naive graph --venture reads worker records into orchestrates and deployed-for, and the framework graph does not", staffedOut.status === 0 && staffedJson?.neighbours?.some((n) => n.edge === "orchestrates" && n.node.id === "strategy-worker-1") === true && naive("--element", "1.0", "--json").stdout.includes("\"kind\": \"worker\"") === false, staffedOut.stderr);
const deployed = naive("--venture", staffed, "--element", "1.1.1.1", "--json");
const deployedJson = deployed.status === 0 ? JSON.parse(deployed.stdout) as { neighbours?: { edge: string, node: { id: string } }[] } : null;
expect("a worker record that names an element is deployed for it", deployedJson?.neighbours?.some((n) => n.edge === "deployed-for" && n.node.id === "strategy-worker-2") === true, deployed.stderr);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("element graph: all passed");
