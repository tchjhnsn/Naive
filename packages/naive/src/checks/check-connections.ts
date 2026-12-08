// Checks the capability cluster catalog and each venture's connections (docs/design/LEAD_AGENTS_2026-11-08.md,
// "Capability clusters and connections", build plan item 7).
//
//   node packages/naive/src/checks/check-connections.ts [<workspace or venture dir>]
//
// The catalog, packages/naive/src/functions/it/capability-clusters.json, always: it matches its schema (which allows
// no vendor field), its gap kind and cluster ids are unique, every function it names is an id in
// packages/naive/src/functions/departments.json, and every gap a cluster names is one of its gap kinds.
//
// Each venture's it/connections/<id>.json, when a folder is given. A connection fails when:
//   - it is not JSON, does not match connection.schema.json, or its id is not its file name;
//   - its cluster is not in the catalog, or its integration is not an integration id in any layer's
//     tooling/integrations.json;
//   - a send, payment or signature action names no approval class, or a class other than the one it needs
//     (APPROVAL_CLASS: public-commitment, spend-money and legal-or-terms), or any action names a class that the
//     venture's governance/decision-rights.json (else Naive's template) does not define;
//   - it claims authority (authoritative_for) without naming its source, names a source the venture's
//     knowledge/sources.json does not list, or claims a record or field that the source map does not give to that
//     source: the rule resolve.ts picks for it must exist, must not tie, and must name the connection's source as its
//     system of record. A connection points at the source map; it never overrides it.
//   - an endpoint's host is not a hostname, the same host, port and protocol is listed twice, or protocol http
//     names anything but localhost (EE-304). A scheme or a path fails the schema before these rules run.
//   - its status is not one of the states of the connection kind (packages/naive/src/engine/kinds/connection.ts,
//     EE-310): declared, connected, failing or revoked. The states live there, so this check holds no word list of
//     its own, and the summary counts the connected ones, the only ones a worker's sandbox policy may name.
// It does not connect to anything: the app's connectors act, and a connector being present is not permission to act.
//
// It also reports the tools a business is missing (EE-311), and never fails on one: for each role acting in the
// business, every tool its role.json requires (or its function's clusters derive) that no connection it may reach
// answers. The roles are the `<function>-agent` of each function venture.json departments lists, each role the
// business keeps a permission record for, and the role of each of its digital workers, so a role that does no work
// here is not reported. The sentences are `toolGaps` in packages/naive/src/engine/role-tools.ts, the same ones an
// agent's brief carries. They are a report because a business works in records until it connects a tool: the gate
// that refuses the work is the capability registry and the prerequisites lock, not this check.
//
// It reads files through VentureFs (EE-125). Findings exit 1; a folder that does not exist, or a departments.json that
// cannot be read, exits 2.

import { join } from "node:path";
import { Effect } from "effect";
import { isVentureDirEffect } from "../core/venture-paths-effect.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe, runMain, runSync } from "../core/effect/run.ts";
import { validateValue } from "../records/validate.ts";
import type { CapabilityCluster, Connection } from "../records/types/records.d.ts";
import { LOCAL, MAP } from "../store/connectors/index.ts";
import { resolve } from "../store/connectors/resolve.ts";
import { APPROVAL_CLASS } from "../engine/generators/connection.ts";
import { STATUSES, isConnected, statusOf } from "../engine/kinds/connection.ts";
import { toolingOf } from "../engine/permissions.ts";
import { readConnections, toolFills, toolGaps, toolReach, toolsOf } from "../engine/role-tools.ts";

// EE_ROOT points the catalog checks at another copy of the repository (used by check-connections-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const CATALOG = "packages/naive/src/functions/it/capability-clusters.json";
const DEPARTMENTS = "packages/naive/src/functions/departments.json";
const CONNECTIONS = "it/connections";

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const schemaErrors = (schema: string, value: unknown): string[] => {
  const v = validateValue(schema, value);
  return v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l));
};
const ids = (v: unknown, key: string): string[] =>
  isObject(v) && Array.isArray(v[key]) ? v[key].flatMap((x: unknown) => (isObject(x) && typeof x.id === "string" ? [x.id] : [])) : [];

/** What a connection is checked against from the repository: the catalog's cluster ids and every layer's integration ids. */
export type Known = { clusters: Set<string>; integrations: Set<string> };

/** Reads and checks the catalog, and gathers the integration ids every layer lists. */
export const readCatalog = Effect.gen(function* () {
  const fs = yield* VentureFs;
  const errors: string[] = [];
  const deps = yield* readJson(join(root, DEPARTMENTS)).pipe(Effect.mapError((e) => new CannotRun({ message: describe(e), cause: e })));
  const departments = new Set(ids(deps, "departments"));
  const clusters = new Set<string>();
  if (!(yield* fs.exists(join(root, CATALOG)))) errors.push(`${CATALOG}: missing`);
  else {
    const raw = yield* readJson(join(root, CATALOG));
    const bad = schemaErrors("capability-cluster.schema.json", raw);
    for (const e of bad) errors.push(`${CATALOG}: ${e}`);
    if (!bad.length) {
      const cat = raw as CapabilityCluster;
      const kinds = new Set<string>();
      for (const g of cat.gap_kinds) { if (kinds.has(g.id)) errors.push(`${CATALOG}: gap kind ${g.id} is listed twice`); kinds.add(g.id); }
      for (const c of cat.clusters) {
        if (clusters.has(c.id)) errors.push(`${CATALOG}: cluster ${c.id} is listed twice`);
        clusters.add(c.id);
        for (const f of c.functions) if (!departments.has(f)) errors.push(`${CATALOG}: cluster ${c.id} names function ${f}, which is not an id in ${DEPARTMENTS}`);
        for (const g of c.gaps) if (!kinds.has(g)) errors.push(`${CATALOG}: cluster ${c.id} names gap ${g}, which is not one of its gap_kinds`);
      }
    }
  }
  // The integration ids every layer lists.
  const LAYERS = join(root, "packages/naive/src/records/layers");
  const integrations = new Set<string>();
  for (const l of yield* fs.list(LAYERS)) {
    const f = join(LAYERS, l, "tooling/integrations.json");
    if (!(yield* fs.exists(f))) continue;
    const list = yield* readJson(f);
    for (const i of Array.isArray(list) ? list : []) if (isObject(i) && typeof i.id === "string") integrations.add(i.id);
  }
  return { errors, known: { clusters, integrations } satisfies Known };
});

let cached: Known | undefined;
/** The repository's catalog facts, read once on first use, for a caller that passes none. */
const knownFacts = (): Known => (cached ??= runSync(readCatalog).known);

/** The decision classes a venture defines: its own governance/decision-rights.json, else Naive's template. */
const classesOf = Effect.fnUntraced(function* (v: string) {
  const fs = yield* VentureFs;
  const own = ventureFile(v, "governance/decision-rights.json");
  const f = (yield* fs.exists(own)) ? own : join(root, "packages/naive/template/governance/decision-rights.json");
  return new Set(ids(yield* readJson(f), "classes"));
});

const HOST_NAME = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)(?:\.(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?))*$/i;
const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/;

/** A hostname, an IPv4 address, or ::1. A scheme, a path, or a label that starts or ends with a hyphen is not one. */
const isHostname = (host: string): boolean => host.length <= 253 && (HOST_NAME.test(host) || IPV4.test(host) || host === "::1");

const isLocalHost = (host: string): boolean => {
  const name = host.toLowerCase();
  return name === "localhost" || name.endsWith(".localhost") || name === "127.0.0.1" || name === "::1";
};

export function endpointErrors(endpoints: Connection["endpoints"] | undefined): string[] {
  if (!endpoints?.length) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const e of endpoints) {
    const where = `${e.protocol} ${e.host}:${e.port}`;
    if (!isHostname(e.host)) out.push(`endpoint ${where}: host is not a hostname; give a hostname with no scheme and no path`);
    const key = `${e.protocol}|${e.host.toLowerCase()}|${e.port}`;
    if (seen.has(key)) out.push(`endpoint ${where} is listed twice`);
    seen.add(key);
    if (e.protocol === "http" && isHostname(e.host) && !isLocalHost(e.host)) out.push(`endpoint ${where}: http is only for localhost`);
  }
  return out;
}

/** The problems with one connection, read against its venture's source map and decision classes. */
export function connectionErrors(c: Connection, map: unknown, classes: Set<string>, known: Known = knownFacts()): string[] {
  const { clusters, integrations } = known;
  const out: string[] = [];
  // The states are the connection kind's (EE-310), so this check holds no word list of its own. The schema refuses
  // any other word first; a caller that passes a record the schema has not seen hears it here.
  if (c.status !== undefined && statusOf(c.status) === null) out.push(`status ${JSON.stringify(c.status)} is not one of ${STATUSES.join(", ")}, the states of the connection kind: run naive upgrade`);
  if (clusters.size && !clusters.has(c.cluster)) out.push(`cluster ${c.cluster} is not in ${CATALOG}`);
  if (c.integration && !integrations.has(c.integration)) out.push(`integration ${c.integration} is not an integration id in any layer's tooling/integrations.json`);
  for (const a of c.actions) {
    const need = APPROVAL_CLASS[a.kind];
    if (need && !a.approval) out.push(`action ${a.id}: a ${a.kind} names no approval class; it needs ${need}, so a person approves it first`);
    else if (need && a.approval !== need) out.push(`action ${a.id}: a ${a.kind} names approval ${a.approval}; it needs ${need}`);
    if (a.approval && !classes.has(a.approval)) out.push(`action ${a.id}: approval ${a.approval} is not a decision class in governance/decision-rights.json`);
  }
  if (c.authoritative_for.length) {
    const sources = new Set(ids(map, "sources"));
    if (!c.source) out.push(`claims authority over ${c.authoritative_for.length} record field(s) but names no source; name the ${MAP} source it feeds`);
    else if (c.source === LOCAL || !sources.has(c.source)) out.push(`source ${c.source} is not a source in ${MAP}`);
    for (const x of c.authoritative_for) {
      const at = `${x.record}${x.attribute === "*" ? "" : `.${x.attribute}`}`;
      const hit = isObject(map) ? resolve(map, { record: x.record, attribute: x.attribute }) : null;
      if (!hit) { out.push(`claims ${at}, but no rule in ${MAP} names it; the source map, not the connection, says which source masters a field`); continue; }
      if (hit.ties.length) { out.push(`claims ${at}, but the rules in ${MAP} for it tie`); continue; }
      if (c.source && hit.rule.system_of_record !== c.source) out.push(`claims ${at}, which ${MAP} gives to ${hit.rule.system_of_record}, not ${c.source}`);
    }
  }
  for (const e of endpointErrors(c.endpoints)) out.push(e);
  return out;
}

/** One tool a role acting in a business requires that nothing it may reach answers (EE-311). */
export type ToolGap = { venture: string; role: string; why: string };

/** The names of the JSON files in a folder, or none when it is not there. */
const jsonFiles = Effect.fnUntraced(function* (folder: string) {
  const fs = yield* VentureFs;
  if (!(yield* fs.exists(folder))) return [] as string[];
  return (yield* fs.list(folder)).filter((f) => f.endsWith(".json"));
});

/** The roles acting in one business, in a fixed order: its functions' agents, then the roles it configures, then its workers' roles. */
const rolesActingIn = Effect.fnUntraced(function* (v: string, departments: readonly string[]) {
  const out: string[] = [];
  const add = (role: string | null): void => { if (role && !out.includes(role)) out.push(role); };
  for (const f of departments) add(`${f}-agent`);
  const permissions = ventureFile(v, "it/permissions");
  for (const name of yield* jsonFiles(permissions)) add(name.replace(/\.json$/, ""));
  const workers = ventureFile(v, "operations/workers");
  for (const name of yield* jsonFiles(workers)) {
    const raw = yield* readJson(join(workers, name)).pipe(Effect.orElseSucceed((): unknown => null));
    add(isObject(raw) && typeof raw.role === "string" ? raw.role : null);
  }
  return out;
});

/** The functions a business lists in venture.json `departments`, which are plain function ids. */
const departmentsOf = (v: unknown): string[] => {
  const d = isObject(v) ? v["departments"] : null;
  return Array.isArray(d) ? d.filter((x): x is string => typeof x === "string") : [];
};

/** Every tool the roles acting in one business require that nothing they may reach answers. Reports, never fails. */
export const toolGapsIn = Effect.fnUntraced(function* (v: string, id: string) {
  const departments = departmentsOf(yield* readJson(ventureFile(v, "venture.json")).pipe(Effect.orElseSucceed((): unknown => null)));
  const connections = yield* readConnections(v);
  const out: ToolGap[] = [];
  for (const role of yield* rolesActingIn(v, departments)) {
    const reach = toolReach(toolFills(yield* toolsOf(role, v), connections), (yield* toolingOf(v, role)).connections);
    for (const why of toolGaps(role, reach)) out.push({ venture: id, role, why });
  }
  return out;
});

/** Every venture folder at or under d (a folder with a venture.json), skipping node_modules and dot folders. */
const walk = Effect.fnUntraced(function* (d: string): Effect.fn.Return<string[], never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: string[] = (yield* isVentureDirEffect(d)) ? [d] : [];
  const names = yield* fs.list(d).pipe(Effect.orElseSucceed((): string[] => []));
  for (const name of names) {
    if (name === "node_modules" || name.startsWith(".") || !(yield* fs.isDirectory(join(d, name)))) continue;
    out.push(...(yield* walk(join(d, name))));
  }
  return out;
});

/** Checks the catalog and, when dir is given, every connection in every venture under it. */
export const checkConnections = Effect.fn("checkConnections")(function* (dir: string | undefined) {
  const fs = yield* VentureFs;
  const { errors, known } = yield* readCatalog;
  let ventures = 0, connections = 0, connected = 0;
  const gaps: ToolGap[] = [];
  if (dir) {
    if (!(yield* fs.exists(dir))) return yield* Effect.fail(new CannotRun({ message: `no such folder: ${dir}` }));
    for (const v of yield* walk(dir)) {
      ventures++;
      const j = yield* readJson(ventureFile(v, "venture.json")).pipe(Effect.orElseSucceed((): unknown => null));
      const id = isObject(j) && typeof j.id === "string" ? j.id : v;
      gaps.push(...(yield* toolGapsIn(v, id)));
      const folder = ventureFile(v, CONNECTIONS);
      if (!(yield* fs.exists(folder))) continue;
      const mapFile = ventureFile(v, MAP);
      const map = (yield* fs.exists(mapFile)) ? yield* readJson(mapFile) : { sources: [], records: {} };
      const classes = yield* classesOf(v);
      for (const name of (yield* fs.list(folder)).filter((f) => f.endsWith(".json"))) {
        connections++;
        const where = `${id}: ${CONNECTIONS}/${name}`;
        const raw = yield* readJson(join(folder, name)).pipe(Effect.option);
        if (raw._tag === "None") { errors.push(`${where}: not JSON`); continue; }
        const bad = schemaErrors("connection.schema.json", raw.value);
        if (bad.length) { for (const e of bad) errors.push(`${where}: ${e}`); continue; }
        const c = raw.value as Connection;
        if (isConnected(c.status ?? "declared")) connected++;
        if (`${c.id}.json` !== name) errors.push(`${where}: id ${c.id} is not its file name`);
        for (const e of connectionErrors(c, map, classes, known)) errors.push(`${where}: ${e}`);
      }
    }
  }
  return { errors, clusters: known.clusters.size, ventures, connections, connected, gaps };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  await runMain(Effect.map(checkConnections(dir), ({ errors, clusters, ventures, connections, connected, gaps }) => {
    if (errors.length) { for (const e of errors) console.error(`FAIL  ${e}`); process.exitCode = 1; return; }
    for (const g of gaps) console.log(`TOOL  ${g.venture}: ${g.why}`);
    console.log(`${clusters} capability clusters${dir ? `, ${connections} connections in ${ventures} ventures, ${connected} connected` : ""}: every action that sends, pays or signs names its approval class, and no connection claims a field another source owns.${gaps.length ? ` ${gaps.length} required tool${gaps.length === 1 ? "" : "s"} nothing answers yet, listed above: a report, not a failure.` : ""}`);
  }));
}
