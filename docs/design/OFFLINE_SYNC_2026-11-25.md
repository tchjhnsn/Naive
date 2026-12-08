# Offline sync between a working copy and a business store

Date: 2026-11-25. Decision: EE-174. Status: the field merge (`packages/naive/src/platform/merge.ts`), conflict decisions (`packages/naive/src/engine/sync-conflicts.ts`, EE-175) and the client, `naive sync link|pull|push|status` (`packages/naive/src/engine/sync.ts`, EE-178), are built; the rest is listed under Not built. Torian's review copy of this design is the Claude Doc "Syncing an offline business with Mentura".

## The ask

Torian, 2026-11-25 06:16Z to 06:26Z: a business can live as files alone, and a founder who works offline must be able to sync what they changed with the business's database when they are back. On a decision card at 06:26Z he chose how conflicts resolve: field by field, with the same field changed on both sides kept as a decision for a person. Last writer wins and CRDTs were rejected.

## Domain

Files alone are a whole Naive. A business store (Mentura keeps records in Neon Postgres and files in Neon's object storage) is for people with no filesystem, several writers at once, connectors that run while a laptop is closed and sign-in tokens that must stay out of git.

| Term | Meaning |
|---|---|
| Business store | The business's records and files in the host. Hosted, it is the copy everyone else sees. |
| Working copy | A folder holding the business's records as files. A host makes one per request (docs/design/HOSTED_WORKING_COPY_2026-11-07.md); a founder's laptop holds one that may be away for days. |
| Version | Every record in the store has one, moving forward on each write. The store is append-only. |
| Base version | The version a working copy last saw for a record. A write names it (`base` in `packages/naive/src/store/connectors/contract.ts`). |
| Sync point | The newest store position a working copy has pulled. |
| Conflict | The same field of the same record changed on both sides since the base version. |
| Conflict decision | An open decision holding both values, who wrote each and when, for a person to pick one or write a third. |

Rules:

1. A working copy is a full business. Every write offline passes the gate and goes into the local provenance log.
2. Nothing in the store is overwritten blind: a push names the base version of every record it changes.
3. A field changed on one side only merges without asking.
4. The same field changed on both sides keeps both values, and a person decides: never the sync and never an agent.
5. Until then the record keeps the store's value; the decision holds the local value, so nothing is lost.
6. Files are named by their sha256, so a file never conflicts. A record field that points at one can.
7. Sync never sends git internals, `.env` files, derived files, anything `check-private.ts` refuses, or a path no record route takes writes for, because the host writes every accepted change through its own router.

## System

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Linked: naive sync link (device sign-in)
  Linked --> InSync: first pull
  InSync --> Ahead: a local write
  InSync --> Behind: someone writes in the store
  Ahead --> Diverged: someone writes in the store
  Behind --> Diverged: a local write
  Behind --> InSync: pull, fast-forward
  Ahead --> Pushing: push
  Diverged --> Merging: pull
  Merging --> Ahead: every field merged
  Merging --> Conflicted: same field changed on both sides
  Conflicted --> Ahead: conflict decisions filed, store value kept
  Pushing --> InSync: every base version matched
  Pushing --> Merging: the store moved, pull again
```

- **Pull** (built, `packages/naive/src/engine/sync.ts`). Fetch every record newer than the sync point. For each, compare the base (from the blob store, `packages/naive/src/core/blobs.ts`, by the hash the last pull recorded), the local copy and the store copy, and merge with `mergeRecord`. Copy down missing file hashes. Move the sync point only after every record is written, so a stopped pull can run again.
- **Conflict decisions** (built, `packages/naive/src/engine/sync-conflicts.ts`). Each conflict is filed once as an open decision proposed by the agent `sync`, holding `sync_conflict` in the decision record: the file, the path, the three values and who wrote each. A person approves `store`, `local` or a value of their own written as JSON, and merging the decision writes it at the path (`applySyncConflict` in `packages/naive/src/platform/sync-apply.ts`), checked against the record's schema and logged in provenance like any merge.
- **Field merge** (built, `packages/naive/src/platform/merge.ts`). Objects merge key by key; arrays whose items are objects with unique string ids merge item by item; any other array is one value. A merged record must still pass its schema, or it becomes a conflict decision for the whole record.
- **The gate on a merged record** (built, `mergeVerdict` in `sync.ts`). A merged value that is neither the store's nor the local copy is a write no one has seen, so it meets the venture's gate rules, pins and one-writer rules as the sync agent's write (`evaluate` in `packages/naive/src/engine/gate.ts`). A refusal keeps the store's value and files a whole-record conflict decision; a hold keeps the store's value and holds the merged record as a draft (`writeHeld` and `draftFile` in `packages/naive/src/engine/gate-drafts.ts`, the router's own draft path) for a person to accept with `mentura accept`. A record's decision class alone does not hold a merge: each side met its class when it was written, and fields only one side changed merge without asking, as decided on 2026-11-25.
- **Text records** (built). A record a route writes that is not JSON (a document's passages, `documents/<kind>.md`) syncs as its own bytes. Text merges whole: changed on one side it lands, changed on both it keeps the store's text and files a whole-record conflict.
- **Whole-record conflicts** (built, `wholeRecord` in `packages/naive/src/platform/sync-apply.ts`, `merge` in `packages/naive/src/engine/decisions.ts`). A decided conflict over a whole record writes the chosen record whole, writes a text record as its text, or removes the file when the chosen side removed it.
- **The sync point as a position** (built, the client half; `positionProblem` in `sync.ts`, checked by `docs/design/models/sync/SyncPosition.tla`). Beside its point a copy keeps the anchor of the row there, and the position and anchor of the last row its own push wrote. Each pull asks the host for the anchors at those positions now, and stops before writing anything when one differs; each push carries the position, and the host refuses it whole (409 `diverged`) when it no longer holds it. A host that sends no anchors is read as a counter, as before.
- **The run log** (built, the client half; `packages/naive/src/core/log-sync.ts`). A push sends this copy's own run lines after the last one the host took; the host re-chains them onto its run log with `rechainLines`, keeping `rechained_from: { hash, prev, working_copy, seq, timeline_key }`; a pull appends the lines of other copies through the timeline (`appendLine`, key `sync:<original hash>`) once each, never its own. A pulled run's verdict is `elsewhere` (`packages/naive/src/engine/run-proof.ts`): its evidence is the other copy's provenance, so it settles when a workflow is due and passes `check-runs.ts`, and a phase still needs runs proven in the copy that asks (`phase-proof.ts`). The provenance log goes up and is never pulled, and every other log is what one copy observed.
- **Push** (built, same module). Upload missing file hashes, then send every change with its base version. The store accepts the batch only if every base still matches, and writes it through its router, so the gate, decision rights and provenance apply as for any write. A refused push pulls, merges and tries again, at most twice.
- **Provenance** (built, `packages/naive/src/core/rechain.ts`, EE-177). On push each local provenance line is written again on top of the store's chain, as a rebase writes a commit again on top of another branch. `rechain(storeTip, localLines, workingCopy)` is pure: it returns the lines chained onto the store tip, oldest first, each keeping its time, entity, activity, agent and sha256, with only `prev` and `hash` from the store's chain and one block added, `rechained_from: { hash, prev, working_copy }`, naming the hash and prev it had in the working copy's log and the working copy it came from. Keeping the original prev makes the original hash checkable from the line alone, so `check-provenance.ts` accepts a re-chained line only when the block names an original hash, an original prev and a working copy and the original hash is that line as the working copy wrote it; a re-chained line's older time is not read as time going backwards. The lines a push sends are a subsequence of the working copy's log, because a push leaves out the lines about records it does not sync (a line's entity is a path, so a line about a private record would name it to the host even though its content never travels, EE-178), so each line is checked by its own hash over its own prev and never against the line sent before it. `rechain` refuses a line whose own hash does not hold and a line that was already re-chained.
- **Sign-in** (the client half is built, `packages/naive/src/platform/sync-credentials.ts`). A device sign-in gives the CLI a token scoped to one business, kept in the operating system's keychain, never in the business folder. Naive names no vendor: the host's address comes from configuration.

## Runtime view

Five scenarios, each followed across the laptop, Mentura's hosted store and the outside systems it touches. Laptop means the `naive sync` client (`packages/naive/src/engine/sync.ts`). Hosted means Mentura's sync routes (`web/src/server/sync-api.ts`, `sync-store.ts`, `sync-records.ts` in tchjhnsn/mentura3), which write through the bridge's `syncPush` (`packages/platform/bridge/bridge.mjs`) and so through Naive's own router in a hosted working copy.

### State model checked first

The sync point is the one piece of state shared across every scenario, so its rule was checked before the scenarios were written. The model is `docs/design/models/sync/Sync.tla`: two working copies, two records, pulls, offline edits and accepted pushes, with the rule `SeenUpToPoint`: a copy has seen every store write at or below its point. TLC (pstack's statechart skill) broke the rule in four steps:

1. Both copies are in sync.
2. Copy a edits record x offline and pushes. The store moves.
3. Copy b, which has not pulled, edits record y offline.
4. Copy b pushes. The push is accepted, because only y's base is checked and it still matches. The host answers the head it read before the push, which already sits above a's write to x. The client took that as its point, so every later pull asked for changes after x and b never received x.

```mermaid
stateDiagram-v2
  s0: In sync
  s1: Behind (store moved)
  s2: Diverged
  s3: Point past a write b never pulled
  [*] --> s0
  s0 --> s1: another copy pushes, accepted
  s1 --> s2: b edits a record offline
  s2 --> s3: b pushes, accepted
```

The fix: an accepted push leaves the point where the last pull put it. The next pull brings the push's own records back, and they merge to nothing. With that rule (`SyncFixed.cfg`) TLC checks 13,600 states and the rule holds. `packages/naive/src/engine/sync-test.ts` replays the four steps against the client and a stand-in host that answers as Mentura's does: it fails on the old rule and passes on the new one. Scenario 4 below is that path as a run.

The state is now the node kind `sync-copy` on the venture graph's one machine (EE-300, `packages/naive/src/engine/kinds/sync-copy.ts`): unlinked, linked, pulling, pushing and conflicted. `link`, `pull` and `push` in `sync.ts` ask the kind's table before each move and write the point it returns, so the point moves only on `pull-done`, which the client fires once its loop over the store's answer has ended (a record it cannot handle fails the pull first), and only forward, and an accepted push keeps the point it had: the client tells the kind the host's answer as it came, and no row of `push-accepted` moves the point, so the head-before-push path cannot happen (`node packages/naive/src/engine/kinds/sync-copy-test.ts`). A host whose point is below the copy's has gone back, and the pull stops before it writes anything; only a person moves the point back, with `naive sync reset --by <person>`, the kind's `reset`, which clears the point and keeps every base, so the next pull reads the store from the start and merges it against those bases. Signing a linked copy in again changes only the token. Conflicted is read from the open sync-conflict decisions.

### The point as a position, and the run log

A point that only moves forward is not enough. A store restored from a backup that then took other writes past the copy's old head answers a point at or above the copy's, with a different row there. `docs/design/models/sync/SyncPosition.tla` models it: a log of rows, a restore that cuts the log to a prefix once, a run log, and two rules for each. With `SyncPositionCounter.cfg` (the point as a bare counter) TLC breaks `SeenUpToPoint` in six steps:

1. Copy a edits record x.
2. Copy a pushes. The store's log holds a's row at position 1.
3. Copy a pulls. Its point is 1.
4. The store is restored to a backup taken before position 1. Its log is empty.
5. Copy b edits record x.
6. Copy b pushes. The store holds b's row at position 1. Copy a's point is 1, so its next pull asks for rows after 1 and never receives b's write.

```mermaid
stateDiagram-v2
  s0: In sync, point 0
  s1: a pushed, row 1 is a's
  s2: a pulled, point 1
  s3: store restored, log empty
  s4: b pushed, row 1 is b's
  [*] --> s0
  s0 --> s1: Push(a)
  s1 --> s2: Pull(a)
  s2 --> s3: Restore
  s3 --> s4: Edit(b, x), Push(b)
  s4 --> [*]: a's next pull skips b's x
```

With `SyncPosition.cfg` (PointRule "position") a copy keeps the anchor at its point and at its last pushed row, `Holds(c)` guards Pull and Push, and a person's Reset clears both when it fails; TLC checks 2,520,048 distinct states (12,174,233 generated) and `SeenUpToPoint` and `NoDuplicateRun` hold. Tracking the pushed row is needed: a restore below a copy's own pushed row, while the row at its point still stands, loses that write otherwise, which the first version of the model showed. With `SyncPositionAppend.cfg` (each pulled run line appended as it comes) TLC finds a line imported twice, which is why a pull dedupes by the line's original hash.

The kind carries the rule as the guard `position-held` on `pull-done`: the client fires it with `held: true` only after `positionProblem` found nothing, so the table refuses a landing on a store that went back (`node packages/naive/src/engine/kinds/sync-copy-test.ts`).

```mermaid
stateDiagram-v2
  direction LR
  [*] --> unlinked
  unlinked --> linked: link
  linked --> pulling: pull-start
  conflicted --> pulling: pull-start
  pulling --> linked: pull-done [point-forward, position-held, no-conflicts]
  pulling --> conflicted: pull-done [point-forward, position-held, conflicts-open]
  pulling --> linked: pull-failed [point-kept]
  linked --> pushing: push-start
  conflicted --> pushing: push-start
  pushing --> linked: push-accepted (point kept)
  pushing --> pulling: push-stale [retries-left]
  pushing --> linked: push-failed [point-kept]
  conflicted --> linked: conflicts-settled
  linked --> linked: reset (a person)
  conflicted --> conflicted: reset (a person)
```

### 1. A founder links a laptop to the business

- Trigger: the founder runs `naive sync link <business> --host <url>`.
- Actors: the founder, the laptop client, the host's device routes, the founder's browser, the operating system's keychain.
- Steps: the client asks for a device code; the founder opens the page and approves it while signed in to Mentura; the client polls at the host's interval until a token arrives; the token goes to the keychain, or to `~/.config/naive/credentials.json` with mode 0600, never into the business folder; `.naive/sync.json` gets the host, the business and a new working copy id, with no point yet.
- Authority: only a signed-in member approves the code. The token reaches one business.
- Failure: a code never approved ends at the host's expiry, and the client says to run link again. A token the host does not know is refused with the same advice.
- Built: all of it (`link` in `sync.ts`, `platform/sync-credentials.ts`, `web/src/server/device-auth.ts`).

```mermaid
sequenceDiagram
  box Laptop
    participant F as Founder
    participant C as naive sync link
    participant K as Keychain
  end
  box Hosted
    participant D as Device routes
  end
  box Outside
    participant B as Founder's browser
  end
  F->>C: naive sync link lumen --host url
  C->>D: POST device/code
  D-->>C: user code, page, interval
  C-->>F: open the page, enter the code
  F->>B: approve while signed in
  B->>D: approve
  loop until a token, or the code expires
    C->>D: POST device/token
    D-->>C: pending, slow down, or the token
  end
  alt the code expired
    C-->>F: run naive sync link again
  else a token
    C->>K: keep the token for this business and host
    C->>C: write .naive/sync.json, no point yet
  end
```

### 2. Work offline, then push (the main path)

- Trigger: the founder runs `naive sync pull`, works offline for days, then runs `naive sync push`.
- Steps: pull fetches every record after the point, writes each through the record writer with a provenance line, keeps its base version and base bytes, copies down files by hash, and moves the point last. Offline, every write still meets the gate and the local log. Push collects every record whose bytes differ from its base, uploads missing files first, then sends the changes with their base versions and the provenance lines the host lacks. The host checks every base, writes each change through the router as the person the token names, re-chains the provenance lines onto the store's log and answers each new version. The client moves its bases.
- Authority: the host writes as the person, so a change the gate would hold for a person refuses the whole push rather than landing half.
- Credentials and money: the token from scenario 1. The host's database login (`MENTURA_DATABASE_URL`) never leaves the server, and Mentura pays for the hosted compute.
- End state: the store holds the laptop's changes, and the laptop's point is unchanged until its next pull.
- Built: all of it. Not built: removing a record (the host refuses the whole push), records that are not JSON, the append-only logs.

```mermaid
sequenceDiagram
  box Laptop
    participant F as Founder
    participant C as naive sync
  end
  box Hosted
    participant A as Sync routes
    participant N as Bridge syncPush and Naive router
    participant S as naive_records
  end
  F->>C: naive sync pull
  C->>A: GET changes since point
  A->>S: rows with seq after point
  A-->>C: records and the head
  C->>C: merge, write, keep bases, move the point last
  Note over F,C: offline, every write meets the gate and the local log
  F->>C: naive sync push
  C->>A: missing files, then PUT each one
  C->>A: POST push with base versions and provenance
  A->>N: syncPush as the person
  N->>S: check every base
  N->>N: write each change through the router
  N->>S: re-chain the provenance lines
  A-->>C: accepted, a version per record
  C->>C: move the bases, keep the point
```

### 3. The store moved: push refused, pull, try again (the loop)

- Trigger: a push where some record's base no longer matches the store.
- Loop: each turn sends the whole batch. The host writes nothing and answers 409 with the paths that moved. The client pulls (scenario 2's pull, with merges and any conflicts of scenario 5) and builds the batch again. What carries between turns is `.naive/sync.json`: the bases and the point the pull moved. The loop ends when a push is accepted, when nothing is left to push, or after two retries, when the client stops and says to pull, look at the conflicts and push again.
- Failure: a 409 with no paths is never sent (the host answers 502), so the client cannot loop on an empty answer.
- Built: all of it.

```mermaid
sequenceDiagram
  box Laptop
    participant C as naive sync push
  end
  box Hosted
    participant A as Sync routes and syncPush
  end
  loop at most three tries, until accepted or nothing left to push
    C->>A: POST push with base versions
    alt every base matches
      A-->>C: accepted
    else a base moved
      A-->>C: 409 with the paths that moved, nothing written
      C->>A: GET changes since point (pull and merge)
    end
  end
  Note over C: after the third refusal: pull, look at the conflicts, push again
```

### 4. Another copy pushed a different record first

- Trigger: copy b pushes after copy a pushed a different record, with no pull in between. This is the model's bug path.
- Steps: b's push is accepted, because only its own records' bases are checked. The host answers the head it read before the push. The client keeps its old point. b's next pull asks for changes after that old point and receives a's record, and b's own record, which merges to nothing.
- End state: b holds a's write. Before the fix, b's point jumped past a's write and b never received it.
- Built: the fix and its test (`sync.ts` push, `sync-test.ts`).

```mermaid
sequenceDiagram
  box Laptop
    participant Ca as Copy a
    participant Cb as Copy b
  end
  box Hosted
    participant A as Sync routes
  end
  Ca->>A: push record x
  A-->>Ca: accepted
  Cb->>A: push record y, base still matches
  A-->>Cb: accepted, head read before the push
  Cb->>Cb: keep the old point
  Cb->>A: GET changes since the old point
  A-->>Cb: x from copy a, and its own y
  Cb->>Cb: write x, y merges to nothing
```

### 5. The same field changed on both sides

- Trigger: a pull whose merge finds one field changed on the laptop and in the store since the base.
- Steps: every other field merges. The record keeps the store's value for that field, and an open decision, proposed by the agent `sync`, holds the base, the local and the store values and who wrote each. A merged record that would break its schema becomes a decision for the whole record the same way. Text the store brings that the guardrail screen quarantines is held as a decision too, and the local copy stands.
- Authority: only a person decides: the store's value, the local value, or one of their own. `mentura merge` writes it at the path, checked against the schema and logged in provenance. Sync and agents never pick.
- End state: nothing is lost. The local value lives on the decision until a person settles it, and the next push sends the settled value.
- Whole record: a text record changed on both sides, a record removed on one side and edited on the other, a merge that breaks its schema and a merge the gate refuses each file one decision over the whole record (decision node `open`). `mentura merge` writes the chosen record whole, as its text, or removes the file. A merge the gate holds files no decision: the file keeps the store's value and the merged record waits in `_drafts/` for `mentura accept`.
- Built: all of it.

```mermaid
sequenceDiagram
  box Laptop
    participant C as naive sync pull
    participant D as decisions
    participant P as Founder
  end
  box Hosted
    participant A as Sync routes
  end
  C->>A: GET changes since point
  A-->>C: the store's record
  C->>C: mergeRecord(base, local, store)
  alt only one side changed each field
    C->>C: write the merged record
  else the same field changed on both sides
    C->>C: keep the store's value in the record
    C->>D: open decision with base, local and store values
    P->>D: decide store, local, or a value of their own
    P->>C: mentura merge, checked against the schema
  end
```

### 6. The store went back and took other writes (the failure path)

This is the TLC bug path of `SyncPositionCounter.cfg` as a run, and what the position rule does with it.

- Trigger: copy a pulls after the host was restored from a backup taken before a's last pulled row, and copy b pushed since.
- Actors: copy a's client, the host's sync routes, a person.
- Steps:
  1. Copy a (sync-copy node `linked`, point 7, anchor of row 7) runs `naive sync pull`; the node moves to `pulling`.
  2. The client asks `GET changes?since=7&anchors=7` (and its pushed position, when it keeps one). The host answers point 7 and, for position 7, the anchor of b's row.
  3. `positionProblem` finds the anchor differs. The pull fails before anything is written, with rule `sync-diverged` and the reset command; the node stays at point 7 and no record route is written (each stays `open`, nothing held).
  4. A push from copy a carries position `{ point: 7, anchor, pushed }`; the host answers 409 `diverged` and writes nothing; the node fires `push-failed` and stays `linked` at point 7.
  5. A person runs `naive sync reset --by <name>`: the kind's `reset`, a person's act (an agent is refused), clears the point, its anchor and the pushed position, and keeps every base.
  6. The next pull reads the store from the start and merges each record against its base. b's write lands. A record a changed that the restore wrote over is a same-field conflict: decision node `open`, the store's value in the file.
- End state: copy a `linked` (or `conflicted` while a decision is open), with every store write at or below its point, and nothing it wrote lost.
- Built: the client half and its test (`sync-test.ts`: a pull and a push refused after a restore past the head, then a reset that brings the skipped write and files the local edit as a decision). Mentura's host sending anchors and refusing a diverged push is its own pull request in tchjhnsn/mentura3.

```mermaid
sequenceDiagram
  box Laptop
    participant C as Copy a (sync-copy)
    participant P as Person
  end
  box Hosted
    participant A as Sync routes
  end
  C->>C: linked, point 7, anchor of row 7
  C->>A: GET changes since 7, anchors for 7
  A-->>C: point 7, anchor at 7 is another row
  C-->>P: the store went back: run naive sync reset --by you
  C->>A: push with position 7 and its anchor
  A-->>C: 409 diverged, nothing written
  P->>C: naive sync reset --by Torian
  C->>C: point, anchor and pushed cleared, bases kept
  C->>A: GET changes from the start
  A-->>C: every record, b's write included
  C->>C: merge against bases, a decision for each same-field change
```

### 7. A run recorded on one machine, seen on the other

- Trigger: a workflow run finishes on the laptop (workflow-run node `finished`), and the founder later works on another copy.
- Steps:
  1. The laptop's `naive sync push` reads its run log, takes its own lines after `logs_pushed`, and sends them with the push, alone when no record changed.
  2. The host re-chains each line onto its run log with `rechainLines`, which refuses a line whose hash does not hold or that was re-chained already, and keeps `rechained_from`.
  3. The other copy's `naive sync pull` receives the host's run log and appends each line it does not hold, by original hash, through the timeline under the one lock, with key `sync:<hash>`. Its own lines are left out.
  4. `naive due` there counts the run, so the workflow is not due again; `naive runs` shows the run as proven in the laptop's working copy (verdict `elsewhere`), and `check-runs.ts` checks its block.
- Failure: a line edited after it was written fails `rechainLines` at the host (422) or `importableLines` at the pull (listed as refused, not appended).
- End state: each copy's run log holds every run once; a phase gate still asks for runs proven in the copy that asks.
- Built: the client half and its test (`sync-test.ts`, `packages/naive/src/core/log-sync-test.ts`); the host half is the mentura3 pull request.

```mermaid
sequenceDiagram
  box Laptop
    participant L as Laptop (sync-copy)
  end
  box Hosted
    participant A as Sync routes
  end
  box Desk
    participant D as Desk (sync-copy)
  end
  L->>A: push, logs: own run lines after logs_pushed
  A->>A: rechainLines onto the hosted run log
  A-->>L: accepted, pushed position
  D->>A: GET changes
  A-->>D: records, and the run log
  D->>D: importableLines: append others' lines once, never its own
```

## Not built

In the order of the design's pull requests: Mentura's host sending anchors, refusing a diverged push and keeping the run log (tchjhnsn/mentura3); removing a record over sync, which the host refuses whole today; files to the host's object storage; a production check. Calling `rechain` inside the host's push is built (Mentura's bridge, `syncPush`). Re-chaining a line that was already re-chained, so a working copy cloned from another working copy can push, is refused rather than built. A store proves each re-chained line's original hash, not the order the working copy wrote its lines in: that chain stays in the working copy. By rule and not a gap: a file that is no record a route writes, no synced log and named by no record's hash is not the business's data and stays in the working copy (git carries code and notes), and only the run log syncs among the logs. Out of scope for now: live sync on every write, merging inside one text field, syncing a code repository, and two-way sync with outside tools (a connector job under the source-of-truth matrix, EE-042).
