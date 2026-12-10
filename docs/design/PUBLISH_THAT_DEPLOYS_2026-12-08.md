# A publish that deploys, 2026-12-08

## The problem

`naive publish <channel>` wrote `live` into `governance/publications.json` and marked the artifact published, and nothing was ever put on a host.
So the manifest, the artifact and the document kind's live rung all claimed a page was in front of people when no host served it.
The capability `site-publish` was not asked either: its note said no route lock reaches `naive publish`, which writes outside the router.
And a publish stored no blob, so the bytes a provenance line named could not be read back.

## The decision

A version is live only when the host was read serving its sha256.
Publishing is a node kind on the venture graph's one machine, the publication, and its table owns the order.
The deploy is a port, the `Deployer` service, with a folder adapter and an HTTP adapter.
The read-back is code: a sha256 compare, never a model.

Two shapes were weighed.
The first kept `live` as the end of a publish and added a separate `naive publish verify` a person runs later.
TLC rejects it: between the two commands the manifest says live while the host may serve nothing, which is the bug path below.
The second, chosen, puts the deploy and the read-back inside the one publish program, so the kind cannot reach live without the evidence reader's observation.

```mermaid
flowchart LR
  P[person: naive publish --by] --> L[publish lint]
  L --> C{PublishLock: site-publish or outreach}
  C -- locked --> R1[refused, nothing filed]
  C -- open --> D[public-commitment decision]
  D -- undecided --> R2[refused, decision waits open]
  D -- decided --> K[kind: request]
  K --> B[keep bytes: versions/sha.md and blob store]
  B --> DP[Deployer.deploy]
  DP --> RB[Deployer.served: read back sha256]
  RB -- matches --> LV[kind: verified, entry live, artifact published]
  RB -- differs or nothing --> F[kind: verify-failed, entry failed with why, refused]
```

## The state logic

The model is `docs/design/models/publish/Publish.tla`, checked with pstack's statechart skill.
`Publish.cfg` (Verified = TRUE) holds TypeOK, LiveIsServed, LiveWasDecided and NoDeadlock over 40 states.
`PublishNoVerify.cfg` (Verified = FALSE) breaks LiveIsServed in four steps.
The chart is `docs/design/models/publish/chart.mmd`:

```mermaid
stateDiagram-v2
  s0: Not published
  s1: Waiting on a person's decision
  s2: Deploying
  s3: Deploy failed
  s4: Live
  s5: Live, but out of date
  [*] --> s0
  s0 --> s1: a person asks to publish
  s1 --> s0: an agent rebuilds from changed records
  s1 --> s2: the deploy starts
  s2 --> s3: the check finds the host serving other bytes
  s3 --> s1: a person asks to publish
  s2 --> s4: the check finds the host serving those bytes
  s4 --> s5: an agent rebuilds from changed records
  s5 --> s1: a person asks to publish
  s4 --> s1: a person rolls back to the previous version
```

The kind, `packages/naive/src/engine/kinds/publication.ts`, is that table: states unpublished, requested, deploying, live, stale and failed.

| Event | Class | Who may fire it | Guard |
|---|---|---|---|
| request | act | a person; an agent is refused (`person-originates`) | `new-bytes`: not the bytes already live |
| deploy | observation | the release system | `decided`: the public-commitment decision is decided |
| verified | observation | the evidence reader | `serves-target`: the host was read serving the decided sha256 |
| verify-failed | observation | the evidence reader | none |
| rebuilt | reaction | the projector | `was-live` picks stale or unpublished |
| rollback | act | a person; an agent is refused | `has-previous`: a kept earlier version, from live or stale; from failed, the version last verified live |
| dropped | observation | the release system | none |

## Runtime view: a person publishes the site

Trigger: a person runs `naive publish website --by Ada` in the business folder.
Everything runs in the CLI process on the person's machine; the host is whatever the channel's `deploy` names.
The graph nodes touched are the capability `site-publish`, the decision `publish-website-<sha>`, the publication `publication:website` and the artifact's live rung (`document` kind).

```mermaid
sequenceDiagram
  actor Ada as Ada (person)
  participant CLI as naive publish (CLI entry)
  participant Cap as capability site-publish
  participant Dec as decision publish-website
  participant Pub as publication:website
  participant Store as record store (blobs, provenance)
  participant Host as host (folder or HTTP)
  Ada->>CLI: naive publish website --by Ada
  CLI->>CLI: preflight: deploy target, built artifact, leaks, embargo; publish lint
  CLI->>Cap: capabilityState (Cap is open)
  CLI->>Dec: file and decide public-commitment (Dec is decided, Ada)
  CLI->>Pub: request by Ada (Pub unpublished to requested)
  CLI->>Store: keep versions/sha.md, write blob sha
  CLI->>Pub: deploy by release (requested to deploying), manifest written
  CLI->>Host: deploy bytes
  CLI->>Host: read back what it serves
  Host-->>CLI: sha256 of served bytes
  CLI->>Pub: verified by evidence (deploying to live)
  CLI->>Store: publications.json live, artifact published, provenance line naming the blob
  CLI-->>Ada: live at location, read back
```

Reads: the publication policy, the artifact and its built output, the delegation, the manifest, the capability registry.
Writes: the decision record, `governance/publications.json` (twice: deploying, then live), the artifact record, the kept version, the blob, one provenance line.
Person decisions: the public-commitment decision and the request, both Ada's.
Keys and money: an HTTP host's token is read from the variable the channel names, never stored; nothing spends money.
End state: the publication is live, the artifact is published, and the document kind reads the live rung published.

### Failure: the TLC bug path

With `Verified = FALSE`, TLC finds: not published, a person asks, a person decides, the deploy starts, the check marks it live, and the host serves nothing.
In the code the same path is a host that answers the deploy and then serves other bytes or none.
The publication takes `verify-failed` (deploying to failed), the entry in `governance/publications.json` keeps `deployment.state: failed`, the served sha and why, no `sha256` is set as live, the artifact is not marked published, and the command is refused naming the host.
The loop ends when a person fixes the host and publishes again, which the kind allows from failed.
`publish-test.ts` runs this path with a host that drops the bytes.

## Built and not built

Built: the publication kind and its Lean cases (`node scripts/graph-lean.ts`), the `Deployer` port with the folder and HTTP adapters, the read-back, the capability lock on publish, the kept versions and blobs, rollback under the same read-back, and `published` on the artifact only after the read-back.

Not built: an adapter that runs a command or a vendor's API, because the `effect/process` spawner layer is not installed; hosted mode, which refuses a deploy; a route that serves publishing, so the router's own lock still does not reach it; and the door admitting an artifact write through the document kind, which `check-documents.ts` still holds at rest.
