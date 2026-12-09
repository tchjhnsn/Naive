---
type: design
created: 2026-12-08
ai-model: claude-opus-5-5
tags: [naive, identity, graph, effect, debt]
---
# Signed identity for persons and workers

Before this design, "only a person" in Naive meant a flag and an environment variable: a call said `actor: "person"`, and whoever ran the process could say it (`actingAgent` in `packages/naive/src/core/provenance.ts` called this "not signed identity"). This design makes a person's act, and a digital worker's, a signature by a key the business has activated, checked at the router's door and again at rest. It is item F-identity of the debt program (`DEBT_PROGRAM_2026-12-08.md`).

## 1. Two shapes considered

**Shape A: sign the provenance line.** The process that writes the line signs its hash. The line is what proof reads, so the check is local. But the line's hash covers the previous line, which only the router knows at the moment it writes, so a client over the HTTP API or MCP can never sign: the key would have to live in the router's process, and then the signature says the router wrote it, not the person.

**Shape B: sign the act.** The caller signs a canonical statement of the act it asks for: the business, the route, the action, the sha256 of the input, who it is for, when, and a nonce. The router verifies it before anything runs (in `actingCall`, where who is acting is already checked), and the provenance line keeps the signed act, so the line's hash covers it and the check at rest re-verifies it. Any interface can carry it.

**Picked: B.** The signature has one owner (the holder of the key), one place checks it on the way in (the door), and one place checks it at rest (`check-signatures.ts`). A caller needs to know only its own key.

## 2. The signing key as a node kind

A key is a record, `signing-key` at `governance/keys/<id>.json` (route `governance/keys/[id]`). It names its holder (a person of the business, or a digital worker), the Ed25519 public key, and its status. The private key never enters the business folder, git, a log or project memory: it sits in the holder's own key store outside the business (`platform/key-store.ts`, a file with mode 0600 under the config home), or with a host that registers the `signer` hook.

Its id is derived from the public key (`key-` and the first 16 hex characters of its sha256), so two records can never claim one key.

```mermaid
stateDiagram-v2
  [*] --> proposed: propose (anyone, for a holder)
  proposed --> active: activate (a person, signing with an active person key)
  proposed --> active: bootstrap (the delegation root, signing with this key, while no person key is active)
  proposed --> revoked: revoke (a person)
  active --> revoked: revoke (a person) [not the last active person key]
  active --> revoked: worker-ended (the person who ends the worker)
  revoked --> [*]
```

`revoked` is absorbing: a lost or leaked key is replaced by a new one, never brought back. The kind is `packages/naive/src/engine/kinds/signing-key.ts`, registered in `kinds/index.ts`, so `scripts/graph-lean.ts` writes its table into `GraphTables.lean` and every case into `GraphCases.lean`, and it gets every theorem of `Graph/Machine.lean`.

## 3. The rule

1. Once a business has an active person key, every act as a person must carry a valid signature by an active key held by the person it names. An unsigned or badly signed person act is refused at the door, for every interface.
2. A worker with an active key must sign its acts with it. A worker with no key acts as it does today, through its token on the HTTP API.
3. A bad signature is always refused, whatever the business has turned on.
4. Before a business has any active person key, person acts go unsigned, as today. That is how a business that has not turned identity on keeps working, and it is why the door must never open again once it closed (rule `NeverReopens`).

A signed act is accepted only within five minutes of the business clock and only once: its digest goes into `.naive/signed-acts.jsonl`, and a second act with the same digest is refused as a replay.

## 4. The model

`docs/design/models/identity/SigningKey.tla`, checked with TLC 1.8.0 (2 people, 1 worker, 3 keys):

| Config | Result |
|---|---|
| `SigningKey.cfg` (all guards) | no error, 796,816 distinct states |
| `NoRootGuard.cfg` (any person may bootstrap) | `BootstrapOnlyByRoot` violated in 4 steps: a second person bootstraps their own key while nobody holds one |
| `NoKeepLast.cfg` (the last key may be revoked) | `NeverReopens` violated in 6 steps: the root revokes their only key and person acts go unsigned again |
| `NoLock.cfg` (a revoke checks what it read, not what is there) | `NeverReopens` violated in 10 steps: two people revoke each other's key at once, each read that another key was active, and both keys end revoked |

So each of the three guards is necessary: only the delegation root bootstraps, the last active person key is never revoked, and a key write re-reads the keys under one lock (`.naive/identity.lock`) before it writes.

The rules: `BootstrapOnlyByRoot`, `ActivatedByAPerson` (no key is activated by a worker's key), `NeverReopens`, `ActsSignedByHolder` (no act is accepted under a key its holder does not hold).

What the model leaves out: the cryptography itself (a signature is assumed unforgeable) and replay inside the five minute window (the nonce ledger). Expiry was added on 2026-12-09, section 7.

## 5. Runtime views

### 5.1 A person turns identity on and decides a decision

```mermaid
sequenceDiagram
  actor P as Person (delegation root)
  participant CLI as naive CLI (laptop)
  participant KS as key store (~/.config/naive/keys, 0600)
  participant R as router door (actingCall)
  participant K as signing-key kind (governance/keys/key-1)
  participant L as provenance.jsonl
  P->>CLI: naive keys new --by founder
  CLI->>KS: write private key key-1 (never in the business)
  CLI->>R: governance/keys/key-1 write (person, unsigned)
  R->>K: absent to proposed (propose, anyone)
  R->>L: line, unsigned (no person key is active yet)
  P->>CLI: naive keys bootstrap key-1 --by founder
  CLI->>KS: sign the act with key-1
  CLI->>R: governance/keys/key-1 write status active, signed by key-1
  R->>R: verify signature (key-1 is proposed: allowed only for its own bootstrap)
  R->>K: proposed to active under .naive/identity.lock [root, no active person key, signed by itself]
  R->>L: line with the signed act
  P->>CLI: naive decide d-1 --by founder
  CLI->>KS: sign the act with key-1
  CLI->>R: decisions/d-1 write, signed
  R->>R: verify: key-1 active, held by founder, fresh, not replayed
  R->>L: line with the signed act; the decision kind moves open to decided
```

An agent that runs `mentura decisions/d-1 write --as person --by founder` after this has no key-1 private key: its act carries no valid signature and the door refuses it with `identity-unsigned`, naming `naive keys`.

### 5.2 Failure path: two people revoke each other's key (the TLC bug path)

The business has two active person keys, key-1 (founder) and key-2 (partner).

```mermaid
sequenceDiagram
  actor A as Founder
  actor B as Partner
  participant R as router door
  participant K as governance/keys
  A->>R: revoke key-2, signed by key-1
  B->>R: revoke key-1, signed by key-2
  R->>K: takes .naive/identity.lock for A, re-reads: key-1 and key-2 active, key-2 is not the last
  R->>K: key-2 active to revoked, releases the lock
  R->>K: takes the lock for B, re-reads: key-2 is revoked, so B's signature no longer verifies under an active key
  R-->>B: refused (identity-revoked-key): key-2 was revoked before this act was written
```

Without the lock, both writes check what they read before either wrote, and both keys end revoked: the unsigned door is open again (`NoLock.cfg`). With it, the second act fails on its own key, and if it had been signed by a third key it would fail on `keep-last` instead. End state: key-1 active, key-2 revoked, the partner makes a new key and the founder activates it.

## 6. What changes, by file

| File | Change |
|---|---|
| `core/signing.ts` (A) | pure: canonical JSON, the act's digest, key id, sign and verify with Ed25519 (`node:crypto`) |
| `core/identity.ts` (A) | Effect: reads a business's keys, verifies a signed act, the requirement, the nonce ledger, and the signed act the current call carries (for the provenance line) |
| `core/effect/fs.ts` (A) | `writePrivate`: a file with mode 0600 in a folder with mode 0700 |
| `platform/key-store.ts` (A) | Effect: the local key store and the `signer` hook |
| `core/runtime.ts` (A) | the `signer` hook a host registers |
| `engine/kinds/signing-key.ts` (B) | the kind and its admission |
| `router/acting.ts`, `router/router.ts` | the door: sign when the laptop holds the key, verify, refuse, and admit key writes under the identity lock |
| `core/provenance.ts` | the line keeps the signed act (`signature`), inside its hash |
| `engine/keys.ts` | `naive keys new | bootstrap | activate | revoke | list` |
| `platform/check-signatures.ts` | at rest: every signature verifies under a key active at its time, held by the person or worker the line names, and each unsigned person line after the first activation is reported as a warning (a write that skipped the router) |
| `engine/agents/workers.ts` | ending a worker revokes its keys |

Not built: keys in the operating system's keychain (the file store is the laptop default), signing a write that skips the router (those writes are the L4 ledger, and `check-signatures.ts` reports each unsigned person line they leave), and a client library for signing over the HTTP API, which today takes a signed act in the `x-naive-signature` header that a caller builds itself with `core/signing.ts`.

## 7. Addendum 2026-12-09: key expiry

A key may carry `expires`, fixed once written: a key with a later expiry is a new key. Past it the key's signatures no longer count, and `naive keys expire`, the clock's sweep, moves it to `expired`, which is absorbing like `revoked`. Expiring is a timer: the clock's event whoever runs the sweep, refused for a person and an agent alike (`wrong-party`), and only once business time has passed the key's `expires` (`due`).

The one hard case is the business's last active person key. If the clock could expire it, nobody could sign, the business would have no active person key, and the unsigned door would open again on a clock. So the last active person key does not expire (`keep-last-expiry`): it keeps signing past its expiry, `naive keys list` reports it `PAST ITS EXPIRY`, and the sweep keeps it until a person activates its successor, which that key itself signs. Rotation is therefore: make a new key, activate it with the old one, and let the sweep expire the old one.

```mermaid
stateDiagram-v2
  [*] --> proposed: propose (anyone)
  proposed --> active: activate (a person) [vouched]
  proposed --> revoked: revoke (a person)
  proposed --> expired: expire (the clock) [due]
  active --> revoked: revoke (a person) [not the last active person key]
  active --> expired: expire (the clock) [due, not the last active person key]
  revoked --> [*]
  expired --> [*]
```

### 7.1 The model

`SigningKey.tla` gains `Pass(k)` (the clock passes a key's expiry), `Expire(k)` (the sweep, under the lock) and the constant `ExpiryKeepsLast`, with the rule `ExpiredOnlyWhenDue`. TLC, same bounds:

| Config | Result |
|---|---|
| `SigningKey.cfg` (all guards) | no error, 13,549,440 distinct states |
| `NoExpiryKeepsLast.cfg` (the clock may expire the last key) | `NeverReopens` violated in 6 steps: the root proposes key k3, starts the bootstrap, the clock passes k3's expiry, the bootstrap activates k3, and the sweep expires it: no person key is active and person acts go unsigned again |
| `NoKeepLast.cfg`, `NoLock.cfg`, `NoRootGuard.cfg` | still violated as in section 4 |

The door (`signingKeyAdmission`) reads the keys and business time under `.naive/identity.lock`, so a sweep and a revoke never both pass on what each read. `judgeSigned` refuses a key whose status is `expired`, and an active key past its expiry unless no active person key is within its expiry (`keptAsLast`). `check-signatures.ts` fails on an act signed past its key's expiry while another person key within its expiry was active (`lastAt`).

### 7.2 Runtime view: rotating a key that is about to expire

The founder holds key-1, the only active person key, with `expires` 2027-12-08.

```mermaid
sequenceDiagram
  actor P as Founder
  participant CLI as naive CLI (laptop)
  participant R as router door
  participant K as signing-key kind (governance/keys)
  participant C as the clock's sweep (naive keys expire)
  Note over K: key-1 active, past due on 2027-12-08
  C->>R: governance/keys/key-1 write status expired (as the clock)
  R->>K: re-reads under the lock: key-1 is the last active person key
  R-->>C: refused (keep-last-expiry): key-1 keeps signing, reported past its expiry
  P->>CLI: naive keys new --by founder --expires 2028-12-08
  CLI->>R: governance/keys/key-2 write (proposed)
  P->>CLI: naive keys activate key-2 --by founder
  CLI->>R: write key-2 active, signed by key-1 (kept as the last key, so it still signs)
  R->>K: key-2 proposed to active [vouched]
  C->>R: governance/keys/key-1 write status expired (as the clock)
  R->>K: re-reads: key-2 is active and within its expiry, so key-1 is not the last
  R->>K: key-1 active to expired; from now on only key-2 signs
```

The failure scenario is the TLC bug path above: without `keep-last-expiry` the first sweep would have expired key-1, the business would hold no active person key, and every person act would pass unsigned. End state: key-2 active, key-1 expired, its private key still in the founder's key store, where it signs nothing that counts.

Not built: a timer that runs the sweep on its own (the kind declares no `timers`, as the worker kind declares none), so a key past its expiry that is not the last one stops signing at once, because `judgeSigned` reads its expiry, but its record says `active` until someone runs `naive keys expire`.
