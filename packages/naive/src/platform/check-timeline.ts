// Checks a venture's timeline (EE-300, row 6). Every provenance line decodes to events, a line with no `events`
// through the blob it names or, when that blob was never stored, through the record as it stands. The record's
// bytes are the state it claims. A last line whose hash is the file's is explained by the log. A last line whose
// blob is gone is a baseline of the record as it stands. A record whose bytes changed after its last line was
// written outside the router, which is a warning as check-provenance's is, because git holds that history.
// A broken chain or a line that does not decode is an error. The judge log and the run log are checked as chains: a line
// written before the chain is left as it is, and a line rewritten after the chain began fails.
// A sequence number is one place on the timeline, so the same number in two journals is an error. The ledgers
// count too: every detector's ledger (`governance/detectors/<id>.trials.jsonl`) and every recipe's experiment log
// (`<pattern>.experiments.jsonl`). Their chains are check-detectors' and check-recipes' to check.
//
//   node packages/naive/src/platform/check-timeline.ts <workspace or venture dir>

import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { blobFile } from "../core/blobs.ts";
import { isVentureDir, ventureFile } from "../core/venture-paths.ts";
import { checkRunChain, type RunLine } from "./run-chain.ts";
import { decodeProvenance, journalFile, JOURNALS, type JournalId } from "./graph/timeline.ts";
import type { Sha } from "./graph/machine.ts";

export interface TimelineReport {
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  readonly ventures: number;
  readonly lines: number;
  readonly explained: number;
  readonly baseline: number;
}

const sha256 = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");

const parseLive = (bytes: Buffer): unknown => {
  const text = bytes.toString("utf8");
  try { return JSON.parse(text) as unknown; }
  catch { return text; }
};

const same = (a: unknown, b: unknown): boolean => {
  if (a === b) return true;
  try { return JSON.stringify(a) === JSON.stringify(b); }
  catch { return false; }
};

/** Folders a ledger never sits in: installed code, git, and the store's own internals. */
const NOT_LEDGERS = new Set(["node_modules", ".git", "blobs", "_eval", "durable-runs"]);
/** Every ledger file under the venture, as [journal, path relative to it]. */
const ledgerFiles = (root: string, d = root): [JournalId, string][] => readdirSync(d, { withFileTypes: true }).flatMap((e): [JournalId, string][] => {
  if (NOT_LEDGERS.has(e.name)) return [];
  const path = join(d, e.name);
  if (e.isDirectory()) return existsSync(join(path, "venture.json")) ? [] : ledgerFiles(root, path);
  const rel = path.slice(root.length + 1);
  if (e.name.endsWith(".trials.jsonl")) return [["detection", rel]];
  if (e.name.endsWith(".experiments.jsonl")) return [["experiments", rel]];
  return [];
});

const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.name === "node_modules" || e.name.startsWith(".") ? [] : e.isDirectory() ? walk(join(d, e.name)) : e.name === "venture.json" ? [d] : []);

/** A file's text, or null when there is none to read. */
const textOf = (path: string): string | null => {
  try { return readFileSync(path, "utf8"); }
  catch { return null; }
};

const chainErrors = (id: string, journal: JournalId, path: string): string[] => {
  const whole = textOf(path);
  if (whole === null) return [];
  const lines: RunLine[] = [];
  for (const [i, text] of whole.split("\n").entries()) {
    if (!text.trim()) continue;
    try { lines.push(JSON.parse(text) as RunLine); }
    catch { return [`${id} ${journal}:${i + 1}: not JSON`]; }
  }
  const verdict = checkRunChain(lines);
  return verdict.ok ? [] : verdict.breaks.map((b) => `${id} ${journal}:${b.line}: ${b.why}`);
};

/** One venture. `explained` lines hash to the record. `baseline` lines name bytes the store does not hold, so the record as it stands is the observation. */
export function checkVenture(dir: string): Omit<TimelineReport, "ventures"> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const id = (() => { try { return (JSON.parse(readFileSync(ventureFile(dir, "venture.json"), "utf8")) as { id?: string }).id ?? dir; } catch { return dir; } })();
  const log = ventureFile(dir, "provenance.jsonl");
  let lines = 0, explained = 0, baseline = 0;
  if (existsSync(log)) {
    const raw = readFileSync(log, "utf8").split("\n").filter((l) => l.trim());
    const last = new Map<string, { payload: unknown; fromLog: boolean }>();
    raw.forEach((text, i) => {
      const where = `${id}/provenance.jsonl:${i + 1}`;
      let line: Record<string, unknown>;
      try { line = JSON.parse(text) as Record<string, unknown>; }
      catch { errors.push(`${where}: not JSON`); return; }
      lines++;
      const entity = typeof line.entity === "string" ? line.entity : "";
      const file = entity ? ventureFile(dir, entity) : "";
      const liveBytes = file && existsSync(file) ? readFileSync(file) : null;
      const live = liveBytes ? parseLive(liveBytes) : undefined;
      const logged = typeof line.sha256 === "string" ? line.sha256 : null;
      const fileHash = liveBytes ? sha256(liveBytes) : null;
      const blobs = (sha: Sha): unknown | null => {
        if (logged === sha && fileHash === sha && live !== undefined) return live;
        let bytes: Buffer;
        try { bytes = readFileSync(blobFile(dir, sha)); }
        catch { return null; }
        if (sha256(bytes) !== sha) { errors.push(`${where}: the blob ${sha} does not hash to its name`); return null; }
        return parseLive(bytes);
      };
      const decoded = decodeProvenance(line, blobs, live);
      if (decoded.ok === false) { errors.push(`${where}: ${decoded.why}`); return; }
      const payload = decoded.value[0]?.payload;
      if (entity) last.set(entity, { payload, fromLog: fileHash !== null && fileHash === logged });
    });
    for (const [entity, held] of last) {
      const file = ventureFile(dir, entity);
      if (!existsSync(file)) { errors.push(`${id}: ${entity} is named by the log and is not in the venture`); continue; }
      const live = parseLive(readFileSync(file));
      if (held.fromLog) explained++;
      else if (same(held.payload, live)) baseline++;
      else warnings.push(`${id}: ${entity} changed outside the router since its last line; git holds that history`);
    }
    errors.push(...chainErrors(id, "provenance", log));
  }
  for (const journal of ["judge", "runs"] as const) {
    const path = journalFile(dir, journal);
    if (path) errors.push(...chainErrors(id, journal, path));
  }
  const seen = new Map<number, string>();
  const files: [string, string][] = [];
  for (const journal of JOURNALS) {
    const path = journalFile(dir, journal);
    if (path) files.push([journal, path]);
  }
  for (const [journal, rel] of ledgerFiles(dir)) files.push([`${journal} ${rel}`, join(dir, rel)]);
  for (const [journal, path] of files) {
    for (const [i, text] of (textOf(path) ?? "").split("\n").entries()) {
      if (!text.trim()) continue;
      let line: Record<string, unknown>;
      try { line = JSON.parse(text) as Record<string, unknown>; }
      catch { continue; }
      if (typeof line.seq !== "number") continue;
      const where = `${journal}:${i + 1}`;
      const prior = seen.get(line.seq);
      if (prior !== undefined) errors.push(`${id}: sequence ${line.seq} is on ${prior} and on ${where}`);
      else seen.set(line.seq, where);
    }
  }
  return { errors, warnings, lines, explained, baseline };
}

/** Every venture under `dir`, including `dir` itself when it is one. */
export function checkTree(dir: string): TimelineReport {
  const roots = isVentureDir(dir) ? [dir] : walk(dir);
  const all = roots.map(checkVenture);
  return {
    errors: all.flatMap((r) => r.errors),
    warnings: all.flatMap((r) => r.warnings),
    ventures: roots.length,
    lines: all.reduce((n, r) => n + r.lines, 0),
    explained: all.reduce((n, r) => n + r.explained, 0),
    baseline: all.reduce((n, r) => n + r.baseline, 0),
  };
}

export function reportText(r: TimelineReport): string {
  const head = `timeline: ${r.ventures} ventures, ${r.lines} provenance lines, ${r.explained} records explained by the log, ${r.baseline} baseline`;
  return r.errors.length ? `${head}; ${r.errors.length} errors` : `${head}; chains hold`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  if (!dir) { console.error("usage: node packages/naive/src/platform/check-timeline.ts <workspace or venture dir>"); process.exit(2); }
  const report = checkTree(dir);
  for (const w of report.warnings) console.warn(`warning: ${w}`);
  for (const e of report.errors) console.error(e);
  console.log(`${report.errors.length ? "FAIL" : "pass"}  ${reportText(report)}`);
  process.exit(report.errors.length ? 1 : 0);
}
