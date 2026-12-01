// design-coverage: which design documents (domain, product, experience, interface, systems) exist for a scope, and which are missing.
// Registry: packages/naive/src/functions/capabilities/design-documents.registry.json
//
// Entity mode (normal use; reads the entity profile's `design-profile:` block):
//   node check.ts --entity <vault entity folder> [--quick | --send]
// Explicit mode:
//   node check.ts --root <dir> [--root <dir> ...] [--include <regex>]
//        [--characteristics C-01,...] [--obligations O-01,...] [--entity-class business] [--layer domain|product|experience|interface|system|all] [--out <prefix>] [--quick | --send]
//
// --quick: no model calls, no cost. Finds candidate documents by filename, title, headings and frontmatter
//          type; reports `candidate` (something to check) or `null` (nothing found). For session start.
// deep (default): a System 1 judge answers, per registry question, whether the best candidates answer it (one Noul each).
//          It asks through the one judge seam (EE-252, judge in packages/naive/src/engine/caching.ts): NAIVE_JUDGE_CMD on a
//          laptop, the host's judge hook when hosted, behind the judgment cache kept beside the output. It sends document
//          excerpts, so it runs only with --send, the person's consent; without --send or without a judge it stops and
//          says to use --quick. A question counts as answered above 0.5, the line in force since before the seam, which
//          design-coverage.questions.json holds with the question (EE-253).
//          Status: exists (>=80% answered) · partial (>=20%) · null · not_applicable (required_when not met) · not_started.
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from "node:fs";
import { join, basename, dirname, resolve } from "node:path";
import { homedir } from "node:os";
import type { JudgeQuestion } from "../../../../core/judge-protocol.ts";
import { question, questionsBeside } from "../../../../core/judge-questions.ts";
import { judge, judgeAvailable, type Judged, JudgeWithheld } from "../../../../engine/caching.ts";
import { now } from "../../../../platform/clock.ts";

/** One design document the registry requires: where its evidence is found and the questions it must answer. */
type RegDoc = { id: string; name: string; layer: string; stage: string; required_when: string; questions: { text: string }[];
  evidence: { title_patterns: string[]; frontmatter_types: string[]; path_globs: string[] } };
/** A document found under the roots. */
type DocFile = { path: string; type: string; title: string; heads: string; text: string };

const HERE = dirname(new URL(import.meta.url).pathname);
const REG = JSON.parse(readFileSync(join(HERE, "../../design-documents.registry.json"), "utf8")) as { version: string; documents: RegDoc[] };
const args = process.argv.slice(2);
function opt(k: string): string | undefined;
function opt(k: string, d: string): string;
function opt(k: string, d?: string) { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; }
const flag = (k: string) => args.includes(k);
const home = (p: string) => p.replace(/^~(?=\/|$)/, homedir());
const tilde = (p: string) => p.replace(homedir(), "~");
const quick = flag("--quick");

// ---------- the design profile ----------
export type DesignProfile = { found: boolean, why?: string, entityClass?: string, name?: string, roots?: string[], include?: string,
  characteristics?: string[], obligations?: string[], [field: string]: string | string[] | boolean | undefined };
/** Reads `design-profile:` from an entity profile's frontmatter (a small, fixed shape; no YAML dependency). */
export function readDesignProfile(entityDir: string): DesignProfile {
  const p = join(entityDir, "entity-profile.md");
  if (!existsSync(p)) return { found: false, why: "no entity-profile.md" };
  const t = readFileSync(p, "utf8");
  const fm = t.startsWith("---") ? t.slice(3, t.indexOf("\n---", 3)) : "";
  const entityClass = (fm.match(/^entity-class:\s*([\w-]+)/m) || [])[1];
  const name = (t.match(/^#\s+(.+)$/m) || [])[1] ?? basename(entityDir);
  const i = fm.search(/^design-profile:\s*(#.*)?$/m);
  if (i < 0) return { found: false, entityClass, name, why: "design-profile not declared in entity-profile.md" };
  const dp: Record<string, string | string[]> = {};
  for (const line of fm.slice(i).split("\n").slice(1)) {
    if (!/^\s{2,}\S/.test(line)) break;
    const m = line.match(/^\s+([\w-]+):\s*(.*)$/); if (!m) continue;
    const v = m[2].trim().replace(/\s+#.*$/, "");
    dp[m[1]] = v.startsWith("[") ? v.slice(1, -1).split(",").map((x) => x.trim().replace(/^["']|["']$/g, "")).filter(Boolean) : v.replace(/^["']|["']$/g, "");
  }
  return { found: true, entityClass, name, ...dp };
}

const entityArg = opt("--entity");
const entityDir = entityArg ? resolve(home(entityArg)) : null;
const profile = entityDir ? readDesignProfile(entityDir) : null;
const listArg = (k: string) => (opt(k, "") || "").split(",").filter(Boolean);
const roots = [
  ...(entityDir ? [entityDir] : []),
  ...((profile?.roots ?? []).map(home)),
  ...args.flatMap((a, i) => (a === "--root" ? [home(args[i + 1])] : [])),
].filter((r) => existsSync(r));
const includeSrc = opt("--include") ?? (profile?.include || null);
const include = includeSrc ? new RegExp(includeSrc) : null;
const chars = new Set(listArg("--characteristics").length ? listArg("--characteristics") : profile?.characteristics ?? []);
const obls = new Set(listArg("--obligations").length ? listArg("--obligations") : profile?.obligations ?? []);
const entityClass = opt("--entity-class") ?? profile?.entityClass ?? "";
const systemsDesign = profile?.["systems-design"] ?? (entityDir ? "not-started" : "active"); // active | not-started | n/a
// Experience and interface design apply to anything people use; they are active unless the profile says n/a (no human users)
// or not-started. Default active so their gaps are visible (SAD v3.0.14).
const layerState: Record<string, DesignProfile[string]> = { system: systemsDesign, experience: profile?.["experience-design"] ?? "active", interface: profile?.["interface-design"] ?? "active" };
const layer = opt("--layer", "all");
const outDefault = entityDir ? join(entityDir, "_meta", "design-coverage", quick ? "latest-quick" : "latest") : "design-coverage";
const out = opt("--out", outDefault);
if (!roots.length) { console.error("need --entity <dir> or --root <dir>"); process.exit(1); }
if (!quick && !flag("--send")) { console.error("deep check sends document excerpts to a judge: add --send, or use --quick"); process.exit(2); }
if (!quick && !judgeAvailable()) { console.error("deep check needs a judge (NAIVE_JUDGE_CMD, or the host's judge hook when hosted), or use --quick"); process.exit(2); }

// ---------- collect documents ----------
function walk(d: string, top: string, acc: string[] = []) {
  for (const n of readdirSync(d)) {
    if (n.startsWith(".") || ["node_modules", "_archive", "dist", "build", ".next", "data", "_meta"].includes(n)) continue;
    const p = join(d, n); let s; try { s = statSync(p); } catch { continue; }
    if (s.isDirectory()) {
      // In entity mode, a nested child entity is its own scope.
      if (entityDir && p !== top && existsSync(join(p, "entity-profile.md")) && !include) continue;
      walk(p, top, acc);
    } else if (/\.(md|json|ya?ml)$/i.test(n) && s.size < 2_000_000 && (!include || include.test(p))) acc.push(p);
  }
  return acc;
}
const files = roots.flatMap((r) => walk(r, r)).map((p): DocFile => {
  const t = readFileSync(p, "utf8");
  const fm = t.startsWith("---") ? t.slice(3, t.indexOf("\n---", 3)) : "";
  const type = (fm.match(/^type:\s*(.+)$/m) || [])[1]?.trim() ?? "";
  const title = (t.match(/^#\s+(.+)$/m) || [])[1] ?? basename(p);
  const heads = [...t.matchAll(/^#{2,3}\s+(.+)$/gm)].map((m) => m[1]).join(" | ");
  return { path: p, type, title, heads, text: t };
});

function score(doc: RegDoc, f: DocFile) {
  const hay = `${basename(f.path)} ${f.title} ${f.heads}`.toLowerCase();
  let s = 0;
  for (const t of doc.evidence.title_patterns) if (hay.includes(t.toLowerCase())) s += 2;
  if (doc.evidence.frontmatter_types.includes(f.type)) s += 1;
  if (new RegExp(`\\b${doc.id}\\b`, "i").test(`${f.title} ${f.heads}`)) s += 4; // a title or heading that names the id claims to answer it
  for (const g of doc.evidence.path_globs) { const re = new RegExp(g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*\//g, "(.*/)?").replace(/\*/g, "[^/]*")); if (re.test(f.path)) s += 3; }
  for (const q of doc.questions) for (const w of q.text.toLowerCase().match(/[a-z]{6,}/g) || []) if (f.heads.toLowerCase().includes(w)) s += 0.2;
  return s;
}
// A candidate needs a strong signal: a title pattern in the name, title or headings, a heading naming the id, or a path match.
// A frontmatter type and shared question words alone matched unrelated documents (SAD v3.0.14 audit: 12 of 18 false).
function strong(doc: RegDoc, f: DocFile) {
  const name = `${basename(f.path).replace(/[_-]+/g, " ")} ${f.title}`.toLowerCase(); // headings are too noisy for a strong signal
  if (doc.evidence.title_patterns.some((t) => name.includes(t.toLowerCase()))) return true;
  if (new RegExp(`\\b${doc.id}\\b`, "i").test(`${f.title} ${f.heads}`)) return true; // the id in the title or a heading
  return doc.evidence.path_globs.some((g) => new RegExp(g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*\//g, "(.*/)?").replace(/\*/g, "[^/]*")).test(f.path));
}
function required(doc: RegDoc): { ok: true, status?: undefined, why: string } | { ok: false, status: string, why: string } {
  const st = layerState[doc.layer];
  if (st && st !== "active") return { ok: false, status: st === "n/a" ? "not_applicable" : "not_started", why: st === "n/a" ? `${doc.layer} design not applicable to this entity` : `${doc.layer} design not started (design-profile ${doc.layer}-design)` };
  const r = doc.required_when;
  if (r === "always" || !r.includes(":")) return { ok: true, why: r };
  const [k, v] = r.split(":"); const want = v.split("|");
  const have = k === "characteristics" ? chars : k === "obligations" ? obls : k === "entity-class" ? new Set([entityClass]) : new Set();
  return want.some((w) => have.has(w)) ? { ok: true, why: r } : { ok: false, status: "not_applicable", why: r };
}

// ---------- the judge ----------
// The question and the line are data in design-coverage.questions.json beside this module (EE-253).
const QUESTIONS = questionsBeside(import.meta.url, "design-coverage");
const LINE = QUESTIONS.line.yes;
mkdirSync(dirname(out), { recursive: true });
let tokens = 0, model: string | null = null;
/** Asks the judge seam one Noul per question; the judgment cache beside the output keeps the answers. */
async function ask(state: Record<string, string>, questions: Record<string, JudgeQuestion>): Promise<Record<string, number>> {
  let r: Judged;
  try { r = await judge(dirname(out), { state, questions }, { site: "design-coverage", send: true }); }
  catch (e) { if (e instanceof JudgeWithheld) { console.error(`${e.message}; use --quick`); process.exit(2); } throw e; }
  tokens += r.input_tokens ?? 0;
  model = r.model ?? model;
  return Object.fromEntries(Object.entries(r.answers).map(([k, a]) => [k, a.type === "noul" ? a.noul : 0]));
}
function excerpt(f: DocFile, doc: RegDoc) {
  const t = f.text; const keep = [f.title, f.heads];
  const words = [...doc.evidence.title_patterns, doc.id].map((w) => w.toLowerCase());
  for (const s of t.split(/\n(?=#{2,3}\s)/)) if (words.some((w) => s.slice(0, 200).toLowerCase().includes(w))) keep.push(s);
  keep.push(t.slice(0, 4000));
  return keep.join("\n\n").slice(0, 9000);
}

const docs = REG.documents.filter((d) => layer === "all" || d.layer === layer);
type Result = { id: string, name: string, layer: string, stage: string, status: string, reason?: string, answered?: number, total?: number, candidates: { path: string }[], [field: string]: unknown };
const results: Result[] = [];
for (const doc of docs) {
  const base = { id: doc.id, name: doc.name, layer: doc.layer, stage: doc.stage };
  const req = required(doc);
  if (!req.ok) { results.push({ ...base, status: req.status, reason: req.why, candidates: [] }); continue; }
  const cands = files.map((f) => ({ f, s: score(doc, f) })).filter((x) => x.s >= 2 && strong(doc, x.f)).sort((a, b) => b.s - a.s).slice(0, 3);
  if (!cands.length) { results.push({ ...base, status: "null", answered: 0, total: doc.questions.length, unanswered: doc.questions.map((q) => q.text), candidates: [] }); continue; }
  if (quick) { results.push({ ...base, status: "candidate", total: doc.questions.length, candidates: cands.map(({ f, s }) => ({ path: tilde(f.path), match_score: +s.toFixed(1) })) }); continue; }
  const answered: number[] = new Array(doc.questions.length).fill(0); const per: { path: string, match_score: number, answers: number[] }[] = [];
  for (const { f, s } of cands) {
    const r = await ask({ document_path: tilde(f.path), document_excerpt: excerpt(f, doc) },
      Object.fromEntries(doc.questions.map((q, i) => [`q${i}`, question(QUESTIONS, "answers", { question: q.text })])));
    const vals = doc.questions.map((_, i) => r[`q${i}`] ?? 0);
    vals.forEach((v, i) => { answered[i] = Math.max(answered[i], v); });
    per.push({ path: tilde(f.path), match_score: +s.toFixed(1), answers: vals.map((v) => +v.toFixed(2)) });
  }
  const n = answered.filter((v) => v > LINE).length, frac = n / doc.questions.length;
  results.push({ ...base, status: frac >= 0.8 ? "exists" : frac >= 0.2 ? "partial" : "null", answered: n, total: doc.questions.length,
    unanswered: doc.questions.filter((_, i) => answered[i] <= LINE).map((q) => q.text), candidates: per });
}

const required_ = results.filter((r) => !["not_applicable", "not_started"].includes(r.status));
const gaps = required_.filter((r) => r.status !== "exists" && r.status !== "candidate");
const report = { generated: now().toISOString(), mode: quick ? "quick" : "deep", model: quick ? null : model, registry: REG.version,
  entity: entityDir ? { path: tilde(entityDir), name: profile?.name, entityClass, designProfile: profile?.found ? "declared" : profile?.why, systemsDesign, experienceDesign: layerState.experience, interfaceDesign: layerState.interface } : null,
  roots: roots.map(tilde), include: include?.source ?? null, characteristics: [...chars], obligations: [...obls],
  tokens,
  summary: Object.fromEntries(["exists", "partial", "candidate", "null", "not_started", "not_applicable"].map((s) => [s, results.filter((r) => r.status === s).length])),
  gaps: gaps.map((g) => `${g.id} ${g.name}: ${g.status}`), results };
writeFileSync(`${out}.json`, JSON.stringify(report, null, 1));
const sym: Record<string, string> = { exists: "✓", partial: "↺", null: "✗", candidate: "?", not_applicable: "N/A", not_started: "—" };
const md = [
  `# Design coverage${profile?.name ? `: ${profile.name}` : ""} (${report.generated.slice(0, 10)}, ${report.mode})`, "",
  ...(profile && !profile.found ? [`> **Gap: ${profile.why}.** Declare it (SAD v3.0.13) so the right documents are required; until then only documents required for every scope are checked.`, ""] : []),
  `Registry ${REG.version} · roots: ${report.roots.join(", ")}${report.include ? ` · include /${report.include}/` : ""} · entity-class: ${entityClass || "—"} · characteristics: ${[...chars].join(", ") || "none"} · obligations: ${[...obls].join(", ") || "none"} · systems: ${systemsDesign} · experience: ${layerState.experience} · interface: ${layerState.interface}${quick ? " · quick (no model calls; `?` = a candidate exists, run deep to judge it)" : ` · judge ${report.model ?? "(model not reported)"}, ${tokens} input tokens`}`, "",
  `**Summary:** ${Object.entries(report.summary).filter(([, v]) => v).map(([k, v]) => `${sym[k]} ${k} ${v}`).join(" · ")}`, "",
  "| ID | Document | Stage | Status | Answered | Best candidate |", "|---|---|---|---|---|---|",
  ...results.map((r) => `| ${r.id} | ${r.name} | ${r.stage} | ${sym[r.status]} ${r.status} | ${r.answered !== undefined && r.total ? `${r.answered}/${r.total}` : "—"} | ${r.candidates?.[0]?.path.split("/").pop() ?? (r.reason ?? "")} |`)];
writeFileSync(`${out}.md`, md.join("\n") + "\n");
console.log(JSON.stringify({ out: tilde(out), mode: report.mode, summary: report.summary, gaps: report.gaps.length, tokens }));
