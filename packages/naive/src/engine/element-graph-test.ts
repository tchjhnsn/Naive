// Tests the element graph (EE-188): the edges built from a small fixture, the derived feeds and their evidence,
// upstream and downstream, unfed and unread routes, determinism over input order, the shipped function modules, and
// the command. Then roles (EE-234): role and document nodes, raci, produces and reads edges, the derived depends-on with
// its evidence, cycles, the role view and the role Mermaid, and naive graph --role. Then the graph narrowed to the
// functions a business lists, and naive graph --venture. Then the anatomy node kinds (EE-302): each new edge,
// a copy that drops it, the links derived from shipped facts, and naive graph --element 3.5.1.6 --json against a fixture.
import { spawnSync } from "node:child_process";
import { runSync } from "../core/effect/run.ts";
import { anatomyLinks, buildGraph, downstream, elementNeighbours, elementOf, elementWork, frameworkLinks, functionMermaid, narrowTo, roleCycles, roleMermaid, roleView, shippedInput, skillProcessGroup, toJson, unfed, unread, upstream } from "./element-graph.ts";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { GraphInput, GraphRole, GraphWorkflow } from "./element-graph.ts";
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
expect("a document kind binds every record type it reads, which is what the document rung's staleness follows (EE-312)",
  rhas("document:pitch", "record:note", "binds") && rhas("document:pitch", "record:goal", "binds") && rhas("document:plan-memo", "record:deal", "binds")
  && rj.edges.filter((e) => e.kind === "binds").length === rj.edges.filter((e) => e.kind === "reads" && e.from.startsWith("document:")).length,
  rj.edges.filter((e) => e.kind === "binds"));
expect("a role's reads and its document's sources are read by kind, so the binds beside them changes neither",
  JSON.stringify(roleView(rg, "planner")!.artifacts) === JSON.stringify([{ kind: "record", id: "goal" }, { kind: "document", id: "plan-memo", records: ["deal"] }]) && roleView(rg, "planner")!.reads.join() === "deal");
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
const id111 = elementWork(shipped, "1.1.1.1");
expect("an element's steps write, skills and raised classes are the graph's own facts (EE-302)", id111?.routes.join() === "purpose/competitor/[id]" && id111.skills.join() === "competitor-research,define-the-business-concept-and-long-term-vision" && id111.classes.length === 0, id111);
const id136 = elementWork(shipped, "1.1.3.6");
expect("a step's raised class is that element's, and an unknown id is none", id136?.routes.join() === "foundation/constraints" && id136.classes.join() === "strategy-or-constitution" && id136.skills.join() === "define-the-business-concept-and-long-term-vision" && elementWork(shipped, "99.9") === null, id136);
expect("strategy feeds marketing and sales, and finance feeds it through spend", downstream(shipped, "strategy").some((n) => n.element.function === "marketing-and-sales") && upstream(shipped, "it").some((n) => n.element.function === "finance" && n.evidence.some((f) => f.record === "spend-register")));
expect("venture.json is read by every intake and written by no workflow", unfed(shipped).find((r) => r.route === "venture")?.by.filter((w) => String(w).endsWith("/intake")).length === 13);

const library = [...loadRoles().keys()].sort();
expect("every role in the library is a role node of the shipped graph", toJson(shipped).nodes.filter((n) => n.kind === "role").map((n) => n.id).join() === library.join() && library.length > 0);
expect("the four leads are accountable for their portfolio categories in the shipped graph", roleView(shipped, "product-lead")!.elements.accountable.some((e) => e.function === "products") && roleView(shipped, "strategy-lead")!.elements.accountable.some((e) => e.function === "strategy"));
// Every function of the 13 has its agent as a library role (EE-123, EE-229), and that role runs its workflows.
const functionAgents = (toJson(shipped).nodes.filter((n) => n.kind === "role" && /-agent$/.test(n.id)) as { id: string }[]).map((n) => n.id);
expect("every function of the 13 has its agent as a role node", input.functions.every((f) => functionAgents.includes(`${f.id}-agent`)), functionAgents);
const productsRuns = roleView(shipped, "products-agent")!.runs;
expect("a function agent runs exactly its function's workflows, and no other role runs one",
  productsRuns.map((w) => w.id).join() === input.workflows.filter((w) => w.function === "products").map((w) => `products/${w.id}`).sort().join()
  && productsRuns.every((w) => w.function === "products") && roleView(shipped, "product-lead")!.runs.length === 0, productsRuns.map((w) => w.id));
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
const agentOut = naive("--role", "products-agent");
expect("naive graph --role products-agent prints the workflows it runs, its records and its document kinds",
  /^products-agent \(agent\) Products and services agent/.test(agentOut.stdout) && /\n {2}products\/weekly-product-review {2}Review discovery/.test(agentOut.stdout)
  && /\n {2}record type product-capability/.test(agentOut.stdout) && /\nReads \(1\): goal/.test(agentOut.stdout), agentOut.stdout.slice(0, 600));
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

// Anatomy node kinds (EE-302).
expect("a skill's process_group is the frontmatter field, and a skill with none names nothing", skillProcessGroup("---\nname: x\nprocess_group: \"3.5\"\n---\n# x\n") === "3.5" && skillProcessGroup("---\nname: x\n---\nprocess_group: 3.5\n") === null);
const linked = frameworkLinks({
  elements: fixture.elements, functions: fixture.functions,
  workflows: [{ id: "pipeline", function: "sell", title: "Pipeline", trigger: { kind: "schedule", cadence: "weekly" }, measures: ["revenue"], reads: [], steps: [step("work", { activity: "2.1.1.1", skill: "pipeline", raises: ["domain-fact"] })] }],
  skills: [{ id: "sales-plans", function: "sell", processGroup: "2.1" }],
  functionMeasures: [{ function: "sell", measures: ["revenue", "usage"] }],
  decisionRows: [{ function: "sell", classes: ["domain-fact", "spend-money"] }],
  tools: [{ id: "pipeline-tool", elements: ["2.1"] }],
});
const linkedIds = (rows: readonly { readonly id: string, readonly elements: readonly string[] }[] | undefined, id: string) => rows?.find((r) => r.id === id)?.elements.join() ?? "";
expect("a step skill attaches to the activity, its ancestors and the category, and a process group skill attaches to the group", linkedIds(linked.skills, "pipeline") === "2.0,2.1,2.1.1,2.1.1.1" && linkedIds(linked.skills, "sales-plans") === "2.1", linked.skills);
expect("a workflow measure and a raised class follow the step, and a function's own measure and class sit on the category", linkedIds(linked.measures, "revenue") === "2.0,2.1,2.1.1,2.1.1.1" && linkedIds(linked.measures, "usage") === "2.0" && linkedIds(linked.decisionClasses, "domain-fact") === "2.0,2.1,2.1.1,2.1.1.1" && linkedIds(linked.decisionClasses, "spend-money") === "2.0" && linkedIds(linked.tools, "pipeline-tool") === "2.1", linked);

const anatomy: GraphInput = {
  ...fixture,
  skills: [{ id: "pipeline", function: "sell", elements: ["2.1.1.1", "2.0", "1.1.1.2"] }],
  measures: [{ id: "revenue", elements: ["2.1.1.1"] }],
  decisionClasses: [{ id: "domain-fact", elements: ["2.1.1.1"] }],
  tools: [{ id: "pipeline-tool", elements: ["2.1"] }],
  workers: [{ id: "seller-worker-ada", role: "seller", status: "active", element: "2.1.1.1" }, { id: "seller-worker-bo", role: "seller", status: "proposed", element: "2.1.1.1" }],
  practices: [{ id: "spin", elements: ["2.1.1.1"] }],
  controls: [{ id: "router-reach", elements: ["2.1.1.1"] }],
};
const aj = toJson(buildGraph(anatomy));
const ahas = (from: string, to: string, kind: string) => aj.edges.some((e) => e.from === from && e.to === to && e.kind === kind);
expect("an element uses a skill and a tool, is measured, raises a class, follows a practice and is governed by a control", ahas("element:2.1.1.1", "skill:pipeline", "uses") && ahas("element:2.0", "skill:pipeline", "uses") && ahas("element:2.1", "tool:pipeline-tool", "uses") && ahas("element:2.1.1.1", "measure:revenue", "measures") && ahas("element:2.1.1.1", "decision-class:domain-fact", "raises") && ahas("element:2.1.1.1", "practice:spin", "follows") && ahas("element:2.1.1.1", "control:router-reach", "governed-by"));
expect("an element the graph does not hold gets no edge, though the skill node stays", !ahas("element:1.1.1.2", "skill:pipeline", "uses") && aj.nodes.some((n) => n.kind === "skill" && n.id === "pipeline"));
expect("an active worker is deployed for its element, and a proposed worker is a node with no such edge", ahas("worker:seller-worker-ada", "element:2.1.1.1", "deployed-for") && aj.nodes.some((n) => n.kind === "worker" && n.id === "seller-worker-bo") && !aj.edges.some((e) => e.kind === "deployed-for" && e.from === "worker:seller-worker-bo"));
const broken = (patch: Partial<GraphInput>) => toJson(buildGraph({ ...anatomy, ...patch }));
const lost = (patch: Partial<GraphInput>, kind: string) => aj.edges.some((e) => e.kind === kind) && !broken(patch).edges.some((e) => e.kind === kind);
expect("a copy that drops measures, raised classes, practices, controls or the worker's element loses that edge", lost({ measures: [] }, "measures") && lost({ decisionClasses: [] }, "raises") && lost({ practices: [] }, "follows") && lost({ controls: [] }, "governed-by") && lost({ workers: anatomy.workers!.map((w) => ({ ...w, element: null })) }, "deployed-for"));
expect("a copy that drops skills loses the skill edge and keeps the tool, and the reverse keeps the skill", !broken({ skills: [] }).edges.some((e) => e.to === "skill:pipeline") && broken({ skills: [] }).edges.some((e) => e.kind === "uses" && e.to === "tool:pipeline-tool") && !broken({ tools: [] }).edges.some((e) => e.to === "tool:pipeline-tool") && broken({ tools: [] }).edges.some((e) => e.kind === "uses" && e.to === "skill:pipeline"));
const near = elementNeighbours(buildGraph(anatomy), "2.1.1.1");
expect("neighbours of the activity are the skill, the measure, the class, the worker, the practice and the control", near.skills.map((s) => s.id).join() === "pipeline" && near.measures.map((s) => s.id).join() === "revenue" && near.decision_classes.map((s) => s.id).join() === "domain-fact" && near.workers.map((s) => s.id).join() === "seller-worker-ada" && near.practices.map((s) => s.id).join() === "spin" && near.controls.map((s) => s.id).join() === "router-reach" && near.tools.length === 0, near);
expect("the same anatomy links in another order give the same graph", JSON.stringify(toJson(buildGraph({ ...anatomy, skills: [...anatomy.skills!].reverse(), workers: [...anatomy.workers!].reverse() }))) === JSON.stringify(aj));
expect("narrowed to another function, the worker and the skill of the unlisted one leave", !toJson(buildGraph(narrowTo(anatomy, ["plan"]))).nodes.some((n) => n.kind === "worker" || n.kind === "skill"));
expect("the shipped graph holds skills, measures, decision classes, tools, practices and controls, and no worker", (() => { const kinds = new Set(toJson(shipped).nodes.map((n) => n.kind)); return kinds.has("skill") && kinds.has("measure") && kinds.has("decision-class") && kinds.has("tool") && kinds.has("practice") && kinds.has("control") && !kinds.has("worker"); })());

const want = JSON.parse(readFileSync(new URL("./fixtures/graph-3.5.1.6-neighbours.json", import.meta.url), "utf8")) as unknown;
const got = JSON.parse(out.stdout).neighbours;
expect("naive graph --element 3.5.1.6 --json neighbours match the committed fixture", out.status === 0 && JSON.stringify(got) === JSON.stringify(want), got);
expect("managing the pipeline uses its step skills, is measured by revenue, raises domain-fact, and has no practice, control or worker", got.skills.some((s: { id: string }) => s.id === "pipeline-review") && got.skills.some((s: { id: string }) => s.id === "develop-and-manage-sales-plans") && got.measures.some((s: { id: string }) => s.id === "revenue") && got.decision_classes.some((s: { id: string }) => s.id === "domain-fact") && got.practices.length === 0 && got.controls.length === 0 && got.workers.length === 0, got);

const sales = business(["marketing-and-sales"]);
mkdirSync(join(sales, "operations/workers"), { recursive: true });
const workerFile = join(sales, "operations/workers/growth-worker-ada.json");
writeFileSync(workerFile, JSON.stringify({ id: "growth-worker-ada", role: "growth-lead", status: "active", element: "3.5.1.6" }));
const hired = naive("--venture", sales, "--element", "3.5.1.6", "--json");
const hiredNear = hired.status === 0 ? JSON.parse(hired.stdout).neighbours : null;
expect("a business's active worker whose element is the pipeline is a neighbour", hiredNear?.workers?.some((w: { id: string }) => w.id === "growth-worker-ada") === true, hired.stderr);
writeFileSync(workerFile, JSON.stringify({ id: "growth-worker-ada", role: "growth-lead", status: "active" }));
const unplaced = naive("--venture", sales, "--element", "3.5.1.6", "--json");
expect("a copy of that worker with no element is not deployed for the pipeline", unplaced.status === 0 && JSON.parse(unplaced.stdout).neighbours.workers.length === 0, unplaced.stderr);

const control = (id: "router" | "harness" | "os-sandbox", state: "built" | "not-built") => ({ id, engine: "code" as const, state, fact: "f" });
const anatomyLinked = anatomyLinks([
  { element: "1.1", practices: [{ name: "Telos", ref: "frameworks/telos/framework.json" }], controls: [control("router", "built"), control("harness", "not-built")] },
  { element: "1.0", practices: [{ name: "Telos", ref: "frameworks/telos/framework.json" }], controls: [control("router", "built")] },
]);
expect("anatomy links key a practice by the file it names and grade each control by the catalog", JSON.stringify(anatomyLinked) === JSON.stringify({
  practices: [{ id: "frameworks/telos/framework.json", elements: ["1.0", "1.1"] }],
  controls: [{ id: "harness", elements: ["1.1"], built: false }, { id: "router", elements: ["1.0", "1.1"], built: true }],
}), anatomyLinked);
const shippedNear = elementNeighbours(buildGraph(runSync(shippedInput())), "1.1");
expect("the shipped graph reads strategy 1.1's practices and controls from its element-anatomy record", shippedNear !== null && shippedNear.practices.some((p) => p.id === "frameworks/telos/framework.json") && shippedNear.controls.some((c) => c.id === "router" && c.built) && shippedNear.controls.some((c) => c.id === "harness" && !c.built), shippedNear);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("element graph: all passed");
