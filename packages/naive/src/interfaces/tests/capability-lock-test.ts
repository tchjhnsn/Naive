#!/usr/bin/env node
// Tests the capability registry and the lock on it (packages/naive/src/engine/capabilities.ts, P6 of
// docs/design/PHASES_SUBPHASES_BUILD_PLAN_2026-11-30.md): what each capability covers, whether it is open in a
// venture, the refusal the router gives while it is locked, and that it composes with the plugin beta's gate.
//
//   node packages/naive/src/interfaces/tests/capability-lock-test.ts
//
// Every venture lives in a temporary workspace; nothing is written into the repository.

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { call, lockRoutes, unlockRoutes } from "../../router/router.ts";
import type { Answer, LockContext, RouteLock } from "../../router/router.ts";
import { refusal as betaRefusal } from "../beta-gate.ts";
import {
  capabilitiesText, capabilityState, capabilityStates, covering, coveringWorkflow, patternRoutes, refusal, registry, unlockedBy,
} from "../../engine/capabilities.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };

const ws = mkdtempSync(join(tmpdir(), "capability-lock-"));
const dir = join(ws, "ventures", "acme");
const write = (rel: string, body: unknown): void => {
  mkdirSync(join(dir, rel.split("/").slice(0, -1).join("/")), { recursive: true });
  writeFileSync(join(dir, rel), typeof body === "string" ? body : JSON.stringify(body, null, 2) + "\n");
};
const venture = (phase: string) => ({ id: "acme", name: "Acme", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase, departments: ["strategy", "products", "marketing-and-sales"] });
mkdirSync(dir, { recursive: true });
write("venture.json", venture("discovery"));

/** A write a person makes through the router, which is where the lock is asked. */
const put = (route: string, input: unknown, over: Record<string, unknown> = {}) =>
  call({ venture: "acme", route, action: "write", input, actor: "person", workspace: ws, provenance: { note: "test" }, ...over });
const WRITE: LockContext = { action: "write", actor: "person", actor_id: undefined };
const READ: LockContext = { action: "read", actor: "person", actor_id: undefined };
const message = {
  version: "0.1.0", id: "offer", kind: "value-proposition", text: "Keep every release decision in one place.",
  cites: [{ record: "foundation/problem", field: "statement", why: "The problem these words answer." }],
};
const problem = {
  venture: "acme", statement: "Nobody can tell what is blocked.", segment: "Small maintainer teams",
  evidence: [{ id: "interviews", kind: "behavior", summary: "Three of three keep releases in chat", source: { path: "validation/interviews/p-01.json" }, audience: "target", collected: "2026-11-20" }],
};

// ---------------------------------------------------------------------------------------------------------------
// The registry: what covers what. Nothing here reads a venture.

expect("the registry holds a capability for every id a subphase unlocks, and no other",
  [...unlockedBy().keys()].sort().join() === registry().capabilities.map((c) => c.id).sort().join(), [...unlockedBy().keys()]);
expect("each capability is unlocked by the subphase the phase module says", unlockedBy().get("site-build")?.join() === "discovery d3-talk"
  && unlockedBy().get("payments")?.join() === "validation v2-experiments", [...unlockedBy()]);
expect("a route pattern covers the collection and its items, by the concrete route and by the table route",
  covering("marketing/message/offer").map((c) => c.id).join() === "site-build"
  && covering("marketing/message/offer", "marketing/message/[id]").map((c) => c.id).join() === "site-build"
  && covering("marketing/content/home/what").map((c) => c.id).join() === "site-build", covering("marketing/message/offer"));
expect("a route no capability covers is covered by nothing, the site's plan among them",
  covering("foundation/problem").length === 0 && covering("decisions/d-1", "decisions/[id]").length === 0 && covering("marketing/sitemap").length === 0);
expect("a workflow names the capability that opens it", coveringWorkflow("marketing-and-sales/site-copy").map((c) => c.id).join() === "site-build"
  && coveringWorkflow("marketing-and-sales/site-documents").map((c) => c.id).join() === "site-publish");
expect("every claimed route pattern matches a route the router serves", registry().capabilities.flatMap((c) => c.routes).every((p) => patternRoutes(p).length > 0),
  registry().capabilities.flatMap((c) => c.routes).filter((p) => !patternRoutes(p).length));
expect("site-publish and outreach name the offer statement as their own requirement, which no subphase asks for",
  registry().capabilities.filter((c) => (c.requires?.records ?? []).includes("marketing/message")).map((c) => c.id).join() === "site-publish,outreach");

// ---------------------------------------------------------------------------------------------------------------
// One venture, before its checkpoints are met: the capabilities are locked and the router refuses the doing.

const state = (id: string) => capabilityState(dir, id);
expect("a venture at the start of Discovery has no capability open", capabilityStates(dir).every((s) => !s.open), capabilityStates(dir).filter((s) => s.open).map((s) => s.id));
expect("a locked capability says which checkpoint opens it and what that checkpoint still needs",
  state("site-build")?.open === false && state("site-build")?.unlocked_by.join() === "discovery d3-talk"
  && state("site-build")?.needs.some((n) => n.ref === "validation/interviews"), state("site-build"));
expect("a capability unlocked in a later phase says the venture is not there yet", /the venture is in discovery/.test(state("payments")?.why ?? ""), state("payments")?.why);

const locked = refusal(dir, "marketing/message/offer", "marketing/message/[id]", WRITE);
expect("the lock refuses a write to a covered route, naming the capability", locked?.ok === false && locked?.capability_locked === "site-build", locked);
expect("the refusal says what is still needed and what to run", /not open yet/.test(locked?.error ?? "")
  && locked?.fix.needs.some((n) => n.ref === "validation/interviews") && locked?.fix.command === "naive capabilities", locked?.fix);
expect("a read of the same route is not refused: a capability is the doing", refusal(dir, "marketing/message/offer", "marketing/message/[id]", READ) === null);
expect("a route no capability covers is never refused", refusal(dir, "foundation/problem", "foundation/problem", WRITE) === null);
expect("every effecting action is held, and every reading one is not",
  ["write", "append", "claim", "run"].every((action) => refusal(dir, "marketing/content/home/what", "marketing/content/[id]", { ...WRITE, action }) !== null)
  && ["read", "view", "layout", "check", "template"].every((action) => refusal(dir, "marketing/content/home/what", "marketing/content/[id]", { ...WRITE, action }) === null));

lockRoutes(betaRefusal, refusal);
const refused = await put("marketing/message/offer", message);
expect("the router refuses the write, naming the capability", !refused.ok && refused.capability_locked === "site-build", refused);
const asAgent = await put("marketing/message/offer", message, { actor: "agent", actor_id: "marketing-and-sales-agent" });
expect("an agent of the owning function is refused the same way: the lock holds a person and an agent alike", !asAgent.ok && asAgent.capability_locked === "site-build", asAgent);
const readOpen = await call({ venture: "acme", route: "marketing/message", action: "read", workspace: ws });
expect("and the route stays readable", readOpen.ok, readOpen);
const openRoute = await put("foundation/problem", problem);
expect("a route no capability covers is written as before", openRoute.ok, openRoute);

// ---------------------------------------------------------------------------------------------------------------
// Two locks compose, and the plugin beta's gate works beside this one.

unlockRoutes();
const bare = await put("marketing/message/offer", message);
expect("with no lock registered the router locks no route", bare.ok, bare);

const asked: string[] = [];
const never: RouteLock = (_dir, route) => { asked.push(`first ${route}`); return null; };
const always: RouteLock = (_dir, route): Answer => { asked.push(`second ${route}`); return { ok: false, error: `second refuses ${route}`, second: true }; };
const third: RouteLock = (_dir, route) => { asked.push(`third ${route}`); return null; };
lockRoutes(never, always, third);
const composed = await put("foundation/problem", problem);
expect("every lock is asked in order until one refuses, and that refusal is the answer",
  !composed.ok && composed.second === true && asked.join() === "first foundation/problem,second foundation/problem", { composed, asked });
unlockRoutes();

writeFileSync(join(dir, "naive.config.json"), JSON.stringify({ beta: { enabled: true } }, null, 2) + "\n");
process.env.NAIVE_BETA_TESTER = "t1";
lockRoutes(betaRefusal, refusal);
const betaLocked = await call({ venture: "acme", route: "ideas/map", action: "read", workspace: ws });
expect("the beta gate still refuses its own locked route beside the capability lock", !betaLocked.ok && betaLocked.beta_locked === "ideas", betaLocked);
const bothLocked = await put("marketing/message/offer", message);
expect("a route both locks hold is refused by the first of them, the beta gate", !bothLocked.ok && bothLocked.beta_locked === "marketing" && bothLocked.capability_locked === undefined, bothLocked);
rmSync(join(dir, "naive.config.json"));
const onlyCapability = await put("marketing/message/offer", message);
expect("with the beta gate off, the capability lock is the one that answers", !onlyCapability.ok && onlyCapability.capability_locked === "site-build" && onlyCapability.beta_locked === undefined, onlyCapability);

// ---------------------------------------------------------------------------------------------------------------
// The records the checkpoints ask for, one subphase at a time, and the capabilities open in turn.

write("ideas/graph.json", { venture: "acme", ideas: [{ id: "relay", statement: "Agents cannot tell what is blocked." }] });
write("people/founders/torian.json", { venture: "acme", id: "torian", name: "Torian" });
write("foundation/goals/first.json", { venture: "acme", id: "first", goal: "Learn whether the problem is real." });
write("foundation/pre-registration/first-test.json", { venture: "acme", id: "first-test", measure: "interviews", threshold: "8 of 10 raise it unprompted" });
expect("D1 exiting opens the capabilities it unlocks, and no more", state("interviews")?.open === true && state("strategy-intake")?.open === true
  && state("site-build")?.open === false, capabilityStates(dir).filter((s) => s.open).map((s) => s.id));
expect("an interview may be written once the pre-registration stands behind it",
  refusal(dir, "validation/interviews/p-01", "validation/interviews/[id]", WRITE) === null);

write("foundation/icp/maintainers.json", { venture: "acme", id: "maintainers", name: "Maintainers" });
write("competitors/github-actions.json", { venture: "acme", id: "github-actions", name: "GitHub Actions" });
write("markets/primary.json", { venture: "acme", id: "primary", name: "CI for small teams" });
expect("the site is still locked while D3 has not exited", state("site-build")?.open === false && state("site-build")?.needs.some((n) => n.ref === "validation/interviews"), state("site-build"));
write("validation/interviews/p-01.json", { venture: "acme", id: "p-01", person: "p-01", icp: "maintainers", consent: { given: true } });
expect("D3 exiting opens the site build", state("site-build")?.open === true && /discovery d3-talk has exited/.test(state("site-build")?.why ?? ""), state("site-build"));
expect("the lock lets the write through once the capability is open", refusal(dir, "marketing/message/offer", "marketing/message/[id]", WRITE) === null);
const allowed = await put("marketing/message/offer", message);
expect("and the router writes it, with the public-commitment class still on it: an outside effect keeps its own class",
  allowed.ok && (allowed.result as { gate?: string } | undefined)?.gate === "public-commitment", allowed);
expect("site-publish is open too, because the offer statement it also needs is live now", state("site-publish")?.open === true, state("site-publish"));

// ---------------------------------------------------------------------------------------------------------------
// It fails closed, as the lock it reads does.

write("venture.json", venture("nowhere"));
const closed = refusal(dir, "marketing/message/offer", "marketing/message/[id]", WRITE);
expect("a position that cannot be worked out refuses the action and says why", closed?.ok === false && /cannot be worked out/.test(closed?.error ?? "") && /no phase of the lifecycle/.test(closed?.error ?? ""), closed);
const refusedClosed = await put("marketing/message/offer", message);
expect("the router refuses such a venture before any lock, naming the file to fix", !refusedClosed.ok && /venture\.json has phase/.test(String(refusedClosed.error)), String(refusedClosed.error).slice(0, 200));
write("venture.json", venture("discovery"));
unlockRoutes();

// ---------------------------------------------------------------------------------------------------------------
// The text a person reads.

const text = capabilitiesText(dir, capabilityStates(dir));
expect("the text says how many are open and names each capability with what it holds",
  /Capabilities in .*: \d+ of 14 open\./.test(text) && /open {4}site-build/.test(text) && /locked {2}payments/.test(text)
  && /it holds workflow customer-service\/intake/.test(text), text.split("\n").slice(0, 8));

rmSync(ws, { recursive: true, force: true });
console.log(failed ? `\n${failed} failing` : "\ncapability lock: all pass");
process.exitCode = failed ? 1 : 0;
