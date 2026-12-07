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
//
// `allowed` is the third filter, the role's own permission (EE-311): the connection ids its active permission record
// names in `tooling.connections`, read by toolingOf in permissions.ts. A list narrows the profiles to those ids, so a
// connection the business has connected and the function owns is still named nowhere unless the role is configured
// for it. Null or left out narrows nothing, which is a business that has configured no tooling for the role. It sits
// here with the other two for the same reason: no caller can forget it.

import { readFileSync } from "node:fs";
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

/** What narrows the profiles beyond the function and the state. */
export type ProfileFilter = {
  /** The connection ids the role's permission record names (EE-311). Null or left out narrows nothing. */
  allowed?: readonly string[] | null;
};

/** One profile per connected connection `functionId` owns that has endpoints and that `allowed` admits,
 *  in the order the connections are given. */
export function providerProfiles(connections: readonly ProfileConnection[], functionId: string, filter: ProfileFilter = {}): ProviderProfile[] {
  const out: ProviderProfile[] = [];
  const allowed = filter.allowed === null || filter.allowed === undefined ? null : new Set(filter.allowed);
  for (const c of connections) {
    if (!FUNCTIONS.get(c.cluster)?.has(functionId)) continue;
    if (!isConnected(c.status ?? "declared")) continue;
    if (allowed && !allowed.has(c.id)) continue;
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
