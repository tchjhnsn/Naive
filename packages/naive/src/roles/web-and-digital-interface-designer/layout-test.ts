// Tests for the layout role's proof code (EE-279): the shipped catalog holds against the shipped matrix, a broken
// catalog is named, a business's messages land in their containers in sitemap order (the Hero gathering who-for and next-step), every word that has no container
// or no slot is a problem, and a container's source is refused for a forbidden framework, a stylesheet or a raw colour.
//
//   node packages/naive/src/roles/web-and-digital-interface-designer/layout-test.ts

import { readFileSync } from "node:fs";
import { catalogProblems, placeMessages, sourceProblems, type Matrix, type Message, type Page } from "./layout.ts";
import { readSchema } from "../../records/index.ts";
import type { ContainerCatalog } from "../../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail?: unknown) => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };
const read = <T,>(rel: string): T => JSON.parse(readFileSync(new URL(rel, import.meta.url), "utf8")) as T;

const catalog = read<ContainerCatalog>("./containers.json");
const matrix = read<Matrix>("../../functions/marketing-and-sales/marketing/site/matrix.json");
const messageKinds = (readSchema("marketing-message") as { $defs: { kind: { enum: string[] } } }).$defs.kind.enum;
const copy = (): ContainerCatalog => structuredClone(catalog);
const has = (xs: readonly string[], ...words: string[]) => xs.some((x) => words.every((w) => x.includes(w)));

// The catalog against the matrix.
expect("the shipped catalog holds against the shipped matrix", catalogProblems(catalog, matrix, messageKinds).length === 0, catalogProblems(catalog, matrix, messageKinds));
{
  const c = copy(); c.kinds = c.kinds.filter((k) => k.id !== "Proof");
  expect("a matrix component with no kind is named", has(catalogProblems(c, matrix, messageKinds), "proof", "Proof"));
}
{
  const c = copy(); c.kinds = c.kinds.map((k) => (k.id === "Footer" ? { ...k, holds: [] } : k));
  expect("a chrome item no kind holds is named", has(catalogProblems(c, matrix, messageKinds), "footer", "no kind"));
}
{
  const c = copy(); c.kinds = c.kinds.map((k) => (k.id === "HowItWorks" ? { ...k, slots: [...k.slots, { id: "more", element: "p", kinds: ["body"], required: false }] } : k));
  expect("two slots of one kind taking the same message kind is ambiguous", has(catalogProblems(c, matrix, messageKinds), "HowItWorks", "body"));
}
{
  const c = copy(); c.kinds = c.kinds.map((k) => (k.id === "Proof" ? { ...k, slots: [{ id: "point", element: "a", kinds: ["proof-point"], required: true }] } : k));
  expect("a link slot taking a kind that leads nowhere is named", has(catalogProblems(c, matrix, messageKinds), "Proof.point", "destination"));
}
{
  const c = copy(); c.kinds = c.kinds.map((k) => (k.id === "ForWhom" ? { ...k, slots: k.slots.map((s) => (s.id === "statement" ? { ...s, element: "h1" as const } : s)) } : k));
  expect("a second h1 slot in the catalog is named", has(catalogProblems(c, matrix, messageKinds), "h1", "ForWhom.statement"));
}
{
  const c = copy(); c.kinds = c.kinds.map((k) => (k.id === "Proof" ? { ...k, slots: [{ id: "point", element: "p", kinds: ["proof-point", "quote" as never], required: true }] } : k));
  expect("a slot kind that is no message kind is named", has(catalogProblems(c, matrix, messageKinds), "quote", "not a message kind"));
}

// Placing a business's messages: the home page of Naive's own business, in its sitemap order.
const home: Page = { path: "/", sections: [
  { item: "what", component: "Hero" }, { item: "who-for", component: "ForWhom" }, { item: "next-step", component: "CallToAction" },
  { item: "problem", component: "Problem" }, { item: "how", component: "HowItWorks" }, { item: "proof", component: "Proof" },
] };
const messages: Message[] = [
  { id: "home-what", kind: "headline" }, { id: "home-who-for", kind: "value-proposition" },
  { id: "home-next-step", kind: "cta-primary", destination: { kind: "path", value: "/waitlist" } },
  { id: "home-problem", kind: "body" }, { id: "home-how", kind: "body" }, { id: "home-proof", kind: "proof-point" },
  { id: "footer", kind: "footer" }, { id: "tagline", kind: "tagline" },
];
const placed = placeMessages(catalog, [home], messages);
expect("every message of the home page lands in a container, with no problem", placed.problems.length === 0, placed.problems);
expect("the containers follow the sitemap's order and kinds, with who-for and next-step inside the Hero", JSON.stringify(placed.pages[0].containers.map((c) => [c.item, c.kind])) === JSON.stringify([["what", "Hero"], ["problem", "Problem"], ["how", "HowItWorks"], ["proof", "Proof"]]), placed.pages[0].containers);
expect("the Hero holds the headline, who it is for and the next step together", JSON.stringify(placed.pages[0].containers[0].slots) === JSON.stringify({ headline: "home-what", subhead: "home-who-for", action: "home-next-step" }), placed.pages[0].containers[0].slots);
expect("each other message fills the slot that takes its kind", placed.pages[0].containers[3].slots.point === "home-proof" && placed.pages[0].containers[1].slots.statement === "home-problem");
{
  const apart = placeMessages(catalog, [{ path: "/", sections: home.sections.filter((s) => s.item !== "what") }], messages.filter((m) => m.id !== "home-what"));
  expect("with no Hero on the page, who-for and next-step keep containers of their own", JSON.stringify(apart.pages[0].containers.slice(0, 2).map((c) => [c.kind, c.slots])) === JSON.stringify([["ForWhom", { statement: "home-who-for" }], ["CallToAction", { action: "home-next-step" }]]) && apart.problems.length === 0, apart);
}
{
  const c = copy(); c.kinds = c.kinds.map((k) => (k.id === "Hero" ? { ...k, gathers: [{ item: "who-for", slot: "kicker" }] } : k));
  expect("a gathered item into a slot the kind lacks is named", has(catalogProblems(c, matrix, messageKinds), "Hero", "kicker"));
  const d = copy(); d.kinds = d.kinds.map((k) => (k.id === "Hero" ? { ...k, gathers: [{ item: "proof", slot: "subhead" }] } : k));
  expect("a gathered item whose message kind the slot does not take is named", has(catalogProblems(d, matrix, messageKinds), "Hero", "proof", "subhead"));
}
expect("the footer line sits in the Footer and the tagline in the Header", placed.chrome.some((c) => c.kind === "Footer" && c.slots.line === "footer") && placed.chrome.some((c) => c.kind === "Header" && c.slots.tagline === "tagline"));
expect("a message that says its page and item lands there whatever its id", placeMessages(catalog, [home], [...messages.filter((m) => m.id !== "home-proof"), { id: "proof-1", kind: "proof-point", page: "/", item: "proof" }]).pages[0].containers[3].slots.point === "proof-1");

const codes = (ms: Message[], pages: Page[] = [home]) => placeMessages(catalog, pages, ms).problems.map((p) => `${p.code}:${p.id ?? p.item}`);
expect("a message naming no section and no chrome item has no container", codes([...messages, { id: "home-pricing", kind: "body" }]).includes("unplaced:home-pricing"));
expect("a message whose kind its container does not take is refused", codes(messages.map((m) => (m.id === "home-proof" ? { ...m, kind: "headline" as const } : m))).includes("kind-refused:home-proof"));
expect("a second message for a filled slot is named", codes([...messages, { id: "what-2", kind: "headline", page: "/", item: "what" }]).includes("filled-twice:what-2"));
expect("a required slot left empty is named", codes(messages.filter((m) => m.id !== "home-what")).includes("required-empty:what"));
expect("a call to action that leads nowhere is named", codes(messages.map((m) => (m.id === "home-next-step" ? { ...m, destination: { kind: "none" as const } } : m))).includes("leads-nowhere:home-next-step"));
{
  const c = codes([...messages, { id: "home-faq", kind: "objection" }], [{ path: "/", sections: [...home.sections, { item: "faq", component: "Faq" }] }]);
  expect("a section whose component has no kind is named, and its message is not counted loose as well", c.includes("no-kind:faq") && !c.includes("unplaced:home-faq"), c);
}
expect("one h1 on each of two pages is no problem", codes([...messages, { id: "about-what", kind: "headline" }], [home, { path: "/about", sections: [{ item: "what", component: "Hero" }] }]).length === 0);
expect("a page with two filled h1 headings is named", codes([...messages, { id: "home-again", kind: "headline" }], [{ path: "/", sections: [...home.sections, { item: "again", component: "Hero" }] }]).some((c) => c.startsWith("two-h1")));

// A container's source.
const clean = `import Link from "next/link";
import { Button } from "@/components/ui/button";
// No rgb() and no #fff here: tokens only.
export function Proof() { return <section className="bg-ink text-paper border-rule"><p className="text-4xl">x</p></section>; }`;
expect("a container built with tokens and the stack passes", sourceProblems("components/containers/proof.tsx", clean, catalog).length === 0, sourceProblems("components/containers/proof.tsx", clean, catalog));
const flagged = (code: string, path = "components/containers/x.tsx") => sourceProblems(path, code, catalog);
expect("a stylesheet beside a container is refused", flagged("", "components/containers/hero.module.css").length === 1);
expect("an import from a forbidden framework is refused", has(flagged(`import { Button } from "react-bootstrap";`), "Bootstrap") && has(flagged(`import Box from "@mui/material/Box";`), "Material UI"));
expect("a forbidden framework's class is refused", has(flagged(`<a className="btn btn-primary">`), "Bootstrap") && has(flagged(`<div className="col-md-6">`), "Bootstrap"));
expect("a raw colour is refused", has(flagged(`<p className="text-[#ff0000]">`), "raw colour"));
expect("a colour function is refused", has(flagged(`<p className="bg-[rgb(0,0,0)]">`), "colour function") && has(flagged(`const c = "oklch(0.5 0.1 200)";`), "colour function"));
expect("a default palette colour is refused", has(flagged(`<p className="text-blue-500">`), "palette") && has(flagged(`<p className="bg-white">`), "palette"));
expect("an inline style and a style element are refused", has(flagged(`<p style={{ margin: 0 }}>`), "inline style") && has(flagged(`<style>{".x{}"}</style>`), "<style>"));
expect("each problem names its line", has(flagged(`const a = 1;\n<p style={{}}>`), "x.tsx:2"));

if (failed) { console.error(`\n${failed} failing`); process.exit(1); }
console.log("\nall passing");
