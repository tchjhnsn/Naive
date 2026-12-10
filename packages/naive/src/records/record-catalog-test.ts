// Tests the record type catalog's pure rules (packages/naive/src/records/record-catalog.ts): the schema it writes, the
// data-model entry, the merge that keeps hand entries and drops a type the catalog no longer lists, and each problem a
// catalog is refused for.
import { blockOf, catalogProblems, dataModelEntryOf, functionLayer, mergeDataModel, schemaOf, statesOf, type Catalog, type CatalogEntry, type Shapes } from "./record-catalog.ts";

let fails = 0;
const t = (name: string, ok: boolean) => { if (!ok) { fails++; console.error(`FAIL  ${name}`); } };

const shapes: Shapes = { request: {
  start: "draft", absorbing: ["done"], stages: { draft: "proposed", done: "done" }, why: { approve: "only a person approves {id}", drop: "{id} is dropped" },
  rows: [{ event: "approve", from: "draft", to: "done", who: "person" }, { event: "drop", from: "draft", to: "done", who: "anyone" }, { event: "drop", from: "done", to: "done", who: "person" }],
} };
const entry: CatalogEntry = {
  id: "widget", title: "Widget", description: "One widget.", folder: "support/widgets", data: "transactional", lifecycle: "request",
  standard: "ISO 1", properties: { name: { type: "string" } }, required: ["name"], refs: [{ field: "name", to: "customer" }],
  need_now: { discovery: 0, validation: 0, beachhead: 0.5, scale: 0.5, platform: 0.5 }, why: "Because",
};
const s = schemaOf(entry, shapes) as { required: string[]; properties: Record<string, { enum?: string[] }> };
t("the schema requires the id and the catalog's required fields", s.required.join() === "id,name");
t("the schema's status is the shape's states", JSON.stringify(s.properties.status?.enum) === JSON.stringify(statesOf(shapes.request!)));
t("a dated fact has no status", !("status" in (schemaOf({ ...entry, lifecycle: null }, shapes) as { properties: object }).properties));

const dm = dataModelEntryOf(entry, "customer-service", "operations");
t("the entry routes at its folder and names its catalog", dm.route === "support/widgets" && dm.catalog === "packages/naive/src/functions/customer-service/record-types.json");

const merged = mergeDataModel([{ id: "a" }, { id: "old", catalog: "x" }, { id: "widget", catalog: "x" }, { id: "b" }], [{ id: "widget", catalog: "y" }, { id: "new", catalog: "y" }]);
t("the merge keeps hand entries in place, replaces, drops the unlisted and appends the new", merged.map((r) => r.id).join() === "a,widget,b,new" && merged[1]?.catalog === "y");

const owner = (f: string) => f.startsWith("support/") ? "customer-service" : null;
const problems = (types: CatalogEntry[], fn = "customer-service") => catalogProblems({ function: fn, types } as Catalog, shapes, new Set(["customer"]), owner);
t("a sound catalog has no problems", problems([entry]).length === 0);
t("a type listed twice is refused", problems([entry, entry]).some((p) => p.includes("listed twice")));
t("an unknown shape is refused", problems([{ ...entry, lifecycle: "nope" }]).some((p) => p.includes("no lifecycle shape")));
t("a folder another function owns is refused", problems([{ ...entry, folder: "finance/widgets" }]).some((p) => p.includes("belongs to")));
t("a ref to no record type is refused", problems([{ ...entry, refs: [{ field: "x", to: "ghost" }] }]).some((p) => p.includes("ghost")));
t("a required field that is no property is refused", problems([{ ...entry, required: ["missing"] }]).some((p) => p.includes("required missing")));
t("a common field in the catalog is refused", problems([{ ...entry, properties: { status: {} } }]).some((p) => p.includes("status is a field")));
t("a fact that is not transactional is refused", problems([{ ...entry, lifecycle: null, data: "master" }]).some((p) => p.includes("dated fact")));

const recs = [{ function: "x", layer: "purpose" }, { function: "x", layer: "purpose" }, { function: "x", layer: "operations" }, { function: "x", layer: "governance", catalog: "c" }];
t("a package with no layer takes its function's most common hand-written layer", functionLayer(recs, "x") === "purpose");
t("a function with no hand-written types takes operations", functionLayer(recs, "y") === "operations");
const block = blockOf(entry, shapes.request!) as { default: string; events: Record<string, { by: unknown }>; moves: { from: string; on: string; to: string }[]; states: Record<string, { absorbing?: boolean }> };
t("a block starts a record in the shape's start state", block.default === "draft" && block.moves[0]!.from === "absent" && block.moves[0]!.to === "draft");
t("a person's event stays a person's", block.events.approve!.by === "person");
t("an event fired by anyone from one state and a person from another is split", block.events["drop-draft"]!.by === "anyone" && block.events.drop!.by === "person");
t("an absorbing state is marked", block.states.done!.absorbing === true);
t("the schema carries the block", Array.isArray(schemaOf(entry, shapes).transitions));
console.log(fails ? `${fails} failed` : "record catalog: all pass");
process.exitCode = fails ? 1 : 0;

