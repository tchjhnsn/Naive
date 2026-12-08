// Where a venture's files physically are (EE-086). Code names a file by its logical path, the path a
// record has always had (foundation/problem.json, provenance.jsonl, knowledge/sources.json), and `at`
// says where it sits on disk under the venture's layout:
//
//   flat (no layout in venture.json, every venture made before EE-086): the logical path, unchanged
//   structured (venture.json layout: "structured"):
//     venture.json, AGENTS.md, README.md, package.json, lockfiles, .vscode/   at the top (profile.md is README.md)
//     provenance.jsonl, sources.json, naive.config.json, operating-rules.json   in meta/; .release/ is meta/releases/
//     every package (foundation/, people/, _drafts/ ...)  in k-base/, or in k-base/(group)/ when the
//                                                         founder mirrors a function as a folder
//     code the venture keeps (a marketing site, a ported repository)  in codebase/
//   A structured venture made by 0.3.0 has knowledge/ where k-base/ now is; it is read where it is
//   until naive upgrade renames it.
//   src (venture.json layout: "src", EE-118 step 8, the layout naive init writes):
//     venture.json, naive.config.json, provenance.jsonl and every top-level file   at the top
//     public/                                                                       the static files the venture hands out
//     a package folder a function owns (foundation/, product/, marketing/ ...)     in src/<function>/<package>/ (PACKAGE_FUNCTION)
//     every other folder (decisions/, evidence/, raw/, governance/ ...)             at the top, beside src/
//   hidden (venture.json layout: "hidden", docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md
//           section 4, shape B): the whole store moves under .naive/, so the folder a person opens holds
//           no machinery:
//     AGENTS.md and the harness rule folders (.claude/, .cursor/)   at the top, where every harness looks (VISIBLE)
//     an AGENTS.md in any folder (Strategy/AGENTS.md)                where it is, because a harness reads the rules
//                                                                   of the folder it works in (isAgentRules)
//     package.json, the lockfiles and node_modules/                 at the top, the one place npm and npx read a
//                                                                   project's manifest and its installed bins
//     venture.json                                                 .naive/business.json
//     naive.config.json                                            .naive/config.json
//     provenance.jsonl                                             .naive/history/provenance.jsonl
//     governance/, knowledge/sources.json, operating-rules.json     .naive/rules/
//     .release/                                                    .naive/releases/
//     every other record (foundation/, people/, decisions/ ...)     .naive/records/<logical path>
//     .naive/blobs/, .naive/sync.json and the rest of .naive/       where they are: every layout keeps .naive/ at the top
//   The function folders a person reads (Strategy/, Finance/) are rendered from these records by
//   `naive render folders` (packages/naive/src/interfaces/folders.ts) and are never a place a record
//   sits, so nothing here maps a path into one.
//
// `logical` goes the other way, for code that walks the disk and matches files against the data model.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import type { Delegation } from "../records/types/records.d.ts";

/** One grant in a delegation record. */
export type Grant = Delegation["grants"][number];
/** Whether a grant is backed to the root, and why not. */
export type Backing = { ok: true; why?: undefined } | { ok: false; why: string };
/** A venture's layout on disk. */
export type Layout = "flat" | "structured" | "src" | "hidden";

/** A delegation record as it binds: when it extends a template, the template's never_redelegated and
 *  one_way_doors are unioned in, so a venture can only add to them. Grants are never inherited.
 *  Throws on an extends it cannot honor; a caller that catches it must refuse. */
export const liveGrant = (g: Pick<Grant, "expires">, today: string): boolean => g.expires == null || g.expires >= today;
// Scopes are paths compared by whole segments: engineering/ holds engineering/api, never engineering-secrets/.
const segments = (scope: string) => scope.split("/").filter(Boolean);
export const scopeWithin = (inner: string, outer: string): boolean => outer === "venture" || (inner !== "venture"
  && segments(outer).every((s, i) => segments(inner)[i] === s));
const endsNoLater = (a: string | null, b: string | null) => b == null || (a != null && a <= b);

/** Is grant g backed all the way to the root of delegation record d? seen guards against cycles. */
export function grantBacked(d: Delegation, g: Grant, today: string, seen: Set<Grant> = new Set()): Backing {
  if (g.from === d.root) return { ok: true };
  if (seen.has(g)) return { ok: false, why: "its chain loops" };
  seen.add(g);
  for (const c of g.classes) {
    if ((d.never_redelegated ?? []).includes(c)) return { ok: false, why: `${c} is never re-delegated` };
    const up = d.grants.filter((h) => h.to === g.from && h.classes.includes(c) && h.may_redelegate && liveGrant(h, today)
      && scopeWithin(g.scope, h.scope) && (!g.may_merge || h.may_merge) && endsNoLater(g.expires, h.expires) && grantBacked(d, h, today, new Set(seen)).ok);
    if (!up.length) return { ok: false, why: `${g.from} holds no live, re-delegable grant of ${c} at least this wide that reaches ${d.root}` };
  }
  return { ok: true };
}

/** The template folder moved from governance/venture-template/ to packages/naive/template/governance/ in EE-118 step 8.
 *  A record that names the old path still resolves, for one release. */
export const OLD_TEMPLATE = "governance/venture-template/", TEMPLATE = "packages/naive/template/governance/";
export const templatePath = (p: string): string => String(p).startsWith(OLD_TEMPLATE) ? TEMPLATE + String(p).slice(OLD_TEMPLATE.length) : p;

/** A delegation record bound to its template, or why it cannot be. Both fields are declared on both members, as
 *  `Backing` above declares `why`, so a reader resolves either without strictNullChecks. */
export type Bound = { ok: true; delegation: Delegation; why?: undefined } | { ok: false; delegation?: undefined; why: string };

/** Where in this repository the template a delegation record extends sits. */
export const delegationTemplate = (ext: string): string => join(new URL("../../../..", import.meta.url).pathname, templatePath(ext));

/**
 * A delegation record bound to the template it extends, or why that extends cannot be honored. `templateText` is
 * the template file as read, or null when it is missing. A record that extends nothing binds as it is. Pure, so
 * the synchronous reader below and the Effect one in delegation.ts bind by one rule and cannot drift.
 */
export function bindDelegation(d: Delegation, templateText: string | null): Bound {
  if (d.extends === undefined) return { ok: true, delegation: d };
  if (templateText === null) return { ok: false, why: `delegation extends ${d.extends}, which does not exist` };
  let t: Delegation;
  try { t = JSON.parse(templateText); } catch (e) { return { ok: false, why: `delegation extends ${d.extends}, which cannot be read: ${e instanceof Error ? e.message : String(e)}` }; }
  if (t.register !== "delegation" || t.extends !== undefined || t.root !== d.root) return { ok: false, why: `delegation extends ${d.extends}, which is not a base delegation record with root ${d.root}` };
  const union = (k: "never_redelegated" | "one_way_doors") => [...new Set([...(t[k] ?? []), ...(d[k] ?? [])])];
  return { ok: true, delegation: { ...d, never_redelegated: union("never_redelegated"), one_way_doors: union("one_way_doors") } };
}

export function readDelegation(file: string): Delegation {
  const d: Delegation = JSON.parse(readFileSync(file, "utf8"));
  if (d.extends === undefined) return d;
  const base = delegationTemplate(d.extends);
  const bound = bindDelegation(d, existsSync(base) ? readFileSync(base, "utf8") : null);
  if (!bound.ok) throw new Error(bound.why);
  return bound.delegation;
}

/** Where one business keeps its delegation record. */
export const delegationFile = (dir: string): string => join(ventureFile(dir, "governance"), "delegation.json");

/** What stays at the top of a structured venture: its own files and what tools keep there. The migration moves everything else. */
export const TOP = new Set(["venture.json", "AGENTS.md", "README.md", "package.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb", ".gitignore", ".vscode"]);
const META: Readonly<Record<string, string>> = { "provenance.jsonl": "meta/provenance.jsonl", "knowledge/sources.json": "meta/sources.json", "sources.json": "meta/sources.json", "naive.config.json": "meta/naive.config.json", "operating-rules.json": "meta/operating-rules.json" };
const cache = new Map<string, { m: number; layout: Layout; file: string }>();
export const KBASE = "k-base";
export const SRC = "src";
/** The 13 functions (packages/naive/src/functions/departments.json), one src/<function>/ folder each in the src layout. */
export const FUNCTIONS = ["strategy", "products", "marketing-and-sales", "supply-chain", "service-delivery", "customer-service", "human-capital", "it", "finance", "assets", "risk-and-compliance", "external-relationships", "capabilities"] as const;
/** A function id: one of FUNCTIONS. */
export type FunctionId = (typeof FUNCTIONS)[number];
/** The function that owns each package folder in the src layout (docs/design/NAIVE_LAYOUT_2026-11-05.md in everything-ecosystem).
 *  decisions/, evidence/ and raw/ belong to no single function and stay at the top, as does any folder not listed. */
export const PACKAGE_FUNCTION: Readonly<Record<string, FunctionId>> = Object.freeze({
  foundation: "strategy", validation: "strategy",
  product: "products", engineering: "products",
  marketing: "marketing-and-sales", customers: "marketing-and-sales", deals: "marketing-and-sales", sales: "marketing-and-sales",
  support: "customer-service",
  operations: "service-delivery",
  people: "human-capital", cofounder: "human-capital",
  finance: "finance", fund: "finance", money: "finance",
  legal: "risk-and-compliance", counsel: "risk-and-compliance",
  relationships: "external-relationships", investor: "external-relationships", investors: "external-relationships", partner: "external-relationships",
  "investor-relations": "external-relationships",
  it: "it",
  "supply-chain": "supply-chain", "service-delivery": "service-delivery",
  capabilities: "capabilities",
  assets: "assets",
});
export const CODEBASE = "codebase";

/** The hidden store: the folder every record of a venture on the hidden layout sits under. */
export const HIDDEN = ".naive";
/** The venture record in the hidden layout: who the business is, its phase and its settings. */
export const BUSINESS = `${HIDDEN}/business.json`;
/** The venture's naive.config.json in the hidden layout, beside the business record. */
export const HIDDEN_CONFIG = `${HIDDEN}/config.json`;
/** The records folder in the hidden layout: the facts behind every page. */
export const RECORDS = `${HIDDEN}/records`;
/** The rules folder in the hidden layout: roles, decision rights, delegation, detectors and the sources of truth. */
export const RULES = `${HIDDEN}/rules`;
/** The history folder in the hidden layout: the provenance log. The blob store stays at .naive/blobs/. */
export const HISTORY = `${HIDDEN}/history`;
/** The names the hidden layout reserves inside .naive/, so no internal of the store can collide with a record's place. */
export const RESERVED = ["business.json", "config.json", "records", "rules", "history", "releases"] as const;
/** What stays visible at the top of a venture on the hidden layout: the rules any harness reads (section 5.1), the
 *  folders that hold no record, and the npm manifest with its lockfiles. The manifest stays because npm and npx read
 *  a project's manifest only at its root: `.mcp.json` runs the store's one door as `npx naive mcp` with the business
 *  folder as its working directory, and npx finds the `naive` bin in `./node_modules/.bin` and its ancestors, never
 *  in a folder below. Everything else moves into the hidden store. */
export const VISIBLE = new Set(["AGENTS.md", "README.md", ".gitignore", ".claude", ".cursor", ".mcp.json", ".git", ".vscode",
  "package.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb", "node_modules", "repo", CODEBASE]);

/** The rules for agents, which every harness reads at the top of the folder it works in (the business folder,
 *  section 5.1). The hidden layout leaves an AGENTS.md where it is at any depth instead of filing it in the store,
 *  because rules the harness cannot find are no rules: a function folder's AGENTS.md (Strategy/AGENTS.md) and a
 *  record folder's (foundation/AGENTS.md) are both read on disk, never through a route. */
export const isAgentRules = (r: string): boolean => r === "AGENTS.md" || r.endsWith("/AGENTS.md");

/** The venture's knowledge-base folder: k-base/, or knowledge/ in a structured venture made before it was renamed. */
export function kbaseOf(dir: string): string {
  return !existsSync(join(dir, KBASE)) && existsSync(join(dir, "knowledge", "foundation")) ? "knowledge" : KBASE;
}

/** The venture's layout: "hidden" (the business folder), "src" (EE-118 step 8), "structured" (EE-086) or "flat".
 *  Read once per change of the venture record, which a hidden venture keeps at .naive/business.json, so the file
 *  that names the layout is looked for there when the top of the folder holds no venture.json. */
export function layoutOf(dir: string): Layout {
  let f = join(dir, "venture.json"), m = 0;
  try { m = statSync(f).mtimeMs; } catch {
    f = join(dir, BUSINESS);
    try { m = statSync(f).mtimeMs; } catch { return "flat"; }
  }
  const hit = cache.get(dir);
  if (hit && hit.m === m && hit.file === f) return hit.layout;
  let layout: Layout = "flat";
  try { const l = JSON.parse(readFileSync(f, "utf8")).layout; layout = l === "structured" || l === "src" || l === "hidden" ? l : "flat"; } catch {}
  cache.set(dir, { m, layout, file: f });
  return layout;
}

/** Is this folder a venture? Its venture record is venture.json at the top, or .naive/business.json in the
 *  hidden layout. Code that finds a venture, or skips a nested one, asks this instead of looking for the file. */
export const isVentureDir = (dir: string): boolean => existsSync(join(dir, "venture.json")) || existsSync(join(dir, BUSINESS));

// The (group)/ folder a package sits in, when the founder mirrors functions on disk.
function groupOf(dir: string, pkg: string): string | null {
  const kb = join(dir, kbaseOf(dir));
  if (!pkg || existsSync(join(kb, pkg)) || !existsSync(kb)) return null;
  for (const g of readdirSync(kb)) if (/^\(.+\)$/.test(g) && existsSync(join(kb, g, pkg))) return g;
  return null;
}

/** Where a logical path sits in the src layout: src/<function>/<path> for a package folder a function owns, else unchanged. */
export function srcPath(r: string): string {
  const f = PACKAGE_FUNCTION[r.split("/")[0]];
  return f ? `${SRC}/${f}/${r}` : r;
}

/** Where a logical path sits in the hidden layout. Pure, and the inverse of `hiddenLogical`. */
export function hiddenPath(r: string): string {
  if (r === "venture.json") return BUSINESS;
  if (r === "naive.config.json") return HIDDEN_CONFIG;
  if (r === "provenance.jsonl") return `${HISTORY}/provenance.jsonl`;
  if (r === "operating-rules.json") return `${RULES}/operating-rules.json`;
  if (r === "knowledge/sources.json" || r === "sources.json") return `${RULES}/sources.json`;
  if (r === "governance" || r.startsWith("governance/")) return RULES + r.slice("governance".length);
  if (r === ".release" || r.startsWith(".release/")) return `${HIDDEN}/releases` + r.slice(".release".length);
  // An internal of the store (.naive/blobs/, .naive/sync.json) is already where every layout keeps it.
  if (r === HIDDEN || r.startsWith(`${HIDDEN}/`)) return r;
  // The rules of a folder stay in that folder, so the harness working there reads them.
  if (isAgentRules(r)) return r;
  return VISIBLE.has(r.split("/")[0]) ? r : `${RECORDS}/${r}`;
}

/** The logical path of a physical path in the hidden layout: the inverse of `hiddenPath`. One physical file has one
 *  logical path, so `sources.json` reads back as `knowledge/sources.json`, the name the data model gives it. */
export function hiddenLogical(r: string): string {
  if (r === BUSINESS) return "venture.json";
  if (r === HIDDEN_CONFIG) return "naive.config.json";
  if (r === `${HISTORY}/provenance.jsonl`) return "provenance.jsonl";
  if (r === `${RULES}/operating-rules.json`) return "operating-rules.json";
  if (r === `${RULES}/sources.json`) return "knowledge/sources.json";
  if (r === RULES || r.startsWith(`${RULES}/`)) return "governance" + r.slice(RULES.length);
  if (r === `${HIDDEN}/releases` || r.startsWith(`${HIDDEN}/releases/`)) return ".release" + r.slice(`${HIDDEN}/releases`.length);
  if (r.startsWith(`${RECORDS}/`)) return r.slice(RECORDS.length + 1);
  return r;
}

/** What `.naive/.gitignore` holds for a layout (C-17). Every layout keeps the cache, the blob store and the rest of
 *  the store's internals out of git. On the hidden layout the records are in there too, so the body names the places
 *  `hiddenPath` moves a record to and leaves them in git; on every other layout the body is `*`, as it always was. */
export function storeIgnore(layout: Layout): string {
  const head = "# Generated locally by Naive; never released or committed (C-17).\n";
  if (layout !== "hidden") return head + "*\n";
  return head + "# The hidden layout keeps the business itself in here, so only the internals are ignored.\n/*\n" +
    ["/.gitignore", ...RESERVED.map((n) => (n.endsWith(".json") ? `/${n}` : `/${n}/`))].map((p) => `!${p}\n`).join("");
}

/** What a venture's own `.gitignore` holds, by layout: installed packages, the operating system's clutter, a
 *  founder's conversations and their supplied originals (EE-070), and a sensitive data stream's activity, of which
 *  only its stream.json and summary.md are versioned. `create-venture` writes it once, when it makes the venture.
 *
 *  On the hidden layout the business itself is under `.naive/`, so this file must not ignore that folder: git never
 *  descends into an excluded directory, so `.naive/.gitignore` (`storeIgnore`) could not re-include a single record
 *  of it and the first commit would carry none of the business. The store's own ignore file keeps the internals out
 *  instead, and the stream patterns here name the place this layout puts a package, `.naive/records/<package>/`. */
export function ventureIgnore(layout: Layout): string {
  const hidden = layout === "hidden";
  // A sensitive stream versions only its stream.json and summary.md (EE-070), checked by check-data-packages.ts.
  const streams = (base: string) => [`${base}/_streams/*/*`, `!${base}/_streams/*/stream.json`, `!${base}/_streams/*/summary.md`];
  return [
    "node_modules/",
    ...(hidden ? ["# .naive/ is this business, so it is not ignored; the store's own .gitignore keeps its internals out."] : [`${HIDDEN}/`]),
    ".DS_Store",
    "# Founder conversations and what is caught in them stay local, in case a redaction misses something.",
    "**/raw/sources/conversations-*/",
    "**/raw/sources/diagnosis-*/",
    "# Founder-supplied originals stay out of git (EE-070).",
    "**/raw/**/original.*",
    "# A data stream's activity (bank transactions, CRM events) stays out of git; only its stream.json and summary.md are versioned.",
    ...(hidden ? streams(`/${RECORDS}/*`) : [...streams("/*"), ...streams(`/${KBASE}/*`)]),
    "",
  ].join("\n");
}

/** The venture-relative physical path of a logical path. */
export function physical(dir: string, rel: string): string {
  const r = String(rel).split(sep).join("/").replace(/^\.\//, "");
  const layout = layoutOf(dir);
  if (layout === "src") return srcPath(r);
  if (layout === "hidden") return hiddenPath(r);
  if (layout !== "structured") return r;
  if (TOP.has(r.split("/")[0])) return r;
  if (r === "profile.md") return "README.md";
  if (META[r]) return META[r];
  if (r === ".release" || r.startsWith(".release/")) return "meta/releases" + r.slice(".release".length);
  if (r.startsWith(".naive/") || r === ".naive" || r.startsWith("node_modules") || r.startsWith(".git")) return r;
  const kb = kbaseOf(dir);
  // Code beside k-base/ (src/) stays where it is: logical() leaves it unchanged, so physical() must too.
  if (r.startsWith(`${kb}/`) || r === kb || r.startsWith("meta/") || r.startsWith(`${CODEBASE}/`) || r.startsWith("repo/") || r.startsWith(`${SRC}/`)) return r;
  const pkg = r.split("/")[0];
  const g = groupOf(dir, pkg);
  return `${kb}/${g ? `${g}/` : ""}${r}`;
}

/** The absolute path of a logical path in a venture. */
export const ventureFile = (dir: string, rel: string): string => join(dir, physical(dir, rel));

/** A venture's naive.config.json, wherever its layout keeps it (meta/ in a structured venture). Code that reads the
 *  config as a file calls this, never join(dir, "naive.config.json"), which misses a structured venture's copy. */
export const configFile = (dir: string): string => ventureFile(dir, "naive.config.json");

/** The logical path of a venture-relative physical path: the inverse of `physical`. */
export function logical(dir: string, rel: string): string {
  const r = String(rel).split(sep).join("/");
  const layout = layoutOf(dir);
  if (layout === "src") {
    const m = r.match(/^src\/([^/]+)\/(([^/]+)(\/.*)?)$/);
    return m && PACKAGE_FUNCTION[m[3]] === m[1] ? m[2] : r;
  }
  if (layout === "hidden") return hiddenLogical(r);
  if (layout !== "structured") return r;
  if (r === "README.md") return "profile.md";
  for (const [l, p] of Object.entries(META)) if (r === p) return l === "sources.json" ? "knowledge/sources.json" : l;
  if (r === "meta/releases" || r.startsWith("meta/releases/")) return ".release" + r.slice("meta/releases".length);
  const kb = kbaseOf(dir);
  if (r.startsWith(`${kb}/`)) return r.slice(kb.length + 1).replace(/^\([^/]+\)\//, "");
  return r;
}

/** Every file of a venture by its logical path, skipping what is never a record. */
export function logicalFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    if (!existsSync(d)) return;
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === ".git") continue;
      const p = join(d, e.name);
      if (e.isDirectory()) { if (!isVentureDir(p)) walk(p); }
      else out.push(logical(dir, relative(dir, p)));
    }
  };
  walk(dir);
  return out;
}
