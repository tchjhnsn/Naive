// Tests for the Lean Canvas as the venture's shared kernel (EE-155): nine boxes, each owned by the function of the
// record type it references; a roadmap that puts the current gate's evidence first; unlocks from the gates, the
// workflows and the data model; a box that reads its record without copying it; and each box at its own route.

import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CANVAS, canvasBox, canvasMarkdown, leanCanvas, problems, roadmapOrder, unlocksOf } from "./lean-canvas.ts";
import { readDataModel } from "../records/index.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail?: unknown): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
  if (!ok) failed++;
};

const repo = new URL("../../../..", import.meta.url).pathname;
const node = (args: string[], env: Record<string, string> = {}) => spawnSync("node", args, { cwd: repo, encoding: "utf8", env: { ...process.env, ...env } });
const ws = mkdtempSync(join(tmpdir(), "lean-canvas-"));
const dir = join(ws, "acme");
const made = node(["packages/naive/src/engine/init-venture.ts", dir, "acme", "--type", "software-startup"]);
expect("a software startup venture starts", made.status === 0, made.stderr);

// ---- The definition ----
expect("the canvas definition names only record types the data model has", problems().length === 0, problems());
expect("the canvas has Maurya's nine boxes", CANVAS.boxes.length === 9, CANVAS.boxes.map((b) => b.id));

// ---- Owners and the roadmap ----
const c = leanCanvas(dir);
const model = readDataModel() as { records: { id: string, function?: string | null }[] };
expect("each box's owner is the function of the record type it references",
  c.boxes.every((b) => b.owner === (model.records.find((r) => r.id === b.record)?.function ?? "venture")), c.boxes.map((b) => [b.id, b.owner]));
expect("the canvas itself belongs to strategy and copies nothing", c.kernel.owner === "strategy");
expect("in discovery the roadmap starts with what the gate asks for, in the gate's order", c.roadmap[0].box === "problem" && c.roadmap[1].box === "customer-segments", c.roadmap.map((r) => r.box));
expect("the next box is the first one not confirmed", c.next === "problem", c.next);
const order = roadmapOrder([{ id: "a", record: "x" }, { id: "b", record: "y" }, { id: "c", record: "z" }], ["z"], ["y"]).map((r) => r.box).join();
expect("the roadmap puts the current gate, then the next gate, then canvas order", order === "c,b,a", order);

// ---- Unlocks ----
const segments = c.boxes.find((b) => b.id === "customer-segments");
const kinds = new Set((segments?.unlocks ?? []).map((u) => u.kind));
expect("filling customer segments unlocks the discovery gate, workflows and the records that reference it", kinds.has("gate") && kinds.has("workflow") && kinds.has("record"), segments?.unlocks);
const lone = unlocksOf({ id: "q", label: "Q", ask: "?", record: "r", attribute: "." }, { phases: [], workflows: [], model: { records: [{ id: "s", refs: [{ field: "r_id", to: "r" }] }] } });
expect("a record whose refs point at the box's record is an unlock", lone.length === 1 && lone[0].kind === "record", lone);

// ---- Reading, not copying ----
const before = (d: string): string[] => readdirSync(d, { recursive: true }).map(String).filter((f) => !f.startsWith(".naive")).sort();
const files0 = before(dir);
const input = join(ws, "problem.json");
writeFileSync(input, JSON.stringify({ venture: "acme", statement: "Small landlords lose a month of rent each year to slow turnover.", segment: "Landlords with two to ten units", evidence: [] }));
const w = node(["packages/naive/src/interfaces/cli/mentura.ts", "foundation/problem", "write", "--venture", "acme", "--as", "person", "--input", input], { MENTURA_WORKSPACE: ws });
expect("a person writes the problem record through the router", w.status === 0, w.stderr || w.stdout);
const files1 = before(dir);
const problem = canvasBox(dir, "problem");
expect("the problem box reads the record its owner wrote, confirmed", problem?.status === "confirmed" && problem?.value === "Small landlords lose a month of rent each year to slow turnover.", problem);
expect("reading the canvas writes no file", JSON.stringify(before(dir)) === JSON.stringify(files1) && files1.length > files0.length);
expect("after the problem is confirmed, the next box is customer segments", leanCanvas(dir).next === "customer-segments");
expect("an unknown box is null", canvasBox(dir, "nope") === null);

// ---- Each box at its own route ----
const r = node(["packages/naive/src/interfaces/cli/mentura.ts", "identity/lean-canvas/problem", "run", "--venture", "acme"], { MENTURA_WORKSPACE: ws });
let routed: { id?: string, status?: string } = {};
try { routed = JSON.parse(r.stdout); } catch { routed = {}; }
expect("identity/lean-canvas/<box> returns that one box", routed.id === "problem" && routed.status === "confirmed", r.stdout.slice(0, 300) || r.stderr);
const whole = node(["packages/naive/src/engine/lean-canvas.ts", dir]);
expect("the command prints the roadmap", whole.status === 0 && whole.stdout.includes("Gate: Problem-solution fit"), whole.stdout || whole.stderr);
expect("the venture folder still exists", statSync(dir).isDirectory());

// ---- The view draws the canvas ----
const page = canvasMarkdown(leanCanvas(dir));
const rows = page.split("\n").filter((l) => l.startsWith("|"));
expect("the canvas is one table in Maurya's layout: a header, a rule, the five columns and the foot row", rows.length === 4 && rows[2].split(" | ").length === 5, rows);
expect("the problem column shows the record's words with the box's status",
  rows[2].startsWith("| **Problem** (confirmed)<br>Small landlords lose a month of rent each year to slow turnover."), rows[2].slice(0, 160));
expect("an empty box shows its question, so the page says what to fill", page.includes("_What is the smallest thing that solves each problem?_"));
expect("the solution column holds key metrics under it, and unfair advantage holds channels", /\*\*Solution\*\*.*\*\*Key metrics\*\*/.test(rows[2]) && /\*\*Unfair advantage\*\*.*\*\*Channels\*\*/.test(rows[2]));
expect("the foot row holds cost structure and revenue streams", rows[3].includes("**Cost structure**") && rows[3].includes("**Revenue streams**"));
expect("a pipe in a record's words cannot break the table",
  canvasMarkdown({ venture: "v", phase: "discovery", next: null, boxes: [{ id: "problem", label: "Problem", ask: "?", status: "confirmed", value: "a | b" }] }).includes("a \\| b"));
const viewed = node(["packages/naive/src/interfaces/cli/mentura.ts", "identity/lean-canvas", "view", "--venture", "acme"], { MENTURA_WORKSPACE: ws });
expect("identity/lean-canvas view answers with the drawn canvas", viewed.status === 0 && viewed.stdout.includes("# Lean Canvas: acme") && viewed.stdout.includes("| **Problem** (confirmed)"), (viewed.stdout || viewed.stderr).slice(0, 300));

rmSync(ws, { recursive: true, force: true });
if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log("lean canvas: all pass");
