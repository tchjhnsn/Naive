// Checks that a handoff is ready to execute before anyone starts on it (EE-019): its
// definition of ready. An agent that claims a handoff runs this first; a gap it finds is a
// question for the handoff's author, asked before work starts, not an ambiguity discovered
// halfway through. Every item is objective; judging whether the brief says enough is the
// holder's first act, recorded with --record.
//
//   node packages/naive/src/checks/check-ready.ts <venture dir> <handoff id>
//   node packages/naive/src/checks/check-ready.ts <venture dir>                 every handoff the venture has
//   node packages/naive/src/checks/check-ready.ts <venture dir> <handoff id> --record --by <role or session>
//
// --record writes `ready_check` into the handoff (and moves a draft to ready) only when
// every item passes. check-execution.ts refuses an in-progress handoff without one.

import { execSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ventureFile } from "../core/venture-paths.ts";
import { checkMethod } from "./method-contract.ts";
import { knownRoles } from "../roles/roles.ts";
import { reviewIsIndependent } from "./verify.ts";
import { writeRecord, writerFromEnv } from "../store/record-write.ts";
import type { Decision, DecisionRights, Handoff } from "../records/types/records.d.ts";
import { now } from "../platform/clock.ts";

const args = process.argv.slice(2).filter((a, i) => !a.startsWith("--") && process.argv.slice(2)[i - 1] !== "--by");
const [dir, id] = args;
if (!dir) { console.error("usage: node packages/naive/src/checks/check-ready.ts <venture dir> [<handoff id>] [--record --by <who>]"); process.exit(2); }
// With no id, every handoff the venture has: the route's check action names the venture, not one handoff.
if (!id) {
  const hdir = ventureFile(dir, "operations/handoffs");
  const all = existsSync(hdir) ? readdirSync(hdir).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort() : [];
  if (process.argv.includes("--record")) { console.error("--record needs one handoff id"); process.exit(2); }
  let bad = 0;
  for (const h of all) {
    const r = spawnSync(process.execPath, [import.meta.filename, dir, h], { encoding: "utf8" });
    process.stdout.write(r.stdout);
    process.stderr.write(r.stderr);
    if (r.status !== 0) bad++;
  }
  console.log(all.length ? `${all.length - bad} of ${all.length} handoff(s) ready to execute.` : "no handoffs yet: nothing to be ready.");
  process.exit(bad ? 1 : 0);
}
const opt = (k: string): string | undefined => process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : undefined;
const root = new URL("../../../..", import.meta.url).pathname;
const load = <T>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
const hPath = join(ventureFile(dir, "operations/handoffs"), `${id}.json`);
const h = load<Handoff>(hPath);
const items: { name: string, ok: boolean, why: string }[] = [];
const item = (name: string, ok: boolean, why = "") => items.push({ name, ok, why });

// 1. The brief says what done looks like and what to do, with no placeholders left.
const bPath = join(ventureFile(dir, "operations/handoffs"), h.brief);
const brief = existsSync(bPath) ? readFileSync(bPath, "utf8") : "";
item("brief exists", !!brief, bPath);
const section = (name: string) => { const m = brief.match(new RegExp(`^##\\s+(?:\\d+\\.\\s*)?${name}\\b[^\\n]*\\n([\\s\\S]*?)(?=^##\\s|$(?![\\s\\S]))`, "mi")); return m ? m[1].trim() : null; };
for (const s of ["Outcome", "Work"]) { const t = section(s); item(`brief has its ${s} section, with text`, !!t, t === null ? "missing" : "empty"); }
const holes = brief.match(/\b(TBD|TODO|FIXME)\b|\?\?\?|<(?:title|role|entity|outcome|id|date)[^>]*>/gi) ?? [];
item("brief has no placeholders left", !holes.length, holes.slice(0, 3).join(", "));

// 2. Everything it names exists.
const products = new Set(["products", "product"].flatMap((folder) => existsSync(ventureFile(dir, folder)) ? readdirSync(ventureFile(dir, folder)).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)) : []));
const missingProducts = (h.products ?? []).filter((p) => !products.has(p));
item("every product it serves exists", !missingProducts.length, missingProducts.join(", "));
const decisionDir = join(root, "docs/decisions");
const schemaDecisions = readdirSync(decisionDir).filter((f) => f.endsWith(".json") && f !== "log.json" && f !== "decisions.json").map((f) => load<{ id?: string; status?: string }>(join(decisionDir, f)));
const ventureDecisions = join(ventureFile(dir, "knowledge/decisions.json"));
const logs = [...schemaDecisions, ...([ventureDecisions].filter(existsSync).flatMap((f) => load<Decision>(f).decisions))];
const decisions = new Map(logs.map((d) => [d.id, d]));
const badDecisions = (h.governed_by ?? []).filter((d) => !decisions.has(d) || (["withdrawn", "superseded"] as (string | undefined)[]).includes(decisions.get(d)?.status));
item("every governing decision exists and is in force or proposed", !badDecisions.length, badDecisions.join(", "));
// The method the work runs under, in the framework that owns it (EE-154): its record, part and templates resolve.
// An old assignment (MAD A-NNN, before MAD's restart) is not checked.
if (h.method) { const p = checkMethod(dir, h.method); item(`its method resolves in ${h.method.framework} (${h.method.record}, part ${h.method.part})`, !p.length, p.join("; ")); }
// An input is a file the work needs: a record of this venture by its logical path, an absolute path,
// else a file of the framework checkout. The venture comes first, because a handoff in a venture names
// the venture's own records (EE-214).
const missingInputs = (h.inputs ?? []).filter((p) => ![ventureFile(dir, p), p, join(root, p)].some(existsSync));
item("every input it needs exists", !missingInputs.length, missingInputs.join(", "));

// 3. The holder can act inside its rights.
const roles = knownRoles(dir);
const classes = new Map(load<DecisionRights>(join(root, "packages/naive/template/governance/decision-rights.json")).classes.map((c) => [c.id, c]));
const own = join(ventureFile(dir, "governance/decision-rights.json"));
// A missing file is the framework's rights. A file that is there and cannot be read fails the check.
const ownRights = (() => {
  try { return load<DecisionRights>(own); }
  catch (e) {
    const code = e !== null && typeof e === "object" && "code" in e ? (e as { code: unknown }).code : undefined;
    if (code === "ENOENT") return undefined;
    throw e;
  }
})();
if (ownRights) for (const c of ownRights.classes) classes.set(c.id, { ...classes.get(c.id), ...c });
item(`role ${h.role} exists`, roles.has(h.role));
const foreign = h.decision_classes.filter((c) => classes.get(c)?.owner !== h.role);
item("every decision class it carries belongs to its role", !foreign.length, foreign.join(", "));
const open = (h.escalations ?? []).filter((e) => !e.answer);
item("no escalation is waiting for an answer", !open.length, open.map((e) => `${e.class} to ${e.to}`).join(", "));
item("attempts remain", h.attempts < h.max_attempts, `${h.attempts} of ${h.max_attempts}`);

// 4. Done can be proved: the criteria exist and the scripts they call are there.
const kinds = new Set(h.done_criteria.map((d) => d.kind));
item("has a conformance and a self-proof criterion", kinds.has("conformance") && kinds.has("self-proof"));
const scripts = h.done_criteria.filter((d) => d.kind !== "review").flatMap((d) => {
  let cwd = root;
  return d.check.split(/&&|\|/).flatMap((part) => {
    const words = part.trim().split(/\s+/);
    if (words[0] === "cd") { cwd = join(cwd, words[1]); return []; }
    return words.filter((w) => /\.(mjs|js|py|sh)$/.test(w)).map((w) => ({ d: d.id, path: join(cwd, w) }));
  });
});
const lost = scripts.filter((s) => !existsSync(s.path));
item("every script a criterion runs exists", !lost.length, lost.map((s) => `${s.d}: ${s.path.slice(root.length)}`).join(", "));
const badReview = h.done_criteria.filter((d) => d.kind === "review" && !reviewIsIndependent(d, h.role, roles));
item("every review names a reviewer other than the holder", !badReview.length, badReview.map((d) => d.id).join(", "));
// The handoff claim (docs/design/LEAD_AGENTS_2026-11-08.md): the requester verifies, so a review is the requester's.
const notRequester = h.requested_by ? h.done_criteria.filter((d) => d.kind === "review" && d.reviewer !== h.requested_by) : [];
if (h.requested_by) item(`every review is judged by its requester ${h.requested_by}`, !notRequester.length, notRequester.map((d) => `${d.id} names ${d.reviewer ?? "nobody"}`).join(", "));

for (const i of items) console.log(`${i.ok ? "pass" : "FAIL"}  ${i.name}${!i.ok && i.why ? `: ${i.why}` : ""}`);
const ready = items.every((i) => i.ok);
console.log(ready ? `${h.id} is ready to execute.` : `${h.id} is not ready: ask its author before starting.`);
if (process.argv.includes("--record")) {
  if (!ready) process.exit(1);
  const by = opt("--by");
  if (!by) { console.error("--record needs --by <role or session>"); process.exit(2); }
  const version = execSync("git rev-parse --short HEAD", { cwd: root, encoding: "utf8" }).trim();
  h.ready_check = { at: now().toISOString().replace(/\.\d+Z$/, "Z"), by, version, items: items.length };
  if (h.status === "draft") h.status = "ready";
  writeRecord(dir, `operations/handoffs/${id}.json`, h, { agent: writerFromEnv("cli", by), note: `recorded the ready check of handoff ${h.id}` });
  console.log(`recorded in ${hPath}`);
}
process.exit(ready ? 0 : 1);
