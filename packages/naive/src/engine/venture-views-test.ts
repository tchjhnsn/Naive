// Tests the views of the venture record (packages/naive/src/engine/venture-views.ts): each view reads only the
// fields it owns, a write through one touches nothing else and seeds the section the venture schema requires,
// `statementsIn` names only the statements a write confirms, and `ventureViewFor` answers for the fields the two
// views own and for nothing else, so id, name, parent, phase, owner and status are out of reach of every route.

import { isVentureView, statementsIn, ventureViewFor, viewOf, withView } from "./venture-views.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail = ""): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || !detail ? "" : `\n      ${detail}`}`);
  if (!ok) failed++;
};
const eq = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const venture = {
  id: "steadfast", name: "Steadfast", parent: null, phase: "discovery", owner: "self", status: "active",
  core: { promise: "Strong again", competence: "Programs that fit a week" },
  brand: { tagline: "Three hours a week." },
  industry: { system: "naics", code: "611620", label: "Sports and Recreation Instruction" },
  form: { legal_form: "llc" },
};

expect("the views are the two the data model declares", isVentureView("venture-core") && isVentureView("venture-industry") && !isVentureView("venture"));

expect("a view reads only the fields it owns",
  eq(viewOf("venture-core", venture), { promise: "Strong again", competence: "Programs that fit a week", tagline: "Three hours a week." })
  && eq(viewOf("venture-industry", venture), { system: "naics", code: "611620", label: "Sports and Recreation Instruction" }),
  JSON.stringify({ core: viewOf("venture-core", venture), industry: viewOf("venture-industry", venture) }));
expect("an empty value is left out, as a venture past discovery starts with empty strings",
  eq(viewOf("venture-core", { core: { promise: "", competence: "Still here" } }), { competence: "Still here" }));
expect("a record type that is no view of the venture reads as nothing", eq(viewOf("venture", venture), {}));

const labelled = withView("venture-industry", venture, { label: "Strength coaching for parents" });
expect("a write through a view sets its own field and touches nothing else",
  eq(labelled.industry, { system: "naics", code: "611620", label: "Strength coaching for parents" })
  && labelled.id === "steadfast" && labelled.phase === "discovery" && eq(labelled.form, { legal_form: "llc" }),
  JSON.stringify(labelled));
expect("a key the view does not own is dropped rather than written",
  eq(withView("venture-industry", venture, { phase: "scale", code: "541611" }).phase, "discovery")
  && eq((withView("venture-industry", venture, { phase: "scale", code: "541611" }).industry as { code: string }).code, "541611"));
expect("a section a write creates starts with what the venture schema requires",
  eq(withView("venture-industry", { id: "new" }, { code: "541611" }).industry, { system: "naics", code: "541611" })
  && eq(withView("venture-core", { id: "new" }, { competence: "Writing" }).core, { promise: "", competence: "Writing" }),
  JSON.stringify([withView("venture-industry", { id: "new" }, { code: "541611" }).industry, withView("venture-core", { id: "new" }, { competence: "Writing" }).core]));
expect("a view's top-level field is written at the top, not under a section",
  withView("venture-core", venture, { lifecycle_playbook: "software" }).lifecycle_playbook === "software");

expect("a write confirms only the statements its keys answer",
  eq(statementsIn("venture-core", { promise: "x", tagline: "y" }), ["mission", "tagline"])
  && eq(statementsIn("venture-core", { lifecycle_playbook: "software" }), [])
  && eq(statementsIn("venture-industry", { code: "611620" }), []),
  JSON.stringify(statementsIn("venture-core", { promise: "x", tagline: "y" })));

expect("each field of the venture record names the view that owns it and the key it sets",
  eq(ventureViewFor("core.promise"), { record: "venture-core", key: "promise" })
  && eq(ventureViewFor("brand.tagline"), { record: "venture-core", key: "tagline" })
  && eq(ventureViewFor("industry.label"), { record: "venture-industry", key: "label" }),
  JSON.stringify(ventureViewFor("industry.label")));
expect("the fields that are nobody's to edit by hand belong to no view",
  ["id", "name", "parent", "phase", "owner", "status", "form.legal_form", "core.promised_to", "core.must_not", "industry"]
    .every((f) => ventureViewFor(f) === null),
  ["id", "name", "parent", "phase", "owner", "status", "form.legal_form"].filter((f) => ventureViewFor(f) !== null).join(", "));

console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
