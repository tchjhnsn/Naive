// Breaks check-documents on copies, and renders a document from a copy of an example venture (EE-218).
//
//   node packages/naive/src/checks/check-documents-test.ts
//
// Each catalog case copies the catalog and the files it cites into a small EE_ROOT, breaks one rule, and expects the
// check to name it. The ladder cases build a venture's artifact records by hand and expect the check to refuse a rung
// whose rung below is missing or unapproved. The render cases run naive render against a copy of the software example.

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { Artifact, DocumentCatalog } from "../records/types/records.d.ts";
import { readDataModel } from "../records/index.ts";
import { ARTIFACT_SCHEMA, CATALOG, DATA_MODEL, DEPARTMENTS, FUNCTIONS } from "./check-documents.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
const CHECK = join(repo, "packages/naive/src/checks/check-documents.ts");
const RENDER = join(repo, "packages/naive/src/engine/render-document.ts");
const EXAMPLE = join(repo, "packages/naive/src/records/examples/software/ventures/relay");
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "check-documents-test-"));
const run = (script: string, args: string[] = [], env: Record<string, string> = {}) => {
  const r = spawnSync(process.execPath, [script, ...args], { encoding: "utf8", env: { ...process.env, ...env } });
  return { status: r.status, out: r.stdout + r.stderr };
};
const original = JSON.parse(readFileSync(join(repo, CATALOG), "utf8")) as DocumentCatalog;

// The brand schemas a kind's style names (EE-230), at the paths the data model gives them, as the check reads them.
const STYLE_SCHEMAS = ["marketing-brand", "marketing-design-system"].flatMap((id) => {
  const schema = readDataModel().records.find((r) => r.id === id)?.schema;
  return typeof schema === "string" ? [schema] : [];
});
// Every record schema, so a section's fields are checked against the record types it reads (EE-282).
const RECORD_SCHEMAS = readdirSync(join(repo, "packages/naive/src/records")).filter((f) => f.endsWith(".schema.json")).map((f) => `packages/naive/src/records/${f}`);
/** A small copy of the repository: the catalog, what it cites, and every function's decisions.json for the classes a rung may require. */
function copyRoot(root: string) {
  for (const f of [CATALOG, DEPARTMENTS, DATA_MODEL, ARTIFACT_SCHEMA, ...STYLE_SCHEMAS, ...RECORD_SCHEMAS]) { mkdirSync(dirname(join(root, f)), { recursive: true }); cpSync(join(repo, f), join(root, f)); }
  cpSync(join(repo, FUNCTIONS), join(root, FUNCTIONS), { recursive: true, filter: (src) => !/\/(skills|templates|frameworks|workflows)(\/|$)/.test(src) });
}

let n = 0;
/** A copy of the repository's files with the catalog changed, run through the check. */
function broken(change: (_c: DocumentCatalog) => void, ventures: string[] = []) {
  const root = join(tmp, `c-${++n}`);
  copyRoot(root);
  const c = structuredClone(original); change(c);
  writeFileSync(join(root, CATALOG), JSON.stringify(c, null, 2) + "\n");
  return run(CHECK, ventures, { EE_ROOT: root });
}
const fails = (name: string, change: (_c: DocumentCatalog) => void, says: RegExp) => {
  const r = broken(change);
  t(name, r.status === 1 && says.test(r.out), r);
};
const kind = (c: DocumentCatalog, id: string) => {
  const k = c.kinds.find((x) => x.id === id);
  if (!k) throw new Error(`no kind ${id}`);
  return k;
};
const rung = (c: DocumentCatalog, id: string) => {
  const r = c.ladder.rungs.find((x) => x.id === id);
  if (!r) throw new Error(`no rung ${id}`);
  return r;
};

// The catalog Naive ships.
const ok = run(CHECK);
t("the repository's catalog passes", ok.status === 0 && /document kinds/.test(ok.out) && /a person decides/.test(ok.out), ok);
const json = JSON.parse(run(CHECK, ["--json"]).out) as { ok: boolean; kinds: number };
t("--json gives the kind count", json.ok && json.kinds === original.kinds.length, json);

fails("two rungs with no rung below them", (c) => { rung(c, "slides").after = null; }, /has 2 rungs with no rung below them, not one/);
fails("a rung that comes after no rung", (c) => { rung(c, "slides").after = "nowhere"; }, /comes after nowhere, which is not a rung/);
fails("a cycle in the ladder", (c) => { rung(c, "reading-copy").after = "live"; }, /does not reach the first rung|rungs with no rung below/);
fails("a format on a rung that does not list it", (c) => { rung(c, "slides").formats = ["html"]; }, /format pptx says it sits on slides, which does not list it/);
fails("a rule that names a format the catalog lacks and rules it out too", (c) => { c.rules[0].then = ["md"]; c.rules[0].not = ["md"]; }, /both points to md and rules it out/);
fails("a kind whose function is not a department", (c) => { kind(c, "one-pager").function = "accounting"; }, /function accounting, which .* does not list/);
// The schema's own enum catches a kind the catalog invents, so the cross-file rule is tested the way it can really
// break: the two files drifting apart, with artifact.schema.json no longer listing a kind the catalog uses.
{
  const root = join(tmp, "drift");
  copyRoot(root);
  const schema = JSON.parse(readFileSync(join(root, ARTIFACT_SCHEMA), "utf8")) as { properties: { kind: { enum: string[] } } };
  schema.properties.kind.enum = schema.properties.kind.enum.filter((k) => k !== "deck");
  writeFileSync(join(root, ARTIFACT_SCHEMA), JSON.stringify(schema, null, 2) + "\n");
  const r = run(CHECK, [], { EE_ROOT: root });
  t("an artifact kind the artifact schema no longer lists", r.status === 1 && /artifact of kind deck, which .*artifact\.schema\.json does not list/.test(r.out), r);
}
fails("a kind that climbs to no rung", (c) => { kind(c, "one-pager").highest_rung = "billboard"; }, /climbs to billboard, which is not a rung/);
fails("a kind with a format off its climb", (c) => { kind(c, "one-pager").formats = ["md", "pptx"]; }, /is made as pptx, which sits on slides, a rung off its climb/);
fails("a kind that skips the reading copy", (c) => { const k = kind(c, "pitch-deck"); k.formats = ["pptx"]; }, /no format on the first rung, so it would skip the reading copy/);
fails("a section that reads a path no record type matches", (c) => { kind(c, "one-pager").sections[0].from = "made/up.json"; }, /reads made\/up\.json, which no venture record type/);
fails("a rung that requires a decision class no function has", (c) => { rung(c, "live").requires = { records: [], meetings: [], decisions: ["vibes"] }; }, /class vibes, which no function's decisions\.json has/);
fails("a rung that requires a record no record type matches", (c) => { rung(c, "live").requires = { records: ["nowhere/at-all.json"], meetings: [], decisions: [] }; }, /requires the record nowhere\/at-all\.json/);
fails("a kind listed twice", (c) => { c.kinds.push(structuredClone(kind(c, "one-pager"))); }, /kind one-pager is listed twice/);

// A section's requires (EE-307): what it names is what it binds, and a status is one the record type lists.
const section = (c: DocumentCatalog, k: string, id: string) => {
  const s = kind(c, k).sections.find((x) => x.id === id);
  if (!s) throw new Error(`no section ${k}/${id}`);
  return s;
};
t("the roadmap's scope sections require the version scope committed or shipped",
  ["versions", "version-vision", "included", "excluded"].every((id) => (section(original, "product-roadmap", id).requires?.status ?? []).join() === "committed,shipped"),
  kind(original, "product-roadmap").sections.map((s) => [s.id, s.requires?.status]));
fails("a requires naming a status the record type does not list", (c) => { section(c, "product-roadmap", "versions").requires = { status: ["committed", "half-done"] }; }, /requires the status half-done, which the version-scope schema does not list \(it lists committed, proposed, shipped, superseded\)/);
fails("a requires naming a record the section does not bind", (c) => { section(c, "product-roadmap", "versions").requires = { records: ["product/bugs/*.json"] }; }, /requires the record product\/bugs\/\*\.json, which it does not bind/);
fails("a requires naming a record no record type matches", (c) => { section(c, "product-roadmap", "versions").requires = { records: ["nowhere/at-all.json"] }; }, /requires the record nowhere\/at-all\.json, which no venture record type/);
fails("a requires naming a decision class no function has", (c) => { section(c, "product-roadmap", "versions").requires = { decisions: ["vibes"] }; }, /requires a decision of class vibes, which no function's decisions\.json has/);
fails("a hole that names requires", (c) => { const s = kind(c, "product-roadmap").sections[0]; delete s.from; s.hole = "nothing holds it"; delete s.as; delete s.columns; s.requires = { status: ["committed"] }; }, /is a hole and names requires, which only a section that reads records uses/);
fails("a style field the brand schema does not define", (c) => { kind(c, "one-pager").style[0].field = "colours"; }, /one-pager is styled by marketing-brand colours, which is not a field of the marketing-brand schema/);
fails("a nested style field the brand schema does not define", (c) => { kind(c, "memo").style[0].field = "voice.loudness"; }, /memo is styled by marketing-brand voice\.loudness, which is not a field/);
fails("a token name is not a brand field: colors is a free map", (c) => { kind(c, "one-pager").style[0].field = "colors.primary"; }, /styled by marketing-brand colors\.primary, which is not a field/);
fails("a design-system field the schema does not define", (c) => { kind(c, "pitch-deck").style.push({ record_type: "marketing-design-system", field: "palette" }); }, /pitch-deck is styled by marketing-design-system palette, which is not a field/);
{
  // The record types a style names drift out of the data model: the check says so instead of passing.
  const root = join(tmp, "style-drift");
  copyRoot(root);
  const model = JSON.parse(readFileSync(join(root, DATA_MODEL), "utf8")) as { records: { id: string }[] };
  model.records = model.records.filter((r) => r.id !== "marketing-design-system");
  writeFileSync(join(root, DATA_MODEL), JSON.stringify(model, null, 2) + "\n");
  const r = run(CHECK, [], { EE_ROOT: root });
  t("a style record type the data model no longer has", r.status === 1 && /styled by marketing-design-system, which no record type in .*data-model\.json names with a schema/.test(r.out), r);
}
// Sections bound, written and holes, shown as text, a list, a table or entries (EE-282).
type Sec = DocumentCatalog["kinds"][number]["sections"][number];
const addSection = (c: DocumentCatalog, s: Sec) => { kind(c, "one-pager").sections.push(s); };
{
  const r = broken((c) => {
    addSection(c, { id: "plan-offers", title: "Offers", from: "service-delivery/offers/*.json", as: "table", columns: [{ title: "Offer", field: "name" }] });
    addSection(c, { id: "plan-summary", title: "Summary", write: "Say what the business does." });
    addSection(c, { id: "plan-colors", title: "Colours", from: "marketing/brand.json", as: "entries", field: "colors" });
  });
  t("a table, a written section and entries over real fields pass", r.status === 0, r);
}
fails("a table with no columns", (c) => addSection(c, { id: "x", title: "X", from: "service-delivery/offers/*.json", as: "table" }), /section x is a table with no columns/);
fails("a list with no field", (c) => addSection(c, { id: "x", title: "X", from: "service-delivery/offers/*.json", as: "list" }), /section x is a list with no field/);
fails("entries with no field", (c) => addSection(c, { id: "x", title: "X", from: "marketing/brand.json", as: "entries" }), /section x shows entries with no field/);
fails("a bound field the record type's schema does not define", (c) => { kind(c, "one-pager").sections[0].field = "nonsense"; }, /reads the field nonsense, which is not a field of the validation-problem schema|reads the field nonsense, which is not a field of the .* schema/);
fails("a column field the record type's schema does not define", (c) => addSection(c, { id: "x", title: "X", from: "service-delivery/offers/*.json", as: "table", columns: [{ title: "Colour", field: "colour" }] }), /section x has the column Colour reading colour, which is not a field of the service-offer schema/);
fails("an items path the record type's schema does not define", (c) => addSection(c, { id: "x", title: "X", from: "service-delivery/offers/*.json", as: "table", items: "rows", columns: [{ title: "Name", field: "^name" }] }), /section x reads items at rows, which is not a field/);
// The grammar is the catalog's own pattern (EE-300), so a path that is not one is refused before the field checks.
fails("a field that is not a field path", (c) => { kind(c, "one-pager").sections[0].field = "statement."; }, /sections\/0\/field: "statement\." does not match/);
fails("a column that crosses a list without naming it", (c) => addSection(c, { id: "x", title: "X", from: "capabilities/processes/*.json", as: "table", columns: [{ title: "Step", field: "steps.do" }] }), /section x has the column Step reading steps\.do, which is not a field of the .* schema/);
fails("a ^ column in a table with no items", (c) => addSection(c, { id: "x", title: "X", from: "service-delivery/offers/*.json", as: "table", columns: [{ title: "Name", field: "^name" }] }), /a \^ field reads the record an item sits in and the table names no items/);
fails("a written section that says how to show records", (c) => addSection(c, { id: "x", title: "X", write: "Say it.", as: "table" }), /section x is written and names as/);
fails("a written section that also reads a record", (c) => addSection(c, { id: "x", title: "X", write: "Say it.", from: "foundation/problem.json" } as Sec), /valid under each of more than one given schema|section x is written and also reads/);
fails("a first rung with no format Naive renders itself", (c) => { const f = c.formats.find((x) => x.id === "md"); if (f) f.renderer = "harness"; }, /has no format Naive renders itself/);

// A venture's own documents against the ladder.
let v = 0;
function venture(artifacts: Artifact[]) {
  const dir = join(tmp, `v-${++v}`);
  mkdirSync(join(dir, "artifacts"), { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", phase: "discovery" }) + "\n");
  for (const a of artifacts) writeFileSync(join(dir, "artifacts", `${a.id}.json`), JSON.stringify(a, null, 2) + "\n");
  return dir;
}
const artifact = (id: string, document_kind: string, format: Artifact["format"], approved_by?: string): Artifact =>
  ({ id, kind: "document", title: id, document_kind, format, approved_by, built_at: "2026-11-26T00:00:00Z", built_from: [{ record: "venture.json" }] });

const rightOrder = venture([
  artifact("site-copy-reading-copy", "site-copy", "md", "Torian"),
  artifact("site-copy-interactive", "site-copy", "html"),
]);
const good = run(CHECK, [rightOrder]);
t("a venture whose html sits on an approved reading copy passes", good.status === 0 && /2 rendered documents/.test(good.out), good);

const noCopy = venture([artifact("site-copy-interactive", "site-copy", "html")]);
const missing = run(CHECK, [noCopy]);
t("html with no reading copy rendered is refused", missing.status === 1 && /with no reading-copy of site-copy rendered/.test(missing.out), missing);

const unapproved = venture([
  artifact("site-copy-reading-copy", "site-copy", "md"),
  artifact("site-copy-interactive", "site-copy", "html"),
]);
const notYet = run(CHECK, [unapproved]);
t("html over an unapproved reading copy is refused", notYet.status === 1 && /has no approved_by: a person approves each rung before the next/.test(notYet.out), notYet);

const liveFirst = venture([artifact("site-copy-live", "site-copy", "site", "Torian")]);
const live = run(CHECK, [liveFirst]);
t("a live site with neither rung below it names both", live.status === 1 && /no reading-copy of site-copy rendered/.test(live.out) && /no interactive of site-copy rendered/.test(live.out), live);

// naive render against a copy of the software example venture.
const copy = join(tmp, "relay");
cpSync(EXAMPLE, copy, { recursive: true });
const rendered = run(RENDER, [copy, "one-pager"]);
const md = existsSync(join(copy, "artifacts/one-pager-reading-copy.md")) ? readFileSync(join(copy, "artifacts/one-pager-reading-copy.md"), "utf8") : "";
t("render writes the reading copy and its artifact record", rendered.status === 0 && md.includes("# One-pager") && existsSync(join(copy, "artifacts/one-pager-reading-copy.json")), rendered);
t("every section cites the record it came from", /Source: `foundation\/problem\.json` \(`statement`\)/.test(md) && /Source: `venture\.json` \(`core\.promise`\)/.test(md), md.slice(0, 400));
t("the reading copy opens with a title block and cites its records in footnotes", /^# One-pager\n\n\*\*Relay\*\* · .+ · Draft\n/.test(md) && /\n\[\^1\]: Source: /.test(md), md.slice(0, 400));
const record = JSON.parse(readFileSync(join(copy, "artifacts/one-pager-reading-copy.json"), "utf8")) as Artifact;
t("the artifact record names its kind, format and every record with a hash", record.document_kind === "one-pager" && record.format === "md"
  && record.built_from.length === 2 && record.built_from.every((b) => typeof b.sha256 === "string"), record);
t("the render does not approve anything: that is a person's", record.approved_by === undefined, record);
const adr = run(RENDER, [copy, "adr"]);
const adrMd = existsSync(join(copy, "artifacts/adr-reading-copy.md")) ? readFileSync(join(copy, "artifacts/adr-reading-copy.md"), "utf8") : "";
t("a hole section is always shown as a hole, naming the record that would hold it (EE-230)",
  adr.status === 0 && /## Consequences\n\n_Still to prepare: What becomes easier or harder because of this decision\._/.test(adrMd) && /- Consequences: What becomes easier or harder because of this decision\./.test(adrMd), adr.out + adrMd.slice(0, 400));

const again = run(RENDER, [copy, "site-copy", "--format", "html"]);
t("an interactive page before the reading copy is refused, naming the ladder", again.status === 1 && /ladder-order/.test(again.out) && /site-copy-reading-copy\.json is missing/.test(again.out), again);
run(RENDER, [copy, "site-copy"]);
const beforeApproval = run(RENDER, [copy, "site-copy", "--format", "html"]);
t("an interactive page over an unapproved reading copy is refused", beforeApproval.status === 1 && /has no approved_by/.test(beforeApproval.out), beforeApproval);
const file = join(copy, "artifacts/site-copy-reading-copy.json");
writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, "utf8")), approved_by: "Torian" }, null, 2) + "\n");
const afterApproval = run(RENDER, [copy, "site-copy", "--format", "html"]);
t("once a person approved it, the html rung hands the work to the harness and renders nothing here",
  afterApproval.status === 0 && /the harness's to render, not Naive's/.test(afterApproval.out) && !existsSync(join(copy, "artifacts/site-copy-interactive.html")), afterApproval);
t("the harness is told which brand fields style the kind, by the records that hold them (EE-230)",
  /using only these fields: marketing\/brand\.json \(name, voice, fonts, typefaces, colors, marks, scopes\); marketing\/design-system\.json \(ethos, choices, components\)/.test(afterApproval.out), afterApproval);
// The live rung: its records, the rung below approved, and a decided public-commitment decision naming this document.
const approve = (id: string) => { const f = join(copy, `artifacts/${id}.json`); writeFileSync(f, JSON.stringify({ id, kind: "site", title: "Site copy", audience: ["customer"], document_kind: "site-copy", format: "html", built_at: "2026-11-01T00:00:00Z", built_from: [{ record: "venture.json" }], ...(existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {}), approved_by: "Torian" }, null, 2) + "\n"); };
approve("site-copy-interactive");
mkdirSync(join(copy, "governance"), { recursive: true });
if (!existsSync(join(copy, "governance/publication-policy.json"))) writeFileSync(join(copy, "governance/publication-policy.json"), "{}\n");
const noDecision = run(RENDER, [copy, "site-copy", "--format", "site"]);
t("the live rung is refused with no decided public-commitment decision for this document",
  noDecision.status === 1 && /no decided decision of class public-commitment names an artifact of site-copy/.test(noDecision.out), noDecision);
mkdirSync(join(copy, "decisions"), { recursive: true });
const decision = (name: string, body: object) => writeFileSync(join(copy, "decisions", `${name}.decision.json`), JSON.stringify({ id: name, question: "Publish?", class: "public-commitment", ...body }, null, 2) + "\n");
decision("publish-other", { status: "decided", applies_to: [{ file: "artifacts/one-pager-reading-copy.json" }] });
decision("publish-site-open", { status: "open", applies_to: [{ file: "artifacts/site-copy-interactive.json" }] });
const otherDoc = run(RENDER, [copy, "site-copy", "--format", "site"]);
t("a decision about another document, or one still open, unlocks nothing", otherDoc.status === 1 && /no decided decision of class public-commitment/.test(otherDoc.out), otherDoc);
decision("publish-site", { status: "decided", applies_to: [{ file: "artifacts/site-copy-interactive.json" }] });
const liveRung = run(RENDER, [copy, "site-copy", "--format", "site"]);
t("with the decision decided, the live rung is reachable and handed to the publishing gate", liveRung.status === 0 && /naive publish/.test(liveRung.out), liveRung);

const wrongFormat = run(RENDER, [copy, "software-requirements-spec", "--format", "pdf"]);
t("a format the kind is not made in is refused with why", wrongFormat.status === 1 && /format-not-for-kind/.test(wrongFormat.out) && /made as md only/.test(wrongFormat.out), wrongFormat);
const unknown = run(RENDER, [copy, "brochure"]);
t("a kind the catalog lacks is refused and points at the catalog", unknown.status === 1 && /no document kind brochure/.test(unknown.out) && /pull request/.test(unknown.out), unknown);

// The specification kinds (EE-264): one per information item ISO/IEC/IEEE 29148:2018 defines, and the test plan after
// ISO/IEC/IEEE 29119-3. Rendered against the example venture, first without the requirement records and then with
// them, so both the missing path and the cited path are exercised.
const render = (id: string) => {
  const r = run(RENDER, [copy, id]);
  const file = join(copy, `artifacts/${id}-reading-copy.md`);
  return { ...r, md: existsSync(file) ? readFileSync(file, "utf8") : "" };
};
for (const gone of ["requirements-spec", "spec"]) {
  const r = run(RENDER, [copy, gone]);
  t(`${gone} is no longer a kind: one level, one kind`, r.status === 1 && new RegExp(`no document kind ${gone}`).test(r.out), r);
}

const noRequirements = render("stakeholder-requirements-spec");
t("a required section whose record the venture lacks is shown as missing, in plain words",
  noRequirements.status === 0 && /## The stakeholder requirements\n\n_Still to prepare: the requirements' statement\._/.test(noRequirements.md),
  noRequirements.md.slice(0, 600));
t("an optional section whose record the venture lacks is left out entirely",
  !/The business processes it must serve/.test(noRequirements.md) && !/The assumptions it rests on/.test(noRequirements.md), noRequirements.md);

const requirement = (id: string, statement: string, kind: string, ref: string) => writeFileSync(join(copy, "foundation/requirements", `${id}.json`),
  JSON.stringify({ id, statement, derives_from: ["scale"], verified_by: { kind, ref } }, null, 2) + "\n");
mkdirSync(join(copy, "foundation/requirements"), { recursive: true });
requirement("one-step-install", "The installer shall finish in one step on every supported operating system", "check", "npm test");
requirement("no-drift", "Two machines installing the same version shall get the same files", "evidence", "flag-fixes-20261101090000");
writeFileSync(join(copy, "foundation/constraints.json"), JSON.stringify({ venture: "relay", must_not: [{ id: "no-telemetry", statement: "Never phone home from the installer", why: "The users are maintainers" }] }, null, 2) + "\n");

const strs = render("stakeholder-requirements-spec");
t("the stakeholder requirements specification cites the business goals, the stakeholders and the requirements",
  strs.status === 0 && /The venture means to grow as a small, profitable tools company/.test(strs.md)
  && /Source: `foundation\/goals\/scale\.json` \(`statement`\)/.test(strs.md)
  && /Source: `foundation\/icp\/maintainers\.json` \(`who`\)/.test(strs.md)
  && /Source: `foundation\/requirements\/one-step-install\.json` \(`statement`\)/.test(strs.md), strs.md.slice(0, 1200));
t("a record whose field is structured is named for the writer, never invented",
  /_To be written from the constraints\._ \[\^\d+\]/.test(strs.md) && /\]: Source: `foundation\/constraints\.json`/.test(strs.md), strs.md);

const syrs = render("system-requirements-spec");
t("the system requirements specification cites the system's functions and each requirement",
  syrs.status === 0 && /Everything the CLI does to cut a release\./.test(syrs.md)
  && /Source: `product\/capabilities\/releasing\.json` \(`summary`\)/.test(syrs.md)
  && /Source: `foundation\/requirements\/no-drift\.json` \(`statement`\)/.test(syrs.md), syrs.md.slice(0, 1200));
t("the quality characteristics no record type holds are shown as a hole",
  /## The quality characteristics it must meet\n\n_Still to prepare: How well the whole system must perform/.test(syrs.md), syrs.md);

const srs = render("software-requirements-spec");
t("the software requirements specification keeps the product spec's sections and adds the requirements and their verification",
  srs.status === 0 && /Source: `products\/cli\.json` \(`description`\)/.test(srs.md) && /Source: `venture\.json` \(`core\.must_not`\)/.test(srs.md)
  && /## The requirements it must meet/.test(srs.md) && /## How each requirement is verified/.test(srs.md), srs.md.slice(0, 1200));
t("the interface the software presents is a hole, naming what does hold the outside systems",
  /## The interfaces it presents and depends on\n\n_Still to prepare: The commands, routes and flags the software presents, and the interfaces it calls\._/.test(srs.md), srs.md);

const plan = render("test-plan");
t("the test plan cites what is under test, what must hold and the evidence so far",
  plan.status === 0 && /Source: `product\/capabilities\/changelog\.json` \(`name`\)/.test(plan.md)
  && /Source: `foundation\/requirements\/one-step-install\.json` \(`statement`\)/.test(plan.md)
  && /Source: `evidence\/results\/flag-fixes-20261101090000\.json`/.test(plan.md), plan.md.slice(0, 1200));
t("the test environment and the schedule are holes, because no record type holds either",
  /## The environment each check runs in\n\n_Still to prepare: Which machine, data and credentials/.test(plan.md)
  && /## When the testing happens\n\n_Still to prepare: The dates the testing is planned for/.test(plan.md), plan.md);
t("the behaviours under test are a hole, because the data model maps no feature file",
  /## The behaviours under test\n\n_Still to prepare: The behaviours each check runs, written as Gherkin scenarios\._/.test(plan.md), plan.md);

const specDocuments = run(CHECK, [copy]);
t("every specification and the test plan sit on the reading copy, which the ladder accepts",
  specDocuments.status === 0 && /rendered documents climbing the ladder in order/.test(specDocuments.out), specDocuments);

console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
