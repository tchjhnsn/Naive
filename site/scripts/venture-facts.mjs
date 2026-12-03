// Writes generated/venture-facts.json for the marketing components, through the publishing gate.
// The venture is NAIVE_VENTURE (a venture folder, such as Torian's ~/workspace/naive/naive, or one exported from
// the store). Without it, the build copies site/facts/venture-facts.json, the last facts written from the company
// venture, since its records live in the tenant's store and not in this repository (EE-118 step 9c). Those facts
// are public by construction. --freeze also rewrites that snapshot from NAIVE_VENTURE.
// A field reaches the site only when naive-framework/src/engine/visibility.mjs says it may: the field itself when a person
// approved its wording as public, or its approved public variant (an MDX file with variant_of). Every
// other field is internal and is left out, so the site never shows an internal record's own words.
// Fields asked for: foundation/problem.json statement, segment and forms; venture.json core.promise (the
// mission); the business's default language (venture.json language, EE-295); the tagline decision's answer; every
// approved marketing-message record (EE-216), with its own language when it names one; and, under layout, those
// messages placed into containers (EE-280) by the layout role's placeMessages, page by page in sitemap order, with the
// chrome. The home page and the footer render the containers and nothing else. A freeze whose placement has a problem
// writes nothing. Phases are method level (Naive's purpose/frameworks, read from the installed package), not the venture's.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { publicValue } from "naive-framework/src/engine/visibility.mjs";
import { gate, report } from "naive-framework/src/functions/marketing-and-sales/marketing/copy.mjs";
import { placeMessages } from "naive-framework/src/roles/web-and-digital-interface-designer/layout.mjs";
import { naivePhases } from "./naive.ts";

const SNAPSHOT = new URL("../facts/venture-facts.json", import.meta.url).pathname;
// NAIVE_PUBLISH_OUT moves the output (default site/), for naive publish build.
const out = process.env.NAIVE_PUBLISH_OUT ? join(resolve(process.env.NAIVE_PUBLISH_OUT), "generated") : new URL("../generated/", import.meta.url).pathname;
const json = (p) => JSON.parse(readFileSync(p, "utf8"));
const CATALOG = new URL(import.meta.resolve("naive-framework/src/roles/web-and-digital-interface-designer/containers.json")).pathname;
const freeze = process.argv.includes("--freeze");
if (freeze && !process.env.NAIVE_VENTURE) throw new Error("--freeze needs NAIVE_VENTURE: the venture to write the snapshot from");

// The venture's own facts: from NAIVE_VENTURE through the gate, else the snapshot. The snapshot holds no phases.
let facts;
if (process.env.NAIVE_VENTURE) {
  const root = resolve(process.env.NAIVE_VENTURE);
  const profile = json(join(root, "venture.json"));
  facts = { venture: profile.id };
  // The business's default language (EE-295), a BCP 47 tag the site writes as <html lang>; each message names its own
  // only when it has one, so a word in another language carries its lang where it sits.
  if (typeof profile.language === "string") facts.language = profile.language;
  const put = (name, rel, field) => {
    const v = publicValue(root, rel, field);
    if (v) facts[name] = { value: v.value, source: v.from === "field" ? `${rel}#${field}` : v.from };
  };
  put("problem", "foundation/problem.json", "statement");
  put("segment", "foundation/problem.json", "segment");
  put("forms", "foundation/problem.json", "forms");
  if (Array.isArray(facts.forms?.value)) facts.forms.value = facts.forms.value.map((f) => f.statement ?? f);
  put("promise", "venture.json", "core.promise");
  put("tagline", "marketing/decisions/tagline.decision.json", "answer");
  // The site's words (EE-216): every marketing-message record, once the copy gate says a person stands behind each
  // element the sitemap plans. A gate that refuses stops the freeze, so the snapshot only ever holds approved words.
  // A cite outside the business (an absolute path to a research file) stays in the record and out of the site.
  const g = gate(root);
  if (!g.ok && freeze) throw new Error(`the copy gate refuses, so nothing is frozen:\n${g.errors.join("\n")}`);
  if (g.ok) {
    facts.messages = {};
    for (const e of report(root).elements) {
      if (e.state !== "live") continue;
      const m = json(join(root, e.file));
      facts.messages[e.element] = { text: m.text, kind: m.kind, ...(typeof m.language === "string" ? { language: m.language } : {}), ...(m.destination ? { destination: m.destination } : {}), source: e.file, cites: m.cites.filter((c) => !c.record.startsWith("/")).map((c) => c.record + (c.field ? `#${c.field}` : "")) };
    }
    facts.copy_gate = { ok: true, mode: g.mode };
    // The layout (EE-280): every approved message in a container, so no word on a page is loose.
    // A business with no sitemap plans no page, as the copy gate says, so it has no layout either.
    const map = ["marketing/sitemap.json", "operations/marketing/sitemap.json"].map((f) => join(root, f)).find(existsSync);
    if (map) {
      const placed = placeMessages(json(CATALOG), json(map).pages, Object.entries(facts.messages).map(([id, m]) => ({ id, kind: m.kind, ...(m.destination ? { destination: m.destination } : {}) })));
      if (placed.problems.length && freeze) throw new Error(`the layout refuses, so nothing is frozen:\n${placed.problems.map((p) => p.message).join("\n")}`);
      facts.layout = { pages: Object.fromEntries(placed.pages.map((p) => [p.path, p.containers])), chrome: placed.chrome };
    }
  }
  if (freeze) { mkdirSync(join(SNAPSHOT, ".."), { recursive: true }); writeFileSync(SNAPSHOT, JSON.stringify(facts, null, 2) + "\n"); }
} else {
  facts = json(SNAPSHOT);
  delete facts.phases;
}
// The phases are Naive's phase modules (packages/naive/src/phases/<id>/phase.json, EE-126), in step order.
facts.phases = { value: naivePhases().map(({ name, question, gate }) => ({ name, question, gate: gate?.name })), source: "packages/naive/src/phases/<id>/phase.json" };

mkdirSync(out, { recursive: true });
writeFileSync(join(out, "venture-facts.json"), JSON.stringify(facts, null, 2) + "\n");
console.log(`venture facts written from ${process.env.NAIVE_VENTURE ? facts.venture : "site/facts/venture-facts.json"}`);
