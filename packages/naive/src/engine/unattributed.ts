#!/usr/bin/env node
// Unattributed record changes (docs/design/AGENT_STACK_2026-12-01.md section 12, tier 0). On a laptop anything that
// can write the business folder can change a record without the router, and Naive only learns of it when the bytes
// no longer match the record's last provenance line. This finds every such record and turns each into a decision a
// person settles at once: adopt the change as their own edit, or restore the last version the log recorded.
//
// The rule it serves: anyone reads the folder, a person may write it, and an agent writes only through the router.
// A person's direct edit is welcome, so it is adopted, not refused; an agent's is caught here and undone or owned.
//
//   naive watch [--once] [--list] [--every <duration>] [--json]
//   node packages/naive/src/engine/unattributed.ts <venture dir> [--once] [--list] [--every <duration>] [--json]
//
// --list reports and writes nothing. --once reports and files the decisions once. With neither it does that now and
// again every --every (one minute by default) until it is stopped.
//
// A record is a JSON file the data model calls a record (pathKind), outside held drafts, hidden folders, _eval/ and
// _private/. Records that are not JSON (a Markdown passage, a research program, a recipe) are not checked: init and
// the research programs copy some of them in without a provenance line, so they would all read as unattributed
// (not built). Its state is close to EE-227's rule (proofOfFile in packages/naive/src/engine/phase-proof.ts) but
// counts the last line naming the file whatever its activity: changed when its bytes differ from it, unrecorded when
// no line names it. Each unattributed JSON record gets one
// open decision, unattributed-<path>-<first 8 of its sha256>, drafted by the framework, with up to two EE-211
// candidates, each a whole body: adopt (the bytes as they stand, when they are JSON) and restore (the bytes of the
// last line naming the file from the blob store, when it holds them). A person decides and runs mentura merge, which writes
// the chosen body through the decision door with a provenance line in their name, so the record is proven again.
// A rerun files nothing it already filed, in any status; a record that changes again gets a new decision, because
// its sha256 is part of the id.
// A business with no provenance log is refused: adopt its records first with mentura baseline.

import { createHash } from "node:crypto";
import { Duration, Effect, Schedule } from "effect";
import { CannotRun, Refused, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { readBlob } from "../core/blobs.ts";
import { entriesEffect, type Entry } from "../core/provenance.ts";
import { logicalFiles, ventureFile } from "../core/venture-paths.ts";
import { pathKind } from "../records/index.ts";
import { nowIso } from "../platform/clock.ts";
import { addCandidate, decisionFile, propose, recordOf } from "./decisions.ts";

/** The framework names itself as the drafter of every decision it files here. */
export const DRAFTER = "naive-watch";
const SKIP = /(^|\/)(\.[^/]*|_drafts|_eval|_private|node_modules)(\/|$)/;
const sha = (b: Buffer | string): string => createHash("sha256").update(b).digest("hex");

/** One record whose bytes no provenance line explains. */
export type Unattributed = {
  readonly file: string;
  readonly state: "changed" | "unrecorded";
  readonly sha256: string;
  readonly why: string;
  /** The last provenance line naming the file, when there is one. */
  readonly last: { readonly sha256: string; readonly at: string; readonly activity: string; readonly by: string } | null;
};

/** The id of the decision for one unattributed record. Pure. */
export function decisionId(file: string, sha256: string): string {
  const slug = file.toLowerCase().replace(/\.json$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");
  return `unattributed-${slug || "record"}-${sha256.slice(0, 8)}`;
}

/** Which of these files no provenance line explains. Pure: the files with their hashes, and the log. */
export function findUnattributed(files: readonly { file: string; sha256: string }[], lines: readonly Entry[]): Unattributed[] {
  const out: Unattributed[] = [];
  for (const f of files) {
    // The last line that names the file, whatever its activity: a gate-held draft names its drafts path, so a line on
    // the live path put these bytes down (the decision door logs a proposal on the live file as draft, and a
    // framework writer logs a new derived record as create, neither of which phase-proof's SETTLES counts).
    const last = [...lines].reverse().find((l) => l.entity === f.file && l.sha256);
    if (last && last.sha256 === f.sha256) continue;
    out.push({
      file: f.file,
      state: last ? "changed" : "unrecorded",
      sha256: f.sha256,
      why: last ? `${f.file} differs from its last recorded ${last.activity} (${last.at}), so it was changed outside the router since` : `${f.file} has no line in the provenance log, so it was written outside the router`,
      last: last?.sha256 ? { sha256: last.sha256, at: last.at, activity: last.activity, by: last.agent?.id ?? last.agent?.kind ?? "someone" } : null,
    });
  }
  return out;
}

/** The records of a business, by logical path, that the scan reads. */
export function recordFilesOf(dir: string): string[] {
  return logicalFiles(dir).filter((f) => f.endsWith(".json") && !SKIP.test(f) && kindOf(f) === "record").sort();
}

const kindOf = (f: string): string | null => { try { return pathKind(f); } catch { return null; } };

/** What one scan found, and what it filed. */
export type WatchReport = {
  readonly checked: number;
  readonly unattributed: readonly (Unattributed & { readonly decision: string | null; readonly filed: boolean; readonly note: string })[];
};

/** Reads every record of the business and returns the ones no provenance line explains. */
export const scan = Effect.fn("scan")(function* (dir: string): Effect.fn.Return<{ checked: number; found: Unattributed[] }, NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  if (!(yield* fs.exists(ventureFile(dir, "venture.json")))) return yield* new CannotRun({ message: `${dir} has no venture.json` });
  const lines = yield* entriesEffect(dir);
  if (!lines.length) return yield* new Refused({ rule: "unattributed", message: `${dir} has no provenance log, so every record would read as unattributed: adopt them first with mentura baseline --venture <id> --as person` });
  const files: { file: string; sha256: string }[] = [];
  for (const file of recordFilesOf(dir)) files.push({ file, sha256: sha(yield* fs.readBytes(ventureFile(dir, file))) });
  return { checked: files.length, found: findUnattributed(files, lines) };
});

const parse = (b: Buffer | string | null): Record<string, unknown> | null => {
  if (b === null) return null;
  try { const v: unknown = JSON.parse(String(b)); return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null; } catch { return null; }
};

/** Scans, and unless list is set files one decision per unattributed JSON record not filed before. */
export const watchOnce = Effect.fn("watchOnce")(function* (dir: string, { list = false, via = "cli" }: { list?: boolean; via?: string } = {}): Effect.fn.Return<WatchReport, NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const { checked, found } = yield* scan(dir);
  const out: WatchReport["unattributed"][number][] = [];
  for (const u of found) {
    const id = decisionId(u.file, u.sha256);
    if (decisionFile(dir, id)) { out.push({ ...u, decision: id, filed: false, note: `${id} is already filed, so it is left as it is` }); continue; }
    const now = parse(yield* fs.readBytes(ventureFile(dir, u.file)));
    const before = u.last ? parse(readBlob(dir, u.last.sha256)) : null;
    if (!now && !before) { out.push({ ...u, decision: null, filed: false, note: "neither its bytes nor a stored version parse as a JSON object, so there is nothing to adopt or restore" }); continue; }
    if (list) { out.push({ ...u, decision: id, filed: false, note: "listed only (--list)" }); continue; }
    const filed = yield* Effect.sync(() => propose(dir, {
      id,
      question: `${u.file} ${u.state === "changed" ? "was changed" : "was written"} outside the router and no provenance line says who did it: adopt the change as your edit, or restore the last recorded version?`,
      decides: { record: recordOf(u.file) ?? undefined, path: u.file },
      note: `${u.why}. Found ${nowIso()}. A person decides and runs mentura merge ${id} --by <your name>, which writes the chosen version with a provenance line in your name.`,
    }, { agentId: DRAFTER, via, framework: true }));
    if (!filed.ok) return yield* new Refused({ rule: "unattributed", message: filed.error });
    if (now) {
      const a = yield* Effect.sync(() => addCandidate(dir, id, { id: "adopt", label: `Adopt the change to ${u.file} as my edit`.slice(0, 200), why: "The change is one a person made or stands behind, so it is kept and recorded in their name.", body: now, file: u.file }, { agentId: DRAFTER, via }));
      if (!a.ok) return yield* new Refused({ rule: "unattributed", message: a.error });
    }
    if (before && u.last) {
      const r = yield* Effect.sync(() => addCandidate(dir, id, { id: "restore", label: `Restore ${u.file} to its ${u.last?.activity} of ${u.last?.at}`.slice(0, 200), why: `Nobody stands behind the change, so the version ${u.last?.by} last recorded is written back.`, body: before, file: u.file }, { agentId: DRAFTER, via }));
      if (!r.ok) return yield* new Refused({ rule: "unattributed", message: r.error });
    }
    out.push({ ...u, decision: id, filed: true, note: `filed ${id}${now ? "" : " (restore only: its bytes are not a JSON object)"}${before ? "" : " (adopt only: no recorded version to restore)"}` });
  }
  return { checked, unattributed: out };
});

/**
 * Scans now and then every `every`, until stopped. A scan that fails is reported and the watch goes on.
 *
 * `before` runs ahead of each scan, on every tick: a surface that turns a person's own edits into recorded writes
 * (the business folder's read-back, in `packages/naive/src/interfaces/watch-folders.ts`) registers it here, so an
 * edit made while the watch runs is a write in that person's name before the scan could count it as a change nobody
 * explains. The engine names no surface, which is why the step is handed in rather than imported. A step that fails
 * is reported as a scan's failure is, and the scan still runs.
 */
export const watch = <R = never>(dir: string, every: Duration.Input, report: (r: WatchReport | string) => void, before?: Effect.Effect<unknown, NaiveError, R>): Effect.Effect<void, never, "naive/VentureFs" | R> =>
  (before ? before.pipe(Effect.catch((e: NaiveError) => Effect.sync(() => report(e.message)))) : Effect.void).pipe(
    Effect.andThen(watchOnce(dir)),
    Effect.match({ onFailure: (e) => report(e.message), onSuccess: report }),
    Effect.repeat(Schedule.spaced(every)),
    Effect.asVoid,
  );

const print = (r: WatchReport): void => {
  for (const u of r.unattributed) console.log(`${u.state === "changed" ? "changed   " : "unrecorded"}  ${u.file}: ${u.note}`);
  console.log(`${r.checked} records checked: ${r.unattributed.length ? `${r.unattributed.length} unattributed, ${r.unattributed.filter((u) => u.filed).length} filed for a person` : "every one matches its provenance"}.`);
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const flag = (name: string): string | undefined => { const i = argv.indexOf(name); return i < 0 ? undefined : argv[i + 1]; };
  const [dir] = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--every");
  const json = argv.includes("--json");
  await runMain(Effect.gen(function* () {
    if (!dir) return yield* new CannotRun({ message: "usage: node packages/naive/src/engine/unattributed.ts <venture dir> [--once] [--list] [--every <duration>] [--json]" });
    if (argv.includes("--once") || argv.includes("--list")) {
      const r = yield* watchOnce(dir, { list: argv.includes("--list") });
      if (json) console.log(JSON.stringify(r, null, 2)); else print(r);
      process.exitCode = r.unattributed.length ? 1 : 0;
      return;
    }
    const every = yield* Effect.fromOption(Duration.fromInput((flag("--every") ?? "1 minute") as Duration.Input)).pipe(Effect.mapError(() => new CannotRun({ message: `--every takes a duration such as "30 seconds" or "5 minutes"` })));
    yield* watch(dir, every, (r) => {
      const t = nowIso();
      if (typeof r === "string") console.error(`${t} ${r}`);
      else if (json) console.log(JSON.stringify({ at: t, ...r }));
      else for (const u of r.unattributed.filter((x) => x.filed)) console.log(`${t} ${u.file}: ${u.note}`);
    });
  }));
}
