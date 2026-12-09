// A publication as a node kind (EE-025, EE-300): one channel of one business, `publication/<channel>`, and whether
// the bytes it last built are in front of people. Until now `naive publish` wrote "live" into the manifest the moment
// a person approved, and nothing went anywhere. This table is what publishing asks now, at each step, and a step it
// has no row for does not happen.
//
//   transition("unpublished", "request", "person")                         // { to: "requested" }
//   transition("requested", "deploy", "publisher", { decided: true })      // { to: "deploying" }
//   transition("deploying", "verified", "verifier")                        // { to: "live" }
//   transition("requested", "request", "agent")                            // refused: person-originates
//
// Six states, after the TLC-checked model docs/design/models/publish/Publish.tla. A channel is `unpublished` until a
// person first asks, `requested` while the public-commitment decision for those exact bytes waits on a person,
// `deploying` once the deploy starts, `live` only once the check read back from the host the very bytes that were
// decided, `stale` when it is live and the records it was built from moved, and `failed` when the check read back
// something else. Nothing absorbs: a failed deploy is asked again or rolled back to the version last verified live, because the host may
// serve part of the new bytes, and a live page is rolled back or republished.
//
// The two rules the model checks are the two this table and its caller keep. LiveWasDecided: `deploy` has the guard
// `decided`, a decided public-commitment decision naming the target sha. LiveIsServed: `verified` is fired only by
// the verifier, a code step that compared the sha256 of what the host serves with the target, and `verify-failed`
// otherwise; the verifier is the system and an agent or a person claiming either is refused (`wrong-party`). The
// model's other config, PublishNoVerify.cfg, marks a channel live when the deploy returns, and TLC finds the bug in
// four steps: the host failed quietly and the manifest said live. That path is why there is no row from `deploying`
// to `live` but `verified`.
//
// Who may do what. Only a person asks to publish and only a person rolls back, because each is a public commitment
// made under the business's name, so an agent is refused rather than held (`person-originates`). The deploy is the
// publisher's act (the system), never a person's or an agent's, because what it does is fixed by the decision.
// A rebuild of the artifact from changed records is a reaction the projector fires.

import type { Actor, EdgeKind, Effective, EventSpec, Instant, KindId, NodeId, NodeKind, Parsed, RegisteredKind, StepCtx } from "../../platform/graph/machine.ts";
import { describe, nodeId } from "../../platform/graph/machine.ts";

const KIND = "publication" as KindId;
const NO_CLOCK = "" as Instant;

/** The six states of one channel's publication. */
export const STATUSES = ["unpublished", "requested", "deploying", "live", "stale", "failed"] as const;
export type PublicationStatus = typeof STATUSES[number];
/** The seven events. */
export const EVENTS = ["request", "deploy", "verified", "verify-failed", "rebuilt", "rollback", "dropped"] as const;
export type PublicationEvent = typeof EVENTS[number];

/** What one publication's events leave behind: the sha asked for, the sha the host was last read serving. */
export interface PublicationData {
  readonly target: string | null;
  readonly served: string | null;
}
export type PublicationEvents = {
  request: { readonly sha256: string };
  deploy: { readonly sha256: string };
  verified: { readonly served: string };
  "verify-failed": { readonly served: string | null };
  rebuilt: { readonly sha256: string };
  rollback: { readonly sha256: string };
  dropped: Record<string, never>;
};

/** The word a manifest entry's `deployment.state` claims, or null when the kind does not know it. */
export const statusOf = (word: unknown): PublicationStatus | null =>
  (typeof word === "string" && (STATUSES as readonly string[]).includes(word) ? word as PublicationStatus : null);

const asIs = <P,>(): ((_raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const PUBLIC = "publishing is a public commitment made under the business's name: a person asks for it and decides it (naive publish <channel> --by <person>)";
const personAct = <P,>(why: string): EventSpec<P> => ({ class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: "person-originates", why, parse: asIs<P>() });
const verifier = <P,>(why: string): EventSpec<P> => ({ class: "observation", by: { who: "system", id: "evidence" }, agent: "refuse", refuse_rule: "wrong-party", why, parse: asIs<P>() });

/** The node of one channel: `publication/<channel>`. */
export const publicationNode = (channel: string): NodeId => nodeId(KIND, channel);

export const publication: NodeKind<PublicationStatus, PublicationData, PublicationEvents> = {
  id: KIND,
  source: "events",
  states: {
    unpublished: { stage: "absent" },
    requested: { stage: "proposed" },
    deploying: { stage: "open" },
    live: { stage: "done" },
    stale: { stage: "open" },
    failed: { stage: "open" },
  },
  initial: { s: "unpublished", data: { target: null, served: null } },
  events: {
    request: personAct(PUBLIC),
    deploy: { class: "act", by: { who: "system", id: "release" }, agent: "refuse", refuse_rule: "wrong-party", why: "the publisher deploys exactly the bytes a person decided, and nothing else", parse: asIs() },
    verified: verifier("only the check that read the host's bytes back says a publication is live"),
    "verify-failed": verifier("only the check that read the host's bytes back says a deploy failed"),
    rebuilt: { class: "reaction", by: { who: "system", id: "projector" }, agent: "refuse", refuse_rule: "wrong-party", why: "the artifact was rebuilt from changed records, so what is live is out of date and a request in flight names old bytes", parse: asIs() },
    rollback: personAct(`${PUBLIC}; a rollback puts the previous version back under the same check`),
    dropped: { class: "reaction", by: { who: "system", id: "release" }, agent: "refuse", refuse_rule: "wrong-party", why: "the request's decision was refused, so nothing deploys and the channel stays as it was", parse: asIs() },
  },
  moves: [
    { from: ["unpublished", "stale", "failed", "live"], on: "request", to: "requested", when: ["new-bytes"] },
    { from: "requested", on: "deploy", to: "deploying", when: ["decided"] },
    { from: "deploying", on: "verified", to: "live", when: ["serves-target"] },
    { from: "deploying", on: "verify-failed", to: "failed" },
    { from: "live", on: "rebuilt", to: "stale" },
    { from: "requested", on: "rebuilt", to: "stale", when: ["was-live"] },
    { from: "requested", on: "rebuilt", to: "unpublished" },
    { from: ["live", "stale", "failed"], on: "rollback", to: "requested", when: ["has-previous"] },
    { from: "requested", on: "dropped", to: "unpublished" },
  ],
  guards: {
    // A request names bytes that are not already the ones live, or follows a failure.
    "new-bytes": ({ depends }) => (depends("requires").some((d) => d.stage === "done") ? "those bytes are live already: rebuild before you publish again" : null),
    // LiveWasDecided: the public-commitment decision for exactly these bytes is decided.
    decided: ({ depends }) => {
      const open = depends("decides").filter((d) => d.stage !== "done");
      return open.length ? `publishing waits on a decided public-commitment decision for these bytes: ${open.map((d) => d.id).join(", ")}` : null;
    },
    // LiveIsServed: the host serves the target. The verifier compares, and the guard reads what it handed in.
    "serves-target": ({ depends }) => (depends("cites").some((d) => d.stage !== "done") ? "the host does not serve the bytes that were decided" : null),
    "was-live": ({ depends }) => (depends("supersedes").some((d) => d.stage === "done") ? null : "nothing was live before this request"),
    "has-previous": ({ depends }) => (depends("supersedes").some((d) => d.stage === "done") ? null : "there is no previous version to roll back to"),
  },
  reduce: (data, event): PublicationData => {
    switch (event.kind) {
      case "request": case "rollback": return { ...data, target: event.payload.sha256 };
      case "deploy": return { ...data, target: event.payload.sha256 };
      case "verified": return { ...data, served: event.payload.served };
      case "verify-failed": return { ...data, served: event.payload.served };
      default: return data;
    }
  },
};

/** The kind described: its table, its sha and its raw step. */
const described: RegisteredKind = describe(publication);
export const REGISTERED: readonly RegisteredKind[] = [described];

/** What the decision, the host and the history around one publication say, as the guards read them. */
export interface Around {
  /** The bytes the request names are already the ones live. */
  readonly same_bytes?: boolean;
  /** The public-commitment decision for the target sha is decided. */
  readonly decided?: boolean;
  /** The host was read serving the target sha. */
  readonly serves_target?: boolean;
  /** A version was live before (for a rollback, the previous one; for a rebuild, the one live now). */
  readonly had_live?: boolean;
}

/** Who fires an event, as the caller names it. */
export type Firer = "person" | "agent" | "publisher" | "verifier" | "projector";
const actorOf = (by: Firer, who: string): Actor =>
  by === "person" ? { kind: "person", id: who, verified: true }
    : by === "agent" ? { kind: "agent", id: who, session: null }
      : { kind: "system", id: by === "publisher" ? "release" : by === "verifier" ? "evidence" : "projector" };

const node = (id: string, done: boolean): Effective => ({
  id: nodeId(KIND, id), own: { s: done ? "live" : "requested", data: publication.initial.data, causes: [] },
  stage: done ? "done" : "open", causes: [], standing: "sound", level: null, capped_by: [],
});

/**
 * One step of the machine, as publishing asks it: total. An event the state has no row for, or one the firer may
 * not fire, leaves the state as it was with the reason. Pure.
 */
export function transition(from: PublicationStatus, event: PublicationEvent, by: Firer, around: Around = {}, who = by as string): { to: PublicationStatus; refused: string | null } {
  const depends = (edge: EdgeKind): readonly Effective[] => {
    if (edge === "requires") return around.same_bytes ? [node("live-bytes", true)] : [];
    if (edge === "decides") return [node("public-commitment", around.decided === true)];
    if (edge === "cites") return [node("host", around.serves_target === true)];
    if (edge === "supersedes") return around.had_live ? [node("previous", true)] : [];
    return [];
  };
  const ctx: StepCtx = { actor: actorOf(by, who), at: NO_CLOCK, depends, override: null, party: () => false, admitted: false };
  const out = described.stepRaw({ s: from, data: publication.initial.data, causes: [] }, event, {}, ctx);
  if (out.moved) return { to: out.to.s as PublicationStatus, refused: null };
  return { to: from, refused: out.refused?.why ?? (out.held ? `${event} is held for a person` : `no move on ${event} from ${from}`) };
}
