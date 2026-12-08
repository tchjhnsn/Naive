// The seam sensors (docs/design/LEAD_AGENTS_2026-11-08.md, "Seam detectors", build plan item 6). A seam is where two
// functions' records should agree and can drift. Each seam is a detector (docs/design/SIGNAL_DETECTION_2026-11-07.md)
// whose sensor is a small check here: a pure function over the records of both functions that scores each subject (a
// record on either side) by how many ways it disagrees with the other side. No model, no network, no write.
//
//   node packages/naive/src/checks/check-seams.ts <venture dir> [--json]
//
// Built, one seam:
//   seam-tools-spend (it and finance): IT's connection records (it/connections/<id>.json) against the spend register
//   (finance/spend/<id>.json). A connection scores one when it is connected and no active spend line pays for it
//   (names it in connection). An active spend line scores one when it names a connection that does not exist or is
//   revoked, and one more when its approval names no connection record, the IT record the access matrix makes
//   the system of record for approval. A cancelled or cancel-requested line and a declared, failing or revoked
//   connection score nothing for being unpaid.
//
//   The judge may match words the connection field cannot (EE-262): packages/naive/src/engine/spend-match.ts asks
//   whether an active line that names no connection pays for a connected tool no line names, and the seams run passes
//   each sure match here as a link. A linked connection is not unpaid; its line scores one instead, as unlinked-spend,
//   which asks a person to set the line's connection. The sensor stays pure and asks nothing itself: with no links
//   (no judge, no consent, or this command) it is the code rule above.
//
// Not built, each because a record it compares has no record type or no field yet: NOT_BUILT below.
//
// The command prints each subject that disagrees and exits 0: drift is a call for a lead, not a failure. It exits 1
// only when a record cannot be read as JSON with a string id, and 2 on a bad argument. The calls, trials and decisions
// are packages/naive/src/router/orchestration/seams.ts.
//
// Records are read through VentureFs (EE-125): readRecords is the Effect, and recordsIn and sense run it for callers
// that are not Effect yet.

import { Effect } from "effect";
import { isVentureDirEffect } from "../core/venture-paths-effect.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runMain, runSync } from "../core/effect/run.ts";
import type { Connection, SpendRegister } from "../records/types/records.d.ts";
import type { SpendLink } from "../engine/spend-match.ts";
import { isConnected } from "../engine/kinds/connection.ts";

export type FindingCode = "unpaid-connection" | "missing-connection" | "revoked-connection" | "unapproved-spend" | "unlinked-spend";
export type Finding = { code: FindingCode; text: string };
/** One record on either side of a seam, scored: the number of findings is its score. */
export type Subject = { kind: string; id: string; record: string; path: string; score: number; findings: Finding[] };
export type ConnectionFacts = Pick<Connection, "id" | "status">;
export type SpendFacts = Pick<SpendRegister, "id" | "status" | "connection" | "approval">;
export type Seam = {
  /** The detector id, governance/detectors/<id>.json. */
  detector: string;
  title: string;
  functions: [string, string];
  /** The venture folders the sensor reads, one per side. */
  reads: string[];
  /** Reads the records from a venture folder and scores every subject, with the judge's links when it was asked (EE-262). */
  sense: (dir: string, links?: readonly SpendLink[]) => { subjects: Subject[]; problems: string[] };
};

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/**
 * Tools against spend: every connection and every spend line, each with its findings. Pure.
 * @param connections IT's connection records (id and status are read)
 * @param spend the spend register's lines (id, status, connection and approval are read)
 * @param links the judge's sure matches of an unlinked active line to a connection (spend-match.ts), none by default
 */
export function toolsAgainstSpend(connections: readonly ConnectionFacts[], spend: readonly SpendFacts[], links: readonly SpendLink[] = []): Subject[] {
  const byId = new Map(connections.map((c) => [c.id, c]));
  const active = spend.filter((s) => s.status === "active");
  const linked = new Map(links.filter((l) => active.some((s) => s.id === l.spend && !s.connection) && byId.has(l.connection)).map((l) => [l.spend, l]));
  const out: Subject[] = [];
  for (const c of connections) {
    const findings: Finding[] = [];
    if (isConnected(c.status ?? "declared") && !active.some((s) => s.connection === c.id) && ![...linked.values()].some((l) => l.connection === c.id)) {
      findings.push({ code: "unpaid-connection", text: `connection ${c.id} is connected, but no active spend line names it in connection` });
    }
    out.push({ kind: "connection", id: c.id, record: "connection", path: `it/connections/${c.id}.json`, score: findings.length, findings });
  }
  for (const s of spend) {
    const findings: Finding[] = [];
    if (s.status === "active") {
      const c = s.connection ? byId.get(s.connection) : undefined;
      if (s.connection && !c) findings.push({ code: "missing-connection", text: `spend line ${s.id} pays for connection ${s.connection}, which has no record in it/connections` });
      else if (c && (c.status ?? "declared") === "revoked") findings.push({ code: "revoked-connection", text: `spend line ${s.id} is active, but connection ${c.id} is revoked` });
      const l = linked.get(s.id);
      if (l) findings.push({ code: "unlinked-spend", text: `spend line ${s.id} names no connection, and the judge matched it to connection ${l.connection} (${l.p.toFixed(2)}): set its connection if that is right` });
      if (!s.approval) findings.push({ code: "unapproved-spend", text: `spend line ${s.id} is active and cites no approval from an IT record` });
      else if (!byId.has(s.approval)) findings.push({ code: "unapproved-spend", text: `spend line ${s.id} cites approval ${s.approval}, which is not a connection record in it/connections` });
    }
    out.push({ kind: "spend", id: s.id, record: "spend-register", path: `finance/spend/${s.id}.json`, score: findings.length, findings });
  }
  return out;
}

/** Every record in one venture folder (<folder>/<id>.json), read through ventureFile so a structured venture works. */
export const readRecords = Effect.fn("readRecords")(function* (dir: string, folder: string) {
  const fs = yield* VentureFs;
  const at = ventureFile(dir, folder);
  const records: Record<string, unknown>[] = [], problems: string[] = [];
  if (!(yield* fs.exists(at))) return { records, problems };
  for (const f of (yield* fs.list(at)).filter((n) => n.endsWith(".json"))) {
    const read = yield* readJson(`${at}/${f}`).pipe(Effect.result);
    if (read._tag === "Failure") {
      const e = read.failure;
      const why = e._tag === "ParseError" && e.cause instanceof Error ? e.cause.message : e._tag === "IoError" ? `cannot ${e.op}` : e._tag;
      problems.push(`${folder}/${f}: not JSON (${why})`);
      continue;
    }
    const r = read.success;
    if (isObj(r) && typeof r.id === "string") records.push(r);
    else problems.push(`${folder}/${f}: not a record with a string id`);
  }
  return { records, problems };
});

/** readRecords run on the disk, for callers that are not Effect yet. */
export function recordsIn(dir: string, folder: string): { records: Record<string, unknown>[]; problems: string[] } {
  return runSync(readRecords(dir, folder));
}

const str = (x: unknown): string | undefined => (typeof x === "string" ? x : undefined);

/** The seams that are built, by detector id. */
export const SEAMS: readonly Seam[] = [
  {
    detector: "seam-tools-spend",
    title: "Tools against spend",
    functions: ["it", "finance"],
    reads: ["it/connections", "finance/spend"],
    sense(dir, links = []) {
      const c = recordsIn(dir, "it/connections"), s = recordsIn(dir, "finance/spend");
      const connections = c.records.map((r) => ({ id: String(r.id), status: str(r.status) as ConnectionFacts["status"] }));
      const spend = s.records.map((r) => ({ id: String(r.id), status: str(r.status) as SpendFacts["status"], connection: str(r.connection), approval: str(r.approval) }));
      return { subjects: toolsAgainstSpend(connections, spend, links), problems: [...c.problems, ...s.problems] };
    },
  },
];

/** The seams the lead agents design names that are not built, and the record or field each one is missing. */
export const NOT_BUILT: readonly { seam: string; functions: [string, string]; lead: string; missing: string }[] = [
  { seam: "Headcount against runway", functions: ["human-capital", "finance"], lead: "finance-lead", missing: "a cost per role in the team plan (people/team-plan has open roles and money/_summary has runway_months, but no record says what an open role costs)" },
  { seam: "Discounts against the price", functions: ["marketing-and-sales", "finance"], lead: "finance-lead", missing: "a sales deal record with its discount, to compare with validation-pricing (deals/<id>.json is a fund's investment pipeline, not a sales deal)" },
  { seam: "Promised against planned", functions: ["marketing-and-sales", "products"], lead: "growth-lead or product-lead, by measure", missing: "a sales deal record with its promises, and a product roadmap record" },
  { seam: "Pipeline against focus", functions: ["marketing-and-sales", "strategy"], lead: "strategy-lead", missing: "a sales deal record with its segment, to compare with the ICP primary" },
  { seam: "Claims against approved claims", functions: ["marketing-and-sales", "risk-and-compliance"], lead: "growth-lead", missing: "an approved claims record" },
];

/** Scores every built seam for one venture. */
export function sense(dir: string): { seam: Seam; subjects: Subject[]; problems: string[] }[] {
  return SEAMS.map((seam) => ({ seam, ...seam.sense(dir) }));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith("--"));
  const main = Effect.gen(function* () {
    const fs = yield* VentureFs;
    if (!dir || !(yield* isVentureDirEffect(dir))) {
      return yield* Effect.fail(new CannotRun({ message: "usage: node packages/naive/src/checks/check-seams.ts <venture dir> [--json]" }));
    }
    return sense(dir);
  });
  await runMain(Effect.map(main, (out) => {
    const problems = out.flatMap((s) => s.problems);
    if (args.includes("--json")) {
      console.log(JSON.stringify({ seams: out.map((s) => ({ detector: s.seam.detector, functions: s.seam.functions, subjects: s.subjects.filter((x) => x.score > 0), clean: s.subjects.filter((x) => x.score === 0).length, problems: s.problems })), not_built: NOT_BUILT }, null, 2));
    } else {
      for (const s of out) {
        const drift = s.subjects.filter((x) => x.score > 0);
        console.log(`${s.seam.detector} (${s.seam.functions.join(" and ")}): ${drift.length} disagree, ${s.subjects.length - drift.length} clean`);
        for (const x of drift) for (const f of x.findings) console.log(`  ${x.path}: ${f.text}`);
        for (const p of s.problems) console.log(`  problem: ${p}`);
      }
      for (const n of NOT_BUILT) console.log(`not built: ${n.seam} (${n.functions.join(" and ")}): missing ${n.missing}`);
    }
    process.exitCode = problems.length ? 1 : 0;
  }));
}
