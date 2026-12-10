#!/usr/bin/env node
// The first door end to end (EE-271, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md section 8): in a workspace
// with a business made by init-venture and one idea of a person's, naive capture resolve marks the idea resolved into
// the business by a person. It refuses a missing person, an acting agent, a name that is no person of the business, a
// business outside the workspace and an idea already resolved; --override needs a reason and keeps the earlier
// resolution in replaces; each resolution is a hash-chained line in the workspace's provenance.jsonl with its bytes in
// the blob store, and the idea still matches founder-idea.schema.json.
//
//   node packages/naive/src/interfaces/tests/capture-resolve-test.ts

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateFile } from "../../records/validate.ts";
import type { FounderIdea } from "../../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const src = new URL("../../", import.meta.url).pathname;
const NAIVE = join(src, "interfaces/cli/naive.ts");
const ws = mkdtempSync(join(tmpdir(), "capture-resolve-"));
const biz = join(ws, "kettle");
const ideaRel = "people/p-0a0a0a0a/ideas/plan-around-energy.json";
const ideaFile = join(ws, ideaRel);

/** The environment of a child: no agent acting unless the case says one is. */
const env = (agent?: string): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env };
  for (const k of ["MENTURA_ACTOR", "MENTURA_ACTOR_ID", "MENTURA_MODEL", "MENTURA_PERSON"]) Reflect.deleteProperty(e, k);
  return agent ? { ...e, MENTURA_ACTOR_ID: agent } : e;
};
const naive = (args: string[], agent?: string) => { const r = spawnSync(process.execPath, [NAIVE, ...args], { cwd: ws, encoding: "utf8", env: env(agent) }); return { status: r.status, out: r.stdout + r.stderr }; };
const resolveIt = (extra: string[], agent?: string) => naive(["capture", "resolve", "plan-around-energy", "--venture", biz, ...extra], agent);
const idea = (): FounderIdea => JSON.parse(readFileSync(ideaFile, "utf8"));
const lines = (): Record<string, unknown>[] => existsSync(join(ws, "provenance.jsonl")) ? readFileSync(join(ws, "provenance.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];

try {
  writeFileSync(join(ws, "naive-workspace.json"), JSON.stringify({ schema: "everything-ecosystem", name: "Workspace", ventures: ["kettle"] }, null, 2));
  const init = spawnSync(process.execPath, [join(src, "engine/init-venture.ts"), biz, "kettle"], { encoding: "utf8", env: env() });
  expect("init-venture makes the business", init.status === 0, init.stderr);
  mkdirSync(join(biz, "people"), { recursive: true });
  writeFileSync(join(biz, "people/people.json"), JSON.stringify({ venture: "kettle", mode: "solo", people: [{ id: "founder", name: "Torian", role: "founder" }] }, null, 2));
  mkdirSync(join(ws, "people/p-0a0a0a0a/ideas"), { recursive: true });
  writeFileSync(ideaFile, JSON.stringify({ id: "plan-around-energy", text: "Plan the week around energy, not hours.", captured: "2026-11-01", status: "open" }, null, 2));

  // A person's act: no name, an acting agent and a name that is no person of the business are each refused, and nothing is written.
  const noBy = resolveIt([]);
  expect("a resolve with no person is refused", noBy.status === 1 && /--by/.test(noBy.out), noBy);
  const agent = resolveIt(["--by", "founder"], "strategy-agent");
  expect("an acting agent is refused, naming the agent", agent.status === 1 && /agent \(strategy-agent\)/.test(agent.out), agent);
  const stranger = resolveIt(["--by", "someone-else"]);
  expect("a name that is no person of the business is refused", stranger.status === 1 && /not a person/.test(stranger.out), stranger);
  const outside = mkdtempSync(join(tmpdir(), "elsewhere-"));
  spawnSync(process.execPath, [join(src, "engine/init-venture.ts"), join(outside, "o"), "o"], { encoding: "utf8", env: env() });
  // naive finds the workspace above the business, so a business outside it is refused by the module itself.
  const r = spawnSync(process.execPath, [join(src, "engine/idea-resolve.ts"), ws, "plan-around-energy", "--venture", join(outside, "o"), "--by", "founder"], { encoding: "utf8", env: env() });
  const via = naive(["capture", "resolve", "plan-around-energy", "--venture", join(outside, "o"), "--by", "founder"]);
  rmSync(outside, { recursive: true, force: true });
  expect("a business outside the workspace is refused", r.status === 1 && /inside the workspace/.test(r.stdout + r.stderr), r.stderr);
  expect("naive finds no workspace above a business outside it", via.status === 1 && /no naive-workspace.json/.test(via.out), via);
  expect("nothing was written by a refusal", idea().resolved === undefined && lines().length === 0, { idea: idea(), lines: lines() });

  // The idea's profile (EE-279): two slots the person confirmed, one reading nobody confirmed, the rest empty.
  const confirmedBy = { confidence: 1, source: "person", confirmed: true, confirmed_by: "p-0a0a0a0a", confirmed_at: "2026-11-30T17:40:00Z" };
  writeFileSync(join(ws, "people/p-0a0a0a0a/ideas/plan-around-energy.profile.json"), JSON.stringify({ idea: "plan-around-energy", slots: {
    industry: { value: { system: "naics", code: "513210", label: "Software Publishers" }, ...confirmedBy },
    ambition: { value: "lifestyle", ...confirmedBy },
    customer: { value: { type: "consumer" }, confidence: 0.6, source: "inferred", words: "when you have the most energy" },
  } }, null, 2));

  // The person resolves it: the business, when and who, the status in-venture, and one provenance line naming the person.
  const first = naive(["capture", "resolve", "plan-around-energy", "--venture", biz, "--by", "founder", "--json"]);
  const out = JSON.parse(first.out || "{}") as { path?: string; resolved?: { venture?: string; by?: string; at?: string }; seeded?: { slot: string; outcome: string }[] };
  expect("a person resolves the idea into the business", first.status === 0 && out.path === ideaRel && out.resolved?.venture === "kettle" && out.resolved?.by === "founder", first);
  const once = idea();
  expect("the idea carries resolved and the status in-venture", once.resolved?.venture === "kettle" && once.resolved.by === "founder" && once.status === "in-venture" && !once.resolved.replaces, once);
  expect("the idea still matches founder-idea.schema.json", validateFile("founder-idea.schema.json", ideaFile).status === 0);
  // Resolving seeds venture.json from the confirmed slots only, in the person's name, and names what it left.
  const venture = JSON.parse(readFileSync(join(biz, "venture.json"), "utf8")) as { industry?: { code?: string }; ambition?: string };
  const outcome = (slot: string): string | undefined => out.seeded?.find((x) => x.slot === slot)?.outcome;
  expect("the confirmed industry and ambition seed venture.json", venture.industry?.code === "513210" && venture.ambition === "lifestyle", venture);
  expect("an unconfirmed reading seeds nothing, an empty slot is named, and the rest are not built", outcome("industry") === "seeded" && outcome("ambition") === "seeded" && outcome("customer") === "unconfirmed" && outcome("problem") === "empty", out.seeded);
  expect("venture.json still matches its schema", validateFile("venture.schema.json", join(biz, "venture.json")).status === 0);
  const seededLine = existsSync(join(biz, "provenance.jsonl")) ? readFileSync(join(biz, "provenance.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)).find((l) => l.entity === "venture.json" && /seeded/.test(l.note ?? "")) : undefined;
  expect("the seed is a provenance line in the business by the person", seededLine?.agent?.kind === "person" && seededLine?.agent?.id === "founder", seededLine);
  const [line] = lines();
  const bytes = readFileSync(ideaFile);
  const sha = createHash("sha256").update(bytes).digest("hex");
  expect("the resolution is a provenance line by the person, with the bytes' hash", lines().length === 1 && line.entity === ideaRel && (line.agent as { kind?: string; id?: string })?.kind === "person" && (line.agent as { id?: string })?.id === "founder" && line.sha256 === sha && line.prev === "genesis", line);
  expect("the bytes are in the workspace's blob store", existsSync(join(ws, ".naive/blobs")), "no .naive/blobs");

  // A rerun is refused, and the override needs a reason.
  const rerun = resolveIt(["--by", "founder"]);
  expect("an idea already resolved is refused on a rerun, naming --override", rerun.status === 1 && /already|was resolved/.test(rerun.out) && /--override/.test(rerun.out), rerun);
  const noWhy = resolveIt(["--by", "founder", "--override"]);
  expect("an override with no reason is refused", noWhy.status === 1 && /--why/.test(noWhy.out), noWhy);
  const agentOverride = resolveIt(["--by", "founder", "--override", "--why", "it moved"], "strategy-agent");
  expect("an agent cannot override either", agentOverride.status === 1, agentOverride);
  expect("the refusals wrote nothing", JSON.stringify(idea()) === JSON.stringify(once) && lines().length === 1, lines());

  // The person overrides with a reason: the earlier resolution is kept in replaces and the line keeps the override.
  const again = resolveIt(["--by", "founder", "--override", "--why", "the business was renamed"]);
  expect("a person overrides with a reason", again.status === 0, again);
  expect("a resolve run again keeps the fields the business already holds", /industry\s+kept/.test(again.out) && /ambition\s+kept/.test(again.out), again.out);
  const twice = idea();
  expect("the override keeps the earlier resolution in replaces", twice.resolved?.replaces?.at === once.resolved?.at && twice.resolved?.replaces?.by === "founder" && twice.resolved?.at !== once.resolved?.at, twice);
  const second = lines()[1] as { prev?: string; override?: { rule?: string; by?: string; why?: string } };
  expect("the second line chains onto the first and records the override", lines().length === 2 && second.prev === line.hash && second.override?.rule === "idea-resolved" && second.override.by === "founder" && second.override.why === "the business was renamed", second);

  // A hidden-layout business keeps its record at .naive/business.json. Seeding must read that file, not a venture.json at the top.
  const hid = join(ws, "hidden-kettle");
  const initHidden = spawnSync(process.execPath, [join(src, "engine/init-venture.ts"), hid, "hidden-kettle", "--layout", "hidden"], { encoding: "utf8", env: env() });
  expect("init-venture makes a hidden business", initHidden.status === 0, initHidden.stderr);
  mkdirSync(join(hid, ".naive/records/people"), { recursive: true });
  writeFileSync(join(hid, ".naive/records/people/people.json"), JSON.stringify({ venture: "hidden-kettle", mode: "solo", people: [{ id: "founder", name: "Torian", role: "founder" }] }, null, 2));
  writeFileSync(join(ws, "people/p-0a0a0a0a/ideas/plan-hidden.json"), JSON.stringify({ id: "plan-hidden", text: "A second idea, for the hidden layout.", captured: "2026-11-01", status: "open" }, null, 2));
  writeFileSync(join(ws, "people/p-0a0a0a0a/ideas/plan-hidden.profile.json"), JSON.stringify({ idea: "plan-hidden", slots: {
    industry: { value: { system: "naics", code: "513210", label: "Software Publishers" }, ...confirmedBy },
  } }, null, 2));
  const hidden = naive(["capture", "resolve", "plan-hidden", "--venture", hid, "--by", "founder", "--json"]);
  const hiddenVenture = join(hid, ".naive/business.json");
  const hiddenRecord = existsSync(hiddenVenture) ? JSON.parse(readFileSync(hiddenVenture, "utf8")) as { industry?: { code?: string } } : {};
  expect("a hidden business is seeded from the profile, and no venture.json is written at the top", hidden.status === 0 && hiddenRecord.industry?.code === "513210" && !existsSync(join(hid, "venture.json")), hidden);
} finally {
  rmSync(ws, { recursive: true, force: true });
}
console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
