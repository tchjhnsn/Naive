// The door (EE-300). A person may accept a target part and activate a worker. An agent may not, and the
// sentence is the one the router already returned. The table the page renders is the kinds' own rows.
// It lives with the interface tests because it reads the engine kinds, and platform imports only core, records and store.
//
//   node packages/naive/src/interfaces/tests/admit-test.ts

import { workerWriteRefusal } from "../../engine/agents/workers.ts";
import { KINDS, render } from "../../engine/authority.ts";
import { targetAdmission, targetPart, REGISTERED as TARGET } from "../../engine/kinds/target-part.ts";
import { actorOf, authorityTable } from "../../platform/graph/admit.ts";
import { kindProblems } from "../../platform/graph/machine.ts";
import type { Worker } from "../../records/types/records.d.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 400)}`}`); if (!ok) failed++; };

const part = { id: "add-on-revenue", slot: { anatomy: "business-model" }, origin: { kind: "original" as const }, value: "Add-ons." };
const accepted = { ...part, accepted_by: "Torian", accepted_at: "2026-11-29T00:00:00Z" };

expect("the target part's table breaks none of the machine's rules", kindProblems(new Map(TARGET.map((k) => [k.id, k]))).length === 0, kindProblems(new Map([[targetPart.id, TARGET[0]!]])));
expect("a person writing acceptance is admitted", targetAdmission(null, { level: "business", parts: [accepted] }, actorOf("person", "Torian")).then === "pass");
const agent = targetAdmission(null, { level: "business", parts: [accepted] }, actorOf("agent", "strategy-agent"));
expect("an agent writing acceptance is refused, naming both commands", agent.then === "refuse" && agent.why.includes("naive target propose --part <file.json>") && agent.why.includes("naive target accept add-on-revenue --by <person>"), agent);

const worker = { id: "w", role: "strategy-agent", status: "proposed", deployed_by: "strategy-agent", writes: ["a/*"], sponsor: "Ana", mode: "temporary", level: 1 } as Worker;
expect("an agent activating a worker is refused with the command", /only a person activates a worker: run naive workers activate w --by <person>/.test(workerWriteRefusal({ stored: worker, input: { ...worker, status: "active" }, person: false, by: "strategy-agent" }) ?? ""));
expect("a person activating a worker is admitted", workerWriteRefusal({ stored: worker, input: { ...worker, status: "active" }, person: true, by: "Ana" }) === null);

const table = authorityTable(new Map(KINDS.map((k) => [k.id, k])));
expect("the table carries the worker's grants-reach and the target part's door-elsewhere", table.some((r) => r.kind === "worker" && r.event === "activate" && r.refuse_rule === "grants-reach") && table.some((r) => r.kind === "target-part" && r.event === "accept" && r.refuse_rule === "door-elsewhere"));
expect("the table carries the role's door-elsewhere promote and its person-originates retire", table.some((r) => r.kind === "role" && r.event === "promote" && r.refuse_rule === "door-elsewhere") && table.some((r) => r.kind === "role" && r.event === "retire" && r.refuse_rule === "person-originates"));
expect("the page is that table", render().includes("| worker | activate |") && render().includes("| target-part | accept |") && render().includes("admitWrite"));

console.log(failed ? `\n${failed} failing` : "\nadmit: all passing");
process.exit(failed ? 1 : 0);
