// Tests the one field path grammar (packages/naive/src/core/field-path.ts, EE-300): what the parser takes
// and refuses, what a path reads in a record, what a JSON Schema declares, and that a list is never crossed
// by a field step, which is the rule the two spellings before it could not state.
//
//   node packages/naive/src/core/field-path-test.ts

import { EACH, fieldPathText, isFieldPath, joinPaths, parseFieldPath, schemaHasPath, valueAt, valuesAt } from "./field-path.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
  if (!ok) failed++;
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// The grammar.
expect("a.b is two field steps", same(parseFieldPath("a.b"), [{ k: "field", name: "a" }, { k: "field", name: "b" }]));
expect("a[].b names every item", same(parseFieldPath("a[].b"), [{ k: "field", name: "a" }, { k: "each" }, { k: "field", name: "b" }]));
expect("a[key].b names one item", same(parseFieldPath("a[deal_size_usd].b"), [{ k: "field", name: "a" }, { k: "item", key: "deal_size_usd" }, { k: "field", name: "b" }]));
expect("a path may end in a list", same(parseFieldPath("steps[]"), [{ k: "field", name: "steps" }, { k: "each" }]));
for (const bad of ["", ".", "a.", ".a", "a..b", "a[", "a]", "a[b", "a[b].", "1a", "a-b", "a b", "a[b.c]", "[]"])
  expect(`${JSON.stringify(bad)} is not a field path`, parseFieldPath(bad) === null && !isFieldPath(bad));
expect("every step list writes back as its path", ["a", "a.b", "a[].b", "a[k].b", "steps[]", "a[k]"].every((p) => fieldPathText(parseFieldPath(p) ?? []) === p));

// Composing, which is what a document section does instead of gluing two strings with a dot.
expect("joinPaths reads a field of every item", fieldPathText(joinPaths("steps", EACH, "do") ?? []) === "steps[].do");
expect("joinPaths refuses a path that is not one", joinPaths("steps", EACH, "not a field") === null);

// Reading a record.
const body = {
  name: "Intake",
  core: { promise: "We coach runners back.", must_not: null },
  steps: [{ id: "call", do: "Call", owners: ["Ana"] }, { id: "book", do: "Book" }],
  cells: { deal_size_usd: { value: 1200 }, sales_cycle_days: { value: 30 } },
};
expect("a field path reads one value", valueAt(body, "core.promise") === "We coach runners back.");
expect("a field whose value is null reads null", valuesAt(body, "core.must_not").length === 1 && valueAt(body, "core.must_not") === null);
expect("a field the record lacks reads none", same(valuesAt(body, "core.missing"), []) && valueAt(body, "core.missing") === undefined);
expect("[] reads the field of every item", same(valuesAt(body, "steps[].do"), ["Call", "Book"]));
expect("[] skips an item that lacks the field", same(valuesAt(body, "steps[].owners"), [["Ana"]]));
expect("[id] reads the item with that id", same(valueAt(body, "steps[book].do"), "Book"));
expect("[n] reads the item at that index when no id matches", same(valueAt(body, "steps[1].do"), "Book"));
expect("[key] reads a map's value", valueAt(body, "cells[deal_size_usd].value") === 1200);
expect("a field step never crosses a list", same(valuesAt(body, "steps.do"), []));
expect("a path the parser refuses reads none", same(valuesAt(body, "steps..do"), []));

// A JSON Schema.
const schema = {
  type: "object",
  properties: {
    name: { type: "string" },
    core: { type: "object", properties: { promise: { type: "string" } } },
    steps: { type: "array", items: { $ref: "#/$defs/step" } },
    colors: { type: "object", additionalProperties: { type: "string" } },
    tokens: { type: "object", patternProperties: { "^[a-z]+$": { type: "object", properties: { hex: {} } } } },
    part: { $ref: "other.schema.json#/$defs/thing" },
  },
  $defs: { step: { type: "object", properties: { do: { type: "string" } } } },
};
expect("a declared field holds", schemaHasPath(schema, "core.promise"));
expect("a field the schema lacks does not hold", !schemaHasPath(schema, "core.missing") && !schemaHasPath(schema, "missing"));
expect("[].field follows a local $defs reference into the items", schemaHasPath(schema, "steps[].do"));
expect("[key].field reads one item of a list", schemaHasPath(schema, "steps[call].do"));
expect("a field step over a list does not hold", !schemaHasPath(schema, "steps.do"));
expect("[] over something that is not a list does not hold", !schemaHasPath(schema, "core[].promise"));
expect("[key] reads a free map's value", schemaHasPath(schema, "colors[primary]") && !schemaHasPath(schema, "colors[primary].hex"));
expect("[key] reads one patternProperties value", schemaHasPath(schema, "tokens[brand].hex"));
expect("[key] over a closed object does not hold", !schemaHasPath(schema, "core[promise]"));
expect("a step into another file's part is accepted", schemaHasPath(schema, "part.anything.at.all"));
expect("an empty path never holds", !schemaHasPath(schema, "") && !schemaHasPath(schema, "a..b"));
expect("a schema that is not an object never holds", !schemaHasPath(null, "a") && !schemaHasPath("x", "a"));

console.log(failed ? `${failed} failed` : "field path grammar: all pass");
process.exitCode = failed ? 1 : 0;
