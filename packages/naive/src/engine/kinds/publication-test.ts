// Tests the publication kind (publication.ts): one channel's publish lifecycle on the venture graph's one machine.
// The reference is the TLC-checked model docs/design/models/publish/Publish.tla: a version is live only once the host
// was read serving it (LiveIsServed), and only a person's decided request starts a deploy (LiveWasDecided).
//
//   node packages/naive/src/engine/kinds/publication-test.ts

import { kindProblems } from "../../platform/graph/machine.ts";
import { REGISTERED, STATUSES, publication, statusOf, transition } from "./publication.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const problems = kindProblems(new Map(REGISTERED.map((k) => [k.id, k])));
expect("the table breaks no rule every kind is held to", problems.length === 0, problems);
expect("every status is a state of the kind", STATUSES.every((s) => publication.states[s] !== undefined));
expect("statusOf reads the kind's words and nothing else", statusOf("live") === "live" && statusOf("published") === null);

// Request: a person's act.
expect("a person requests new bytes", transition("unpublished", "request", "person").to === "requested");
const agentAsk = transition("unpublished", "request", "agent");
expect("an agent's request is refused, not held: publishing is a person's", agentAsk.to === "unpublished" && agentAsk.refused !== null, agentAsk);
expect("a request for the bytes already live is refused", transition("live", "request", "person", { same_bytes: true }).to === "live");
expect("a person requests new bytes over a live version", transition("live", "request", "person").to === "requested");
expect("a failed deploy can be asked again", transition("failed", "request", "person").to === "requested");

// Deploy: the release system, only once decided.
expect("an undecided request does not deploy", transition("requested", "deploy", "publisher").to === "requested");
expect("a decided request deploys", transition("requested", "deploy", "publisher", { decided: true }).to === "deploying");
expect("a person cannot fire the deploy observation itself", transition("requested", "deploy", "person", { decided: true }).to === "requested");

// Verify: the TLC bug path. Live only when the host serves the target.
expect("verified without the host serving the target stays deploying", transition("deploying", "verified", "verifier").to === "deploying");
expect("verified with the host serving the target is live", transition("deploying", "verified", "verifier", { serves_target: true }).to === "live");
expect("a read-back that differs fails the deploy", transition("deploying", "verify-failed", "verifier").to === "failed");
expect("an agent cannot claim verification", transition("deploying", "verified", "agent", { serves_target: true }).to === "deploying");

// Rebuilds and rollbacks.
expect("a rebuild makes a live version stale", transition("live", "rebuilt", "projector").to === "stale");
expect("a rebuild under a request with nothing live drops back to unpublished", transition("requested", "rebuilt", "projector").to === "unpublished");
expect("a rebuild under a request over a live version is stale", transition("requested", "rebuilt", "projector", { had_live: true }).to === "stale");
expect("a person rolls back to a previous version", transition("live", "rollback", "person", { had_live: true }).to === "requested");
expect("a rollback with no previous version is refused", transition("live", "rollback", "person").to === "live");
expect("after a failed deploy a person rolls back to the version last verified live", transition("failed", "rollback", "person", { had_live: true }).to === "requested");
expect("a failed first deploy has nothing to roll back to", transition("failed", "rollback", "person").to === "failed");
expect("an agent's rollback is refused", transition("stale", "rollback", "agent", { had_live: true }).to === "stale");

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passing");
