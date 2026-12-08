// The tools a role needs, and which of a business's connections fill them (EE-311). Naive ships agents, and an
// agent declares its skills and its tooling the way a Claude Code plugin listing declares its connectors.
//
//   readToolVocab()                        // the cluster catalog and the tool kinds, read once by the caller
//   toolsOf("marketing-and-sales-agent")   // { source, from, required, preferred }: the ceiling
//   toolCeiling(tools)                     // the cluster ids the declaration names, required and preferred alike
//   toolFills(tools, connections)          // one entry at a time: which connections fill it, and whether any is connected
//   toolReach(fills, configured)           // the same entries narrowed to what the role's permission record admits
//   toolGaps(role, reach)                  // one sentence per required tool nothing the role may reach answers
//   capErrors(role, asks, tools, conns)    // the sentences a permission record's tooling is wrong about
//   readConnections(dir)                   // { id, cluster, status } per it/connections/<id>.json
//
// Two levels, the same shape the write reach has. A role's `tools` is the ceiling: what kind of outside tool it
// needs, as a capability cluster (packages/naive/src/functions/it/capability-clusters.json) or a tool kind
// (packages/naive/src/functions/it/visibility-rubric.json), never a vendor, a host or a secret. A business's own
// permission record for that role (it/permissions/<role>.json `tooling.connections`, EE-308) is the configuration:
// which of its connections the role may use, each inside the ceiling. `rightsOf` in permissions.ts reads the rights
// that way and `toolingOf` beside it reads the tooling, so the three permissions a role has are read in one place.
//
// A role that declares no `tools` falls back, as decision rights fall back to a function's matrix:
//   - `<function>-agent` takes its function module's `clusters`, the clusters that function relies on;
//   - a lead takes every cluster its portfolio's functions rely on, all preferred, because a lead plans, verifies
//     and hands work on, and sends, pays and signs nothing itself;
//   - any other role takes none, so it reaches no tool.
// The required-or-preferred split of a derived cluster is the catalog's own: a cluster is preferred when one of the
// gap kinds it names is the weakest reason (a UI preference, which the catalog says rarely justifies a connection
// on its own), and required otherwise, because a cluster whose gap is law, a rail or a runtime is one the
// repository cannot be. So the split is read from data that check-connections.ts already holds, never typed twice.
//
// A tool kind admits no connection: a connection record names a cluster and not a kind, so a kind says what sort of
// tool the role wants and is read by the brief and the plugin listing alone. A role whose entries are all tool kinds
// has an empty ceiling, so its permission record may name no connection, which is the fail-closed half.
//
// Pure but for the readers, which are Effect programs over VentureFs (EE-125): `readToolVocab`, `functionClusters`,
// `toolsOf` and `readConnections`, so a caller runs them at its own edge and a test provides MemoryFs. The catalogs
// are read by path, as anatomy/business.ts reads them, so the engine takes no import edge to the functions, which
// import the engine. A file that does not read fails with its tagged error and is never read as no tools.
//
// Not built: the actions an entry uses, so an entry names a cluster or a kind and no action, and nothing holds an
// action to an approval class (spec section 3.2 item 2); and the generated plugin listing (spec section 3.2 item 4).
// The 13 <function>-agent role files leave `tools` out on purpose: the derivation above reads their function
// module's `clusters`, so the clusters are typed once, and a copy in each role.json would drift from it.

import { Effect } from "effect";
import { join } from "node:path";
import { IoError, ParseError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { isConnected } from "./kinds/connection.ts";
import { loadRoles } from "../roles/roles.ts";
import type { Role, RoleTool } from "../records/types/records.d.ts";

const naiveRoot = new URL("../../../..", import.meta.url).pathname;

// Read by path, as anatomy/business.ts reads them, so engine takes no import edge to functions (which imports engine).
/** The capability cluster catalog, from the Naive root. */
export const CLUSTERS_FILE = "packages/naive/src/functions/it/capability-clusters.json";
/** The visibility rubric, whose tool kinds an entry may name (EE-222), from the Naive root. */
export const RUBRIC_FILE = "packages/naive/src/functions/it/visibility-rubric.json";

/** The two vocabularies a declaration is read with: the clusters and their gap kinds, and the tool kinds. */
export interface ToolVocab {
  /** Every cluster id the catalog has, which is what a declared entry is held to. */
  readonly clusters: ReadonlySet<string>;
  /** Every tool kind id the visibility rubric has (EE-222). */
  readonly kinds: ReadonlySet<string>;
  /** The gap kinds each capability cluster names. A cluster the catalog lacks names none. */
  readonly gaps: ReadonlyMap<string, readonly string[]>;
  /** The gap kinds the catalog marks as the weakest reason for a connection. */
  readonly weakest: ReadonlySet<string>;
}

const records = (v: unknown, key: string): Record<string, unknown>[] => {
  const list = v !== null && typeof v === "object" ? (v as Record<string, unknown>)[key] : null;
  return Array.isArray(list) ? list.filter((x): x is Record<string, unknown> => x !== null && typeof x === "object") : [];
};
const text = (v: unknown): v is string => typeof v === "string";

/** The vocabularies from the two files as parsed, for a caller that has already read them. Pure. */
export function vocabFrom(catalog: unknown, rubric: unknown): ToolVocab {
  const clusters = records(catalog, "clusters").filter((c) => text(c["id"]));
  return {
    clusters: new Set(clusters.map((c) => c["id"] as string)),
    kinds: new Set(records(rubric, "tool_kinds").map((k) => k["id"]).filter(text)),
    gaps: new Map(clusters.map((c) => [c["id"] as string, Array.isArray(c["gaps"]) ? (c["gaps"] as unknown[]).filter(text) : []] as const)),
    weakest: new Set(records(catalog, "gap_kinds").filter((g) => g["weakest"] === true).map((g) => g["id"]).filter(text)),
  };
}

/** The vocabularies, read from a copy of the repository (`root`, this one by default). */
export const readToolVocab = Effect.fnUntraced(function* (root: string = naiveRoot): Effect.fn.Return<ToolVocab, IoError | ParseError, "naive/VentureFs"> {
  // A shipped catalog that is missing is a broken copy of Naive, not an empty vocabulary, so it fails as I/O.
  const shipped = (file: string) => readJson(join(root, file)).pipe(Effect.catchTag("NotFound", (e) =>
    Effect.fail(new IoError({ path: file, op: "read", cause: e }))));
  return vocabFrom(yield* shipped(CLUSTERS_FILE), yield* shipped(RUBRIC_FILE));
});

/** How much a role needs a tool: it cannot work without a required one, and works better with a preferred one. */
export const NEEDS = ["required", "preferred"] as const;
export type Need = typeof NEEDS[number];

/** The tools a role declares, required and preferred. */
export interface RoleTools {
  readonly required: readonly RoleTool[];
  readonly preferred: readonly RoleTool[];
}
/** Where the tools in force came from: the role's own file, the function or portfolio they derive from, or nowhere. */
export type ToolsSource = "role" | "function" | "portfolio" | "none";
/** The tools in force over a role, with the file or the rule that says so. */
export interface DeclaredTools extends RoleTools {
  readonly source: ToolsSource;
  readonly from: string | null;
}

/** No tools at all. */
export const NO_TOOLS: RoleTools = Object.freeze({ required: [], preferred: [] });

/** The cluster an entry names, or null when it names a tool kind. A tool kind admits no connection. */
export const clusterOf = (e: RoleTool): string | null => ("cluster" in e && typeof e.cluster === "string" ? e.cluster : null);
/** The tool kind an entry names, or null when it names a cluster. */
export const kindOf = (e: RoleTool): string | null => ("tool_kind" in e && typeof e.tool_kind === "string" ? e.tool_kind : null);
/** One entry as one word, for a sentence. */
export const entryText = (e: RoleTool): string => clusterOf(e) ?? `tool kind ${kindOf(e) ?? "nothing"}`;

/** The clusters a declaration names, required and preferred alike. This is the ceiling a permission record sits under. */
export function toolCeiling(tools: RoleTools): Set<string> {
  const out = new Set<string>();
  for (const e of [...tools.required, ...tools.preferred]) {
    const c = clusterOf(e);
    if (c) out.add(c);
  }
  return out;
}

/**
 * A list of clusters split into required and preferred by the catalog's own gap kinds: preferred when one of the
 * gaps the cluster names is the weakest reason, required otherwise. Pure, and the one place the split is decided.
 */
export function clusterTools(clusters: readonly string[], vocab: ToolVocab): RoleTools {
  const required: RoleTool[] = [], preferred: RoleTool[] = [];
  for (const id of [...new Set(clusters)]) {
    const weak = (vocab.gaps.get(id) ?? []).some((g) => vocab.weakest.has(g));
    (weak ? preferred : required).push({ cluster: id });
  }
  return { required, preferred };
}

/** Whether a role's file declares any tool at all. A role with an empty `tools` object declares none. */
const declared = (r: Role | undefined): RoleTools | null => {
  const t = r?.tools;
  if (!t) return null;
  const required = t.required ?? [], preferred = t.preferred ?? [];
  return required.length || preferred.length ? { required, preferred } : null;
};

/** The clusters one function module relies on, from its manifest. A module with no manifest names none; a manifest that does not parse fails with ParseError. */
export const functionClusters = Effect.fnUntraced(function* (fn: string, root: string = naiveRoot): Effect.fn.Return<string[], IoError | ParseError, "naive/VentureFs"> {
  if (!/^[a-z][a-z-]*$/.test(fn)) return [];
  const read = yield* Effect.result(readJson(join(root, "packages/naive/src/functions", fn, "function.json")));
  if (read._tag === "Failure") {
    if (read.failure._tag === "NotFound") return [];
    return yield* read.failure;
  }
  const c = read.success !== null && typeof read.success === "object" ? (read.success as { clusters?: unknown }).clusters : undefined;
  return Array.isArray(c) ? c.filter(text) : [];
});

/** The function a role is the agent of, by its id alone: `<function>-agent` with a module on disk. */
const agentFunction = Effect.fnUntraced(function* (role: string, root: string): Effect.fn.Return<string | null, IoError, "naive/VentureFs"> {
  const fn = /^(.+)-agent$/.exec(role)?.[1] ?? null;
  if (!fn || !/^[a-z][a-z-]*$/.test(fn)) return null;
  const fs = yield* VentureFs;
  return (yield* fs.exists(join(root, "packages/naive/src/functions", fn, "function.json"))) ? fn : null;
});

/**
 * The tools in force over a role: its own `tools` when it declares any, else its function module's clusters for a
 * `<function>-agent`, else every cluster its portfolio's functions rely on as preferred for a lead, else none.
 * `dir` reads a business's own role overlay beside the library. `root` names another copy of the repository.
 */
export const toolsOf = Effect.fnUntraced(function* (role: string, dir?: string | null, { root = naiveRoot }: { root?: string } = {}): Effect.fn.Return<DeclaredTools, IoError | ParseError, "naive/VentureFs"> {
  const r = loadRoles(dir ?? undefined).get(role);
  const own = declared(r);
  if (own) return { source: "role", from: `packages/naive/src/roles/${role}/role.json`, ...own };
  const fn = yield* agentFunction(role, root);
  if (fn) {
    const vocab = yield* readToolVocab(root);
    return { source: "function", from: `packages/naive/src/functions/${fn}/function.json`, ...clusterTools(yield* functionClusters(fn, root), vocab) };
  }
  const portfolio = r?.portfolio ?? [];
  if (portfolio.length) {
    const vocab = yield* readToolVocab(root);
    const clusters: string[] = [];
    for (const f of portfolio) clusters.push(...(yield* functionClusters(f, root)));
    const { required, preferred } = clusterTools(clusters, vocab);
    // A lead sends, pays and signs nothing itself, so every cluster its portfolio relies on is preferred for it.
    return { source: "portfolio", from: `packages/naive/src/roles/${role}/role.json`, required: [], preferred: [...required, ...preferred] };
  }
  return { source: "none", from: null, required: [], preferred: [] };
});

/** What the cap and the fill read of one connection: its id, the cluster it fills and where it stands. */
export interface ConnectionFacts {
  readonly id: string;
  readonly cluster: string;
  readonly status?: string | undefined;
}

/** A business's connections as the cap and the fill read them. A file that does not read is left out, as the
 *  sandbox readers leave one out: check-connections.ts is where a broken connection is reported, and a cap that
 *  names one still fails closed, because a connection the business has no readable record for is reported. */
export const readConnections = Effect.fnUntraced(function* (dir: string | null | undefined): Effect.fn.Return<ConnectionFacts[], IoError, "naive/VentureFs"> {
  if (!dir) return [];
  const fs = yield* VentureFs;
  const folder = ventureFile(dir, "it/connections");
  if (!(yield* fs.exists(folder))) return [];
  const out: ConnectionFacts[] = [];
  for (const name of (yield* fs.list(folder)).filter((n) => n.endsWith(".json")).sort()) {
    const read = yield* Effect.result(readJson(join(folder, name)));
    if (read._tag === "Failure" || read.success === null || typeof read.success !== "object") continue;
    const c = read.success as Record<string, unknown>;
    if (typeof c["id"] === "string" && typeof c["cluster"] === "string") {
      out.push({ id: c["id"], cluster: c["cluster"], status: typeof c["status"] === "string" ? c["status"] : undefined });
    }
  }
  return out;
});

/** One declared entry against a business's connections. */
export interface ToolFill {
  readonly need: Need;
  readonly entry: RoleTool;
  /** The cluster the entry names, or null for a tool kind, which no connection fills. */
  readonly cluster: string | null;
  /** The connections of that cluster the business has, in id order, whatever their status. */
  readonly connections: readonly string[];
  /** The ones a person has connected, which are the only ones a worker's sandbox policy may name. */
  readonly connected: readonly string[];
  /** Whether a connected connection fills it. A tool kind is never filled, because no connection names a kind. */
  readonly filled: boolean;
}

/**
 * Every declared entry with the connections that fill it, required first. Pure: the connections are given, never
 * read here, so the brief, the check and a test all ask the same question of the same facts.
 */
export function toolFills(tools: RoleTools, connections: readonly ConnectionFacts[]): ToolFill[] {
  const byCluster = new Map<string, ConnectionFacts[]>();
  for (const c of connections) byCluster.set(c.cluster, [...(byCluster.get(c.cluster) ?? []), c]);
  const fill = (need: Need) => (entry: RoleTool): ToolFill => {
    const cluster = clusterOf(entry);
    const hits = (cluster ? byCluster.get(cluster) ?? [] : []).toSorted((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    const connected = hits.filter((c) => isConnected(c.status ?? "declared")).map((c) => c.id);
    return { need, entry, cluster, connections: hits.map((c) => c.id), connected, filled: connected.length > 0 };
  };
  return [...tools.required.map(fill("required")), ...tools.preferred.map(fill("preferred"))];
}

/** The required entries no connected connection fills, which is the gap a business is told about. */
export const unfilled = (fills: readonly ToolFill[]): ToolFill[] => fills.filter((f) => f.need === "required" && !f.filled);

/** One declared entry against what the role may actually reach: its fill, narrowed by its permission record. */
export interface ToolReach {
  readonly need: Need;
  readonly entry: RoleTool;
  /** The cluster the entry names, or null for a tool kind, which no connection answers. */
  readonly cluster: string | null;
  /** The tool kind the entry names, or null for a cluster. */
  readonly tool_kind: string | null;
  /** The connections of that cluster the business has, in id order, whatever their state. */
  readonly connections: readonly string[];
  /** The ones a person has connected (EE-310). */
  readonly connected: readonly string[];
  /** The connected ones the role's permission record admits, which are the only ones it may reach. */
  readonly usable: readonly string[];
  /** Whether a connection the role may reach answers it. */
  readonly filled: boolean;
}

/**
 * The entries narrowed by the role's configuration (EE-311): `configured` is its active permission record's
 * `tooling.connections`, so an entry's `usable` is the connected connections of its cluster that the record
 * admits. Null is not an empty list: a business that configures nothing leaves every connected connection
 * reachable, while an empty list is a role configured to reach no tool. Pure.
 */
export function toolReach(fills: readonly ToolFill[], configured: readonly string[] | null | undefined): ToolReach[] {
  const admits = configured === null || configured === undefined ? null : new Set(configured);
  return fills.map((f) => {
    const usable = admits ? f.connected.filter((id) => admits.has(id)) : f.connected;
    return {
      need: f.need, entry: f.entry, cluster: f.cluster, tool_kind: kindOf(f.entry),
      connections: f.connections, connected: f.connected, usable, filled: usable.length > 0,
    };
  });
}

/**
 * One sentence per required tool nothing the role may reach answers, saying which case it is: the business has no
 * connection of that cluster, the ones it has are not connected, or the connected ones are not in the role's
 * permission record. A tool kind is answered by no connection, because a connection names a cluster, so its
 * sentence says it names what sort of tool the role wants. The brief carries these and check-connections.ts
 * reports them for every role of a business at once, so the sentence is written once. Pure.
 */
export function toolGaps(role: string, reach: readonly ToolReach[]): string[] {
  return reach.filter((e) => e.need === "required" && !e.filled).map((e) => {
    const what = e.cluster ? `capability cluster ${e.cluster}` : `tool kind ${e.tool_kind}`;
    if (!e.cluster) return `${role} requires ${what}, which no connection answers: a connection names a cluster, so this one says what sort of tool it wants`;
    if (!e.connections.length) return `${role} requires ${what}, and this business has no connection of it`;
    if (!e.connected.length) return `${role} requires ${what}, and its connection${e.connections.length === 1 ? "" : "s"} ${e.connections.join(", ")} ${e.connections.length === 1 ? "is" : "are"} not connected: a person connects one`;
    return `${role} requires ${what}, and its connected connection${e.connected.length === 1 ? "" : "s"} ${e.connected.join(", ")} ${e.connected.length === 1 ? "is" : "are"} not in its permission record's tooling`;
  });
}

/**
 * The sentences a permission record's `tooling.connections` is wrong about: a connection the business does not have,
 * and one whose cluster the role's declared tools do not name. The declaration is the ceiling, so a business may
 * narrow what a role reaches and never hand it a tool the role never said it needed. Pure.
 */
export function capErrors(role: string, asks: readonly string[], tools: RoleTools, connections: readonly ConnectionFacts[]): string[] {
  const out: string[] = [];
  const have = new Map(connections.map((c) => [c.id, c] as const));
  const ceiling = toolCeiling(tools);
  for (const id of asks) {
    const c = have.get(id);
    if (!c) { out.push(`tooling names connection ${id}, which this business has no it/connections/${id}.json for`); continue; }
    if (!ceiling.has(c.cluster)) {
      const says = ceiling.size ? [...ceiling].sort().join(", ") : "no cluster at all";
      out.push(`tooling names connection ${id}, of cluster ${c.cluster}, which ${role}'s tools do not name (${says})`);
    }
  }
  return out;
}
