// Tests the customer-service workflows written as TypeScript modules: the shipped JSON of each is still the module's
// to the byte, and every code body and every step test the function carries is run on an in-memory business
// (MemoryFs), for a case that holds and a case that does not. The runner's own rule (`ruledStep` in
// packages/naive/src/engine/workflow-module.ts) is exercised on one body and one test, so a settled status, its
// reason and its `by: "rule"` are checked once rather than per workflow.
//
// The business the cases are built from is the coaching example venture (packages/naive/src/records/examples/
// coaching/ventures/steadfast): the same record shapes, cut down to what each rule reads.
//
//   node packages/naive/src/functions/customer-service/workflows/customer-service-code-test.ts

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { MemoryFs } from "../../../core/effect/fs.ts";
import { definitionText, ruledStep, type StepContext, type WorkflowModule } from "../../../engine/workflow-module.ts";
import { phasesDir } from "../../../phases/phases.ts";
import channels, { costEachChannel } from "./6-1-3-define-and-manage-customer-service-channel.ts";
import strategy, { anyToolConnected } from "./6-1-6-identify-and-define-customer-service-strategy.ts";
import complaints, { analyzeComplaints } from "./6-2-3-manage-customer-complaints.ts";
import returns, { refundAuthorized } from "./6-2-4-process-returns.ts";
import warranty, { recordsItsSpending } from "./6-3-2-process-warranty-claims.ts";
import satisfaction, { moreThanOneChannel } from "./6-5-3-measure-customer-satisfaction-with-products-and.ts";
import intake, { beachheadOrAnyCase, beachheadOrOpenCase } from "./intake.ts";
import weekly, { measureContacts } from "./weekly-contact-review.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };

/** Every shipped phase module, so a rule that asks how far the business stands reads the real lifecycle order. */
const phases: Record<string, string> = {};
for (const id of readdirSync(phasesDir())) {
  const file = join(phasesDir(), id, "phase.json");
  try { phases[file] = readFileSync(file, "utf8"); } catch { /* a folder with no phase.json is not a phase */ }
}

const on = <A>(files: Record<string, unknown>, e: Effect.Effect<A, unknown, "naive/VentureFs">): A =>
  Effect.runSync(e.pipe(Effect.provide(MemoryFs({ ...phases, ...Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)])) }))));
const ctx = (workflow: string, step: string, run = "r2"): StepContext => ({ dir: "/v", workflow: `customer-service/${workflow}`, run, step });

// ---- Every shipped JSON is still generated from its module.
const modules: [string, WorkflowModule][] = [
  ["6-1-3-define-and-manage-customer-service-channel", channels],
  ["6-1-6-identify-and-define-customer-service-strategy", strategy],
  ["6-2-3-manage-customer-complaints", complaints],
  ["6-2-4-process-returns", returns],
  ["6-3-2-process-warranty-claims", warranty],
  ["6-5-3-measure-customer-satisfaction-with-products-and", satisfaction],
  ["intake", intake],
  ["weekly-contact-review", weekly],
];
for (const [id, module] of modules) {
  const shipped = readFileSync(new URL(`./${id}.json`, import.meta.url), "utf8");
  expect(`${id}.json is the module's definition to the byte`, definitionText(module) === shipped);
}

// ---- The business the rules read.
const policy = {
  channels: [{ channel: "email" }, { channel: "chat" }],
  targets: [{ channel: "email", first_response_hours: 24 }, { channel: "chat", first_response_hours: 2 }],
  refunds: { rule: "Inside 30 days, in full." },
  escalate_when: ["The customer asks for a person."],
};
type Case = { id: string; opened: string; channel: string; kind: string; summary: string; status: string; reason?: string; first_response?: string; resolved?: string; root_cause?: string; repeat_of?: string; refund?: unknown };
const supportCase = (id: string, over: Partial<Case> = {}): Case => ({
  id, opened: "2026-11-20T09:00:00Z", channel: "email", kind: "question", summary: `Case ${id}`, status: "open", reason: "billing", ...over,
});
const cases = (...all: Case[]): Record<string, unknown> => Object.fromEntries(all.map((c) => [`/v/support/cases/${c.id}.json`, c]));
const ranOn = (workflow: string, at: string) => ({ "/v/.naive/workflow-runs.jsonl": `${JSON.stringify({ workflow: `customer-service/${workflow}`, run: "r1", outcome: "done", at })}\n` });
const venture = (phase: string) => ({ "/v/venture.json": { id: "steadfast", name: "Steadfast", phase } });

// ---- ruledStep: a body that holds, and a test that does not.
const measured = on({ ...ranOn("weekly-contact-review", "2026-11-15T00:00:00Z"), ...cases(supportCase("c1", { first_response: "2026-11-20T10:00:00Z" })), "/v/support/policy.json": policy },
  ruledStep(weekly, ctx("weekly-contact-review", "measure"), "run:r2/measure"));
expect("a code body that holds settles its step as nothing to record, by rule, with what it counted",
  measured?.status === "nothing-to-record" && measured.engine?.by === "rule" && measured.engine.declared === "code" && !measured.failed && /1 cases since the last finished run on 2026-11-15/.test(measured.why ?? ""), measured);
const notNeeded = on(venture("discovery"), ruledStep(intake, ctx("intake", "ask-open-cases"), "run:r2/ask-open-cases"));
expect("a test that does not hold makes a step to consider not needed, by rule, with why",
  notNeeded?.status === "not-needed" && notNeeded.engine?.by === "rule" && /before Beachhead and no case is open/.test(notNeeded.why ?? ""), notNeeded);
expect("a step the modules hold no rule for is left to its engine",
  on({}, ruledStep(intake, ctx("intake", "summarize"), "run:r2/summarize")) === null
  && on({}, ruledStep(weekly, ctx("weekly-contact-review", "send-to-product"), "run:r2/send-to-product")) === null);

// ---- 6-1-3 cost-each-channel.
const perChannel = on({
  ...ranOn("6-1-3-define-and-manage-customer-service-channel", "2026-11-15T00:00:00Z"),
  "/v/support/policy.json": policy,
  ...cases(
    supportCase("c1", { first_response: "2026-11-20T10:00:00Z" }),
    supportCase("c2", { channel: "chat", reason: "app-access", first_response: "2026-11-21T20:00:00Z", opened: "2026-11-21T09:00:00Z" }),
    supportCase("c3", { channel: "email", reason: "billing", opened: "2026-11-22T09:00:00Z" }),
  ),
}, costEachChannel(ctx("6-1-3-define-and-manage-customer-service-channel", "cost-each-channel")));
expect("cost-each-channel counts each channel's cases, the share inside the policy's own target, and the reasons that came through one channel alone",
  perChannel.ok
  && /3 cases since the last finished run on 2026-11-15/.test(perChannel.why)
  && /chat brought 1, 0 of the 1 it answered inside its 2-hour first response target/.test(perChannel.why)
  && /email brought 2, 1 of the 1 it answered inside its 24-hour first response target, 1 with no first reply/.test(perChannel.why)
  && /one channel alone: app-access only through chat, billing only through email/.test(perChannel.why), perChannel);
const noCase = on(ranOn("6-1-3-define-and-manage-customer-service-channel", "2026-11-15T00:00:00Z"), costEachChannel(ctx("6-1-3-define-and-manage-customer-service-channel", "cost-each-channel")));
expect("cost-each-channel counts nothing when no case was opened in the period, and says so", noCase.ok && /no case was opened since the last finished run on 2026-11-15/.test(noCase.why), noCase);

// ---- 6-2-3 analyze-complaints.
const byCause = on(cases(
  supportCase("x1", { kind: "complaint", root_cause: "late-reply", resolved: "2026-11-22T09:00:00Z" }),
  supportCase("x2", { kind: "complaint", root_cause: "late-reply" }),
  supportCase("x3", { kind: "question" }),
), analyzeComplaints(ctx("6-2-3-manage-customer-complaints", "analyze-complaints")));
expect("analyze-complaints counts only the complaints, by cause, with the days to redress and every cause behind more than one",
  byCause.ok
  && /2 complaints, by cause late-reply 2/.test(byCause.why)
  && /x1 2\.0, 1 not resolved yet/.test(byCause.why)
  && /causes behind more than one complaint: late-reply \(2\)/.test(byCause.why)
  && /no source, because the support case records no acceptance/.test(byCause.why), byCause);
const noComplaint = on(cases(supportCase("x3")), analyzeComplaints(ctx("6-2-3-manage-customer-complaints", "analyze-complaints")));
expect("analyze-complaints counts nothing when no case is a complaint", noComplaint.ok && /records no case of kind complaint/.test(noComplaint.why), noComplaint);

// ---- weekly-contact-review measure.
const week = on({
  ...ranOn("weekly-contact-review", "2026-11-15T00:00:00Z"),
  "/v/support/policy.json": policy,
  "/v/customers/ana.json": { id: "ana", name: "Ana" },
  "/v/customers/ben.json": { id: "ben", name: "Ben" },
  ...cases(
    supportCase("c0", { opened: "2026-11-10T09:00:00Z" }),
    supportCase("c1", { first_response: "2026-11-20T10:00:00Z" }),
    supportCase("c2", { opened: "2026-11-22T09:00:00Z", reason: "billing", repeat_of: "c1" }),
  ),
}, measureContacts(ctx("weekly-contact-review", "measure")));
expect("measure counts the week's cases by reason, per customer record, the share inside target and the repeat contacts",
  week.ok
  && /2 cases since the last finished run on 2026-11-15, by reason billing 2/.test(week.why)
  && /1\.00 per customer over 2 customer records, since the customer record holds no active flag/.test(week.why)
  && /1 of the 1 answered cases on a channel the policy sets a target for were answered inside it, 1 with no first reply/.test(week.why)
  && /1 repeat contacts inside seven days: c2 after c1/.test(week.why), week);
const quiet = on(ranOn("weekly-contact-review", "2026-11-15T00:00:00Z"), measureContacts(ctx("weekly-contact-review", "measure")));
expect("measure counts nothing in a week with no case", quiet.ok && /no case was opened since the last finished run on 2026-11-15/.test(quiet.why), quiet);

// ---- 6-1-6 check-the-tools.
const connected = on({ "/v/it/connections/helpdesk.json": { id: "helpdesk", status: "connected" }, "/v/it/connections/books.json": { id: "books", status: "declared" } },
  anyToolConnected(ctx("6-1-6-identify-and-define-customer-service-strategy", "check-the-tools")));
expect("check-the-tools holds while a connection is connected, and says the record does not name what it is",
  connected.holds && /1 connected tool \(helpdesk\)/.test(connected.why) && /does not say which is a helpdesk/.test(connected.why), connected);
const none = on({ "/v/it/connections/books.json": { id: "books", status: "declared" } }, anyToolConnected(ctx("6-1-6-identify-and-define-customer-service-strategy", "check-the-tools")));
expect("check-the-tools does not hold when no connection is connected", !none.holds && /none of the 1 connection records is connected/.test(none.why), none);

// ---- 6-2-4 process-return.
const refunded = on(cases(supportCase("r1", { refund: { amount: 40, currency: "USD", decision: "refund-r1" } })), refundAuthorized(ctx("6-2-4-process-returns", "process-return")));
expect("process-return holds once a case records a refund a person approved", refunded.holds && /1 case already record a refund/.test(refunded.why), refunded);
const noAuthority = on(cases(supportCase("r1")), refundAuthorized(ctx("6-2-4-process-returns", "process-return")));
expect("process-return does not hold with no refund on a case and no decided decision",
  !noAuthority.holds && /nobody has authorized a return or a refund/.test(noAuthority.why), noAuthority);

// ---- 6-3-2 reconcile-disposition.
const spends = on({ "/v/finance/spend/nov.json": { id: "nov", amount: 12, currency: "USD" } }, recordsItsSpending(ctx("6-3-2-process-warranty-claims", "reconcile-disposition")));
const spendsNot = on({}, recordsItsSpending(ctx("6-3-2-process-warranty-claims", "reconcile-disposition")));
expect("reconcile-disposition holds while the spend register holds a line and not while it is empty",
  spends.holds && /holds 1 line/.test(spends.why) && !spendsNot.holds && /holds no line/.test(spendsNot.why), [spends, spendsNot]);

// ---- 6-5-3 ask-cross-channel.
const crossed = on({ "/v/support/policy.json": policy }, moreThanOneChannel(ctx("6-5-3-measure-customer-satisfaction-with-products-and", "ask-cross-channel")));
expect("ask-cross-channel holds when the policy names more than one channel", crossed.holds && /answered on chat, email/.test(crossed.why), crossed);
const oneChannel = on(cases(supportCase("c1")), moreThanOneChannel(ctx("6-5-3-measure-customer-satisfaction-with-products-and", "ask-cross-channel")));
expect("ask-cross-channel does not hold when every channel named or used is the same one",
  !oneChannel.holds && /Every channel named or used is email/.test(oneChannel.why), oneChannel);
const unknownChannels = on({}, moreThanOneChannel(ctx("6-5-3-measure-customer-satisfaction-with-products-and", "ask-cross-channel")));
expect("ask-cross-channel holds when no policy and no case name a channel", unknownChannels.holds && /is unknown/.test(unknownChannels.why), unknownChannels);

// ---- intake ask-channels and ask-open-cases.
const beachhead = on(venture("beachhead"), beachheadOrAnyCase(ctx("intake", "ask-channels")));
expect("ask-channels holds in Beachhead with no case at all", beachhead.holds && /in Beachhead or later/.test(beachhead.why), beachhead);
const asked = on({ ...venture("discovery"), ...cases(supportCase("c1")) }, beachheadOrAnyCase(ctx("intake", "ask-channels")));
expect("ask-channels holds before Beachhead once a customer has asked for help", asked.holds && /1 customer has already asked for help/.test(asked.why), asked);
const neither = on(venture("discovery"), beachheadOrAnyCase(ctx("intake", "ask-channels")));
expect("ask-channels does not hold before Beachhead with no case", !neither.holds && /no customer has asked for help/.test(neither.why), neither);
const noPhase = on({}, beachheadOrAnyCase(ctx("intake", "ask-channels")));
expect("ask-channels holds when the business names no phase a module knows", noPhase.holds && /is unknown/.test(noPhase.why), noPhase);
const openNow = on({ ...venture("discovery"), ...cases(supportCase("c1", { status: "waiting-on-customer" })) }, beachheadOrOpenCase(ctx("intake", "ask-open-cases")));
expect("ask-open-cases holds before Beachhead while a case is open", openNow.holds && /1 case is open now/.test(openNow.why), openNow);
const allClosed = on({ ...venture("discovery"), ...cases(supportCase("c1", { status: "closed" })) }, beachheadOrOpenCase(ctx("intake", "ask-open-cases")));
expect("ask-open-cases does not hold before Beachhead when every case is closed", !allClosed.holds && /no case is open/.test(allClosed.why), allClosed);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passing");
