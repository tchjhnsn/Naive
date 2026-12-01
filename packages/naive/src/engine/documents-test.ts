// Tests the pure document render (EE-218, EE-282): a section bound to records as text, a list or a table, a written
// section and a hole filled from documents/<kind>.json, the read-back markers and the structured sections.
//
//   node packages/naive/src/engine/documents-test.ts
//
// Every case renders a kind added to a copy of the catalog from records held in memory, so nothing touches a venture.

import { catalog, passagePath, renderMarkdown, renderSections, type Read } from "./documents.ts";
import { draft } from "./generators/document-passages.ts";
import type { DocumentCatalog } from "../records/types/records.d.ts";

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };

type Section = DocumentCatalog["kinds"][number]["sections"][number];
const base = catalog();
const withKind = (sections: Section[]): DocumentCatalog => {
  const c = structuredClone(base);
  const k = structuredClone(c.kinds.find((x) => x.id === "one-pager") ?? c.kinds[0]);
  c.kinds.push({ ...k, id: "plan", title: "Plan", sections });
  return c;
};
const records: Record<string, { path: string; body: unknown }[]> = {
  "service-delivery/offers/*.json": [
    { path: "service-delivery/offers/a.json", body: { name: "Coaching | monthly", price: 120, tags: ["one", "two"], promise: "Run a 5k" } },
    { path: "service-delivery/offers/b.json", body: { name: "Plan", price: 40, tags: [], promise: ["Strength", "Mobility"] } },
  ],
  "finance/budget/2027.json": [{ path: "finance/budget/2027.json", body: { lines: [{ label: "Rent", amount: 900 }, { label: "Ads\nonline", amount: 150.5 }] } }],
  "foundation/problem.json": [{ path: "foundation/problem.json", body: { statement: "Runners stop after injury." } }],
  "marketing/brand.json": [{ path: "marketing/brand.json", body: { colors: { primary_dark: "#112233", accentColor: "#ff0", "soft-line": "a | b" } } }],
  "capabilities/processes/*.json": [
    { path: "capabilities/processes/intake.json", body: { name: "Intake", steps: [{ do: "Call", done: true, owners: ["Ana", "Bo"] }, { do: "Book", done: false, owners: [] }] } },
  ],
};
const passages = { kind: "plan", sections: { summary: { text: "We coach runners back.\n\nSecond paragraph.", by: "Torian", at: "2026-12-01T00:00:00Z" }, market: { text: "About 40,000 runners nearby.", by: "Torian", at: "2026-12-01T00:00:00Z" } } };
const read = (withPassages: boolean): Read => (path) => (path === passagePath("plan") ? (withPassages ? [{ path, body: passages }] : []) : records[path] ?? []);

const c = withKind([
  { id: "problem", title: "The problem", from: "foundation/problem.json", field: "statement" },
  { id: "offers", title: "What we sell", from: "service-delivery/offers/*.json", as: "list", field: "promise" },
  { id: "budget-lines", title: "Budget lines", from: "finance/budget/2027.json", as: "list", items: "lines", field: "label" },
  { id: "prices", title: "Prices", from: "service-delivery/offers/*.json", as: "table", columns: [{ title: "Offer", field: "name" }, { title: "Price", field: "price" }, { title: "Tags", field: "tags" }] },
  { id: "budget", title: "Budget", from: "finance/budget/2027.json", as: "table", items: "lines", columns: [{ title: "Line", field: "label" }, { title: "Amount", field: "amount" }] },
  { id: "summary", title: "Summary", write: "Say in two sentences what the business does and for whom." },
  { id: "story", title: "Our story", write: "Say why you started it." },
  { id: "market", title: "The market", hole: "How many customers there are. No record type holds market size yet." },
  { id: "staff", title: "Staff", hole: "Who works here. No record type holds staff yet." },
  { id: "colors", title: "Colours", from: "marketing/brand.json", as: "entries", field: "colors" },
  { id: "steps", title: "Steps", from: "capabilities/processes/*.json", as: "table", items: "steps", columns: [{ title: "Process", field: "^name" }, { title: "Step", field: "do" }, { title: "Done", field: "done" }, { title: "Owners", field: "owners" }] },
  { id: "missing", title: "Missing table", from: "people/people.json", as: "table", columns: [{ title: "Name", field: "name" }] },
]);
const md = renderMarkdown(c, "plan", read(true), { at: "2026-12-01T00:00:00Z" });

t("text stays as it was: the value and its source line", md.includes("## The problem\n\nRunners stop after injury.\n\nSource: `foundation/problem.json` (`statement`)\n"), md);
t("a list across records shows a string and each string of a list, citing every record",
  md.includes("## What we sell\n\n- Run a 5k\n- Strength\n- Mobility\n\nSource: `service-delivery/offers/a.json`, `service-delivery/offers/b.json` (`promise`)\n"), md);
t("a list with items shows each item's string and cites the field inside the items",
  md.includes("- Rent\n- Ads\nonline\n\nSource: `finance/budget/2027.json` (`lines.label`)\n"), md);
t("a table across records is one row per record: numbers as numbers, pipes escaped, a list of strings joined",
  md.includes("| Offer | Price | Tags |\n| --- | --- | --- |\n| Coaching \\| monthly | 120 | one, two |\n| Plan | 40 |  |\n\nSource: `service-delivery/offers/a.json`, `service-delivery/offers/b.json` (`name`, `price`, `tags`)\n"), md);
t("a table with items is one row per item, a line break in a cell made a space",
  md.includes("| Line | Amount |\n| --- | --- |\n| Rent | 900 |\n| Ads online | 150.5 |\n\nSource: `finance/budget/2027.json` (`lines.label`, `lines.amount`)\n"), md);
t("a written section with a passage shows it and cites documents/<kind>.json",
  md.includes("## Summary\n\nWe coach runners back.\n\nSecond paragraph.\n\nSource: `documents/plan.json` (`sections.summary.text`)\n"), md);
t("a written section with no passage says what to write", md.includes("## Our story\n\n_To write: Say why you started it._\n"), md);
t("a hole a person filled shows the passage, cited", md.includes("## The market\n\nAbout 40,000 runners nearby.\n\nSource: `documents/plan.json` (`sections.market.text`)\n"), md);
t("a hole with no passage is still a hole", md.includes("## Staff\n\n_Not recorded: Who works here. No record type holds staff yet._\n"), md);
t("a table whose record is missing says so", md.includes("## Missing table\n\n_Not recorded: no people/people.json in this venture."), md);
t("entries show a map as Key and Value, each key made readable and pipes escaped",
  md.includes("## Colours\n\n| Key | Value |\n| --- | --- |\n| Primary dark | #112233 |\n| Accent color | #ff0 |\n| Soft line | a \\| b |\n\nSource: `marketing/brand.json` (`colors`)\n"), md);
t("a ^ column reads the record an item sits in; a boolean shows Yes or No and a list of strings is joined",
  md.includes("| Process | Step | Done | Owners |\n| --- | --- | --- | --- |\n| Intake | Call | Yes | Ana, Bo |\n| Intake | Book | No |  |\n\nSource: `capabilities/processes/intake.json` (`name`, `steps.do`, `steps.done`, `steps.owners`)\n"), md);
t("without markers the copy carries no comment", !md.includes("<!--"), md);

const bare = renderMarkdown(c, "plan", read(false), { at: "2026-12-01T00:00:00Z" });
t("with no documents/<kind>.json the written section says what to write and the hole stays a hole",
  bare.includes("## Summary\n\n_To write: Say in two sentences what the business does and for whom._") && bare.includes("## The market\n\n_Not recorded: How many customers there are."), bare);

const marked = renderMarkdown(c, "plan", read(true), { at: "2026-12-01T00:00:00Z", markers: true });
t("markers wrap each section", marked.includes("<!-- naive:section problem -->\n## The problem\n\nRunners stop after injury.\n\nSource: `foundation/problem.json` (`statement`)\n\n<!-- naive:end -->\n"), marked);
t("a table across records names each row's record before the table",
  marked.includes("## Prices\n\n<!-- naive:rows service-delivery/offers/a.json,service-delivery/offers/b.json -->\n| Offer | Price | Tags |"), marked);
t("a table with items names each row as the record and its item",
  marked.includes("<!-- naive:rows finance/budget/2027.json#items/0,finance/budget/2027.json#items/1 -->\n| Line | Amount |"), marked);
t("entries name each key's row before the table",
  marked.includes("<!-- naive:rows marketing/brand.json#entries/primary_dark,marketing/brand.json#entries/accentColor,marketing/brand.json#entries/soft-line -->\n| Key | Value |"), marked);
t("markers change nothing else: removing them gives the plain copy",
  marked.replace(/<!-- naive:(section [a-z0-9-]+|end) -->\n/g, "").replace(/<!-- naive:rows [^>]* -->\n/g, "").replace(/\n\n\n/g, "\n\n") === md, marked);

const linked = renderMarkdown(c, "plan", read(true), { at: "2026-12-01T00:00:00Z", link: (p) => (p.startsWith("service-delivery/") ? `Records/${p}` : null) });
t("link makes the first cell of a row a link to its record, and only where it gives one",
  linked.includes("| [Coaching \\| monthly](Records/service-delivery/offers/a.json) | 120 |") && linked.includes("| Rent | 900 |"), linked);

const sections = renderSections(c, "plan", read(true));
const by = (id: string) => sections.find((s) => s.id === id);
t("renderSections gives every section in catalog order", sections.map((s) => s.id).join(",") === "problem,offers,budget-lines,prices,budget,summary,story,market,staff,colors,steps,missing", sections.map((s) => s.id));
t("a bound text section: its kind, how it shows, its source and its value",
  by("problem")?.kind === "bound" && by("problem")?.as === "text" && by("problem")?.value === "Runners stop after injury."
  && JSON.stringify(by("problem")?.sources) === JSON.stringify([{ path: "foundation/problem.json", field: "statement" }]), by("problem"));
t("a list's value is its bullets, each sourced to its record or item",
  JSON.stringify(by("budget-lines")?.value) === JSON.stringify(["Rent", "Ads\nonline"]) && by("budget-lines")?.sources[1]?.item === 1, by("budget-lines"));
t("a table's value is its cells, a number kept a number, and its sources are its rows in order",
  JSON.stringify(by("budget")?.value) === JSON.stringify([["Rent", 900], ["Ads\nonline", 150.5]])
  && JSON.stringify(by("budget")?.sources) === JSON.stringify([{ path: "finance/budget/2027.json", item: 0 }, { path: "finance/budget/2027.json", item: 1 }]), by("budget"));
t("entries keep each raw key and value, sourced to the key's field",
  JSON.stringify(by("colors")?.value?.[0]) === JSON.stringify(["primary_dark", "#112233"]) && by("colors")?.sources[1]?.field === "colors.accentColor" && by("colors")?.as === "entries", by("colors"));
t("a table keeps a boolean a boolean in its value", JSON.stringify(by("steps")?.value?.[0]) === JSON.stringify(["Intake", "Call", true, "Ana, Bo"]), by("steps"));
t("a written section names the passage it came from and where an edit goes",
  by("summary")?.kind === "written" && by("summary")?.value === "We coach runners back.\n\nSecond paragraph." && by("summary")?.sources[0]?.path === "documents/plan.json"
  && by("story")?.value === null && by("story")?.sources[0]?.field === "sections.story.text", [by("summary"), by("story")]);
t("a hole is kind hole, with the passage as its value once filled", by("market")?.kind === "hole" && by("market")?.value === "About 40,000 runners nearby." && by("staff")?.value === null, [by("market"), by("staff")]);
t("each section's Markdown is the copy's own lines", sections.every((s) => !s.markdown || md.includes(s.markdown)), sections.map((s) => s.markdown.slice(0, 80)));
t("with markers each section's Markdown is wrapped", renderSections(c, "plan", read(true), { markers: true }).every((s) => !s.markdown || (s.markdown.startsWith(`<!-- naive:section ${s.id} -->`) && s.markdown.includes("<!-- naive:end -->"))), "");

// Optional sections still go out when there is nothing to show, a table included.
const opt = withKind([{ id: "t", title: "T", from: "people/people.json", as: "table", optional: true, columns: [{ title: "Name", field: "name" }] }, { id: "l", title: "L", from: "finance/budget/2027.json", as: "list", items: "nowhere", field: "label", optional: true }]);
t("an optional table or list with nothing to show leaves the section out", !/## T\b|## L\b/.test(renderMarkdown(opt, "plan", read(true), { at: "x" })), renderMarkdown(opt, "plan", read(true), { at: "x" }));

// Every shipped kind renders, with sections made from the same lines as the copy.
for (const k of base.kinds) {
  const copy = renderMarkdown(base, k.id, () => [], { at: "2026-12-01T00:00:00Z" });
  const parts = renderSections(base, k.id, () => []);
  t(`${k.id}: renders, and each section's Markdown is in the copy`, parts.length === k.sections.length && parts.every((s) => !s.markdown || copy.includes(s.markdown)), k.id);
}

// The generator drafts a record that passes its schema, stamped with who wrote it.
const d = draft({ kind: "plan", section: "summary", text: "We coach runners.", by: "Torian", at: "2026-12-01T00:00:00Z" });
t("the generator drafts documents/<kind>.json for one passage", d.ok && d.route === "documents/plan" && JSON.stringify(d.draft?.sections.summary) === JSON.stringify({ text: "We coach runners.", by: "Torian", at: "2026-12-01T00:00:00Z" }), d);
t("the generator refuses a passage with no writer", !draft({ kind: "plan", section: "summary", text: "x" }).ok, "");

console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
