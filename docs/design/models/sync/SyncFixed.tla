---- MODULE SyncFixed ----
\* Offline sync between working copies and the hosted business store.
\* Client: tchjhnsn/naive packages/naive/src/engine/sync.ts (pull, push).
\* Host:   tchjhnsn/mentura3 web/src/server/sync-store.ts (push answers the head read BEFORE the push),
\*         web/src/server/sync-records.ts (changesSince returns rows with seq > since).
\* PointRule = "head-before-push" is the code as built; "keep" is the proposed fix (push leaves the point alone).
EXTENDS Naturals, FiniteSets

CONSTANTS Copies, Records, MaxSeq, PointRule

VARIABLES seq, storeVer, point, base, dirty

vars == <<seq, storeVer, point, base, dirty>>

Init ==
  /\ seq = 0
  /\ storeVer = [r \in Records |-> 0]
  /\ point = [c \in Copies |-> 0]
  /\ base = [c \in Copies |-> [r \in Records |-> 0]]
  /\ dirty = [c \in Copies |-> [r \in Records |-> FALSE]]

\* A person edits a record in their working copy, offline.
Edit(c, r) ==
  /\ ~dirty[c][r]
  /\ dirty' = [dirty EXCEPT ![c][r] = TRUE]
  /\ UNCHANGED <<seq, storeVer, point, base>>

\* naive sync pull: every record newer than the point is merged (or filed as a conflict decision,
\* store value kept); its base becomes the store's version. The point moves to the head last.
Pull(c) ==
  /\ base' = [base EXCEPT ![c] = [r \in Records |->
                 IF storeVer[r] > point[c] THEN storeVer[r] ELSE base[c][r]]]
  /\ point' = [point EXCEPT ![c] = seq]
  /\ UNCHANGED <<seq, storeVer, dirty>>

\* naive sync push, accepted: every changed record's base still matches the store.
PushAccepted(c) ==
  LET D == {r \in Records : dirty[c][r]} IN
  /\ D # {}
  /\ seq < MaxSeq
  /\ \A r \in D : base[c][r] = storeVer[r]
  /\ seq' = seq + 1
  /\ storeVer' = [r \in Records |-> IF r \in D THEN seq + 1 ELSE storeVer[r]]
  /\ base' = [base EXCEPT ![c] = [r \in Records |-> IF r \in D THEN seq + 1 ELSE base[c][r]]]
  /\ dirty' = [dirty EXCEPT ![c] = [r \in Records |-> FALSE]]
  /\ point' = IF PointRule = "head-before-push"
                THEN [point EXCEPT ![c] = seq]
                ELSE point
\* A refused push (409) changes nothing; the client then pulls and tries again, which is Pull then PushAccepted.

Next == \E c \in Copies : Pull(c) \/ PushAccepted(c) \/ \E r \in Records : Edit(c, r)

Spec == Init /\ [][Next]_vars

\* What a point promises: a copy has seen every store write at or below its point.
SeenUpToPoint == \A c \in Copies, r \in Records : storeVer[r] <= point[c] => base[c][r] = storeVer[r]

\* Nothing in the store is overwritten blind (design rule 2): checked by the guard in PushAccepted.
TypeOK == seq \in 0..MaxSeq /\ \A c \in Copies : point[c] \in 0..MaxSeq
====
