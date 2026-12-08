// Tests the tools a role declares and the cap on a business's configuration of them (EE-311).
//
//   node packages/naive/src/engine/role-tools-test.ts
//
// The pure rules take their data as arguments, so no venture is written. `toolsOf` reads the shipped library and the
// shipped function modules, and the three rows it is checked on are the ones the derivation is named for: a role
// with its own tools, a function agent with none, and a lead with none.

import { Effect } from "effect";
import {
  NO_TOOLS, capErrors, clusterOf, clusterTools as splitBy, entryText, functionClusters, kindOf, readToolVocab,
  toolCeiling, toolFills, toolsOf, unfilled, type ConnectionFacts, type DeclaredTools, type RoleTools,
} from "./role-tools.ts";
import { runSync } from "../core/effect/run.ts";
import type { RoleTool } from "../records/types/records.d.ts";

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

// ---- The vocabularies come from the catalogs, not from this file.

// Every shipped read is one Effect, run here at the test's one edge.
const read = runSync(Effect.all({
  vocab: readToolVocab(),
  purchasing: toolsOf("purchasing-agent"),
  marketing: toolsOf("marketing-and-sales-agent"),
  marketingClusters: functionClusters("marketing-and-sales"),
  strategy: toolsOf("strategy-agent"),
  lead: toolsOf("growth-lead"),
  founder: toolsOf("founder"),
  noFunction: functionClusters("not-a-function"),
  escape: functionClusters("../etc"),
}));
const { vocab } = read;
const clusterTools = (clusters: readonly string[]): RoleTools => splitBy(clusters, vocab);

t("the clusters are the catalog's six", vocab.clusters.size === 6 && vocab.clusters.has("messaging-delivery"), [...vocab.clusters]);
t("the tool kinds are the rubric's", vocab.kinds.size > 0 && vocab.kinds.has("tool-with-a-read-api"), vocab.kinds.size);

// ---- An entry names a cluster or a tool kind, never both.

const cluster: RoleTool = { cluster: "money-and-books" };
const kind: RoleTool = { tool_kind: "ledger-with-events" };
t("a cluster entry names its cluster and no kind", clusterOf(cluster) === "money-and-books" && kindOf(cluster) === null);
t("a tool-kind entry names its kind and no cluster", kindOf(kind) === "ledger-with-events" && clusterOf(kind) === null);
t("an entry reads as one word", entryText(cluster) === "money-and-books" && entryText(kind) === "tool kind ledger-with-events");

// ---- The required-or-preferred split is the catalog's own gap kinds.

const split = clusterTools(["money-and-books", "private-contact-records", "messaging-delivery"]);
t("a cluster whose gaps are law, a rail or a runtime is required",
  same(split.required.map(clusterOf), ["money-and-books", "messaging-delivery"]), split.required);
t("a cluster that names the weakest gap kind is preferred",
  same(split.preferred.map(clusterOf), ["private-contact-records"]), split.preferred);
t("a cluster listed twice is split once", clusterTools(["money-and-books", "money-and-books"]).required.length === 1);
t("a cluster the catalog lacks is required, because nothing says it is a preference",
  same(clusterTools(["telepathy"]).required.map(clusterOf), ["telepathy"]));

// ---- The ceiling is the clusters, required and preferred alike. A tool kind admits no connection.

const tools: RoleTools = { required: [cluster], preferred: [{ cluster: "private-contact-records" }, kind] };
t("the ceiling is every cluster named, whatever the need",
  same([...toolCeiling(tools)].sort(), ["money-and-books", "private-contact-records"]), [...toolCeiling(tools)]);
t("a declaration of tool kinds alone has an empty ceiling", toolCeiling({ required: [kind], preferred: [] }).size === 0);
t("no tools is an empty ceiling", toolCeiling(NO_TOOLS).size === 0);

// ---- toolsOf: the role's own file, else its function module, else its portfolio, else none.

const purchasing: DeclaredTools = read.purchasing;
t("a role that declares its own tools is read from its file", purchasing.source === "role" && same(purchasing.preferred.map(clusterOf), ["private-contact-records"]), purchasing);
t("a role's own declaration wins over its function module", purchasing.required.length === 0, purchasing);

const marketing = read.marketing;
t("a function agent with no role file takes its module's clusters", marketing.source === "function"
  && same(marketing.required.map(clusterOf), ["messaging-delivery"])
  && same(marketing.preferred.map(clusterOf), ["private-contact-records"]), marketing);
t("the module's clusters are the ones check-connections already holds",
  same(read.marketingClusters, ["messaging-delivery", "private-contact-records"]), read.marketingClusters);
t("a function module with no clusters declares no tool", read.strategy.required.length === 0 && read.strategy.preferred.length === 0);

const lead = read.lead;
t("a lead takes its portfolio's clusters, all preferred, because it sends nothing itself",
  lead.source === "portfolio" && lead.required.length === 0
  && same(lead.preferred.map(clusterOf).toSorted(), ["messaging-delivery", "private-contact-records"]), lead);
t("a role that is neither a function agent nor a lead reaches no tool", read.founder.source === "none");
t("a function that does not exist names no cluster", same(read.noFunction, []) && same(read.escape, []));

// ---- toolFills: which of a business's connections fill each entry.

const conns: readonly ConnectionFacts[] = [
  { id: "bank", cluster: "money-and-books", status: "connected" },
  { id: "books", cluster: "money-and-books", status: "declared" },
  { id: "crm", cluster: "private-contact-records", status: "failing" },
];
const fills = toolFills(tools, conns);
t("required entries come first", same(fills.map((f) => f.need), ["required", "preferred", "preferred"]), fills.map((f) => f.need));
t("an entry lists every connection of its cluster, in id order", same(fills[0]?.connections, ["bank", "books"]), fills[0]);
t("only the connected ones fill it", same(fills[0]?.connected, ["bank"]) && fills[0]?.filled === true, fills[0]);
t("a connection that is failing does not fill an entry", fills[1]?.filled === false && same(fills[1]?.connected, []), fills[1]);
t("a tool kind is never filled, because no connection names a kind", fills[2]?.cluster === null && fills[2]?.filled === false, fills[2]);
t("a required entry no connected connection fills is the gap", same(unfilled(fills).map((f) => f.cluster), []), unfilled(fills));
t("an unfilled required entry is reported", same(unfilled(toolFills(tools, [])).map((f) => f.cluster), ["money-and-books"]));
t("a preferred entry nothing fills is no gap", unfilled(toolFills({ required: [], preferred: [cluster] }, [])).length === 0);

// ---- capErrors: the ceiling on a business's configuration.

t("a connection inside the ceiling passes", same(capErrors("finance-agent", ["bank"], tools, conns), []));
t("a connection the business does not have is refused",
  capErrors("finance-agent", ["ghost"], tools, conns).join(" ").includes("it/connections/ghost.json"), capErrors("finance-agent", ["ghost"], tools, conns));
const outside = capErrors("finance-agent", ["crm"], { required: [cluster], preferred: [] }, conns);
t("a connection of a cluster the role's tools do not name is refused",
  outside.length === 1 && outside[0]!.includes("private-contact-records") && outside[0]!.includes("money-and-books"), outside);
t("a role that declares no tool admits no connection",
  capErrors("strategy-agent", ["bank"], NO_TOOLS, conns).join(" ").includes("no cluster at all"), capErrors("strategy-agent", ["bank"], NO_TOOLS, conns));
t("a connection a role only prefers is still inside the ceiling", same(capErrors("growth-lead", ["crm"], tools, conns), []));
t("naming nothing is wrong about nothing", same(capErrors("finance-agent", [], NO_TOOLS, conns), []));

console.log(failed ? `\nrole tools: ${failed} failed` : "\nrole tools: all passed");
process.exit(failed ? 1 : 0);
