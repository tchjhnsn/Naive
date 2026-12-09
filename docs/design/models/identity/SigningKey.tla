---------------------------- MODULE SigningKey ----------------------------
\* Signed identity in Naive: the signing key as a node kind, and the acts it signs.
\* A key is proposed by its holder, activated by a person, and revoked; revoked is absorbing.
\* The first person key of a business has nobody to activate it, so its holder activates it
\* (bootstrap). Each command reads the keys, then writes, so two commands may interleave.
\* A key may carry an expiry: once the clock passes it (Due), the system expires the key, an
\* observation nobody refuses, and expired is absorbing like revoked. The last active person key
\* does not expire (the ExpiryKeepsLast guard): it stays active, reported past its expiry, until a
\* person activates its successor, so the unsigned door never reopens on a clock.
EXTENDS Naturals, FiniteSets
CONSTANTS People, Workers, Root, Keys,
          RootOnly,   \* TRUE: only the delegation root bootstraps (the guard); FALSE: any person may
          KeepLast,   \* TRUE: the last active person key is never revoked (the guard)
          Lock,       \* TRUE: a key write reads and writes the keys under one lock (compare-and-set)
          ExpiryKeepsLast \* TRUE: the clock never expires the last active person key (the guard)

Holders == People \cup Workers
NoKey == "none"
VARIABLES status, holder, by, pc, seen, acts, target, due
vars == <<status, holder, by, pc, seen, acts, target, due>>

ActivePersonKeys == {k \in Keys : status[k] = "active" /\ holder[k] \in People}

Init == /\ status = [k \in Keys |-> "absent"] /\ holder = [k \in Keys |-> NoKey]
        /\ by = [k \in Keys |-> NoKey]
        /\ pc = [p \in People |-> "idle"] /\ seen = [p \in People |-> {}]
        /\ acts = {} /\ target = [p \in People |-> NoKey] /\ due = {}

\* A holder (a person, or a person for a worker) proposes a new key: anyone may.
Propose(k, h) == /\ status[k] = "absent"
                 /\ status' = [status EXCEPT ![k] = "proposed"] /\ holder' = [holder EXCEPT ![k] = h]
                 /\ UNCHANGED <<by, pc, seen, acts, target, due>>

\* A person with an active key activates a proposed key, signing the act with that key.
Activate(k, p, j) == /\ status[k] = "proposed" /\ status[j] = "active" /\ holder[j] = p /\ p \in People
                     /\ status' = [status EXCEPT ![k] = "active"] /\ by' = [by EXCEPT ![k] = j]
                     /\ UNCHANGED <<holder, pc, seen, acts, target, due>>

\* Bootstrap, in two steps: the command reads that no person key is active, then writes.
StartBootstrap(p) == /\ pc[p] = "idle" /\ ActivePersonKeys = {}
                     /\ (~RootOnly \/ p = Root)
                     /\ pc' = [pc EXCEPT ![p] = "bootstrapping"] /\ seen' = [seen EXCEPT ![p] = ActivePersonKeys]
                     /\ UNCHANGED <<status, holder, by, acts, target, due>>
Bootstrap(p, k) == /\ pc[p] = "bootstrapping" /\ status[k] = "proposed" /\ holder[k] = p
                   /\ status' = [status EXCEPT ![k] = "active"] /\ by' = [by EXCEPT ![k] = "bootstrap"]
                   /\ pc' = [pc EXCEPT ![p] = "idle"]
                   /\ UNCHANGED <<holder, seen, acts, target, due>>
GiveUp(p) == /\ pc[p] = "bootstrapping" /\ pc' = [pc EXCEPT ![p] = "idle"] /\ UNCHANGED <<status, holder, by, seen, acts, target, due>>

\* A person with an active key revokes a key, in two steps: the command reads the keys, then writes.
\* Without the lock, the write lands on what the command read; with it, the write re-reads under the lock.
StartRevoke(k, p, j) == /\ pc[p] = "idle" /\ status[k] \in {"proposed", "active"} /\ status[j] = "active" /\ holder[j] = p /\ p \in People
                        /\ pc' = [pc EXCEPT ![p] = "revoking"] /\ seen' = [seen EXCEPT ![p] = ActivePersonKeys]
                        /\ target' = [target EXCEPT ![p] = k]
                        /\ UNCHANGED <<status, holder, by, acts, due>>
Last(k, keysNow) == holder[k] \in People /\ keysNow = {k}
FinishRevoke(p) == /\ pc[p] = "revoking"
                   /\ LET k == target[p] IN LET now == IF Lock THEN ActivePersonKeys ELSE seen[p] IN
                        /\ status[k] \in {"proposed", "active"}
                        /\ (~KeepLast \/ ~Last(k, now))
                        /\ status' = [status EXCEPT ![k] = "revoked"]
                   /\ pc' = [pc EXCEPT ![p] = "idle"] /\ target' = [target EXCEPT ![p] = NoKey]
                   /\ UNCHANGED <<holder, by, seen, acts, due>>
RevokeRefused(p) == /\ pc[p] = "revoking"
                    /\ pc' = [pc EXCEPT ![p] = "idle"] /\ target' = [target EXCEPT ![p] = NoKey]
                    /\ UNCHANGED <<status, holder, by, seen, acts, due>>

\* A worker's key ends with the worker: the system revokes it, an observation nobody refuses.
WorkerEnded(k) == /\ holder[k] \in Workers /\ status[k] \in {"proposed", "active"}
                  /\ status' = [status EXCEPT ![k] = "revoked"]
                  /\ UNCHANGED <<holder, by, pc, seen, acts, target, due>>

\* An act named for holder h is accepted only when it is signed with a key h holds that is active now,
\* or, before any person key is active, a person's act may go unsigned (the business has not turned identity on).
SignedAct(h, k) == /\ status[k] = "active" /\ holder[k] = h
                   /\ acts' = acts \cup {<<h, k, "signed">>}
                   /\ UNCHANGED <<status, holder, by, pc, seen, target, due>>
UnsignedAct(p) == /\ p \in People /\ ActivePersonKeys = {}
                  /\ acts' = acts \cup {<<p, NoKey, "unsigned">>}
                  /\ UNCHANGED <<status, holder, by, pc, seen, target, due>>

\* The clock passes a key's expiry. Only a key that carries one; the model lets the clock pass any.
Pass(k) == /\ status[k] \in {"proposed", "active"} /\ k \notin due
           /\ due' = due \cup {k}
           /\ UNCHANGED <<status, holder, by, pc, seen, acts, target>>
\* The system expires a key past its expiry, under the lock, unless it is the last active person key.
Expire(k) == /\ k \in due /\ status[k] \in {"proposed", "active"}
             /\ (~ExpiryKeepsLast \/ ~(status[k] = "active" /\ Last(k, ActivePersonKeys)))
             /\ status' = [status EXCEPT ![k] = "expired"]
             /\ UNCHANGED <<holder, by, pc, seen, acts, target, due>>

Next == \/ \E k \in Keys, h \in Holders : Propose(k, h)
        \/ \E k, j \in Keys, p \in People : Activate(k, p, j) \/ StartRevoke(k, p, j)
        \/ \E p \in People : StartBootstrap(p) \/ GiveUp(p) \/ UnsignedAct(p) \/ FinishRevoke(p) \/ RevokeRefused(p)
        \/ \E p \in People, k \in Keys : Bootstrap(p, k)
        \/ \E k \in Keys : WorkerEnded(k) \/ Pass(k) \/ Expire(k)
        \/ \E h \in Holders, k \in Keys : SignedAct(h, k)

\* ---- Rules ----
\* Every bootstrapped key is held by the delegation root.
BootstrapOnlyByRoot == \A k \in Keys : by[k] = "bootstrap" => holder[k] = Root
\* Every active or revoked key was activated by a person key, or bootstrapped: never by a worker's key.
ActivatedByAPerson == \A k \in Keys : by[k] \notin {NoKey, "bootstrap"} => holder[by[k]] \in People
\* Once a person key was ever active, one stays active, so the unsigned door never opens again.
NeverReopens == (\E k \in Keys : by[k] # NoKey /\ holder[k] \in People) => ActivePersonKeys # {}
\* No act is accepted for a holder under a key that holder does not hold.
ActsSignedByHolder == \A a \in acts : a[3] = "signed" => holder[a[2]] = a[1]
\* An expired key is one the clock passed: nothing expires a key before its time.
ExpiredOnlyWhenDue == \A k \in Keys : status[k] = "expired" => k \in due
=============================================================================
