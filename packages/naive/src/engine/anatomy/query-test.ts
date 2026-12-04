// Framework cells read from the element graph (EE-302, A3b).
// A small graph: each part's neighbours, a dropped edge, and the profile rule.
// Then naive anatomy show 3.5.1.6 --json against the committed fixture, and against the
// neighbours naive graph already records for that activity.
//   node packages/naive/src/engine/anatomy/query-test.ts
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { AnatomyParts, AnatomyProfiles } from "../../records/types/records.d.ts";
import { buildGraph, type GraphInput, type GraphWorkflow } from "../element-graph.ts";
import type { Cell } from "./cells.ts";
import { frameworkShow, type FrameworkShow } from "./query.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
const parts = JSON.parse(readFileSync(join(repo, "packages/naive/src/functions/anatomy-parts.json"), "utf8")) as AnatomyParts;
const profiles = JSON.parse(readFileSync(join(repo, "packages/naive/src/functions/anatomy-profiles.json"), "utf8")) as AnatomyProfiles;

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = "") => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 800)}`}`);
  if (!ok) failed++;
};

const step = (id: string, extra: Partial<GraphWorkflow["steps"][number]> = {}): GraphWorkflow["steps"][number] => ({ id, do: id, engine: "generate", ...extra });

const input: GraphInput = {
  elements: [
    { id: "2.0", name: "Sell", level: 1, parent: null },
    { id: "2.1", name: "Sell group", level: 2, parent: "2.0" },
    { id: "2.1.1", name: "Sell process", level: 3, parent: "2.1" },
    { id: "2.1.1.1", name: "Work the pipeline", level: 4, parent: "2.1.1" },
    { id: "2.1.1.2", name: "Close deals", level: 4, parent: "2.1.1" },
  ],
  functions: [{ id: "sell", category: "2.0" }],
  workflows: [
    { id: "pipeline", function: "sell", title: "Pipeline", trigger: { kind: "schedule", cadence: "weekly" }, reads: ["inbox"],
      steps: [step("work", { activity: "2.1.1.1", writes: ["deals/[id]"] })] },
    { id: "close", function: "sell", title: "Close", trigger: { kind: "schedule", cadence: "weekly" }, reads: ["deals/[id]"],
      steps: [step("close", { activity: "2.1.1.2" })] },
  ],
  records: { "deals/[id]": ["deal"], inbox: ["note"] },
  skills: [{ id: "pipeline-review", function: "sell", elements: ["2.1.1.1"] }],
  measures: [{ id: "revenue", elements: ["2.1.1.1"] }],
  roles: [
    { id: "seller", name: "Seller", kind: "agent", pcf: [{ id: "2.1.1.1", raci: "responsible" }, { id: "2.1.1.1", raci: "consulted" }], reads: [], artifacts: [] },
    { id: "founder", name: "Founder", kind: "person", pcf: [{ id: "2.1.1.1", raci: "accountable" }], reads: [], artifacts: [{ document_kind: "memo" }] },
  ],
  documents: { memo: ["deal"] },
  workers: [{ id: "seller-ada", role: "seller", status: "active", element: "2.1.1.1" }],
};

const shownOf = (source: GraphInput) => frameworkShow(buildGraph(source), parts, profiles, "2.1.1.1", "agent");
const isShow = (v: ReturnType<typeof shownOf>): v is FrameworkShow => v !== undefined && !("_tag" in v);
const cell = (shown: FrameworkShow, part: string): Cell | undefined => shown.cells.find((c) => c.part === part);
const ids = (c: Cell | undefined): string => c?.members.map((m) => m.id).join() ?? "";
const ruleOf = (c: Cell | undefined): string | null => (c?.state === "not-applicable" && c.reason.kind !== "switched-off" ? c.reason.rule : null);

const shown = shownOf(input);
expect("the activity has 24 framework cells", isShow(shown) && shown.cells.length === 24 && shown.layer === "framework" && shown.ceiling === "built" && shown.performer === "agent", shown);
if (isShow(shown)) {
  const identity = cell(shown, "identity");
  const workflows = cell(shown, "workflows");
  const skills = cell(shown, "skills");
  const records = cell(shown, "record-types");
  const routes = cell(shown, "inputs-and-outputs");
  const interfaces = cell(shown, "interfaces");
  const roles = cell(shown, "roles");
  const stakeholders = cell(shown, "stakeholders");
  const documents = cell(shown, "document-kinds");
  const workers = cell(shown, "workers");
  const feeds = cell(shown, "feeds-and-depends-on");
  const purpose = cell(shown, "purpose");
  const owner = cell(shown, "accountable-owner");
  expect("identity is the element, built", identity?.state === "built" && ids(identity) === "2.1.1.1", identity);
  expect("the workflow that performs the activity is a built member", workflows?.state === "built" && ids(workflows) === "sell/pipeline", workflows);
  expect("a skill neighbour is listed, and the level 4 rule cites itself", ruleOf(skills) === "skills.4.agent" && ids(skills) === "pipeline-review", skills);
  expect("record types are what the activity writes, not what it reads", records?.state === "built" && ids(records) === "deal", records);
  expect("inputs and outputs are the routes the workflow reads and writes", routes?.state === "built" && ids(routes) === "deals/[id],inbox", routes);
  expect("interfaces are the routes that resolve", interfaces?.state === "built" && ids(interfaces) === "deals/[id],inbox", interfaces);
  expect("roles are every raci neighbour, and stakeholders are consulted or informed", ids(roles) === "founder,seller" && ids(stakeholders) === "seller", { roles, stakeholders });
  expect("a document a role on the element produces is a member", ids(documents) === "memo", documents);
  expect("an active worker deployed for the element is a built member", workers?.state === "built" && ids(workers) === "seller-ada", workers);
  expect("the activity feeds the other activity at the same level", feeds?.state === "built" && ids(feeds) === "2.1.1.2", feeds);
  expect("purpose at level 4 cites the inherited rule, and an owner with no edge is absent", ruleOf(purpose) === "purpose.4-5" && owner?.state === "absent" && ids(owner) === "", { purpose, owner });
  expect("an absent required cell holds the grade at absent", shown.grade === "absent" && shown.counts.absent > 0, { grade: shown.grade, counts: shown.counts });
}

const dropped = shownOf({ ...input, skills: [] });
expect("dropping the skill edge drops the skill member", isShow(dropped) && ids(cell(dropped, "skills")) === "", dropped);

const brokenProfiles = { ...profiles, rules: profiles.rules.filter((r) => r.part !== "identity") };
const defect = frameworkShow(buildGraph(input), parts, brokenProfiles, "2.1.1.1", "agent");
expect("a part the profiles do not cover is a rule defect", defect !== undefined && "_tag" in defect && defect._tag === "RuleDefect" && defect.part === "identity", defect);
expect("an element the graph does not hold is absent", frameworkShow(buildGraph(input), parts, profiles, "9.9.9.9", "agent") === undefined);

const naive = (...args: string[]) => spawnSync("node", ["packages/naive/src/interfaces/cli/naive.ts", "anatomy", ...args], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
const usage = naive();
expect("anatomy with no element is refused", usage.status === 2 && /usage: naive anatomy show/.test(usage.stderr), usage.stderr);
const missing = naive("show", "9.9.9.9");
expect("an element the graph does not hold is refused", missing.status === 2 && /no element 9.9.9.9/.test(missing.stderr), missing.stderr);

const out = naive("show", "3.5.1.6", "--json");
const want = JSON.parse(readFileSync(join(repo, "packages/naive/src/engine/fixtures/anatomy-3.5.1.6.json"), "utf8")) as unknown;
const got = out.status === 0 ? JSON.parse(out.stdout) as FrameworkShow : null;
expect("naive anatomy show 3.5.1.6 --json matches the committed fixture", out.status === 0 && JSON.stringify(got) === JSON.stringify(want), out.stderr || got);
const neighbours = JSON.parse(readFileSync(join(repo, "packages/naive/src/engine/fixtures/graph-3.5.1.6-neighbours.json"), "utf8")) as { skills: { id: string }[]; measures: { id: string }[] };
const skills = got?.cells.find((c) => c.part === "skills");
const measures = got?.cells.find((c) => c.part === "measures");
expect("the fixture's skill members are the graph's skill neighbours", skills?.members.map((m) => m.id).join() === neighbours.skills.map((s) => s.id).join() && ruleOf(skills) === "skills.4.agent", skills);
expect("the fixture's measure members are the graph's measure neighbours", measures?.members.map((m) => m.id).join() === neighbours.measures.map((s) => s.id).join(), measures);

if (failed) process.exit(1);
console.log(`\n${failed} failed`);
