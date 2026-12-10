// Writes the read-only inventory of decision records and design documents across Naive,
// Mentura, Mentura3 and Dogfood. It reads those checkouts and does not change them.
//
//   node scripts/doc-inventory.ts
//   node scripts/doc-inventory.ts --check
//   node scripts/doc-inventory.ts --check-links
//   node scripts/doc-inventory.ts --naive <dir> --mentura <dir> --mentura3 <dir> --dogfood <dir>
//
// A missing checkout is reported and the others are still read. A rerun against the same
// checkouts writes the same bytes above the live marker. The open pull request list sits
// below that marker and is whatever GitHub returns on that run. --check exits 2 when the
// committed page above the marker is not that render. --check also runs the architecture
// link check. --check-links runs only that check. It fails when docs/master/MASTER_ARCHITECTURE.md
// links an EE id or a design path that is not in this repository.

import { createHash } from "node:crypto";
import { join, dirname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { CannotRun, Refused } from "../packages/naive/src/core/effect/errors.ts";
import { NaiveProcess } from "../packages/naive/src/core/effect/process.ts";
import { out } from "../packages/naive/src/core/effect/print.ts";
import { VentureFs } from "../packages/naive/src/core/effect/fs.ts";
import { runMain } from "../packages/naive/src/core/effect/run.ts";

const PAGE = "docs/inventory/DOC_AND_DECISION_INVENTORY_2026-12-10.md";
const LIVE = "\n<!-- live -->\n";
const ARCHITECTURE_PAGE = "docs/master/MASTER_ARCHITECTURE.md";
const DECISION_FILE = /^docs\/decisions\/EE-\d+\.json$/;

/** The part a rerun must reproduce. The open pull request list is below the marker. */
export const stablePage = (page: string): string => {
  const at = page.indexOf(LIVE);
  return at < 0 ? page : page.slice(0, at);
};

/** Ids PR 533 named as cited and not copied into Naive. */
export const GAP_IDS: readonly string[] = [
  "EE-049", "EE-101", "EE-102", "EE-103", "EE-105", "EE-106", "EE-107", "EE-110", "EE-112",
  "EE-194", "EE-195", "EE-196", "EE-197", "EE-290", "EE-292", "EE-298",
];

/** Documents the task named, matched by file name wherever they sit. */
export const KNOWN_FILES: readonly string[] = [
  "master-architecture.md",
  "naive-docs.md",
  "NAIVE_SYSTEMS_2026-11-01.md",
  "PRECOG_DEFINITION_2026-11-02.md",
  "NAIVE_RECORDS_CONTRACT_2026-12-02.md",
  "ACTIONS_USAGE_2026-11-01.md",
];

export type RepoName = "Naive" | "Mentura" | "Mentura3" | "Dogfood";

const REPOS: readonly RepoName[] = ["Naive", "Mentura", "Mentura3", "Dogfood"];

const SKIP_DIR = new Set([".git", "node_modules", "dist", "repos", ".next", "coverage", ".turbo"]);
const DOC_EXT = /\.(md|mdx|txt|json)$/i;
const NAME_DOC = /(?:^|[^a-z])(architecture|spec|design)(?:[^a-z]|$)/i;
const EE_ID = /^EE-\d+$/;
const EE_WORD = /\bEE-\d+\b/g;
const DATE_IN_NAME = /(20\d{2}-\d{2}-\d{2})/;
const MAX_BYTES = 2_000_000;

export type DecisionCopy = {
  readonly repo: RepoName;
  readonly path: string;
  readonly id: string;
  readonly status: string;
  readonly date: string;
  readonly text: string;
  readonly hash: string;
};

export type DecisionRow = {
  readonly id: string;
  readonly copies: readonly DecisionCopy[];
  readonly repos: readonly RepoName[];
  readonly statuses: readonly string[];
  readonly match: "match" | "text" | "diverged" | "one";
  readonly missingFromNaive: boolean;
};

export type DocCopy = {
  readonly repo: RepoName;
  readonly path: string;
  readonly logical: string;
  readonly title: string;
  readonly date: string | null;
  readonly hash: string;
  readonly text: string;
};

export type DocTopic = {
  readonly key: string;
  readonly title: string;
  readonly copies: readonly DocCopy[];
  readonly identical: boolean;
  readonly dated: boolean;
  readonly newest: DocCopy | null;
  readonly kind: "named" | "dump";
};

export type Quote = { readonly where: string; readonly text: string };

export type Conflict = {
  readonly title: string;
  readonly detail: string;
  readonly sides: readonly Quote[];
};

export type StaleHit = { readonly repo: RepoName; readonly path: string; readonly line: number; readonly match: string };
export type StaleLink = { readonly repo: RepoName; readonly path: string; readonly target: string };
export type PullFile = { readonly path: string };
export type Pull = { readonly number: number; readonly title: string; readonly url: string; readonly sha: string; readonly files: readonly string[] };

export type RepoReport = {
  readonly name: RepoName;
  readonly root: string;
  readonly head: string | null;
  readonly sparse: string | null;
  readonly error: string | null;
  readonly filesRead: number;
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const parseJson = (text: string): unknown => {
  try {
    const value: unknown = JSON.parse(text);
    return value;
  } catch {
    return undefined;
  }
};

const sha256 = (text: string): string => createHash("sha256").update(text).digest("hex");

const norm = (text: string): string => text.replace(/\s+/g, " ").trim();

const idNum = (id: string): number => Number(id.slice(3));

const baseName = (path: string): string => path.slice(path.lastIndexOf("/") + 1);

/** Mentura3 keeps a copy of Mentura's docs under docs/mentura/. The logical path drops that prefix. */
export const logicalPath = (path: string): string => {
  const marker = "docs/mentura/";
  const at = path.indexOf(marker);
  if (at < 0) return path;
  return `${path.slice(0, at)}docs/${path.slice(at + marker.length)}`;
};

const inDocTree = (path: string): boolean => {
  const logical = logicalPath(path);
  return logical.startsWith("docs/design/")
    || logical.startsWith("docs/master/")
    || logical.startsWith("docs/memory/")
    || logical.startsWith("docs/reviews/")
    || logical.startsWith("docs/research/")
    || logical.startsWith("reviews/")
    || logical.split("/").includes("preserved");
};

/** A prose or data file the inventory should read. Code named spec or design is left out. */
export const wantDoc = (path: string): boolean => {
  const base = baseName(path);
  if ((KNOWN_FILES as readonly string[]).includes(base)) return true;
  if (!DOC_EXT.test(base)) return false;
  if (inDocTree(path)) return true;
  return NAME_DOC.test(base) && /\.(md|mdx|txt)$/i.test(base);
};

/** Claude artifact ids are not topics. They are counted by folder. */
export const isDump = (path: string): boolean => {
  const stem = baseName(path).replace(/\.[^.]+$/, "");
  return /^[A-Za-z0-9]{16,}$/.test(stem);
};

export const topicKey = (path: string): string => {
  const logical = logicalPath(path);
  const slash = logical.lastIndexOf("/");
  const dir = slash < 0 ? "" : logical.slice(0, slash + 1);
  const stem = baseName(logical).replace(/[_-]20\d{2}-\d{2}-\d{2}(?=\.)/, "");
  return `${dir}${stem}`.toLowerCase();
};

const titleOf = (path: string, text: string): string => {
  const heading = text.split("\n").find((line) => line.startsWith("# "));
  return heading ? heading.slice(2).trim() : baseName(path);
};

const dateOf = (path: string, text: string): string | null => {
  const named = DATE_IN_NAME.exec(baseName(path));
  if (named?.[1]) return named[1];
  const front = text.startsWith("---\n") ? text.slice(4, text.indexOf("\n---\n")) : "";
  const created = /^created:\s*(\d{4}-\d{2}-\d{2})/m.exec(front);
  return created?.[1] ?? null;
};

export type RawDecision = { readonly id: string; readonly status: string; readonly date: string; readonly text: string };

/** Decision records in one JSON value. A decisions array is walked. Other fields are not. */
export const collectDecisions = (value: unknown, into: RawDecision[] = []): RawDecision[] => {
  if (Array.isArray(value)) {
    for (const item of value) collectDecisions(item, into);
    return into;
  }
  if (!isRecord(value)) return into;
  const id = value.id;
  const text = value.decision;
  if (typeof id === "string" && EE_ID.test(id) && typeof text === "string") {
    const status = typeof value.status === "string" ? value.status : "";
    const date = typeof value.date === "string" ? value.date : "";
    into.push({ id, status, date, text });
  }
  if (Array.isArray(value.decisions)) collectDecisions(value.decisions, into);
  return into;
};

const recordHash = (raw: RawDecision): string =>
  sha256(JSON.stringify({ id: raw.id, date: raw.date, status: raw.status, decision: norm(raw.text) }));

const matchOf = (copies: readonly DecisionCopy[]): DecisionRow["match"] => {
  const repos = new Set(copies.map((c) => c.repo));
  if (repos.size < 2) return "one";
  const hashes = new Set(copies.map((c) => c.hash));
  if (hashes.size === 1) return "match";
  const texts = new Set(copies.map((c) => norm(c.text)));
  return texts.size === 1 ? "text" : "diverged";
};

export const decisionRows = (copies: readonly DecisionCopy[]): DecisionRow[] => {
  const byId = new Map<string, DecisionCopy[]>();
  for (const copy of copies) {
    const list = byId.get(copy.id) ?? [];
    list.push(copy);
    byId.set(copy.id, list);
  }
  const rows: DecisionRow[] = [];
  for (const [id, list] of byId) {
    const ordered = [...list].sort((a, b) => (a.repo < b.repo ? -1 : a.repo > b.repo ? 1 : a.path < b.path ? -1 : 1));
    const statuses = [...new Set(ordered.map((c) => c.status).filter((s) => s !== ""))].sort();
    rows.push({
      id,
      copies: ordered,
      repos: REPOS.filter((name) => ordered.some((c) => c.repo === name)),
      statuses,
      match: matchOf(ordered),
      missingFromNaive: !ordered.some((c) => c.repo === "Naive"),
    });
  }
  rows.sort((a, b) => idNum(a.id) - idNum(b.id));
  return rows;
};

export const docTopics = (copies: readonly DocCopy[]): DocTopic[] => {
  const byKey = new Map<string, DocCopy[]>();
  for (const copy of copies) {
    const list = byKey.get(topicKey(copy.path)) ?? [];
    list.push(copy);
    byKey.set(topicKey(copy.path), list);
  }
  const topics: DocTopic[] = [];
  for (const [key, list] of byKey) {
    const ordered = [...list].sort((a, b) => (a.repo < b.repo ? -1 : a.repo > b.repo ? 1 : a.logical < b.logical ? -1 : 1));
    const hashes = new Set(ordered.map((c) => c.hash));
    const dated = ordered.map((c) => c.date).filter((d): d is string => d !== null).sort();
    const newestDate = dated.at(-1) ?? null;
    const newest = newestDate === null ? null : ordered.find((c) => c.date === newestDate) ?? null;
    const title = ordered.find((c) => c.title !== baseName(c.path))?.title ?? ordered[0].title;
    topics.push({
      key,
      title,
      copies: ordered,
      identical: hashes.size === 1,
      dated: newestDate !== null,
      newest,
      kind: ordered.every((c) => isDump(c.path)) ? "dump" : "named",
    });
  }
  topics.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return topics;
};

const clip = (text: string, max: number): string => {
  const flat = norm(text).replace(/```/g, "'''");
  return flat.length <= max ? flat : `${flat.slice(0, max)}...`;
};

const cell = (text: string): string => text.replace(/\|/g, "\\|").replace(/\n/g, " ");

const sentences = (text: string): string[] => norm(text).split(/(?<=[.!?])\s+/);

const wantSentence = (sentence: string): boolean => nameFlags(sentence) >= 2;

const pathLabel = (copies: readonly { repo: RepoName; path: string; hash: string }[]): string => {
  const parts: string[] = [];
  for (const repo of REPOS) {
    const mine = copies.filter((c) => c.repo === repo);
    if (mine.length === 0) continue;
    const preferred = mine.find((c) => /EE-\d+\.json$/.test(c.path)) ?? mine[0];
    parts.push(`${repo} \`${preferred.path}\``);
    for (const extra of mine) {
      if (extra.path !== preferred.path && extra.hash !== preferred.hash) parts.push(`${repo} \`${extra.path}\``);
    }
  }
  return parts.join("; ");
};

const onePath = (copies: readonly DecisionCopy[], repo: RepoName): DecisionCopy | undefined => {
  const mine = copies.filter((c) => c.repo === repo);
  return mine.find((c) => c.path.endsWith(`${c.id}.json`)) ?? mine[0];
};

export const conflictsOf = (rows: readonly DecisionRow[], topics: readonly DocTopic[]): Conflict[] => {
  const conflicts: Conflict[] = [];
  for (const row of rows) {
    if (row.match !== "diverged") continue;
    const sides: Quote[] = [];
    const seen = new Set<string>();
    for (const copy of row.copies) {
      const key = norm(copy.text);
      if (seen.has(key)) continue;
      seen.add(key);
      const picked = onePath(row.copies.filter((c) => norm(c.text) === key), copy.repo) ?? copy;
      sides.push({ where: `${picked.repo} ${picked.path}`, text: clip(picked.text, 900) });
    }
    const openings = new Set(sides.map((side) => side.text.slice(0, 80)));
    const detail = openings.size > 1
      ? `${row.id} is a different decision in ${andList(row.repos)}. The texts do not share an opening.`
      : `The decision text is not the same in ${andList(row.repos)}.`;
    conflicts.push({ title: `${row.id} text differs`, detail, sides });
  }
  for (const row of rows.filter((r) => r.missingFromNaive)) {
    const copy = row.copies[0];
    conflicts.push({
      title: `${row.id} is missing from Naive`,
      detail: `A record exists in ${andList(row.repos)} and Naive has no file for it.`,
      sides: [{ where: `${copy.repo} ${copy.path}`, text: clip(copy.text, 900) }],
    });
  }
  const nameSides: Quote[] = [];
  const seenFiles = new Set<string>();
  for (const topic of topics) {
    for (const copy of topic.copies) {
      const fileKey = `${copy.repo} ${copy.logical}`;
      if (seenFiles.has(fileKey)) continue;
      const hit = sentences(copy.text).filter(wantSentence).sort((a, b) => scoreName(b) - scoreName(a))[0];
      if (!hit) continue;
      seenFiles.add(fileKey);
      nameSides.push({ where: `${copy.repo} ${copy.path}`, text: clip(hit, 500) });
    }
  }
  nameSides.sort((a, b) => scoreName(b.text) - scoreName(a.text) || (a.where < b.where ? -1 : 1));
  const pickedNames = nameSides.filter((side) => scoreName(side.text) >= 5).filter((side, index, all) => index < 6 && all.findIndex((s) => s.text === side.text) === index);
  if (pickedNames.length > 1) {
    conflicts.push({
      title: "precog, anticipation and Deluminator",
      detail: "The same capability is named precog, anticipation, and by the internal codename Deluminator. EE-104 is cited for the rename and is not a decision record in any repo read.",
      sides: pickedNames,
    });
  }
  const boundary = boundarySides(rows, topics);
  if (boundary.length > 0) {
    conflicts.push({
      title: "Product boundary, EE-098 and EE-307",
      detail: "EE-098 names the products. EE-307 says Naive owns a workflow harness and replaces the earlier rule that Naive never builds one. AGENT_STACK records that replacement.",
      sides: boundary,
    });
  }
  const storage = storageSides(rows, topics);
  if (storage.length > 1) {
    conflicts.push({
      title: "What is the source of truth",
      detail: "These sentences name a source of truth. The November systems note says the venture.json field competes with the log. EE-300 later says a stored status is a projection and is not the source of truth.",
      sides: storage,
    });
  }
  return conflicts;
};

const andList = (names: readonly string[]): string =>
  names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;

const nameFlags = (text: string): number =>
  (/deluminator/i.test(text) ? 1 : 0) + (/precog/i.test(text) ? 1 : 0) + (/anticipation/i.test(text) ? 1 : 0);

const scoreName = (text: string): number =>
  nameFlags(text) * 3 + (/renam|codename|retir|replac/i.test(text) ? 2 : 0);

const findRow = (rows: readonly DecisionRow[], id: string): DecisionRow | undefined => rows.find((r) => r.id === id);

const boundarySides = (rows: readonly DecisionRow[], topics: readonly DocTopic[]): Quote[] => {
  const sides: Quote[] = [];
  for (const id of ["EE-098", "EE-307"]) {
    const row = findRow(rows, id);
    const copy = row ? onePath(row.copies, "Naive") ?? row.copies[0] : undefined;
    if (copy) sides.push({ where: `${copy.repo} ${copy.path} (${copy.status})`, text: clip(copy.text, 1200) });
  }
  for (const topic of topics) {
    for (const copy of topic.copies) {
      if (!copy.path.endsWith("AGENT_STACK_2026-12-01.md")) continue;
      const hit = sentences(copy.text).find((s) => /harness/i.test(s) && /EE-307|replaced/i.test(s));
      if (hit) sides.push({ where: `${copy.repo} ${copy.path}`, text: clip(hit, 500) });
      return sides;
    }
  }
  return sides;
};

const storageSides = (rows: readonly DecisionRow[], topics: readonly DocTopic[]): Quote[] => {
  const sides: Quote[] = [];
  for (const id of ["EE-300", "EE-115", "EE-218"]) {
    const row = findRow(rows, id);
    const copy = row ? onePath(row.copies, "Naive") ?? row.copies[0] : undefined;
    if (!copy) continue;
    const hit = sentences(copy.text).find((s) => /source of truth/i.test(s));
    if (hit) sides.push({ where: `${copy.repo} ${copy.path}`, text: clip(hit, 450) });
  }
  for (const topic of topics) {
    for (const copy of topic.copies) {
      if (!/NAIVE_SYSTEMS_2026-11-01|NAIVE_RECORDS_CONTRACT_2026-12-02/.test(copy.path)) continue;
      if (copy.repo !== "Naive" && topics.some((t) => t.copies.some((c) => c.repo === "Naive" && c.hash === copy.hash && baseName(c.path) === baseName(copy.path)))) continue;
      const hit = copy.text.split("\n").map((line) => line.trim()).find((line) => /source of truth|one file per Naive record/i.test(line));
      if (hit) sides.push({ where: `${copy.repo} ${copy.path}`, text: clip(hit, 450) });
    }
  }
  const seen = new Set<string>();
  return sides.filter((s) => {
    if (seen.has(s.text)) return false;
    seen.add(s.text);
    return true;
  });
};

const eeHits = (text: string): string[] => {
  const ids = new Set<string>();
  for (const match of text.matchAll(EE_WORD)) ids.add(match[0]);
  return [...ids];
};

const staleRepoHits = (repo: RepoName, path: string, text: string): StaleHit[] => {
  const hits: StaleHit[] = [];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const match = /tchjhnsn\/everything-ecosystem[^\s)'"`]*/.exec(lines[i]);
    if (!match) continue;
    hits.push({ repo, path, line: i + 1, match: match[0].replace(/[),.;:`'"]+$/, "") });
    if (hits.length === 3) break;
  }
  return hits;
};

const linkTargets = (text: string): string[] => {
  const targets: string[] = [];
  let fenced = false;
  for (const line of text.split("\n")) {
    if (line.startsWith("```")) { fenced = !fenced; continue; }
    if (fenced) continue;
    for (const match of line.matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)) {
      const target = match[1];
      if (target) targets.push(target);
    }
  }
  return targets;
};

const resolveLink = (fromFile: string, target: string): string | null => {
  const bare = target.split("#")[0]?.split("?")[0] ?? "";
  if (bare === "" || /^(https?:|mailto:)/.test(bare)) return null;
  const rel = bare.startsWith("/")
    ? normalize(bare.slice(1))
    : normalize(join(dirname(fromFile), bare));
  return rel.replace(/\\/g, "/");
};

export type ArchitectureLink = { readonly line: number; readonly target: string; readonly rel: string };

/** Links on the architecture page that name an EE id or a design path. Absolute URLs are skipped. */
export const architectureLinkPaths = (fromFile: string, text: string): ArchitectureLink[] => {
  const links: ArchitectureLink[] = [];
  let fenced = false;
  let lineNo = 0;
  for (const line of text.split("\n")) {
    lineNo++;
    if (line.startsWith("```")) { fenced = !fenced; continue; }
    if (fenced) continue;
    const found: { label: string; target: string }[] = [];
    for (const match of line.matchAll(/\[([^\]]*)\]\(([^)\s]+)\)/g)) {
      found.push({ label: match[1] ?? "", target: match[2] ?? "" });
    }
    for (const match of line.matchAll(/^ {0,3}\[([^\]]+)\]:\s+(\S+)/g)) {
      found.push({ label: match[1] ?? "", target: match[2] ?? "" });
    }
    for (const item of found) {
      const rel = resolveLink(fromFile, item.target);
      if (rel === null) continue;
      const namesEe = /^EE-\d+$/.test(item.label.trim()) || DECISION_FILE.test(rel);
      const namesDesign = rel === "docs/design" || rel.startsWith("docs/design/");
      if (!namesEe && !namesDesign) continue;
      links.push({ line: lineNo, target: item.target, rel });
    }
  }
  return links;
};

const reportArchitectureLinks = Effect.fnUntraced(function* (naiveRoot: string): Effect.fn.Return<void, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const path = join(naiveRoot, ARCHITECTURE_PAGE);
  if (!(yield* fs.exists(path))) return yield* new CannotRun({ message: `${ARCHITECTURE_PAGE} is missing` });
  const text = yield* fs.readText(path).pipe(Effect.mapError((e) => new CannotRun({ message: `cannot read ${ARCHITECTURE_PAGE}`, cause: e })));
  const required = architectureLinkPaths(ARCHITECTURE_PAGE, text);
  const missing: string[] = [];
  for (const link of required) {
    if (!(yield* fs.exists(join(naiveRoot, link.rel)))) missing.push(`${ARCHITECTURE_PAGE}:${link.line}: ${link.target}`);
  }
  if (missing.length > 0) {
    return yield* new CannotRun({ message: `architecture links do not resolve\n${missing.join("\n")}` });
  }
  yield* out(`${ARCHITECTURE_PAGE} links resolve (${required.length})`);
});

export type Mention = { readonly repo: RepoName; readonly path: string };

const gapLine = (id: string, row: DecisionRow | undefined, mentions: readonly Mention[]): string => {
  const cited = mentions.length;
  if (!row) {
    const unused = id === "EE-049" ? " EE-080 says this id stays unused." : "";
    return `confirmed missing. No record in any repo. Cited in ${cited} scanned file${cited === 1 ? "" : "s"}.${unused}`;
  }
  if (row.missingFromNaive) return `confirmed missing from Naive. The record is in ${row.repos.join(", ")}.`;
  return "corrected. Naive has the record.";
};

const repoLine = (report: RepoReport): string => {
  if (report.error) return `- ${report.name} could not be read. ${report.error}`;
  if (report.name === "Naive") return "- Naive, the checkout passed to this script.";
  const head = report.head ? `, head \`${report.head}\`` : ", no git head";
  const missed = report.sparse ? ` Not in the working tree: ${report.sparse}.` : "";
  return `- ${report.name}${head}.${missed}`;
};

const dumpFolders = (topics: readonly DocTopic[]): { folder: string; count: number; repos: string; identical: number }[] => {
  const groups = new Map<string, DocTopic[]>();
  for (const topic of topics) {
    if (topic.kind !== "dump") continue;
    const sample = topic.copies[0].logical;
    const folder = sample.slice(0, sample.lastIndexOf("/"));
    const list = groups.get(folder) ?? [];
    list.push(topic);
    groups.set(folder, list);
  }
  return [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([folder, list]) => ({
    folder,
    count: list.length,
    repos: [...new Set(list.flatMap((t) => t.copies.map((c) => c.repo)))].join(", "),
    identical: list.filter((t) => t.identical).length,
  }));
};

const newestCell = (topic: DocTopic): string => {
  const dated = topic.copies.filter((c): c is DocCopy & { readonly date: string } => c.date !== null);
  if (dated.length === 0) return "no date";
  const max = dated.map((c) => c.date).sort().at(-1);
  const atMax = dated.filter((c) => c.date === max);
  if (atMax.length === topic.copies.length) return `${max}, same date in each copy`;
  return atMax.map((c) => `${c.date} ${c.repo} \`${c.path}\``).join("; ");
};

const hashCell = (topic: DocTopic): string => {
  if (topic.identical) return `\`${topic.copies[0].hash.slice(0, 12)}\``;
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const copy of topic.copies) {
    const key = `${copy.repo} ${copy.hash}`;
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(`${copy.repo} \`${copy.hash.slice(0, 12)}\``);
  }
  return parts.join("; ");
};

const mermaid = (rows: readonly DecisionRow[], topics: readonly DocTopic[]): string => {
  const dec = (name: RepoName) => rows.filter((r) => r.repos.includes(name)).length;
  const docs = (name: RepoName) => topics.filter((t) => t.kind === "named" && t.copies.some((c) => c.repo === name)).length;
  return `\`\`\`mermaid
flowchart TD
  inv[Inventory]
  inv --> decisions[Decision records]
  inv --> design[Design documents]
  decisions --> nDec["Naive ${dec("Naive")}"]
  decisions --> mDec["Mentura ${dec("Mentura")}"]
  decisions --> m3Dec["Mentura3 ${dec("Mentura3")}"]
  decisions --> dDec["Dogfood ${dec("Dogfood")}"]
  design --> nDoc["Naive ${docs("Naive")}"]
  design --> mDoc["Mentura ${docs("Mentura")}"]
  design --> m3Doc["Mentura3 ${docs("Mentura3")}"]
  design --> dDoc["Dogfood ${docs("Dogfood")}"]
\`\`\``;
};

const knownSection = (topics: readonly DocTopic[]): string => {
  const lines = KNOWN_FILES.map((name) => {
    const found = topics.flatMap((t) => t.copies.filter((c) => baseName(c.path) === name));
    if (found.length === 0) return `- \`${name}\` is not in any repo that was read.`;
    const same = new Set(found.map((c) => c.hash)).size === 1;
    const where = found.map((c) => `${c.repo} \`${c.path}\`${c.date ? ` dated ${c.date}` : " undated"}`).join("; ");
    const how = found.length === 1 ? "One copy." : same ? "The copies match." : "The copies differ.";
    const dated = found.filter((c): c is DocCopy & { readonly date: string } => c.date !== null);
    const max = dated.map((c) => c.date).sort().at(-1);
    const atMax = dated.filter((c) => c.date === max);
    const newest = max === undefined ? "no date in the file name"
      : atMax.length === found.length ? `${max}, same date in each copy`
      : atMax.map((c) => `${c.date} ${c.repo}`).join(", ");
    return `- \`${name}\`. ${where}. ${how} Newest: ${newest}.`;
  });
  return lines.join("\n");
};

export const renderInventory = (input: {
  readonly repos: readonly RepoReport[];
  readonly rows: readonly DecisionRow[];
  readonly topics: readonly DocTopic[];
  readonly mentions: ReadonlyMap<string, readonly Mention[]>;
  readonly staleRepo: readonly StaleHit[];
  readonly staleLinks: readonly StaleLink[];
  readonly pulls: readonly Pull[];
  readonly pullError: string | null;
}): string => {
  const { repos, rows, topics, mentions, staleRepo, staleLinks, pulls, pullError } = input;
  const named = topics.filter((t) => t.kind === "named");
  const divergedDocs = named.filter((t) => !t.identical && new Set(t.copies.map((c) => c.repo)).size > 1);
  const duplicateDocs = named.filter((t) => t.identical && new Set(t.copies.map((c) => c.repo)).size > 1);
  const singleDocs = named.filter((t) => new Set(t.copies.map((c) => c.repo)).size < 2);
  const divergedDecisions = rows.filter((r) => r.match === "diverged" || r.match === "text");
  const missing = rows.filter((r) => r.missingFromNaive);
  const conflicts = conflictsOf(rows, topics);
  const gapConfirmed = GAP_IDS.filter((id) => !rows.some((r) => r.id === id && !r.missingFromNaive));
  const unread = repos.filter((r) => r.error);
  const summary = [
    `This page lists decision records and design documents in Naive, Mentura, Mentura3 and Dogfood. It is a snapshot a later architecture can start from. Nothing here was moved, edited or deleted in those repos.`,
    ``,
    `${rows.length} decision records were found. ${rows.filter((r) => !r.missingFromNaive).length} of them are in Naive.`,
    missing.length === 0 ? "No decision record is missing from Naive." : `${missing.length} ${missing.length === 1 ? "record is" : "records are"} missing from Naive: ${missing.map((r) => r.id).join(", ")}.`,
    `${divergedDecisions.length} ${divergedDecisions.length === 1 ? "record differs" : "records differ"} across repos. ${duplicateDocs.length} design topics are byte-identical in more than one repo. ${divergedDocs.length} design topics differ. ${conflicts.length} conflicts are quoted below.`,
    ``,
    `PR 533 named ${GAP_IDS.length} decision ids as cited and not copied. ${gapConfirmed.length} of them still have no record in Naive. ${GAP_IDS.length - gapConfirmed.length} now have a Naive record.`,
    unread.length ? `${unread.map((r) => r.name).join(", ")} could not be read. The counts above omit ${unread.length === 1 ? "that repo" : "those repos"}.` : `All four repos were read.`,
  ].filter((line) => line !== undefined).join("\n");

  const decisionTable = [
    "| id | status | repos | copies | missing from Naive | paths |",
    "| --- | --- | --- | --- | --- | --- |",
    ...rows.map((row) => `| ${row.id} | ${cell(row.statuses.join(", ") || "none")} | ${row.repos.join(", ")} | ${row.match} | ${row.missingFromNaive ? "yes" : "no"} | ${cell(pathLabel(row.copies))} |`),
  ].join("\n");

  const gapTable = [
    "| id | verdict | where it is cited |",
    "| --- | --- | --- |",
    ...GAP_IDS.map((id) => {
      const row = rows.find((r) => r.id === id);
      const cites = mentions.get(id) ?? [];
      const where = cites.slice(0, 4).map((m) => `${m.repo} \`${m.path}\``).join("; ");
      const more = cites.length > 4 ? `; and ${cites.length - 4} more` : "";
      return `| ${id} | ${cell(gapLine(id, row, cites))} | ${cell(where + more || "no scanned file")} |`;
    }),
  ].join("\n");

  const docTable = (list: readonly DocTopic[]) => [
    "| topic | title | dated | identical | newest | copies |",
    "| --- | --- | --- | --- | --- | --- |",
    ...list.map((topic) => `| \`${cell(topic.key)}\` | ${cell(topic.title)} | ${topic.dated ? "yes" : "no"} | ${topic.identical ? "yes" : "no"} | ${cell(newestCell(topic))} | ${cell(pathLabel(topic.copies))} ${hashCell(topic)} |`),
  ].join("\n");

  const dumpTable = [
    "| folder | artifacts | repos | identical topics |",
    "| --- | --- | --- | --- |",
    ...dumpFolders(topics).map((g) => `| \`${g.folder}\` | ${g.count} | ${g.repos} | ${g.identical} of ${g.count} |`),
  ].join("\n");

  const conflictBlocks = conflicts.map((conflict) => {
    const quotes = conflict.sides.map((side) => `> ${side.text}\n>\n> Source: \`${side.where}\`.`).join("\n\n");
    return `### ${conflict.title}\n\n${conflict.detail}\n\n${quotes}`;
  }).join("\n\n");

  const staleRepoTable = staleRepo.length === 0
    ? "No scanned file links to `tchjhnsn/everything-ecosystem`."
    : [
      "| repo | path | line | match |",
      "| --- | --- | --- | --- |",
      ...staleRepo.map((hit) => `| ${hit.repo} | \`${cell(hit.path)}\` | ${hit.line} | \`${cell(hit.match)}\` |`),
    ].join("\n");

  const staleLinkTable = staleLinks.length === 0
    ? "No relative link in the scanned design documents points at a missing path. Preserved artifact dumps are not link-checked."
    : [
      `${staleLinks.length} relative links point at a path that is not in that repo. Preserved artifact dumps are not link-checked.`,
      ``,
      "| repo | file | target |",
      "| --- | --- | --- |",
      ...staleLinks.slice(0, 200).map((hit) => `| ${hit.repo} | \`${cell(hit.path)}\` | \`${cell(hit.target)}\` |`),
      staleLinks.length > 200 ? `\n${staleLinks.length - 200} further broken links are omitted from this table. The script counts ${staleLinks.length}.` : "",
    ].filter((line) => line !== "").join("\n");

  const pullTable = pullError
    ? `The open pull request list could not be read. ${pullError}`
    : pulls.length === 0
      ? "No open Naive pull request changes a design document or a decision record."
      : [
        "| PR | title | files |",
        "| --- | --- | --- |",
        ...pulls.map((pull) => {
          const shown = pull.files.slice(0, 8).map((f) => `\`${f}\``).join(", ");
          const more = pull.files.length > 8 ? `, and ${pull.files.length - 8} more` : "";
          return `| [#${pull.number}](${pull.url}) \`${pull.sha.slice(0, 12)}\` | ${cell(pull.title)} | ${cell(shown + more)} |`;
        }),
      ].join("\n");

  return `# Decision and design inventory, 2026-12-10

${summary}

${mermaid(rows, topics)}

## How to read this

Decision copies match when the id, date, status and decision text are the same after white space is collapsed. A design topic is the file name with its date removed, and Mentura3's \`docs/mentura/\` prefix is ignored so it lines up with Mentura. Newest is the latest \`YYYY-MM-DD\` in the file name, else a \`created\` field. A file with no date is not ranked. Claude artifact dumps, file names that are long ids, are counted by folder and are not topics.

Regenerate this page with \`node scripts/doc-inventory.ts\`. \`--check\` exits 2 when the page above the live marker is not that render. The open pull request list is below the marker, so a pull request opening or merging does not fail the check. Pass \`--naive\`, \`--mentura\`, \`--mentura3\` and \`--dogfood\` to point at other checkouts.

## Repos read

${repos.map(repoLine).join("\n")}

## Known documents

${knownSection(topics)}

## Decisions

${decisionTable}

## Known gap from PR 533

${gapTable}

## Design documents that differ

${divergedDocs.length === 0 ? "No named design topic has different bytes in two repos." : docTable(divergedDocs)}

## Design documents that match

${duplicateDocs.length} named topics are byte-identical in more than one repo.

${duplicateDocs.length === 0 ? "" : docTable(duplicateDocs)}

## Design documents in one repo

${singleDocs.length} named topics appear in one repo.

${docTable(singleDocs)}

## Preserved artifact dumps

${dumpTable}

## Conflicts

${conflictBlocks || "No conflict rule fired."}

## Stale references to everything-ecosystem

${staleRepoTable}

## Stale relative links

${staleLinkTable}

<!-- live -->

## Open pull requests

Naive pull requests that are open and whose files include a design document or a decision record.

${pullTable}
`;
};

const flag = (name: string): string | undefined => {
  const at = process.argv.indexOf(name);
  const value = at >= 0 ? process.argv[at + 1] : undefined;
  return value && !value.startsWith("--") ? value : undefined;
};

const listFiles = Effect.fnUntraced(function* (root: string): Effect.fn.Return<string[], CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const acc: string[] = [];
  const stack = [""];
  while (stack.length > 0) {
    const rel = stack.pop();
    if (rel === undefined) break;
    const dir = rel === "" ? root : join(root, rel);
    const entries = yield* fs.listEntries(dir).pipe(Effect.mapError((e) => new CannotRun({ message: `cannot list ${dir}`, cause: e })));
    for (const entry of entries) {
      if (SKIP_DIR.has(entry.name)) continue;
      const child = rel === "" ? entry.name : `${rel}/${entry.name}`;
      if (entry.isDirectory) stack.push(child);
      else acc.push(child);
    }
  }
  acc.sort();
  return acc;
});

const gitHead = Effect.fnUntraced(function* (root: string): Effect.fn.Return<string | null, CannotRun | Refused, "naive/NaiveProcess"> {
  const proc = yield* NaiveProcess;
  const result = yield* proc.run({ feature: "doc inventory", command: "git", args: ["rev-parse", "HEAD"], cwd: root });
  if (result.status !== 0) return null;
  const sha = result.stdout.trim();
  return /^[0-9a-f]{40}$/.test(sha) ? sha : null;
});

const unreadDocs = Effect.fnUntraced(function* (root: string, files: ReadonlySet<string>): Effect.fn.Return<string | null, CannotRun | Refused, "naive/NaiveProcess"> {
  const proc = yield* NaiveProcess;
  const result = yield* proc.run({ feature: "doc inventory", command: "git", args: ["ls-tree", "-r", "--name-only", "HEAD"], cwd: root });
  if (result.status !== 0) return null;
  const missing = result.stdout.split("\n").map((line) => line.trim()).filter((line) => line !== "" && wantDoc(line) && !files.has(line));
  if (missing.length === 0) return null;
  const shown = missing.slice(0, 12).join(", ");
  return missing.length > 12 ? `${shown}, and ${missing.length - 12} more` : shown;
});

const onDisk = Effect.fnUntraced(function* (root: string, rel: string): Effect.fn.Return<boolean, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const path = join(root, rel);
  if (yield* fs.exists(path)) return true;
  if (yield* fs.exists(`${path}.md`)) return true;
  if (yield* fs.exists(`${path}.mdx`)) return true;
  if (yield* fs.exists(join(path, "README.md"))) return true;
  return false;
});

const readTextCapped = Effect.fnUntraced(function* (root: string, rel: string): Effect.fn.Return<string | null, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const path = join(root, rel);
  const text = yield* fs.readText(path).pipe(Effect.catch(() => Effect.succeed("")));
  if (text.length > MAX_BYTES) return null;
  return text;
});

type Loaded = {
  readonly copies: DecisionCopy[];
  readonly docs: DocCopy[];
  readonly mentions: Map<string, Mention[]>;
  readonly files: Set<string>;
};

const loadRepo = Effect.fnUntraced(function* (name: RepoName, root: string): Effect.fn.Return<Loaded, CannotRun, "naive/VentureFs"> {
  const files = yield* listFiles(root);
  const loaded: Loaded = { copies: [], docs: [], mentions: new Map(), files: new Set(files) };
  for (const rel of files) {
    const decisionFile = baseName(rel) === "decisions.json" || /^EE-\d+\.json$/.test(baseName(rel)) || rel.endsWith(".decision.json");
    const docFile = wantDoc(rel);
    if (!decisionFile && !docFile) continue;
    const text = yield* readTextCapped(root, rel);
    if (text === null || text === "") continue;
    if (decisionFile && rel.endsWith(".json")) {
      const parsed = parseJson(text);
      for (const raw of collectDecisions(parsed)) {
        loaded.copies.push({ repo: name, path: rel, id: raw.id, status: raw.status, date: raw.date, text: raw.text, hash: recordHash(raw) });
      }
      for (const id of eeHits(text)) {
        const list = loaded.mentions.get(id) ?? [];
        list.push({ repo: name, path: rel });
        loaded.mentions.set(id, list);
      }
    }
    if (docFile) {
      loaded.docs.push({
        repo: name,
        path: rel,
        logical: logicalPath(rel),
        title: titleOf(rel, text),
        date: dateOf(rel, text),
        hash: sha256(text),
        text,
      });
      if (!rel.split("/").includes("preserved")) {
        for (const id of eeHits(text)) {
          const list = loaded.mentions.get(id) ?? [];
          list.push({ repo: name, path: rel });
          loaded.mentions.set(id, list);
        }
      }
    }
  }
  return loaded;
});

const docPull = (path: string): boolean =>
  /^EE-\d+\.json$/.test(baseName(path))
  || /(^|\/)docs\/(design|decisions|master|memory|reviews|research|inventory)\//.test(path);

const openPulls = Effect.fnUntraced(function* (): Effect.fn.Return<{ pulls: Pull[]; error: string | null }, CannotRun | Refused, "naive/NaiveProcess"> {
  const proc = yield* NaiveProcess;
  const result = yield* proc.run({
    feature: "doc inventory",
    command: "gh",
    args: ["pr", "list", "--repo", "tchjhnsn/Naive", "--state", "open", "--limit", "200", "--json", "number,title,url,headRefOid,files"],
  });
  if (result.status !== 0) return { pulls: [], error: norm(result.stderr || result.stdout).slice(0, 300) || `gh exited ${result.status}` };
  const parsed = parseJson(result.stdout);
  if (!Array.isArray(parsed)) return { pulls: [], error: "gh did not return a JSON array" };
  const pulls: Pull[] = [];
  for (const item of parsed) {
    if (!isRecord(item) || typeof item.number !== "number" || typeof item.title !== "string") continue;
    const url = typeof item.url === "string" ? item.url : `https://github.com/tchjhnsn/Naive/pull/${item.number}`;
    const sha = typeof item.headRefOid === "string" ? item.headRefOid : "";
    const files: string[] = [];
    if (Array.isArray(item.files)) {
      for (const file of item.files) {
        if (!isRecord(file) || typeof file.path !== "string") continue;
        const path = file.path;
        if (docPull(path)) files.push(path);
      }
    }
    if (files.length === 0) continue;
    files.sort();
    pulls.push({ number: item.number, title: item.title, url, sha, files });
  }
  pulls.sort((a, b) => b.number - a.number);
  return { pulls, error: null };
});

const candidateRoots = (name: RepoName, naiveRoot: string): string[] => {
  const fromFlag = flag(`--${name.toLowerCase()}`);
  if (fromFlag) return [fromFlag];
  if (name === "Naive") return [naiveRoot];
  return [join("/tmp/inventory-repos", name), join(naiveRoot, "..", name)];
};

const inventory = Effect.fnUntraced(function* (): Effect.fn.Return<void, CannotRun | Refused, "naive/VentureFs" | "naive/NaiveProcess"> {
  const fs = yield* VentureFs;
  const naiveRoot = flag("--naive") ?? fileURLToPath(new URL("..", import.meta.url));
  const checkLinks = process.argv.includes("--check-links");
  const checkPage = process.argv.includes("--check");
  if (checkLinks || checkPage) yield* reportArchitectureLinks(naiveRoot);
  if (checkLinks && !checkPage) return;
  const reports: RepoReport[] = [];
  const copies: DecisionCopy[] = [];
  const docs: DocCopy[] = [];
  const mentions = new Map<string, Mention[]>();
  const staleRepo: StaleHit[] = [];
  const staleLinks: StaleLink[] = [];
  for (const name of REPOS) {
    const options = candidateRoots(name, naiveRoot);
    let root = options[0] ?? "";
    let found = false;
    for (const option of options) {
      const stat = yield* fs.stat(option);
      if (stat?.isDirectory) { root = option; found = true; break; }
    }
    if (!found) {
      reports.push({ name, root, head: null, sparse: null, error: "the checkout is not there", filesRead: 0 });
      continue;
    }
    const head = yield* gitHead(root);
    const loaded = yield* loadRepo(name, root);
    const sparse = yield* unreadDocs(root, loaded.files);
    copies.push(...loaded.copies);
    docs.push(...loaded.docs);
    for (const [id, list] of loaded.mentions) {
      const have = mentions.get(id) ?? [];
      have.push(...list);
      mentions.set(id, have);
    }
    for (const doc of loaded.docs) {
      if (doc.path.split("/").includes("preserved")) continue;
      staleRepo.push(...staleRepoHits(name, doc.path, doc.text));
      for (const target of linkTargets(doc.text)) {
        const rel = resolveLink(doc.path, target);
        if (rel === null) continue;
        if (rel.startsWith("..") || !(yield* onDisk(root, rel))) staleLinks.push({ repo: name, path: doc.path, target });
      }
    }
    reports.push({ name, root, head, sparse, error: null, filesRead: loaded.files.size });
  }
  const pulls = yield* openPulls();
  const page = renderInventory({
    repos: reports,
    rows: decisionRows(copies),
    topics: docTopics(docs),
    mentions,
    staleRepo,
    staleLinks,
    pulls: pulls.pulls,
    pullError: pulls.error,
  });
  const file = join(naiveRoot, flag("--out") ?? PAGE);
  if (process.argv.includes("--check")) {
    const committed = (yield* fs.exists(file))
      ? yield* fs.readText(file).pipe(Effect.mapError((e) => new CannotRun({ message: `cannot read ${PAGE}`, cause: e })))
      : "";
    if (stablePage(committed) !== stablePage(page)) return yield* new CannotRun({ message: `${PAGE} is stale. Regenerate it with node scripts/doc-inventory.ts` });
    yield* out(`${PAGE} matches this render`);
    return;
  }
  yield* fs.writeText(file, page).pipe(Effect.mapError((e) => new CannotRun({ message: `cannot write ${PAGE}`, cause: e })));
  yield* out(`wrote ${PAGE}`);
});

if (import.meta.url === `file://${process.argv[1]}`) {
  await runMain(inventory());
}
