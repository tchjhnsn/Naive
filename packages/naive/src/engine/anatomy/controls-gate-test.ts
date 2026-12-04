// The controls gate on naive workers activate (EE-302). The pure refusal is checked against the
// committed fixture. On a venture, activate refuses a worker whose element an agent performs while
// the controls cell is absent, naming the cell, and activates it once that cell is built.
//   node packages/naive/src/engine/anatomy/controls-gate-test.ts

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runSync } from "../../core/effect/run.ts";
import { deploy, move } from "../agents/workers.ts";
import { activationRefusal, cellName, performerOf, type ActivationFacts, type KnownElement } from "./controls-gate.ts";
import { kindOf } from "../activity-kinds.ts";
import type { ActivityCatalog, AnatomyProfiles, AnatomyProfilesPerformer, Worker } from "../../records/types/records.d.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
const profiles = JSON.parse(readFileSync(join(repo, "packages/naive/src/functions/anatomy-profiles.json"), "utf8")) as AnatomyProfiles;
const catalog = JSON.parse(readFileSync(join(repo, "packages/naive/src/functions/activities.json"), "utf8")) as ActivityCatalog;
const fixture = JSON.parse(readFileSync(join(repo, "packages/naive/src/engine/fixtures/controls-gate.json"), "utf8")) as {
  agent: { element: string; name: string; level: 1 | 2 | 3 | 4 | 5; built_control: string };
  person: { element: string; name: string; level: 1 | 2 | 3 | 4 | 5 };
  missing: string;
};
const kinds = catalog.kinds ?? [];

let fails = 0;
const t = (name: string, ok: boolean, detail?: unknown): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || detail === undefined ? "" : `  ${JSON.stringify(detail)}`}`);
  if (!ok) fails++;
};

const known = (row: { element: string; name: string; level: 1 | 2 | 3 | 4 | 5 }, controls: { id: string }[]): KnownElement =>
  ({ id: row.element, name: row.name, level: row.level, controls });

const facts = (element: string | null, row: KnownElement | null, performer: AnatomyProfilesPerformer | null): ActivationFacts =>
  ({ element, known: row, performer });

const agent = fixture.agent;
const person = fixture.person;
const agentPerformer = performerOf(kinds, agent.name);
const personPerformer = performerOf(kinds, person.name);

t("the fixture's agent element is performed by an agent, by the verb rule", agentPerformer === "agent" && kindOf(kinds, agent.name) === null, agentPerformer);
t("the fixture's person element is performed by a person, by the verb rule", personPerformer === "person");

const absent = activationRefusal(facts(agent.element, known(agent, []), agentPerformer), profiles);
t("an agent-performed element with no control is refused, naming the cell",
  absent?.rule === "controls-cell" && absent.cell === cellName(agent.element) && absent.message === `the controls cell ${absent.cell} is absent, and an agent performs ${agent.element}`,
  absent);

const built = activationRefusal(facts(agent.element, known(agent, [{ id: agent.built_control }]), agentPerformer), profiles);
t("the same element is not refused once the controls cell is built", built === null, built);

const byPerson = activationRefusal(facts(person.element, known(person, []), personPerformer), profiles);
t("a person-performed element is not refused while its controls cell is empty", byPerson === null, byPerson);

const missing = activationRefusal(facts(fixture.missing, null, null), profiles);
t("an element the graph does not have is refused, naming the cell",
  missing?.cell === cellName(fixture.missing) && /not in the element graph/.test(missing?.message ?? ""), missing);

t("a worker with no element is not gated", activationRefusal(facts(null, null, null), profiles) === null);

const ws = mkdtempSync(join(tmpdir(), "controls-gate-"));
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
for (const key of ["MENTURA_READS_AS_OF", "MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_MODEL"]) delete env[key];
try {
  const made = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/init-venture.ts"), join(ws, "ventures/lab"), "lab", "--type", "software-startup"], { encoding: "utf8", env });
  if (made.status !== 0) throw new Error(made.stderr || made.stdout);
  const dir = join(ws, "ventures/lab");
  const proposed = runSync(deploy(dir, { role: "strategy-agent", by: "strategy-agent", sponsor: "Ana", task: "Record what each competitor charges.", writes: ["purpose/competitor/*"] }));
  const file = join(dir, `operations/workers/${proposed.id}.json`);
  const record = JSON.parse(readFileSync(file, "utf8")) as Worker;
  writeFileSync(file, JSON.stringify({ ...record, element: agent.element }, null, 2) + "\n");

  const cli = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/agents/workers.ts"), dir, "activate", proposed.id, "--by", "Ana"], { encoding: "utf8", env });
  const held = JSON.parse(readFileSync(file, "utf8")) as Worker;
  t("naive workers activate refuses the fixture worker and names the controls cell",
    cli.status !== 0 && cli.stderr.includes(cellName(agent.element)) && cli.stderr.includes("is absent") && held.status === "proposed" && held.element === agent.element,
    { status: cli.status, stderr: cli.stderr, held: held.status });

  const live = runSync(move(dir, proposed.id, { event: "activate", by: "Ana" }, {
    facts: facts(agent.element, known(agent, [{ id: agent.built_control }]), "agent"),
  }));
  const written = JSON.parse(readFileSync(file, "utf8")) as Worker;
  t("activation lands once the controls cell is built",
    live.status === "active" && live.activated_by === "Ana" && written.status === "active" && written.element === agent.element, live);
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (fails) process.exit(1);
