// Tests scripts/record-kinds.ts and packages/naive/src/engine/kinds/record-kind.ts: a block is held to its
// published shape, a shared lifecycle merges in with its renames and drops, the resolved block becomes a kind the
// machine accepts, the coverage file gains each key and loses its exception, the committed files match a fresh run,
// and the door passes, holds or refuses a write by the table alone.
import {
  blockProblems, coverageKey, describeBlock, eventBetween, kindFrom, pathBetween, recordAdmission, resolve, splitField,
  statusIn, type Block, type Catalog, type ResolvedBlock,
} from "../packages/naive/src/engine/kinds/record-kind.ts";
import { kindProblems, type Actor } from "../packages/naive/src/platform/graph/machine.ts";
import { readBlocks, renderBlocks, shapeProblems, statusEnum, withCoverage } from "./record-kinds.ts";
import { registryOf, Validator } from "../packages/naive/src/records/validate.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail.slice(0, 600)}`}`); if (!ok) failed++; };

const catalog = JSON.parse(readFileSync(join(root, "packages/naive/src/records/lifecycles.json"), "utf8")) as Catalog;
const validator = new Validator(registryOf(join(root, "packages/naive/src/records")));
const shape = (b: unknown) => shapeProblems(b, "x", validator);
const got = (b: Block, record = "thing", file = "thing.schema.json"): ResolvedBlock => {
  const out = resolve(b, catalog, record, file);
  if ("error" in out) throw new Error(out.error);
  return out.block;
};

// The published shape.
expect("a block with no field is refused", shape({ states: {}, events: {}, moves: [] }).length > 0);
expect("a state with no stage is refused", shape({ field: "status", states: { a: { says: "x" } } }).length > 0);
expect("a stage the machine does not have is refused", shape({ field: "status", states: { a: { stage: "nearly" } } }).length > 0);
expect("absorbing is only ever true", shape({ field: "status", states: { a: { stage: "open", absorbing: false } } }).length > 0);
expect("an event with no why is refused", shape({ field: "status", events: { e: { by: "person" } } }).length > 0);
expect("an event with no by is refused", shape({ field: "status", events: { e: { why: "someone does it" } } }).length > 0);
expect("a by the machine does not know is refused", shape({ field: "status", events: { e: { by: "the board", why: "x" } } }).length > 0);
expect("a move with no on is refused", shape({ field: "status", moves: [{ from: "a", to: "b" }] }).length > 0);
expect("a least block passes", shape({ field: "status", extends: "case" }).length === 0);
expect("a party event passes", shape({ field: "status", events: { e: { by: { party: "owner" }, why: "the owner does it" } } }).length === 0);
expect("a system event passes", shape({ field: "status", events: { e: { by: { system: "clock" }, class: "timer", why: "it lapses" } } }).length === 0);

// The field path.
expect("a plain field has no list", splitField("status")?.list === null);
expect("a list item's field splits", splitField("agenda[].status")?.list === "agenda" && splitField("agenda[].status")?.at === "status");
expect("a field with two lists in it is null", splitField("agenda[].notes[].status") === null);
expect("an empty field is null", splitField("") === null);
expect("a nested list's item field splits", splitField("a.b[].status")?.list === "a.b");

// The merge.
{
  const b = got({ field: "status", extends: "case", rename: { states: { working: "treating", resolved: "closed" } }, drop: { states: ["dropped"], events: ["drop"] } });
  expect("a renamed state replaces the lifecycle's", "treating" in b.states && !("working" in b.states));
  expect("a dropped state is gone", !("dropped" in b.states));
  expect("a dropped event is gone", !("drop" in b.events));
  expect("every row naming a dropped state goes with it", b.moves.every((m) => m.to !== "dropped" && m.on !== "drop"));
  expect("a renamed state is renamed in the rows too", b.moves.some((m) => m.to === "treating"));
  expect("the kind id defaults to the record type", b.kind === "thing");
  expect("the resolved block carries its coverage key", coverageKey(b) === "schema:thing.schema.json#status");
}
{
  const b = got({ field: "status", extends: "plan", states: { superseded: { stage: "gone", says: "replaced" } }, events: { supersede: { by: "person", agent: "hold", why: "a person replaces it" } }, moves: [{ from: ["planned", "active"], on: "supersede", to: "superseded" }] });
  expect("a block's own state is added to the lifecycle's", "superseded" in b.states && "active" in b.states);
  expect("a block's own rows are kept", b.moves.some((m) => m.on === "supersede"));
  expect("the lifecycle's own rows are kept beside them", b.moves.some((m) => m.on === "activate"));
}
{
  const b = got({ field: "status", extends: "plan", events: { drop: { by: "anyone", why: "anyone drops it" } }, moves: [{ from: "planned", on: "drop", to: "dropped" }] });
  expect("a block that replaces an event replaces every row of it", b.moves.filter((m) => m.on === "drop").length === 1);
}
expect("a lifecycle the catalog lacks is an error", "error" in resolve({ field: "status", extends: "nope" } as Block, catalog, "thing", "thing.schema.json"));
expect("a field with two lists in it is an error", "error" in resolve({ field: "a[].b[].c" } as Block, catalog, "thing", "thing.schema.json"));

// The block's own rules, over and above the shape.
{
  const b = got({ field: "status", states: { a: { stage: "open" } }, events: { go: { by: "anyone", why: "x" } }, moves: [{ from: "a", on: "go", to: "b" }] });
  expect("a row to a state the block lacks is a problem", blockProblems(b, null).some((p) => p.includes("b")));
}
{
  const b = got({ field: "status", extends: "case" });
  expect("a status enum the block does not cover is a problem", blockProblems(b, ["open", "working", "resolved", "dropped", "parked"]).some((p) => p.includes("parked")));
  expect("a state the enum does not hold is a problem", blockProblems(b, ["open"]).some((p) => p.includes("working")));
  expect("the matching enum is no problem", blockProblems(b, ["open", "working", "resolved", "dropped"]).length === 0);
}

// The kind the machine runs.
{
  const b = got({ field: "status", extends: "case" });
  const k = kindFrom(b);
  expect("the kind starts absent", k.initial.s === "absent" && k.states["absent"]?.stage === "absent");
  expect("the kind stores its record", k.stored?.record === "thing");
  expect("the machine finds no fault with it", kindProblems(new Map([[k.id, describeBlock(b)]])).length === 0);
  expect("a status the block does not know reads null", statusIn(b, { status: "nope" }) === null);
  expect("a record with no status reads null when the block has no default", statusIn(b, {}) === null);
  expect("the way from absent to resolved is two hops", pathBetween(b, "absent", "resolved")?.length === 2);
  expect("one row carries open to working", eventBetween(b, "open", "working") === "start");
  expect("no row carries resolved to working", eventBetween(b, "resolved", "working") === null);
}

// The door.
{
  const b = got({ field: "status", extends: "plan", default: "planned" });
  const k = describeBlock(b);
  const person: Actor = { kind: "person", id: "torian", verified: true };
  const agent: Actor = { kind: "agent", id: "products-agent", session: null };
  expect("a write that keeps the status passes", recordAdmission(b, k, { id: "a", status: "active" }, { id: "a", status: "active" }, agent).then === "pass");
  expect("a move the table has a row for passes for a person", recordAdmission(b, k, { id: "a", status: "active" }, { id: "a", status: "done" }, person).then === "pass");
  expect("a person's move by an agent is held", recordAdmission(b, k, { id: "a", status: "active" }, { id: "a", status: "done" }, agent).then === "hold");
  expect("a move no row carries is refused for a person too", recordAdmission(b, k, { id: "a", status: "done" }, { id: "a", status: "planned" }, person).then === "refuse");
  expect("a status the kind does not know is refused", recordAdmission(b, k, { id: "a", status: "active" }, { id: "a", status: "nope" }, person).then === "refuse");
  expect("a new record may be written two hops in", recordAdmission(b, k, null, { id: "a", status: "active" }, person).then === "pass");
  expect("a new record a person alone may reach is held for an agent", recordAdmission(b, k, null, { id: "a", status: "done" }, agent).then === "hold");
}
{
  const b = got({ field: "items[].status", kind: "thing-item", states: { pending: { stage: "open" }, done: { stage: "done", absorbing: true } }, events: { add: { by: "anyone", why: "x" }, do: { by: "anyone", why: "y" } }, moves: [{ from: "absent", on: "add", to: "pending" }, { from: "pending", on: "do", to: "done" }] });
  const k = describeBlock(b);
  const person: Actor = { kind: "person", id: "torian", verified: true };
  const one = { id: "a", items: [{ id: "i1", status: "pending" }] };
  expect("each item of the list is its own node", recordAdmission(b, k, one, { id: "a", items: [{ id: "i1", status: "done" }] }, person).then === "pass");
  expect("an item that leaves an absorbing state is refused", recordAdmission(b, k, { id: "a", items: [{ id: "i1", status: "done" }] }, one, person).then === "refuse");
  expect("an item added to the list passes", recordAdmission(b, k, one, { id: "a", items: [{ id: "i1", status: "pending" }, { id: "i2", status: "pending" }] }, person).then === "pass");
}

// The repository as it stands.
{
  const { blocks, problems } = readBlocks();
  expect("every committed block resolves with no problem", problems.length === 0, problems.join("; "));
  expect("the pilot blocks are the six", blocks.map((b) => b.kind).join(",") === "bug,goal,meeting,meeting-agenda-item,risk,support-case", blocks.map((b) => b.kind).join(","));
  expect("each block's states are its schema's status words", blocks.every((b) => {
    const schema = JSON.parse(readFileSync(join(root, "packages/naive/src/records", b.schema), "utf8")) as unknown;
    const values = statusEnum(schema, b.field);
    return values !== null && values.every((v) => v in b.states) && Object.keys(b.states).every((s) => values.includes(s));
  }));
  expect("blocks.ts matches a fresh run", readFileSync(join(root, "packages/naive/src/engine/kinds/blocks.ts"), "utf8") === renderBlocks(blocks));
  const coverage = JSON.parse(readFileSync(join(root, "packages/naive/src/checks/graph-coverage.json"), "utf8")) as { covered: Record<string, string>; exceptions: Record<string, string> };
  const next = withCoverage(coverage, blocks);
  expect("every block's key is covered by its kind", blocks.every((b) => next.covered[coverageKey(b)] === b.kind));
  expect("no block's key is still an exception", blocks.every((b) => !(coverageKey(b) in next.exceptions)));
  expect("the committed coverage already holds them", blocks.every((b) => coverage.covered[coverageKey(b)] === b.kind && !(coverageKey(b) in coverage.exceptions)));
  expect("withCoverage touches nothing else", Object.keys(coverage.exceptions).filter((k) => !(k in next.exceptions)).every((k) => blocks.some((b) => coverageKey(b) === k)));
}

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exitCode = failed ? 1 : 0;
