// Tests the hidden layout's path mapping (docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 4,
// shape B): where each logical path sits under .naive/, that every mapping reads back as the path it came from,
// that the names the layout reserves inside .naive/ are free, and that an internal of the store stays where it is.
// Pure: `hiddenPath` and `hiddenLogical` take a path and nothing else, so no venture is made here. The end-to-end
// test, with a venture on disk, is packages/naive/src/interfaces/tests/hidden-layout-test.ts.

import type { Layout } from "./venture-paths.ts";
import { BUSINESS, HIDDEN, HIDDEN_CONFIG, HISTORY, RECORDS, RESERVED, RULES, VISIBLE, hiddenLogical, hiddenPath, isAgentRules, storeIgnore, ventureIgnore } from "./venture-paths.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || !detail ? "" : `\n      ${detail}`}`); if (!ok) failed++; };

// The places the design names, one row each.
const PLACES: [string, string][] = [
  ["venture.json", BUSINESS],
  ["naive.config.json", HIDDEN_CONFIG],
  ["provenance.jsonl", `${HISTORY}/provenance.jsonl`],
  ["operating-rules.json", `${RULES}/operating-rules.json`],
  ["knowledge/sources.json", `${RULES}/sources.json`],
  ["governance/delegation.json", `${RULES}/delegation.json`],
  ["governance/roles/strategy-agent/role.json", `${RULES}/roles/strategy-agent/role.json`],
  [".release/v1", `${HIDDEN}/releases/v1`],
  ["foundation/problem.json", `${RECORDS}/foundation/problem.json`],
  ["decisions/statement-problem.decision.json", `${RECORDS}/decisions/statement-problem.decision.json`],
  ["people/people.json", `${RECORDS}/people/people.json`],
  ["public/index.html", `${RECORDS}/public/index.html`],
  ["_drafts/foundation/problem.json", `${RECORDS}/_drafts/foundation/problem.json`],
  ["profile.md", `${RECORDS}/profile.md`],
  // The rules any harness reads stay visible, and so do the folders that hold no record.
  ["AGENTS.md", "AGENTS.md"],
  [".claude/settings.json", ".claude/settings.json"],
  [".cursor/rules/naive.mdc", ".cursor/rules/naive.mdc"],
  [".mcp.json", ".mcp.json"],
  ["repo/site/package.json", "repo/site/package.json"],
  // The npm manifest, its lockfile and the editor folder stay at the top: npm and npx read a project's manifest
  // only there, and none of the three is a record.
  ["package.json", "package.json"],
  ["package-lock.json", "package-lock.json"],
  [".vscode/settings.json", ".vscode/settings.json"],
  // An AGENTS.md at any depth stays in the folder it governs, because that is where the harness reads it.
  ["Strategy/AGENTS.md", "Strategy/AGENTS.md"],
  ["foundation/AGENTS.md", "foundation/AGENTS.md"],
  // An internal of the store is already where every layout keeps it.
  [".naive/blobs/ab/abc", ".naive/blobs/ab/abc"],
  [".naive/sync.json", ".naive/sync.json"],
  [".naive/workflow-runs.jsonl", ".naive/workflow-runs.jsonl"],
];

for (const [logical, physical] of PLACES) {
  expect(`${logical} sits at ${physical}`, hiddenPath(logical) === physical, `got ${hiddenPath(logical)}`);
}

// Every mapping reads back. `sources.json` is the one logical path with two spellings, as it is in the structured
// layout: both sit at one file, which reads back as the name the data model gives it.
const roundTrip = PLACES.filter(([l]) => l !== "sources.json");
expect("every physical path reads back as the logical path it came from",
  roundTrip.every(([l, p]) => hiddenLogical(p) === l), roundTrip.filter(([l, p]) => hiddenLogical(p) !== l).map(([l, p]) => `${l} -> ${p} -> ${hiddenLogical(p)}`).join("; "));
expect("the second spelling of the sources of truth sits at the same file and reads back as the data model's name",
  hiddenPath("sources.json") === `${RULES}/sources.json` && hiddenLogical(`${RULES}/sources.json`) === "knowledge/sources.json");

// The reserved names are what makes the mapping invertible: no internal of the store may be called one of them.
const INTERNALS = [".gitignore", "adapters.json", "beta.json", "blobs", "cache", "decision-index.json", "decision-index-history.jsonl",
  "durable-runs", "events.jsonl", "judge-answers.jsonl", "lint-findings.jsonl", "loop.lock", "phase.lock", "publish", "sandbox-rules.jsonl",
  "sandboxes.jsonl", "signals.json", "stale.json", "sync.json", "telemetry.jsonl", "telemetry-salt", "telemetry-sent.json",
  "timeline.json", "timeline.lock", "trigger-errors.jsonl", "triggers.json", "types", "upgrade", "worker-tokens.json", "workflow-runs.jsonl"];
expect("no internal of the store is called by a name the layout reserves",
  INTERNALS.every((n) => !(RESERVED as readonly string[]).includes(n)), INTERNALS.filter((n) => (RESERVED as readonly string[]).includes(n)).join(", "));
expect("each internal stays where it is, under .naive/",
  INTERNALS.every((n) => hiddenPath(`${HIDDEN}/${n}`) === `${HIDDEN}/${n}` && hiddenLogical(`${HIDDEN}/${n}`) === `${HIDDEN}/${n}`));

// Nothing a person sees is a record's place, and nothing else is left at the top.
expect("a folder the layout does not leave visible moves into the hidden store",
  ["foundation", "evidence", "raw", "ideas", "products"].every((f) => hiddenPath(`${f}/x.json`).startsWith(`${RECORDS}/`)));
expect("the rules a harness reads are the visible ones", VISIBLE.has("AGENTS.md") && VISIBLE.has(".claude") && VISIBLE.has(".cursor") && !VISIBLE.has("foundation"));
expect("the npm manifest and every lockfile stay where npm and npx read them, so the store never holds one",
  ["package.json", "package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"].every((f) => hiddenPath(f) === f && hiddenLogical(f) === f));
expect("an AGENTS.md is the rules of its folder wherever it sits, and no other file of that folder is",
  isAgentRules("AGENTS.md") && isAgentRules("Marketing and sales/AGENTS.md") && !isAgentRules("Strategy/Business plan.md") && !isAgentRules("agents.md"));
expect("the one AGENTS.md the store keeps is governance's, which is the rules folder a route reads and no harness does",
  hiddenPath("governance/AGENTS.md") === `${RULES}/AGENTS.md` && hiddenLogical(`${RULES}/AGENTS.md`) === "governance/AGENTS.md");

// C-17: the store's internals are ignored by git on every layout, and the records in it are not, on this one.
const ignore = storeIgnore("hidden");
expect("every other layout keeps the ignore file it always had",
  ["flat", "structured", "src"].every((l) => storeIgnore(l as Layout) === "# Generated locally by Naive; never released or committed (C-17).\n*\n"));
expect("the hidden layout leaves every place a record moves to in git",
  RESERVED.every((n) => ignore.split("\n").includes(n.endsWith(".json") ? `!/${n}` : `!/${n}/`)), ignore);
expect("the hidden layout still ignores the cache, the blobs and the rest of the internals",
  ignore.split("\n").includes("/*") && INTERNALS.filter((n) => n !== ".gitignore").every((n) => !ignore.includes(`!/${n}`)));
expect("the ignore file itself travels with the business, so a clone ignores the same internals", ignore.includes("!/.gitignore"));

// The venture's own .gitignore, which create-venture writes. On every other layout it is the file it always was.
const WAS = "node_modules/\n.naive/\n.DS_Store\n# Founder conversations and what is caught in them stay local, in case a redaction misses something.\n**/raw/sources/conversations-*/\n**/raw/sources/diagnosis-*/\n# Founder-supplied originals stay out of git (EE-070).\n**/raw/**/original.*\n# A data stream's activity (bank transactions, CRM events) stays out of git; only its stream.json and summary.md are versioned.\n/*/_streams/*/*\n!/*/_streams/*/stream.json\n!/*/_streams/*/summary.md\n/k-base/*/_streams/*/*\n!/k-base/*/_streams/*/stream.json\n!/k-base/*/_streams/*/summary.md\n";
expect("every other layout keeps the .gitignore create-venture always wrote, byte for byte",
  ["flat", "structured", "src"].every((l) => ventureIgnore(l as Layout) === WAS),
  ["flat", "structured", "src"].filter((l) => ventureIgnore(l as Layout) !== WAS).join(", "));
const mine = ventureIgnore("hidden").split("\n");
expect("a hidden business does not ignore the store, because the store is the business",
  !mine.includes(`${HIDDEN}/`) && !mine.includes(HIDDEN) && mine.includes("node_modules/") && mine.includes(".DS_Store"), ventureIgnore("hidden"));
expect("a founder's conversations and supplied originals stay local wherever the layout files raw material",
  mine.includes("**/raw/sources/conversations-*/") && mine.includes("**/raw/**/original.*"));
expect("a sensitive stream's activity is ignored where this layout puts a package, and nowhere the layout has no folder for",
  mine.includes(`/${RECORDS}/*/_streams/*/*`) && mine.includes(`!/${RECORDS}/*/_streams/*/stream.json`)
  && !mine.some((l) => l.includes("/k-base/")) && !mine.includes("/*/_streams/*/*"), ventureIgnore("hidden"));

console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
