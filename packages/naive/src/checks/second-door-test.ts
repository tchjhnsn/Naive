// The second door (EE-271, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md section 8) as check-functions holds
// it: strategy/second-door passes, asks the maker what they had in mind before anything else, proposes target parts
// only as candidates on a decision, waits for the maker to accept, reads the baseline and shows the gap with naive
// target gap, and writes no foundation record, so it needs no pre-registration. On a copy of the repository, a step
// that wrote the target itself would be held to the pre-registration rule (EE-220), which is why the workflow leaves
// the target to the maker's acceptance.
//
//   node packages/naive/src/checks/second-door-test.ts

import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const repo = new URL("../../../..", import.meta.url).pathname;
const check = join(repo, "packages/naive/src/checks/check-functions.ts");
const FILE = "packages/naive/src/functions/strategy/workflows/second-door.json";
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 800)}`}`); if (!ok) failed++; };
type Step = { id: string; do: string; engine: string; ask?: boolean; writes?: string[]; requires?: unknown; consider?: unknown };
type Flow = { id: string; function: string; measures: string[]; trigger: { kind: string }; requires?: unknown; steps: Step[] };
type Finding = { fn: string; file: string; error: string };
const run = (root: string): { status: number | null; findings: Finding[] } => {
  const r = spawnSync(process.execPath, [check, "--root", root, "--json"], { encoding: "utf8" });
  try { return { status: r.status, findings: (JSON.parse(r.stdout) as { findings: Finding[] }).findings }; } catch { return { status: r.status, findings: [{ fn: "", file: "", error: r.stdout + r.stderr }] }; }
};

const real = run(repo);
expect("check-functions passes with strategy/second-door in the strategy module", real.status === 0 && !real.findings.some((f) => f.file === FILE), real.findings);

const flow = JSON.parse(readFileSync(join(repo, FILE), "utf8")) as Flow;
const measures = (JSON.parse(readFileSync(join(repo, "packages/naive/src/functions/strategy/function.json"), "utf8")) as { measures: string[] }).measures;
expect("it is strategy's, runs on request and moves a measure strategy lists", flow.function === "strategy" && flow.trigger.kind === "request" && flow.measures.length > 0 && flow.measures.every((m) => measures.includes(m)), flow);
expect("every step names its engine", flow.steps.every((s) => ["code", "judge", "generate", "person"].includes(s.engine)), flow.steps.map((s) => [s.id, s.engine]));
const [first] = flow.steps;
expect("the first step asks the maker what they had in mind, before anything is read", first.engine === "person" && first.ask === true && /what they had in mind/.test(first.do) && !first.writes?.length, first);
const at = (re: RegExp): number => flow.steps.findIndex((s) => re.test(s.do));
const draft = at(/naive target propose/), accept = at(/naive target accept/), baseline = at(/naive target gap --json/), gap = at(/naive target gap --propose/);
expect("then it drafts parts with naive target propose, the maker accepts, the baseline is read and the gap is shown, in that order", draft === 1 && accept > draft && baseline > accept && gap > baseline, { draft, accept, baseline, gap });
expect("the drafting step writes only decisions, so a part reaches the target only when the maker accepts it", JSON.stringify(flow.steps[draft]?.writes) === JSON.stringify(["decisions/*"]) && /never give a part accepted_by/i.test(flow.steps[draft]?.do ?? ""), flow.steps[draft]);
expect("the acceptance step is the maker's", flow.steps[accept]?.engine === "person", flow.steps[accept]);
const writesFoundation = flow.steps.some((s) => (s.writes ?? []).some((w) => w === "foundation" || w.startsWith("foundation/")));
expect("no step writes a foundation record, and nothing requires a pre-registration", !writesFoundation && flow.requires === undefined && flow.steps.every((s) => s.requires === undefined), flow);
expect("every step is required (none is one to consider)", flow.steps.every((s) => s.consider === undefined));

// On a copy: a drafting step that wrote the target itself would be a foundation write, held to the pre-registration rule.
const d = mkdtempSync(join(tmpdir(), "second-door-"));
try {
  for (const p of ["packages/naive/src/functions", "packages/naive/src/records", "packages/naive/src/roles", "packages/naive/template/governance", "packages/naive/src/engine/need-now.json"]) cpSync(join(repo, p), join(d, p), { recursive: true });
  const copy = JSON.parse(readFileSync(join(d, FILE), "utf8")) as Flow;
  copy.steps[1].writes = ["foundation/target"];
  writeFileSync(join(d, FILE), JSON.stringify(copy, null, 2) + "\n");
  const broken = run(d);
  expect("a second door whose step wrote the target would have to require a pre-registration (EE-220)", broken.status === 1 && broken.findings.some((f) => f.file === FILE && /must require the record foundation\/pre-registration/.test(f.error)), broken.findings);
} finally {
  rmSync(d, { recursive: true, force: true });
}

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
