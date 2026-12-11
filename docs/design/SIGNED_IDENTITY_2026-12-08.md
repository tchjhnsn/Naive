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

What the model leaves out: the cryptography itself (a signature is assumed unforgeable), replay inside the five minute window (the nonce ledger), and expiry, which this design does not build: a key lives until it is revoked.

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

Run proof and phase proof read the same rule (`personLineCounts`). A person's provenance line counts only when the signature it carries verifies, once a person key has been activated. Before that, the line counts as it did. A file whose settling line is a person's and does not stand is unsigned, and the phase is not proven.

```mermaid
flowchart TD
  line[A person's provenance line]
  since{A person key was activated at or before this line}
  sig{The signature verifies under a key that person holds}
  count[The line counts as proof]
  drop[The line does not count]
  line --> since
  since -->|no| count
  since -->|yes| sig
  sig -->|yes| count
  sig -->|no| drop
```

## 7. A key expires

A key may name `expires`. `naive keys sweep --by <person>` is the clock: each proposed or active key whose time has passed moves to `expired`, which is absorbing, and the door fires that move as the system. The last active person key does not expire. Expiring it would open the unsigned door again, which is the same `NeverReopens` failure TLC finds when `KeepLast` is false: bootstrap the only person key, then `Expire` it, in 5 steps. With every guard on, TLC 1.8.0 finds no error (2,856,496 distinct states). A key with no `expires` does not expire. The last person key still signs after its time, so it can activate the key that replaces it. Once another person key is active, a signature at or after `expires` does not stand.

```mermaid
stateDiagram-v2
  proposed --> expired: expire (the clock, once expires has passed)
  active --> expired: expire (the clock, once expires has passed, not the last person key)
  expired --> [*]
```

The sweep is what fires the timer. One node's replay does not, because whether the last person key may expire depends on the other keys.

## 8. A client signs one act

A client of `naive api` signs one router act with `signApiCall` in `packages/naive/src/interfaces/api/client.ts` and sends it as the `x-naive-signature` header.
The API sets the actor from the act's holder.
A signature for a person is a person act.
The router judges the signature.

```mermaid
sequenceDiagram
  participant C as Client
  participant API as naive api
  participant R as Router
  C->>C: signApiCall
  C->>API: x-naive-signature
  API->>API: set the actor from the act's holder
  API->>R: the call, with that actor
  R->>R: judge the signature
```

Not built: keys in the operating system's keychain (the file store is the laptop default), and signing a write that skips the router (those writes are the L4 ledger, and `check-signatures.ts` reports each unsigned person line they leave).
