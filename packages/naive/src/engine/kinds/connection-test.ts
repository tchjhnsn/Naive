// Tests the connection kind (EE-310, EE-300, connection.ts) over every state, event and actor: the rules of
// docs/design/models/plugin-setup/connection/Connection.tla, that revoked is absorbing, that only a person connects
// or revokes one, and that the door decodes one write into the one event between the two statuses.
//
//   node packages/naive/src/engine/kinds/connection-test.ts

import { kindProblems } from "../../platform/graph/machine.ts";
import type { Instant, StepCtx } from "../../platform/graph/machine.ts";
import { actorOf } from "../../platform/graph/admit.ts";
import {
  EVENTS, REGISTERED, STATES, STATUSES, connection, connectionAdmission, connectionRefusal, eventBetween, isConnected, statusOf,
} from "./connection.ts";
import type { ConnectionEvent, ConnectionState } from "./connection.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const at = "2026-01-01T00:00:00Z" as Instant;
const described = REGISTERED[0]!;
const ACTORS = ["person", "agent", "system"] as const;
type Who = typeof ACTORS[number];

const ctxOf = (who: Who): StepCtx => ({
  actor: who === "system" ? { kind: "system", id: "evidence" } : actorOf(who, null),
  at, depends: () => [], override: null, party: () => false, admitted: false,
});
/** One step of the machine as the door asks it: the state, the event and who fired it. */
const step = (from: ConnectionState, event: ConnectionEvent, who: Who): { to: ConnectionState; moved: boolean; held: boolean; why: string | null } => {
  const out = described.stepRaw({ s: from, data: connection.initial.data, causes: [] }, event, { id: "mailer", cluster: "messaging-delivery", why: "a timeout" }, ctxOf(who));
  return { to: out.to.s as ConnectionState, moved: out.moved, held: out.held, why: out.refused?.why ?? null };
};

const all = STATES.flatMap((s) => EVENTS.flatMap((e) => ACTORS.map((a) => ({ s, e, a, r: step(s, e, a) }))));

expect("the machine is total: every state, event and actor gives a state", all.length === 75 && all.every((x) => STATES.includes(x.r.to)));
expect("an event that does not move a connection leaves its state as it was, with a reason or a hold", all.every((x) => x.r.moved || x.r.to === x.s));
expect("revoked is absorbing", all.filter((x) => x.s === "revoked").every((x) => !x.r.moved && x.r.to === "revoked"));
expect("a connection is born only by declare, and starts declared", all.filter((x) => x.s === "absent" && x.r.moved).every((x) => x.e === "declare" && x.r.to === "declared"));
expect("only a person connects one, and only from declared", all.filter((x) => x.e === "connect" && x.r.moved).every((x) => x.a === "person" && x.s === "declared" && x.r.to === "connected"));
expect("only a person revokes one, from connected or failing", all.filter((x) => x.e === "revoke" && x.r.moved).every((x) => x.a === "person" && (x.s === "connected" || x.s === "failing") && x.r.to === "revoked"));
expect("an agent's connect and revoke are refused, naming the person's write", /only a person connects a tool/.test(step("declared", "connect", "agent").why ?? "") && /only a person revokes/.test(step("connected", "revoke", "agent").why ?? "") && !step("declared", "connect", "agent").held);
expect("calls failing and succeeding are the system's, not a person's or an agent's", all.filter((x) => (x.e === "fail" || x.e === "recover") && x.r.moved).every((x) => x.a === "system")
  && step("connected", "fail", "system").to === "failing" && step("failing", "recover", "system").to === "connected"
  && /whatever called it reports/.test(step("connected", "fail", "person").why ?? ""));
expect("a connection is used only when connected, so no other state reads as connected", isConnected("connected") && STATUSES.filter((s) => s !== "connected").every((s) => !isConnected(s)) && !isConnected(undefined) && !isConnected("planned"));
expect("a status word the kind does not know is no status", statusOf("planned") === null && statusOf("disconnected") === null && statusOf("connected") === "connected" && statusOf(7) === null);
expect("eventBetween names the event of each move and null for none", eventBetween("absent", "declared") === "declare" && eventBetween("failing", "revoked") === "revoke" && eventBetween("declared", "revoked") === null && eventBetween("revoked", "declared") === null);

// The kind itself: the rules every kind is held to, the stages the rest of the graph reads, and the record it shows in.
expect("the kind's table breaks none of the machine's rules", kindProblems(new Map([[described.id, described]])).length === 0, kindProblems(new Map([[described.id, described]])));
expect("every state reads as a stage, connected is done and revoked is gone", described.stageOf("absent") === "absent" && described.stageOf("declared") === "proposed"
  && described.stageOf("connected") === "done" && described.stageOf("failing") === "open" && described.stageOf("revoked") === "gone");
expect("the record's bytes say which state they claim, a record with no status claims declared, and an old word claims none",
  connection.stored?.read({ status: "failing", cluster: "money-and-books" })?.s === "failing"
  && connection.stored?.read({ cluster: "money-and-books" })?.s === "declared"
  && connection.stored?.read({ status: "planned" }) === null && connection.stored?.read("not a record") === null,
  connection.stored?.read({ status: "planned" }));
expect("the projection the kind owns is the status", JSON.stringify(connection.stored?.write({ s: "failing", data: connection.initial.data, causes: [] }, { at, actor: { kind: "system", id: "evidence" } })) === JSON.stringify({ status: "failing" }));
expect("why the calls failed is what the event carried, and recovering clears it",
  connection.reduce?.(connection.initial.data, { kind: "fail", payload: { id: "mailer", why: "a timeout" } }, "failing").failed_why === "a timeout"
  && connection.reduce?.({ cluster: "x", failed_why: "a timeout" }, { kind: "recover", payload: { id: "mailer" } }, "connected").failed_why === null);

// The door: one write decoded into the one event between the two statuses.
const record = (status: string | undefined, over: Record<string, unknown> = {}): Record<string, unknown> => ({ id: "mailer", cluster: "messaging-delivery", ...(status === undefined ? {} : { status }), ...over });
const admitted = (stored: unknown, input: unknown, person: boolean): string | null => connectionRefusal({ stored, input, person });

expect("a new connection a person or an agent declares is admitted", admitted(null, record("declared"), true) === null && admitted(null, record(undefined), false) === null);
expect("a new connection that claims connected is refused, naming the two steps", /a connection does not go from absent to connected/.test(admitted(null, record("connected"), true) ?? "") && /a connection starts declared/.test(admitted(null, record("connected"), true) ?? ""));
expect("a person connects a declared connection and an agent may not", admitted(record("declared"), record("connected"), true) === null && /only a person connects a tool/.test(admitted(record("declared"), record("connected"), false) ?? ""));
expect("a write that changes no status is admitted for either, so the contract's other fields are the venture's own",
  admitted(record("connected"), record("connected", { note: "a new note" }), false) === null && admitted(record("declared"), record("declared", { title: "Product email" }), false) === null);
expect("a revoked connection stays revoked, for a person too", /was revoked and stays revoked/.test(admitted(record("revoked"), record("declared"), true) ?? "") && /was revoked and stays revoked/.test(admitted(record("revoked"), record("connected"), false) ?? ""));
expect("a move no row makes is refused for a person too", /a connection does not go from declared to failing/.test(admitted(record("declared"), record("failing"), true) ?? ""));
expect("a stored status the kind does not know names naive upgrade", /holds a status the connection kind does not know/.test(admitted(record("planned"), record("connected"), true) ?? ""));
expect("an input that claims a status the kind does not know is refused", /claims a status that is not one of/.test(admitted(record("declared"), record("planned"), true) ?? ""));
expect("the admission names the connection and the event it decoded", JSON.stringify(connectionAdmission(record("connected"), record("failing"), { kind: "system", id: "evidence" })) === JSON.stringify({ then: "pass", events: [{ node: "connection/mailer", kind: "fail", payload: { id: "mailer", cluster: "messaging-delivery", why: "" } }] }),
  connectionAdmission(record("connected"), record("failing"), { kind: "system", id: "evidence" }));

console.log(failed ? `\n${failed} failed` : "\nconnection kind: all passed");
process.exit(failed ? 1 : 0);
