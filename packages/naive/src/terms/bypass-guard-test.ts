// Fails the suite when a symbolic check bypasses the EE-095 term engine and the Lean proofs.
//
//   node packages/naive/src/terms/bypass-guard-test.ts
//
// A symbolic check decides membership (does a thing fall under a term), relation (how two terms relate) or
// label (which term names a thing). It must reach EE-095 in one of three ways: import packages/naive/src/terms/engine.ts
// at runtime, directly or through a module it imports by a relative path; run packages/naive/src/terms/admit.ts, by
// passing its path to spawn, execFile, fork or exec (as a literal or through a variable set from one) or by
// importing it; or name a Lean theorem (the text `theorem <name>`) that packages/naive/lean/Naive/*.lean declares at the
// start of a line. Imports and admit paths are read from the code alone: comments and the contents of string
// and template literals are dropped first, and a type-only import is erased at runtime, so it does not count.
//
// The checks are found by scanning schema/ for check-* files and for files whose name holds "gate", ending
// .js, .mjs, .cjs, .ts, .mts or .cts, and every file found must be in REGISTRY below. A file found but not
// registered fails, so a new check cannot slip past by not being listed. A registered path that no longer
// exists fails too.
//
// The rule for the checks that predate this guard. Each existing file was read and given one of three kinds.
//   symbolic       it decides membership, relation or label, and it must reach EE-095.
//   not-symbolic   it decides shape, references, hashes, arithmetic, graph structure or access. No term is
//                  decided, so the engine has nothing to say. The reason names what it does decide.
//   unwired        it decides membership, relation or label but does not reach EE-095 yet. This is reviewed
//                  debt: it is printed on every run, and it fails once the file reaches the engine, so the
//                  entry moves to symbolic and the list only shrinks. Adding an entry here needs a reason a
//                  reviewer accepts, the same as any change to this file.
//
// What this does not prove: that an import of the engine is used for the decision, or that a named theorem
// proves what the check does. It is a tripwire on the wiring, not a proof of it.

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";

type Entry =
  | { kind: "symbolic" }
  | { kind: "not-symbolic"; reason: string }
  | { kind: "unwired"; reason: string };
type Registry = Readonly<Record<string, Entry>>;
type Wiring = { via: "engine"; chain: string[] } | { via: "admit" } | { via: "lean"; theorem: string };
type Finding = { file: string; fail: boolean; says: string };

const symbolic: Entry = { kind: "symbolic" };
const plain = (reason: string): Entry => ({ kind: "not-symbolic", reason });

export const REGISTRY: Registry = {
  "packages/naive/src/engine/phase-gate.ts": plain("gate strength (EE-156): grades each gate item's evidence by GRADE arithmetic, counts consenting interviews, compares levels with a policy's minimums and checks required fields are filled; it decides no term"),
  "packages/naive/src/engine/phase-gate-test.ts": plain("tests the gate strength ladders, policies and lifecycle enforcement on temp ventures"),
  "packages/naive/src/engine/spec-gates.ts": plain("SAD's 0A to 1B gate questions (EE-236): checks that named record fields are filled, listed values are present, counts meet a minimum and open decisions touch no listed path; it compares fields and decides no term"),
  "packages/naive/src/engine/gate-calibration.ts": plain("gate calibration (EE-157): compares market and industry cell values with listed values and numeric thresholds, clamps a share of reachable buyers into interview counts and raises gate levels by rule; it decides no term"),
  "packages/naive/src/engine/gate-calibration-test.ts": plain("tests gate calibration's counts, rules, validity windows, proposed decision, CLI and route on temp ventures"),
  "packages/naive/src/engine/check-artifacts.ts": plain("artifacts name records that exist, and a changed source hash marks one stale"),
  "packages/naive/src/checks/check-goals.ts": plain("the goal ledger across records (EE-210): parents exist without a cycle, a superseded goal names its successor, a settled goal has a note or a result, an active goal has an owner and a measure; it compares ids and statuses, not a term"),
  "packages/naive/src/checks/check-goals-test.ts": plain("breaks each rule of check-goals.ts on temp ventures"),
  "packages/naive/src/checks/check-derivation.ts": plain("the spec chain across records (EE-264): parents that resolve, a dead parent under a live child, a status ahead of its parents and a cycle, read from a declared table of reference fields; it compares ids and status stages, not a term"),
  "packages/naive/src/checks/check-derivation-test.ts": plain("breaks each rule of check-derivation.ts on fixtures"),
  "packages/naive/src/checks/check-visibility-rubric.ts": plain("the visibility rubric's shape (EE-222): unique criteria, channels and tool kinds, weights that sum to 1 and sources that are reference ids; it compares ids and adds up weights, not a term"),
  "packages/naive/src/checks/check-visibility-rubric-test.ts": plain("breaks each rule of check-visibility-rubric.ts on copies and temp ventures"),
  "packages/naive/src/checks/check-documents.ts": plain("the document catalog and the ladder (EE-218): formats, kinds and rungs that resolve, and a rung built only above an approved one; it compares ids and reads approved_by, not a term"),
  "packages/naive/src/checks/check-documents-test.ts": plain("breaks each rule of check-documents.ts on copies and temp ventures"),
  "packages/naive/src/checks/check-audience.ts": plain("the audience vocabulary (EE-303): the catalog and the id enum agree both ways, an artifact audience is a subset of its kind, a kind written outside the team does not read a private or sensitive field, and a public artifact has a publication policy and approved_by; it compares ids, not a term"),
  "packages/naive/src/checks/check-audience-test.ts": plain("breaks each rule of check-audience.ts on copies and temp ventures"),
  "packages/naive/src/checks/check-problems.ts": plain("the problem tree (EE-219): parents and causes resolve without a cycle, one target, a core problem per profile, and nothing downstream written before them; it compares ids and statuses, not a term"),
  "packages/naive/src/checks/check-problems-test.ts": plain("breaks each rule of check-problems.ts on copies and temp ventures"),
  "packages/naive/src/checks/check-pre-registration.ts": plain("a registered pre-registration against its version in the blob store (EE-220): a frozen field that differs fails; it compares bytes and field values, not a term"),
  "packages/naive/src/checks/check-pre-registration-test.ts": plain("breaks each rule of check-pre-registration.ts on copies and temp ventures"),
  "packages/naive/src/checks/check-bets.ts": plain("bets across records (EE-221): ids, frozen fields against the blob store, premises that resolve without a cycle, and two registered lines compared by interval arithmetic; it compares ids, bytes and numbers, not a term"),
  "packages/naive/src/checks/check-authorship.ts": plain("authorship across records (EE-264): parses each license against the identifier sets of the committed SPDX release and matches each contributor id and role against fixed sets, the CRediT enum in contributor.schema.json, the venture's people and the known roles; grammar and set membership, with no term judged"),
  "packages/naive/src/checks/check-authorship-test.ts": plain("breaks each rule of check-authorship.ts on records and temp ventures"),
  "packages/naive/src/checks/check-assets.ts": plain("each public asset has a source, a license, a credit and alt text"),
  "packages/naive/src/checks/check-faithful-author.ts": symbolic,
  "packages/naive/src/checks/check-boundary.ts": plain("path text: no code names a module of an app that uses Naive, and registered connectors work offline"),
  "packages/naive/src/checks/check-brand.ts": plain("brand records: colors, licensed typefaces, marks and voice rules against fixed lists"),
  "packages/naive/src/checks/check-config.ts": plain("naive.config.json: shape, route patterns that match the route table, and pins"),
  "packages/naive/src/checks/check-connections.ts": plain("the capability cluster catalog and connection records: schema shape, unique ids, references to departments, gap kinds, clusters, integrations and decision classes, a fixed map from action kind to approval class, and source map resolution by resolve.ts; it does not decide what a thing is"),
  "packages/naive/src/checks/check-functions.ts": plain("the function modules: schema shape, ids that match folders, references to decision classes, capability clusters, skills and owned routes, what each program requires, and a fixed rule that one-way doors and never-redelegated classes are escalate"),
  "packages/naive/src/checks/check-functions-test.ts": plain("proves the function modules check breaks on each rule on copies"),
  "packages/naive/src/checks/check-capabilities.ts": plain("the capability registry against the phase modules and the route table: every capability some subphase unlocks is registered and no other, each route pattern matches a route the router serves and belongs to one capability, each workflow is a file a function module has, and a `requires` resolves; it compares ids and matches path patterns, it decides no term"),
  "packages/naive/src/checks/check-route-not-path.ts": plain("flags a skill or agent line that tells an agent to write a record file by its path where no route that serves it is named; it matches path patterns against the route table and finds verbs by word, it decides no term"),
  "packages/naive/src/checks/check-route-not-path-test.ts": plain("breaks each rule of check-route-not-path.ts on fixture lines"),
  "packages/naive/src/checks/check-capabilities-test.ts": plain("breaks each rule of check-capabilities.ts on copies of the registry and the phase data"),
  "packages/naive/src/checks/check-phases.ts": plain("the phase modules: schema shape, ids and steps that match the phase list, references to function workflows, record routes, record types and departments, subphase ids that are unique, parallel groups whose regions sit together and are joined in order, one gate subphase last per phase, weights that sum to 1, need-now priors present for each phase, and that a gate name is defined once; it compares ids and adds numbers, it does not decide what a thing is"),
  "packages/naive/src/checks/check-phases-test.ts": plain("proves the phase modules check breaks on each rule on copies, and tests the phase loader and generator"),
  "packages/naive/src/checks/check-connections-test.ts": plain("proves the connections check breaks on each rule on copies"),
  "packages/naive/src/checks/check-tools.ts": plain("the tool catalog: schema shape, unique ids and titles, process group ids that start with their function's APQC number, references to departments, process groups, data model record types and capability clusters, and coverage of every function and group; it compares ids, it does not decide what a thing is"),
  "packages/naive/src/checks/check-tools-test.ts": plain("proves the tools check breaks on each rule on copies"),
  "packages/naive/src/checks/check-activities.ts": plain("the activity catalog: schema shape, unique ids, statements unique per process group and scope, word and sentence counts and a fixed list of first words that are not verbs, process ids that start with their process group's and are level 3 hierarchy ids in pcf.json, references to tool catalog process groups and reference ids, and ratings inside the ranges the catalog's scales give; it compares ids and numbers, it does not decide what a thing is"),
  "packages/naive/src/checks/check-activities-test.ts": plain("proves the activities check breaks on each rule on copies"),
  "packages/naive/src/platform/check-records.ts": plain("one business's records against their JSON Schemas: which record type a file is by its logical path, then schema validation; no term is decided"),
  "packages/naive/src/checks/check-records-test.ts": plain("proves the records check passes a new business, fails a broken record and skips a draft"),
  "packages/naive/src/checks/check-owners.ts": plain("they resolve each element's owner by a fixed precedence and compare role ids, so no term is decided"),
  "packages/naive/src/checks/check-owners-test.ts": plain("proves the owners check breaks on each rule on copies"),
  "packages/naive/src/checks/check-language-rubric.ts": plain("they check the rubric's shape, that weights sum to 1 and that every source is a reference id, so no term is decided"),
  "packages/naive/src/checks/check-language-rubric-test.ts": plain("proves the language rubric check breaks on each rule on copies"),
  "packages/naive/src/checks/check-citations.ts": symbolic,
  "packages/naive/src/checks/check-citations-test.ts": plain("runs the citation check on the repository and on copies with a wrong element id, a 7.4 version and a wrong name"),
  "packages/naive/src/checks/check-patterns.ts": plain("the pattern library as data (EE-268): schema shape, an id that is the file name, unique block ids, requires and conflicts that name blocks of the same catalog, symmetric conflicts, no block requiring one it conflicts with, slots that are sub-matrix ids of the Venture Anatomy Matrix, refs that are reference ids, and a vocabulary whose catalog exists and whose extras repeat no block id; it compares ids and references, it does not decide what a business model is"),
  "packages/naive/src/checks/check-patterns-test.ts": plain("proves the pattern library check breaks on each rule on copies"),
  "packages/naive/src/checks/check-experiments.ts": plain("the experiment catalog as data: schema shape, unique scale, theme and experiment ids, scale ranges that ascend, a count no greater than the book's, every theme tested, phases that are phase module directories, themes the catalog lists, scores inside their scale's range, page kinds the site's marketing matrix has and only on a public experiment, record types the data model has, a locator on a confirmed title, and operators and actions that pre-registration.schema.json allows; every rule compares an id, a number or a flag against a list read from the file that owns it, and decides no term"),
  "packages/naive/src/checks/check-experiments-test.ts": plain("proves the experiment catalog check breaks on each rule on copies"),
  "packages/naive/src/checks/check-target.ts": plain("the target architecture as data (EE-266): schema shape, a level and product that match the file, a product target nested under the business target, slots that are sub-matrix ids, Product Anatomy column ids or linked records that exist, adopted blocks that are library ids on the block's sub-matrix, unique part ids, and an accepted_by that names a person of the venture; it compares ids, paths and names, it does not decide what a part means"),
  "packages/naive/src/checks/check-target-test.ts": plain("proves the target architecture check breaks on each rule on copies"),
  "packages/naive/src/checks/check-pcf.ts": plain("APQC's PCF as data: schema shape, an attribution that names APQC, a source that is a reference id, unique hierarchy ids, levels that agree with an id's number of parts, parents that exist, sibling numbers 1 to n with no gap and 13 categories, and a drift report that compares the tool catalog's process group ids, names and element ids with the PCF's; it compares ids, strings and counts, it does not decide what a thing is. EE-199 records the debt: this comparison should move onto the pcf-citation term, and this check is not moved"),
  "packages/naive/src/checks/check-pcf-test.ts": plain("proves the PCF check breaks on each rule on copies"),
  "packages/naive/src/checks/check-naics.ts": plain("the Census NAICS list as data (EE-278): schema shape, a source that is a reference id, unique codes, levels that agree with a code's digits and every parent present, so no term is decided"),
  "packages/naive/src/checks/check-naics-test.ts": plain("proves the NAICS check breaks on each rule on copies"),
  "packages/naive/src/checks/check-anatomy.ts": plain("the element anatomy as data (EE-302): schema shape, ids listed once, parts in listed groups, rule values from the profiles' own lists, derived rule ids, each part, level and performer covered by exactly one rule, and with --complete the grade of each element's framework cells through grade and complete, so no term is decided"),
  "packages/naive/src/checks/check-anatomy-test.ts": plain("proves the anatomy check breaks on each rule on copies, and that a copy with one cell short of verified names that cell"),
  "packages/naive/src/checks/check-graph-coverage.ts": plain("graph coverage as data (EE-305): lists the element graph's node kinds and the status-like enum fields of the record schemas by field name, and compares those keys with the kinds registered in engine/kinds/index.ts and the covered and excepted keys of graph-coverage.json; it matches names and set membership, so no term is decided"),
  "packages/daedalus/src/checks/check-effect-foundation.ts": plain("Effect as the foundation (EE-125): parses each source file with the TypeScript parser and counts node:fs sync calls, throw new Error, runSync and runPromise outside an entry point, async functions, spawnSync, console calls and functions that only return Effect.gen, then compares each file's counts with effect-foundation.json; it counts syntax, so no term is decided"),
  "packages/daedalus/src/checks/check-effect-foundation-test.ts": plain("breaks each rule of check-effect-foundation.ts on copies of the baseline and on fixture source files"),
  "packages/daedalus/src/checks/check-ledger-shape.ts": plain("the split ledgers stay one file per item: it checks that docs/debt/not-built.json and docs/decisions/decisions.json are absent, that docs/debt holds no new JSON file, and that each item file is named by its id; it matches paths and names, so no term is decided"),
  "packages/daedalus/src/checks/check-ledger-shape-test.ts": plain("breaks each rule of check-ledger-shape.ts on a copy, including a restored combined ledger, and runs the check over the repository"),
  "packages/daedalus/src/checks/check-not-built.ts": plain("the gaps the living docs admit (V4 of the debt program): it scans every README.md, AGENTS.md and SKILL.md for a line holding a fixed phrase and for the bullets under a heading of that name, hashes each line and compares those hashes with the entries of docs/debt/not-built/ and each entry's owner with the ids the owners doc lists; it matches a literal phrase, hashes and set membership, so no term is decided"),
  "packages/daedalus/src/checks/check-not-built-test.ts": plain("breaks each rule of check-not-built.ts on in-memory docs and ledgers, and runs the check over the repository"),
  "packages/daedalus/src/checks/check-gap-table.ts": plain("the gap tables as data (EE-341): lists the master design's view folders and the kinds registered in engine/kinds/index.ts, finds each table under a heading holding a fixed phrase, and compares its 12 rows' numbers, one of three fixed state words, a markdown link, a non-empty cell and a ledger file name with the shape; it matches literals, links and set membership, so no term is decided"),
  "packages/daedalus/src/checks/check-gap-table-test.ts": plain("breaks each rule of check-gap-table.ts on in-memory tables and lists, and runs it on the repository"),
  "packages/daedalus/src/checks/check-view-header.ts": plain("the master design view headers (EE-346): reads each view's first table and compares row labels with a fixed list, driver ids with A0's table, link targets with files that exist, and fixed section-number token shapes; it matches literals, links and set membership, so no term is decided"),
  "packages/daedalus/src/checks/check-view-header-test.ts": plain("breaks each rule of check-view-header.ts on in-memory views, and runs it on the repository"),
  "packages/daedalus/src/checks/check-context-budgets.ts": plain("the context size budgets (EE-416): measures the bytes of AGENTS.md, each view README and each SKILL.md under .claude/skills and packages, and compares each with its budget and a shrink-only baseline; it compares numbers and file names, so no term is decided"),
  "packages/daedalus/src/checks/check-context-budgets-test.ts": plain("breaks each rule of check-context-budgets.ts on in-memory sizes and baselines, and runs it on the repository"),
  "packages/daedalus/src/checks/check-view-interfaces.ts": plain("the views' required faces (EE-379): parses each interface.json, resolves each uses member against kind contract file names and filed requests, and compares README links between views with a shrink-only list; it matches literals and set membership, so no term is decided"),
  "packages/daedalus/src/checks/check-view-interfaces-test.ts": plain("breaks each rule of check-view-interfaces.ts on in-memory views, and runs it on the repository"),
  "packages/daedalus/src/checks/check-view-sections.ts": plain("the 13 sections of each master design view (EE-355): matches level 2 and 3 headings against a fixed table of section names and compares the misses with a shrink-only list; it matches literals and set membership, so no term is decided"),
  "packages/daedalus/src/checks/check-view-sections-test.ts": plain("breaks each rule of check-view-sections.ts on in-memory views, and runs it on the repository"),
  "packages/daedalus/src/checks/check-view-bindings-test.ts": plain("breaks the white-box binding rule of check-view-sections.ts on in-memory views (EE-410)"),
  "packages/daedalus/src/checks/check-design-docs.ts": plain("runs the D11 docs gates of check-design-docs-text.ts, check-design-docs-models.ts and check-design-docs-contracts.ts and compares their counts with design-docs.json (EE-346); no term is decided"),
  "packages/daedalus/src/checks/check-design-docs-baseline.ts": plain("the shrink-only list of the D11 docs gates (EE-346): compares counts of findings per gate and subject with design-docs.json and lists the view folders; arithmetic and set membership, so no term is decided"),
  "packages/daedalus/src/checks/check-design-docs-text.ts": plain("the D11 docs gates over words (EE-346): finds a fixed word with no capitalized qualifier before it, code spans whose head is a file name in the vendored Effect source or that look like file paths, and B view ids cited on D views' Binds lines or D1's coverage table; literals and set membership, so no term is decided"),
  "packages/daedalus/src/checks/check-design-docs-text-test.ts": plain("breaks each rule of check-design-docs-text.ts on in-memory text, and runs it on the repository"),
  "packages/daedalus/src/checks/check-design-docs-models.ts": plain("the D11 docs gates over models (EE-346): lists the model configs, finds where views name them near fixed failure words and under Runtime view headings, and counts pinned links in each model's README; literals, headings and set membership, so no term is decided"),
  "packages/daedalus/src/checks/check-design-docs-models-test.ts": plain("breaks each rule of check-design-docs-models.ts on in-memory views and configs, and runs it on the repository"),
  "packages/daedalus/src/checks/check-design-docs-contracts.ts": plain("reads the build contract files, the kind registry, the invariant names of the model configs and the build record ids for the contract gates (EE-348); file listing and set membership, so no term is decided"),
  "packages/daedalus/src/checks/kind-contract.ts": plain("the build contract gates (EE-348): decodes a contract with its Effect Schema and compares it with the kind registry by sha, list emptiness and set membership, so no term is decided"),
  "packages/daedalus/src/checks/kind-contract-test.ts": plain("breaks each rule of kind-contract.ts on in-memory contracts and a one-kind registry"),
  "packages/naive/src/checks/check-folder.ts": plain("a business folder against the conventions (B18): reads the data model's paths, validates records against their schemas and walks each kind's rows from its first state; it matches paths, schemas and state names, so no term is decided"),
  "packages/naive/src/checks/check-folder-test.ts": plain("breaks each rule of check-folder.ts on toy kinds and on a copy of the relay example"),
  "packages/naive/src/checks/check-graph-coverage-test.ts": plain("breaks each rule of check-graph-coverage.ts on copies of the coverage list and on a fixture schema"),
  "packages/naive/src/checks/check-element-anatomy.ts": plain("the element anatomy records shipped under each function (EE-302): schema shape, and the element, name, function, skills, practices, external links, controls and provenance against the catalogs, and that each of the seven cells with no other home reads built; it compares ids and fields, so no term is decided"),
  "packages/naive/src/checks/check-element-anatomy-test.ts": plain("proves the element anatomy record check breaks on each rule on copies"),
  "packages/naive/src/checks/check-runs.ts": plain("proof of work for workflow runs (EE-227): it matches each step result's evidence against provenance line hashes, sessions, roles, times, route patterns and blob hashes; it compares hashes, strings and times, it does not decide what a thing is"),
  "packages/naive/src/checks/check-pcf-elements.ts": plain("APQC's elements as Element modules (EE-337): one module per pcf.json id, APQC's words kept verbatim, each element decodes, a proposal's grades match what gradesOf computes, and holes and unverified slots stay under a shrink-only baseline; it compares ids, strings and counts, it decides no term"),
  "packages/naive/src/checks/check-pcf-elements-test.ts": plain("breaks each rule of check-pcf-elements.ts on copies of the element modules and the baseline"),
  "packages/naive/src/checks/check-programs.ts": plain("the programs (B4, EE-340): one per level 3 process, activity and task ids match the element tree or are numbered parent.N, every hand-written code step attached once or listed as waiting, holes under a shrink-only baseline; it compares ids and counts, it decides no term"),
  "packages/naive/src/checks/check-programs-test.ts": plain("breaks each rule of check-programs.ts on copies of a small element tree and its programs"),
  "packages/naive/src/checks/check-data-model.ts": plain("every JSON file maps to a declared record type by path; record types are schema types, not glossary terms"),
  "packages/naive/src/checks/check-data-packages.ts": plain("data package layout, append-only streams and immutable raw sources"),
  "packages/daedalus/src/checks/check-contact-details.ts": plain("contact details never enter a box (EE-412): walks each record schema for property names and formats that match fixed patterns, and for a top-level party pointer whose additionalProperties is not false, then compares those lines with contact-details.json; it matches names and set membership, so no term is decided"),
  "packages/daedalus/src/checks/check-contact-details-test.ts": plain("breaks each rule of check-contact-details.ts on in-memory schemas"),
  "packages/daedalus/src/checks/check-decisions.ts": plain("decision ids are unique and in-force decisions name an enforcer: it compares id strings, file paths and owner ids, and decides no term"),
  "packages/daedalus/src/checks/check-decisions-enforcer-test.ts": plain("breaks each enforcer rule of check-decisions.ts on an in-memory repository"),
  "packages/daedalus/src/checks/check-decisions-test.ts": plain("proves the decision-id check passes the schema log and fails a repeated id"),
  "packages/naive/src/checks/check-delegation.ts": plain("grant chains, scopes and expiry between roles named in templates"),
  "packages/naive/src/checks/check-judges.ts": plain("judge sites' question files and the workflow steps that name them (EE-253): schema shape, repeated keys, file names, that a module, a detector and a question file exist, that two lines are equal numbers, option and level counts, placeholders against a list, and a word list for arithmetic and dates; it never judges what a question means"),
  "packages/naive/src/checks/check-judges-test.ts": plain("proves the judges check breaks on each rule on copies, and that the option-order helper catches a stand-in judge that leans on order"),
  "packages/naive/src/checks/check-detectors.ts": plain("detector records and detection ledgers: schema shape, hash chains, references to trials, sources, roles and record types, and arithmetic on resolved trials"),
  "packages/naive/src/checks/check-detectors-test.ts": plain("proves the detectors check breaks on each structural rule and proposes a criterion once"),
  "packages/naive/src/checks/check-departments.ts": plain("department ids are in the catalog and their folders match"),
  "packages/daedalus/src/checks/check-docs-claims.ts": plain("the commands, paths and routes the docs name exist"),
  "packages/daedalus/src/checks/check-config-manifest.ts": plain("the canonical repository manifest daedalus.manifest.json (EE-471): decodes it with its Effect Schema and compares its owner, repo, packages, plugin paths and allowed top-level folders with package.json, plugin.json and the folders on disk; it compares names, paths and set membership, so no term is decided"),
  "packages/daedalus/src/checks/check-config-manifest-test.ts": plain("breaks each rule of check-config-manifest.ts on copies of the manifest and the repository"),
  "packages/daedalus/src/checks/check-generated-blocks.ts": plain("generated inventory blocks (EE-472): regenerates each marker-delimited block in memory from daedalus.manifest.json and compares bytes, and checks marker structure; it compares text and markers, so no term is decided"),
  "packages/daedalus/src/checks/check-generated-blocks-test.ts": plain("breaks each rule of check-generated-blocks.ts on in-memory Markdown, and shows fix mode returns only marker-bounded rewrites"),
  "packages/naive/src/checks/check-execution.ts": plain("handoffs carry only classes their role owns, with criteria and evidence"),
  "packages/naive/src/engine/check-frameworks.ts": plain("a framework's maps_to targets are canonical record routes"),
  "packages/naive/src/checks/check-governance.ts": { kind: "unwired", reason: "decides who is a founder from the holder label (h.kind === \"founder\") to require and match the founder agreement, the same pattern as check-people.ts; the rest is reference and arithmetic" },
  "packages/naive/src/checks/check-integrations.ts": plain("integration ids are unique and an interface reaches three other layers"),
  "packages/naive/src/engine/check-leaks.ts": plain("matches internal-term patterns in public text; it finds words and does not decide what a thing is"),
  "packages/naive/src/checks/check-observed.ts": symbolic,
  "packages/naive/src/checks/check-nouns.ts": symbolic,
  "packages/naive/src/checks/check-people.ts": { kind: "unwired", reason: "decides who is a founder from the role label (role.founder), and EE-095 records that founder records are not yet checked against the founder term" },
  "packages/naive/src/platform/check-private.ts": plain("private records never reach a use_model step"),
  "packages/naive/src/platform/check-provenance.ts": plain("the hash chain of the provenance log"),
  "packages/naive/src/platform/check-signatures.ts": plain("verifies each kept Ed25519 signature against the business's signing keys and the provenance line it sits on; cryptography and record comparison, it decides no term"),
  "packages/naive/src/platform/check-timeline.ts": plain("decodes provenance lines, checks the judge and run hash chains, and that one sequence number is used once; it decides no term"),
  "packages/naive/src/platform/check-timeline-test.ts": plain("decodes the example ventures' old logs, breaks a judge chain, and shares one sequence number across two journals"),
  "packages/naive/src/checks/check-seams.ts": plain("seam sensors: counts where IT's connection records and the spend register disagree, by ids, statuses and references between two record folders; it does not decide what a thing is"),
  "packages/naive/src/platform/check-traces.ts": plain("the hash chain, fields and span links of the trace files, and that provenance names spans that exist"),
  "packages/naive/src/engine/check-public.ts": plain("marketing content names its source record, audience and approver, and shares no ten-word run with that record; it compares text and does not decide what a thing is"),
  "packages/naive/src/checks/check-publication.ts": plain("publication policy references, channels and approvals"),
  "packages/naive/src/engine/check-publications.ts": plain("manifest entries match built outputs by sha256 and carry a person as approver"),
  "packages/naive/src/checks/check-ready.ts": plain("a handoff's definition of ready: objective fields present"),
  "packages/naive/src/checks/check-authority-test.ts": plain("proves check-authority flags a refusal call and an actor comparison outside the door, and that the repository passes"),
  "packages/naive/src/checks/check-authority.ts": plain("one authority point (EE-300): matches code text for a refusal call or an actor-kind comparison outside admit.ts; it decides no term"),
  "packages/naive/src/checks/check-clock-test.ts": plain("proves the one clock pins every reader and the clock check catches a direct read"),
  "packages/naive/src/checks/check-clock.ts": plain("business time comes from platform/clock.ts; it matches code text for direct system clock reads"),
  "packages/naive/src/checks/check-reasons.ts": plain("cited files still match the hash frozen at approval"),
  "packages/naive/src/checks/check-recipes.ts": plain("recipes across files: schema shape, sha addresses, hash chains, window order, budget counts, references to plans, recipes, record types and library signals, and that the sandbox renders the same record again, with and without each noise signal; it compares canonical JSON and checks the projector's labels by ablation, it does not decide what a thing is"),
  "packages/naive/src/checks/check-recipes-test.ts": plain("proves the recipes check breaks on each rule on copies of the example venture"),
  "packages/naive/src/checks/check-research-programs.ts": plain("a venture's research programs: each file names a function in departments.json and the methods in its front matter are values of research-method.schema.json, each once; it compares ids with those two lists, so no term is decided"),
  "packages/naive/src/platform/check-direct-writes-test.ts": plain("proves the direct writes check catches what it must"),
  "packages/naive/src/platform/check-direct-writes.ts": plain("code outside the router writes files through the shared record writer; it counts write calls by name and compares them with a list"),
  "packages/naive/src/checks/check-roles.ts": plain("the role library check validates each role file against its schema, compares ids with folders, resolves verifier ids and aliases, compares a person role's declared tier with one fixed value, looks PCF ids and O*NET codes up in their files, counts accountable roles per element and compares function ids with a portfolio (EE-232); --complete suggests occupations by word overlap and never decides one, so no term is decided"),
  "packages/naive/src/checks/check-roles-test.ts": plain("proves the role library check breaks on each rule on copies"),
  "packages/naive/src/platform/check-record-paths-test.ts": plain("proves the record paths check catches what it must"),
  "packages/naive/src/platform/check-record-paths.ts": plain("code reads schema files and the data model through packages/naive/src/records; it matches path text"),
  "packages/naive/src/engine/check-roadmap.ts": plain("roadmap steps form no cycle and name known frames and roles"),
  "packages/naive/src/checks/check-signals-test.ts": plain("proves the signals check breaks on each rule on copies"),
  "packages/naive/src/checks/check-signals.ts": plain("signal types, signals and listeners: schema shape, one owner and one reducer per field, worked cases render, content hashes and paths, withdrawal rights, log completeness and listener references"),
  "packages/naive/src/platform/check-sources.ts": plain("the source map names known connectors and write modes"),
  "packages/naive/src/checks/check-team.ts": plain("team plan tasks cite known capabilities and keep escalate classes with a person"),
  "packages/naive/src/checks/check-telos.ts": plain("every exit criterion traces to a known measure"),
  "packages/naive/src/checks/check-types-test.ts": plain("proves the type gate catches what it must"),
  "packages/naive/src/checks/check-types.ts": plain("runs tsc over the code"),
  "packages/naive/src/checks/check-validation.ts": plain("grades evidence by GRADE arithmetic"),
  "packages/naive/src/checks/check-venture-mode.ts": symbolic,
  "packages/naive/src/checks/check-ventures.ts": plain("venture ids, parents and links resolve, and no venture is its own ancestor"),
  "packages/naive/src/checks/check-visibility.ts": plain("each public fact came through the visibility gate"),
  "packages/naive/src/platform/check-where-used.ts": plain("each live child shows its parent's value"),
  "packages/naive/src/platform/check-write-scope.ts": plain("each path the tests write lies under an allowed root (a path prefix)"),
  "packages/naive/src/platform/check-write-scope-test.ts": plain("proves the write-scope check fails a write outside the venture"),
  "packages/naive/src/engine/gate-drafts.ts": plain("stores held writes and their variants"),
  "packages/naive/src/interfaces/tests/gate-test.ts": plain("tests the write gate"),
  "packages/naive/src/engine/gate.ts": plain("the write gate: route rules, pins and role access decide what happens to a write, not a term"),
  "packages/naive/src/engine/gate-service.ts": plain("the write gate as an Effect service: its default runs gate.ts's route rules, pins and role access, not a term"),
  "packages/naive/src/terms/ontology-gate-test.ts": plain("tests the membership gate, which is registered as symbolic"),
  "packages/naive/src/terms/ontology-gate.ts": symbolic,
  "packages/naive/src/router/raw-source.ts": plain("a second write is whether source.json or text.md already exists, and a duplicate text is an equal sha256. Neither decides what a source is. A denied host or a logged-in fetch is refused by the allowed-source term through judgeSource"),
};

const ENGINE = "packages/naive/src/terms/engine.ts";
const ADMIT = "packages/naive/src/terms/admit.ts";
const posix = (root: string, abs: string): string => relative(root, abs).split(sep).join("/");
const isFile = (p: string): boolean => existsSync(p) && statSync(p).isFile();

const LEAN_DECL = /^\s*(?:private\s+|protected\s+)?theorem\s+([^\s(:{[]+)/gm;
const NAMED_THEOREM = /\btheorem\s+([A-Za-z_][\w']*(?:\.[A-Za-z_][\w']*)*)/g;

// A file's code with comments and regex literals dropped and each string or template literal replaced by
// "<n>", its index in literals. Imports are then matched on code, so text inside a comment or a string
// cannot pass for one.
type Lexed = { code: string; literals: string[] };
const REGEX_AFTER = /(?:^|[(,=:[!&|?{};+\-*%<>~^]|\b(?:return|typeof|case|do|else|in|of|void|yield|await|delete|new|throw))$/;

function lex(src: string): Lexed {
  const literals: string[] = [];
  let i = src.startsWith("#!") ? src.indexOf("\n") : 0;
  if (i < 0) i = src.length;
  const quoted = (q: string): string => {
    let v = "";
    for (i++; i < src.length && src[i] !== q && src[i] !== "\n"; i++) v += src[i] === "\\" ? src[++i] : src[i];
    i++;
    return v;
  };
  const template = (): string => {
    let v = "";
    for (i++; i < src.length && src[i] !== "`"; i++) {
      if (src[i] === "\\") v += src[++i];
      else if (src.startsWith("${", i)) { i += 2; scan(true); i--; v += "${}"; }
      else v += src[i];
    }
    i++;
    return v;
  };
  const regex = (): void => {
    i++;
    for (let cls = false; i < src.length && src[i] !== "\n" && (cls || src[i] !== "/"); i++) {
      if (src[i] === "\\") i++;
      else if (src[i] === "[") cls = true;
      else if (src[i] === "]") cls = false;
    }
    if (src[i] === "/") for (i++; /[a-z]/i.test(src[i] ?? ""); i++);
  };
  const scan = (inTemplate: boolean): string => {
    let out = "", tail = "", depth = 0;
    const emit = (s: string): void => { out += s; tail = (tail + s).replace(/\s+/g, " ").slice(-12); };
    while (i < src.length) {
      const c = src[i];
      if (src.startsWith("//", i)) { while (i < src.length && src[i] !== "\n") i++; continue; }
      if (src.startsWith("/*", i)) { const end = src.indexOf("*/", i + 2); i = end < 0 ? src.length : end + 2; emit(" "); continue; }
      if (c === '"' || c === "'" || c === "`") { emit(`"${literals.push(c === "`" ? template() : quoted(c)) - 1}"`); continue; }
      if (c === "/" && REGEX_AFTER.test(tail.trimEnd())) { regex(); emit(" "); continue; }
      if (inTemplate && c === "{") depth++;
      if (inTemplate && c === "}" && depth-- === 0) { i++; return out; }
      emit(c);
      i++;
    }
    return out;
  };
  return { code: scan(false), literals };
}

const IMPORT = /^[ \t]*(?:import|export)\s+([\w$\s{},*]*?)\s*\bfrom\s*"(\d+)"|^[ \t]*import\s*"(\d+)"|\bimport\s*\(\s*"(\d+)"/gm;
const typeOnly = (clause: string): boolean => {
  if (/^type\s/.test(clause)) return true;
  const named = /^\{([^}]*)\}$/.exec(clause)?.[1].split(",").map((s) => s.trim()).filter(Boolean);
  return !!named?.length && named.every((s) => /^type\s/.test(s));
};

function runtimeImports({ code, literals }: Lexed): string[] {
  return [...code.matchAll(IMPORT)].filter((m) => m[1] === undefined || !typeOnly(m[1].trim())).map((m) => literals[Number(m[2] ?? m[3] ?? m[4])]);
}

const SPAWN = /\b(?:spawn|spawnSync|execFile|execFileSync|exec|execSync|fork)\s*\(/g;
const callArgs = (code: string, from: number): string => {
  let depth = 1, i = from;
  for (; i < code.length && depth; i++) depth += code[i] === "(" ? 1 : code[i] === ")" ? -1 : 0;
  return code.slice(from, i);
};

function runsAdmit(root: string, abs: string): boolean {
  const lexed = lex(readFileSync(abs, "utf8"));
  if (runtimeImports(lexed).some((s) => s.startsWith(".") && resolve(dirname(abs), s) === join(root, ADMIT))) return true;
  const mentionsAdmit = (text: string): boolean => [...text.matchAll(/"(\d+)"/g)].some((m) => lexed.literals[Number(m[1])].includes("terms/admit.ts"));
  const bound = [...lexed.code.matchAll(/\b(?:const|let|var)\s+([A-Za-z_]\w*)\s*=([^;]*)/g)].filter((m) => mentionsAdmit(m[2])).map((m) => m[1]);
  return [...lexed.code.matchAll(SPAWN)].some((m) => {
    const args = callArgs(lexed.code, (m.index ?? 0) + m[0].length);
    return mentionsAdmit(args) || bound.some((b) => new RegExp(`\\b${b}\\b`).test(args));
  });
}

function leanTheorems(root: string): Set<string> {
  const dir = join(root, "packages/naive/lean/Naive");
  if (!existsSync(dir)) return new Set();
  const src = readdirSync(dir).filter((f) => f.endsWith(".lean")).map((f) => readFileSync(join(dir, f), "utf8")).join("\n");
  return new Set([...src.matchAll(LEAN_DECL)].map((m) => m[1]));
}

function relativeImports(abs: string): string[] {
  return runtimeImports(lex(readFileSync(abs, "utf8")))
    .filter((s) => s.startsWith(".")).map((s) => resolve(dirname(abs), s)).filter(isFile);
}

function engineChain(root: string, start: string): string[] | null {
  const engine = join(root, ENGINE);
  const parent = new Map<string, string>([[start, start]]);
  const queue = [start];
  while (queue.length) {
    const at = queue.shift()!;
    if (at === engine) {
      const chain = [posix(root, at)];
      for (let p = parent.get(at)!; p !== start; p = parent.get(p)!) chain.unshift(posix(root, p));
      return chain;
    }
    for (const next of relativeImports(at)) if (!parent.has(next)) { parent.set(next, at); queue.push(next); }
  }
  return null;
}

function wiring(root: string, file: string, theorems: Set<string>): Wiring | null {
  const abs = join(root, file);
  const chain = engineChain(root, abs);
  if (chain) return { via: "engine", chain };
  if (runsAdmit(root, abs)) return { via: "admit" };
  const src = readFileSync(abs, "utf8");
  const theorem = [...src.matchAll(NAMED_THEOREM)].map((m) => m[1]).find((t) => theorems.has(t) || theorems.has(t.split(".").pop() ?? ""));
  return theorem ? { via: "lean", theorem } : null;
}

// The units that held schema/ before EE-118 step 5, the folder this guard scanned, platform, where some of their files
// moved, and the build kit's checks, where the repo-facing ones moved (EE-359).
const UNITS = ["platform", "engine", "checks", "terms", "records"].map((u) => `packages/naive/src/${u}`).concat("packages/daedalus/src/checks");

function discover(root: string): string[] {
  return UNITS.flatMap((unit) => {
    const dir = join(root, unit);
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
      .filter((f) => (f.startsWith("check-") || f.includes("gate")) && /\.[cm]?[jt]s$/.test(f) && isFile(join(dir, f)))
      .map((f) => `${unit}/${f}`);
  });
}

const BYPASS = `neither imports ${ENGINE} nor runs ${ADMIT}, and names no Lean theorem in packages/naive/lean/Naive`;

export function audit(root: string, registry: Registry): Finding[] {
  const theorems = leanTheorems(root);
  const files = [...new Set([...discover(root), ...Object.keys(registry)])].sort();
  return files.flatMap((file): Finding[] => {
    const entry = registry[file];
    if (!isFile(join(root, file))) return [{ file, fail: true, says: "is in the registry but does not exist; remove its entry" }];
    if (entry?.kind === "not-symbolic") return [];
    const wired = wiring(root, file, theorems);
    if (!entry) return [{ file, fail: true, says: wired
      ? `is not in the registry; it reaches EE-095 (${wired.via}), so register it as symbolic`
      : `is not in the registry, and it ${BYPASS}. Wire it through the engine, or register it with a reason` }];
    if (entry.kind === "unwired") return [wired
      ? { file, fail: true, says: `now reaches EE-095 (${wired.via}); register it as symbolic` }
      : { file, fail: false, says: `unwired, reviewed: ${entry.reason}` }];
    return wired ? [] : [{ file, fail: true, says: `decides membership, relation or label, but it ${BYPASS}` }];
  });
}

let failed = 0;
const expect = (name: string, ok: boolean, detail = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); if (!ok) failed++; };

function fixtureCases(): void {
  const root = mkdtempSync(join(tmpdir(), "bypass-guard-"));
  const put = (path: string, text: string): void => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };
  try {
    put(ENGINE, "export const run = (term, facts) => term.props.every((p) => p.check(facts));\n");
    put(ADMIT, "export {};\n");
    put("packages/naive/lean/Naive/Fixture.lean", "/- a theorem answers for every x -/\ntheorem fixture_holds : True := trivial\n");
    const byLabel = "export const member = (x) => x.label === \"founder\";\n";
    put("packages/naive/src/checks/check-wired.mjs", `import { run } from "../terms/engine.ts";\nexport const member = (t, x) => run(t, x);\n`);
    put("packages/naive/src/checks/check-bare.mjs", byLabel);
    put("packages/naive/src/checks/member-lib.mjs", `export { run } from "../terms/engine.ts";\n`);
    put("packages/naive/src/checks/check-via.mjs", `import { run } from "./member-lib.mjs";\nexport const member = (t, x) => run(t, x);\n`);
    put("packages/naive/src/checks/check-admit.mjs", `import { spawnSync } from "node:child_process";\nspawnSync("node", ["packages/naive/src/terms/admit.ts", "--check"]);\n`);
    put("packages/naive/src/checks/check-lean.mjs", `// Proved for every case by theorem fixture_holds.\n${byLabel}`);
    put("packages/naive/src/checks/check-fake-lean.mjs", `// a theorem answers for every x\n${byLabel}`);
    put("packages/naive/src/checks/check-commented.mjs", `// import { run } from "../terms/engine.ts";\n${byLabel}`);
    put("packages/naive/src/checks/check-shape.mjs", byLabel);
    put("packages/naive/src/checks/check-debt.mjs", byLabel);
    put("packages/naive/src/checks/check-paid.mjs", `import { run } from "../terms/engine.ts";\nexport { run };\n`);
    put("packages/naive/src/checks/check-new.mjs", `import { run } from "../terms/engine.ts";\nexport { run };\n`);
    put("packages/naive/src/checks/role-gate.mjs", byLabel);
    const engineImport = `import { run } from "../terms/engine.ts";`;
    put("packages/naive/src/checks/check-single-quote.mjs", `import { run } from '../terms/engine.ts';\nexport { run };\n`);
    put("packages/naive/src/checks/check-mixed-type.ts", `import { run, type Term } from "../terms/engine.ts";\nexport { run };\nexport type { Term };\n`);
    put("packages/naive/src/checks/check-dynamic.mjs", `const quote = /["'\`]/;\nexport const load = () => quote && import("../terms/engine.ts");\n`);
    put("packages/naive/src/checks/check-admit-var.mjs", `import { execFileSync } from "node:child_process";\nconst script = new URL("../terms/admit.ts", import.meta.url).pathname;\nexecFileSync(process.execPath, [script, "--check"]);\n`);
    put("packages/naive/src/checks/check-trailing-comment.mjs", `const x = 1; // ${engineImport}\n${byLabel}`);
    put("packages/naive/src/checks/check-block-comment.mjs", `const x = 1; /* ${engineImport} */\n${byLabel}`);
    put("packages/naive/src/checks/check-in-string.mjs", `const text = '${engineImport}';\n${byLabel}`);
    put("packages/naive/src/checks/check-in-template.mjs", `const text = \`${engineImport}\`;\n${byLabel}`);
    put("packages/naive/src/checks/check-admit-message.mjs", `export const hint = () => { throw new Error("run node packages/naive/src/terms/admit.ts --check first"); };\n${byLabel}`);
    put("packages/naive/src/checks/check-type-import.ts", `import type { Term } from "../terms/engine.ts";\nexport type T = Term;\n${byLabel}`);
    put("packages/naive/src/checks/check-type-names.ts", `import { type Term, type Base } from "../terms/engine.ts";\nexport type T = [Term, Base];\n${byLabel}`);
    put("packages/naive/src/checks/type-lib.ts", `export type { Term } from "../terms/engine.ts";\n${byLabel}`);
    put("packages/naive/src/checks/check-type-via.ts", `import { member } from "./type-lib.ts";\nexport { member };\n`);
    put("packages/naive/src/checks/check-common.cjs", byLabel);
    const registry: Registry = {
      "packages/naive/src/checks/check-wired.mjs": symbolic, "packages/naive/src/checks/check-bare.mjs": symbolic, "packages/naive/src/checks/check-via.mjs": symbolic,
      "packages/naive/src/checks/check-admit.mjs": symbolic, "packages/naive/src/checks/check-lean.mjs": symbolic, "packages/naive/src/checks/check-fake-lean.mjs": symbolic,
      "packages/naive/src/checks/check-commented.mjs": symbolic, "packages/naive/src/checks/check-gone.mjs": symbolic,
      "packages/naive/src/checks/check-single-quote.mjs": symbolic, "packages/naive/src/checks/check-mixed-type.ts": symbolic, "packages/naive/src/checks/check-dynamic.mjs": symbolic,
      "packages/naive/src/checks/check-admit-var.mjs": symbolic, "packages/naive/src/checks/check-trailing-comment.mjs": symbolic, "packages/naive/src/checks/check-block-comment.mjs": symbolic,
      "packages/naive/src/checks/check-in-string.mjs": symbolic, "packages/naive/src/checks/check-in-template.mjs": symbolic, "packages/naive/src/checks/check-admit-message.mjs": symbolic,
      "packages/naive/src/checks/check-type-import.ts": symbolic, "packages/naive/src/checks/check-type-names.ts": symbolic, "packages/naive/src/checks/check-type-via.ts": symbolic,
      "packages/naive/src/checks/check-shape.mjs": plain("fixture: decides shape"),
      "packages/naive/src/checks/check-debt.mjs": { kind: "unwired", reason: "fixture debt" },
      "packages/naive/src/checks/check-paid.mjs": { kind: "unwired", reason: "fixture debt, since paid" },
    };
    const findings = audit(root, registry);
    const fails = findings.filter((f) => f.fail).map((f) => f.file);
    const named = (file: string): boolean => fails.includes(file);
    expect("fixture: a check wired through the engine passes", !named("packages/naive/src/checks/check-wired.mjs"));
    expect("fixture: a check that decides membership without the engine fails, named", named("packages/naive/src/checks/check-bare.mjs"));
    expect("fixture: an engine import through a module the check imports counts", !named("packages/naive/src/checks/check-via.mjs"));
    expect("fixture: running packages/naive/src/terms/admit.ts counts", !named("packages/naive/src/checks/check-admit.mjs"));
    expect("fixture: naming a theorem packages/naive/lean/Naive declares counts", !named("packages/naive/src/checks/check-lean.mjs"));
    expect("fixture: a theorem name packages/naive/lean/Naive does not declare does not count", named("packages/naive/src/checks/check-fake-lean.mjs"));
    expect("fixture: a commented-out engine import does not count", named("packages/naive/src/checks/check-commented.mjs"));
    expect("fixture: an unregistered check fails even when wired", named("packages/naive/src/checks/check-new.mjs"));
    expect("fixture: an unregistered gate that skips the engine fails", named("packages/naive/src/checks/role-gate.mjs"));
    expect("fixture: a registered path that is gone fails", named("packages/naive/src/checks/check-gone.mjs"));
    expect("fixture: an unwired entry that now reaches the engine fails", named("packages/naive/src/checks/check-paid.mjs"));
    expect("fixture: a not-symbolic check passes", !named("packages/naive/src/checks/check-shape.mjs"));
    expect("fixture: a single-quoted engine import counts", !named("packages/naive/src/checks/check-single-quote.mjs"));
    expect("fixture: an engine import that also names a type counts", !named("packages/naive/src/checks/check-mixed-type.ts"));
    expect("fixture: a dynamic engine import after a regex holding quotes counts", !named("packages/naive/src/checks/check-dynamic.mjs"));
    expect("fixture: admit's path passed to execFile through a variable counts", !named("packages/naive/src/checks/check-admit-var.mjs"));
    expect("fixture: an engine import in a trailing // comment does not count", named("packages/naive/src/checks/check-trailing-comment.mjs"));
    expect("fixture: an engine import in a mid-line block comment does not count", named("packages/naive/src/checks/check-block-comment.mjs"));
    expect("fixture: an engine import inside a single-quoted string does not count", named("packages/naive/src/checks/check-in-string.mjs"));
    expect("fixture: an engine import inside a template literal does not count", named("packages/naive/src/checks/check-in-template.mjs"));
    expect("fixture: a message that mentions admit.ts does not count as running it", named("packages/naive/src/checks/check-admit-message.mjs"));
    expect("fixture: an import type of the engine does not count", named("packages/naive/src/checks/check-type-import.ts"));
    expect("fixture: an import of only type names from the engine does not count", named("packages/naive/src/checks/check-type-names.ts"));
    expect("fixture: reaching the engine only through a type-only re-export does not count", named("packages/naive/src/checks/check-type-via.ts"));
    expect("fixture: an unregistered .cjs check fails", named("packages/naive/src/checks/check-common.cjs"));
    expect("fixture: an unwired entry is reported, not failed", !named("packages/naive/src/checks/check-debt.mjs") && findings.some((f) => f.file === "packages/naive/src/checks/check-debt.mjs" && !f.fail));
    const want = [
      "packages/naive/src/checks/check-admit-message.mjs", "packages/naive/src/checks/check-bare.mjs", "packages/naive/src/checks/check-block-comment.mjs", "packages/naive/src/checks/check-commented.mjs",
      "packages/naive/src/checks/check-common.cjs", "packages/naive/src/checks/check-fake-lean.mjs", "packages/naive/src/checks/check-gone.mjs", "packages/naive/src/checks/check-in-string.mjs",
      "packages/naive/src/checks/check-in-template.mjs", "packages/naive/src/checks/check-new.mjs", "packages/naive/src/checks/check-paid.mjs", "packages/naive/src/checks/check-trailing-comment.mjs",
      "packages/naive/src/checks/check-type-import.ts", "packages/naive/src/checks/check-type-names.ts", "packages/naive/src/checks/check-type-via.ts", "packages/naive/src/checks/role-gate.mjs",
    ];
    expect("fixture: exactly the bypassing and unregistered files fail", JSON.stringify(fails) === JSON.stringify(want), fails.join(", "));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  fixtureCases();
  const repo = join(dirname(new URL(import.meta.url).pathname), "../../../..");
  const findings = audit(repo, REGISTRY);
  for (const f of findings) console.log(`${f.fail ? "FAIL" : "note"}  ${f.file} ${f.says}`);
  expect("no symbolic check in the repository bypasses EE-095", !findings.some((f) => f.fail));
  console.log(failed ? `${failed} failed` : "EE-095 bypass guard: all pass");
  process.exit(failed ? 1 : 0);
}
