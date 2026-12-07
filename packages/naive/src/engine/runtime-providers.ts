// Provider profiles from a venture's connections (EE-304, docs/design/AGENT_STACK_2026-12-01.md section 6.4).
//
// providerProfiles is pure: no I/O, no clock and no model. It reads the capability cluster catalog once, at load,
// for which functions a cluster names. A connection is owned by a function when that function is one of them.
//
// One profile per connection that function owns, that is in state connected, and that has at least one endpoint.
// The profile carries the connection's name and its hosts, and nothing else: no scope string, no signing secret,
// no note. Access with no writes is read-only, so the REST rule is GET. Any write grant is read-write.
// An action that names an approval class adds no rule, because that action happens only through a Naive decision.
// An action with no approval class is named as its own rule.
//
// The state is the connection kind's (EE-310, kinds/connection.ts): only connected is used, as the checked model's
// UsedOnlyWhenConnected says, so a declared, failing or revoked connection is left out, and so is a record with no
// status, which reads as declared. The filter is here rather than in each caller, so no caller can forget it.
// policyFor in runtime-policy.ts names these profiles in a worker's sandbox policy.

import { readFileSync } from "node:fs";
import { Effect } from "effect";
import { VentureFs } from "../core/effect/fs.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { isConnected } from "./kinds/connection.ts";
import type { Connection } from "../records/types/records.d.ts";

// Read by path, as anatomy/business.ts reads it, so engine takes no import edge to functions (which imports engine).
const CLUSTERS = new URL("../functions/it/capability-clusters.json", import.meta.url);
const catalog = JSON.parse(readFileSync(CLUSTERS, "utf8")) as {
  clusters: { id: string; functions: string[] }[];
};

/** The functions each capability cluster names. A cluster the catalog lacks owns a connection for no function. */
const FUNCTIONS = new Map(catalog.clusters.map((c) => [c.id, new Set(c.functions)]));

export const READ_ONLY_METHODS = ["GET"] as const;
export const READ_WRITE_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
export type RestMethod = (typeof READ_WRITE_METHODS)[number];
export type Endpoint = NonNullable<Connection["endpoints"]>[number];
export type ActionKind = Connection["actions"][number]["kind"];

/** What providerProfiles reads. A full connection record satisfies it. */
export type ProfileConnection = Pick<Connection, "id" | "cluster" | "access" | "actions"> & {
  system?: string;
  title?: string;
  status?: Connection["status"];
  endpoints?: readonly Endpoint[];
};

export type ProviderRule =
  | { readonly kind: "rest"; readonly methods: readonly RestMethod[] }
  | { readonly kind: "action"; readonly id: string; readonly action: ActionKind };

export type ProviderProfile = {
  readonly connection: string;
  readonly name: string;
  readonly hosts: readonly Endpoint[];
  readonly rules: readonly ProviderRule[];
};

const carriesApproval = (approval: string | null | undefined): boolean => typeof approval === "string" && approval.length > 0;

const restRule = (access: ProfileConnection["access"]): ProviderRule => ({
  kind: "rest",
  methods: access.writes.length === 0 ? READ_ONLY_METHODS : READ_WRITE_METHODS,
});

const actionRules = (actions: ProfileConnection["actions"]): ProviderRule[] =>
  actions.flatMap((a) => (carriesApproval(a.approval) ? [] : [{ kind: "action" as const, id: a.id, action: a.kind }]));

/** One profile per connected connection `functionId` owns that has endpoints, in the order the connections are given. */
export function providerProfiles(connections: readonly ProfileConnection[], functionId: string): ProviderProfile[] {
  const out: ProviderProfile[] = [];
  for (const c of connections) {
    if (!FUNCTIONS.get(c.cluster)?.has(functionId)) continue;
    if (!isConnected(c.status ?? "declared")) continue;
    if (!c.endpoints?.length) continue;
    out.push({
      connection: c.id,
      name: c.system ?? c.title ?? c.id,
      hosts: c.endpoints.map((e) => ({ host: e.host, port: e.port, protocol: e.protocol })),
      rules: [restRule(c.access), ...actionRules(c.actions)],
    });
  }
  return out;
}

/**
 * The business's connections as providerProfiles reads them, through VentureFs. A file that does not parse is left
 * out: check-connections.ts is where a broken connection is reported. The sandbox policy (harness-sandbox.ts) and the
 * sandbox bridge (agents/openshell-bridge.ts) both read them here, so the two cannot disagree.
 */
export const connectionsOf = Effect.fn("connectionsOf")(function* (dir: string) {
  const fs = yield* VentureFs;
  const folder = ventureFile(dir, "it/connections");
  if (!(yield* fs.exists(folder))) return [] as ProfileConnection[];
  const out: ProfileConnection[] = [];
  for (const name of (yield* fs.list(folder)).toSorted()) {
    if (!name.endsWith(".json")) continue;
    const text = yield* fs.readText(ventureFile(dir, `it/connections/${name}`)).pipe(Effect.orElseSucceed(() => ""));
    const parsed = yield* Effect.try({ try: (): unknown => JSON.parse(text), catch: () => null }).pipe(Effect.orElseSucceed((): unknown => null));
    if (parsed && typeof parsed === "object") out.push(parsed as ProfileConnection);
  }
  return out;
});
