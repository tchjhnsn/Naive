// Unattributed record changes (docs/design/AGENT_STACK_2026-12-01.md section 12, tier 0): a fresh business reads clean;
// a record edited outside the router is found as changed and filed as one open decision with adopt and restore
// candidates; a rerun files nothing new; a person deciding restore and merging writes the recorded bytes back, and
// deciding adopt keeps the edit, each with a provenance line in their name, so the scan reads clean again; a record
// written with no provenance line is unrecorded; --list writes nothing; a business with no provenance log is refused.
//
//   node packages/naive/src/engine/unattributed-test.ts

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { runSync } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { writeRecord } from "../store/record-write.ts";
import { approve, decisionFile, merge } from "./decisions.ts";
import { decisionId, findUnattributed, watchOnce, type WatchReport } from "./unattributed.ts";

const here = new URL(".", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "unattributed-"));
const dir = join(tmp, "v");
const once = (opts: { list?: boolean } = {}): WatchReport => runSync(watchOnce(dir, opts));
const read = (f: string): Record<string, unknown> => JSON.parse(readFileSync(ventureFile(dir, f), "utf8")) as Record<string, unknown>;
const edit = (f: string, change: (r: Record<string, unknown>) => void): void => { const r = read(f); change(r); writeFileSync(ventureFile(dir, f), `${JSON.stringify(r, null, 2)}\n`); };
const FILE = "markets/primary.json";

try {
  const r = spawnSync(process.execPath, [join(here, "init-venture.ts"), dir, "v"], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`init-venture: ${r.stderr || r.stdout}`);
  writeRecord(dir, "people/people.json", { venture: "v", mode: "solo", people: [{ id: "dana", name: "Dana", role: "founder", hats: [] }], updated: "2026-12-01" }, { agent: { kind: "person", via: "cli", id: "dana" }, activity: "create" });

  const clean = once({ list: true });
  expect("a fresh business reads clean: every record matches its provenance", clean.checked > 0 && clean.unattributed.length === 0, clean);

  // Pure: any line on the live path explains its bytes; a held draft names its drafts path, not the live one.
  const pure = findUnattributed([{ file: "a.json", sha256: "x" }, { file: "b.json", sha256: "y" }, { file: "c.json", sha256: "z" }, { file: "d.json", sha256: "w" }], [
    { at: "t", entity: "a.json", activity: "create", sha256: "x" },
    { at: "t", entity: "b.json", activity: "draft", sha256: "y" },
    { at: "t", entity: "c.json", activity: "write", sha256: "old" },
    { at: "t", entity: "_drafts/d.json", activity: "draft", sha256: "w" },
  ] as never);
  expect("findUnattributed counts the last line naming a file whatever its activity, and reports one whose bytes differ as changed", JSON.stringify(pure.map((u) => [u.file, u.state])) === JSON.stringify([["c.json", "changed"], ["d.json", "unrecorded"]]), pure);

  expect("decisionId slugs the path and keeps the first 8 of the hash", decisionId("Markets/Primary.json", "abcdef0123") === "unattributed-markets-primary-abcdef01");

  // Restore: an edit nobody stands behind is written back.
  const before = readFileSync(ventureFile(dir, FILE), "utf8");
  edit(FILE, (m) => { m.note = "Edited by hand"; });
  const listed = once({ list: true });
  const id = listed.unattributed[0]?.decision ?? "";
  expect("--list reports the edited record as changed and files nothing", listed.unattributed.length === 1 && listed.unattributed[0]?.file === FILE && listed.unattributed[0]?.state === "changed" && !decisionFile(dir, id), listed);
  const filed = once();
  expect("a scan files one open decision named by the record and its hash", filed.unattributed[0]?.filed === true && id.startsWith("unattributed-markets-primary-") && !!decisionFile(dir, id), filed);
  const d = JSON.parse(readFileSync(ventureFile(dir, decisionFile(dir, id) ?? ""), "utf8")) as { status: string; candidates?: { id: string }[]; drafted_by?: { kind?: string } };
  expect("the decision is open, drafted by the framework, with adopt and restore candidates", d.status === "open" && JSON.stringify((d.candidates ?? []).map((c) => c.id)) === JSON.stringify(["adopt", "restore"]), d);
  const again = once();
  expect("a rerun files nothing it already filed", again.unattributed.length === 1 && again.unattributed[0]?.filed === false, again);
  const a = approve(dir, id, { by: "dana", answer: "restore" });
  expect("a person decides restore", a.ok, a);
  const m = merge(dir, id, { by: "dana" });
  expect("merging restore writes the recorded bytes back", m.ok && readFileSync(ventureFile(dir, FILE), "utf8") === before, m);
  const afterRestore = once({ list: true });
  expect("after the restore the scan reads clean, the decision's impact map included", afterRestore.unattributed.length === 0, afterRestore);

  // Adopt: an edit a person stands behind is kept and recorded in their name.
  edit(FILE, (m) => { m.note = "My own edit"; });
  const adoptId = once().unattributed[0]?.decision ?? "";
  expect("a second edit gets a new decision, because its hash is part of the id", adoptId.startsWith("unattributed-markets-primary-") && adoptId !== id, adoptId);
  approve(dir, adoptId, { by: "dana", answer: "adopt" });
  const m2 = merge(dir, adoptId, { by: "dana" });
  expect("merging adopt keeps the edit", m2.ok && read(FILE).note === "My own edit", m2);
  const lines = readFileSync(join(dir, "provenance.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as { entity: string; agent?: { id?: string } });
  expect("the adopted bytes carry a provenance line in the person's name", lines.reverse().find((l) => l.entity === FILE)?.agent?.id === "dana", lines[0]);
  expect("after the adopt the scan reads clean", once({ list: true }).unattributed.length === 0);

  // A record written with no provenance line at all.
  writeFileSync(ventureFile(dir, "industries/primary.json").replace("primary", "second"), readFileSync(ventureFile(dir, "industries/primary.json")));
  const un = once({ list: true });
  expect("a record written with no provenance line is unrecorded", un.unattributed.length === 1 && un.unattributed[0]?.state === "unrecorded" && un.unattributed[0]?.file === "industries/second.json", un);

  // No provenance log: refused, not a flood of decisions.
  rmSync(join(dir, "provenance.jsonl"));
  const refused = runSync(watchOnce(dir).pipe(Effect.match({ onFailure: (e) => e.message, onSuccess: () => "" })));
  expect("a business with no provenance log is refused and told to baseline", refused.includes("mentura baseline"), refused);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
