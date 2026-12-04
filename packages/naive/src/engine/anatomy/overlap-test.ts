// The overlap rule (EE-302). A small graph checks attachment and the settle order.
// The coaching venture is the proof: --propose files overlap-decision-record and no other id, and a second run files nothing.
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildGraph, type GraphInput } from "../element-graph.ts";
import { overlapsOf, settle, type SettleInput } from "./overlap.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 800)}`}`);
  if (!ok) failed++;
};

const step = (id: string, extra: Partial<GraphInput["workflows"][number]["steps"][number]> = {}): GraphInput["workflows"][number]["steps"][number] => ({ id, do: id, engine: "generate", ...extra });
const fixture: GraphInput = {
  elements: [
    { id: "1.0", name: "Plan", level: 1, parent: null },
    { id: "1.1", name: "Group", level: 2, parent: "1.0" },
    { id: "1.1.1", name: "Set goals", level: 4, parent: "1.1" },
    { id: "2.0", name: "Sell", level: 1, parent: null },
  ],
  functions: [{ id: "plan", category: "1.0" }, { id: "sell", category: "2.0" }],
  workflows: [
    { id: "goals", function: "plan", title: "Goals", trigger: { kind: "request" }, reads: [], steps: [step("set", { activity: "1.1.1", writes: ["goals/[id]"] })] },
    { id: "note", function: "plan", title: "Note", trigger: { kind: "request" }, reads: [], steps: [step("n", { writes: ["notes"] })] },
    { id: "sell", function: "sell", title: "Sell", trigger: { kind: "request" }, reads: [], steps: [step("ask", { activity: "2.0", writes: ["goals/[id]"] })] },
  ],
  records: { "goals/[id]": ["goal"], notes: ["note"] },
};
const overlaps = overlapsOf(buildGraph(fixture));
const goal = overlaps.find((o) => o.record === "goal");
expect("a step's activity, its ancestors and its category are one attachment, so one activity already overlaps", goal !== undefined && goal.elements.join() === "1.0,1.1,1.1.1,2.0", goal);
expect("a step with no activity is only its category, so that record type does not overlap", overlaps.every((o) => o.record !== "note"), overlaps.map((o) => o.record));

const categories = new Map([["plan", "1.0"], ["sell", "2.0"]]);
const row = (extra: Partial<SettleInput>): SettleInput => ({ writer: "any", functionId: null, categoryOf: categories, sourceSettles: false, ...extra });
const seen = (input: SettleInput) => settle(input);
const by = (input: SettleInput): string | null => { const s = seen(input); return s.settled ? s.by : null; };
const element = (input: SettleInput): string | null => { const s = seen(input); return s.settled ? s.element : null; };
expect("writer function settles to that function's category before the function field", by(row({ writer: "function", functionId: "plan" })) === "writer-function" && element(row({ writer: "function", functionId: "plan" })) === "1.0");
expect("writer person and writer projection settle to that writer and name no element", by(row({ writer: "person", functionId: "plan" })) === "writer-person" && by(row({ writer: "projection" })) === "writer-projection" && element(row({ writer: "person" })) === null);
expect("one source-map rule settles before the function field", by(row({ functionId: "plan", sourceSettles: true })) === "source-map");
expect("a departments id in the function field settles to that category", by(row({ functionId: "sell" })) === "function" && element(row({ functionId: "sell" })) === "2.0");
expect("a function field that is not a departments id, and writer function with no category, stay unsettled", by(row({ functionId: "missing" })) === null && by(row({ writer: "function", functionId: null })) === null && by(row({ writer: "function", functionId: "missing" })) === null);

const root = new URL("../../../../..", import.meta.url).pathname;
const tmp = mkdtempSync(join(tmpdir(), "naive-overlap-"));
const dir = join(tmp, "steadfast");
const decisions = () => readdirSync(join(dir, "decisions")).filter((f) => f.endsWith(".decision.json")).sort();
try {
  cpSync(join(root, "packages/naive/src/records/examples/coaching/ventures/steadfast"), dir, { recursive: true });
  const before = decisions();
  const run = (args: string[]) => spawnSync("node", [join(root, "packages/naive/src/engine/anatomy/overlap.ts"), dir, ...args], { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const first = run(["--propose", "--json"]);
  const body = first.status === 0 ? JSON.parse(first.stdout) as { filed: string[], kept: string[] } : null;
  const added = decisions().filter((f) => !before.includes(f));
  expect("the first --propose exits 0 and files one decision", first.status === 0 && body?.filed.join() === "overlap-decision-record" && body.kept.length === 0 && added.join() === "overlap-decision-record.decision.json", { status: first.status, stderr: first.stderr, stdout: first.stdout.slice(0, 500), added });
  const filed = added.length === 1 ? JSON.parse(readFileSync(join(dir, "decisions", added[0] ?? ""), "utf8")) as { id?: string, status?: string } : {};
  expect("the filed decision is open and its id is overlap-decision-record", filed.id === "overlap-decision-record" && filed.status === "open", filed);
  const second = run(["--propose", "--json"]);
  const again = second.status === 0 ? JSON.parse(second.stdout) as { filed: string[], kept: string[] } : null;
  expect("a second --propose files nothing already filed", second.status === 0 && again?.filed.length === 0 && again?.kept.join() === "overlap-decision-record" && decisions().filter((f) => !before.includes(f)).join() === "overlap-decision-record.decision.json", { status: second.status, stderr: second.stderr, filed: again?.filed, kept: again?.kept });
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failed) process.exit(1);
