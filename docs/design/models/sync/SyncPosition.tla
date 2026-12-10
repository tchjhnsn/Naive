---- MODULE SyncPosition ----
\* Offline sync with a store that can go back, and the run log synced beside the records (F-sync, 2026-12-08).
\* Extends SyncFixed.tla: the store is now a log of rows, each a record and a write id, so a restore can cut the log
\* back and later writes can reuse the positions a copy already passed.
\* Client: tchjhnsn/naive packages/naive/src/engine/sync.ts. Host: tchjhnsn/mentura3 web/src/server/sync-records.ts.
\*
\* PointRule "counter":  the point is the position alone; a pull is refused only when the store's head is below it
\*                       (the code before this change). TLC finds the bug path below.
\* PointRule "position": the point is the position and the anchor, the write id of the row at that position; a pull
\*                       is refused unless the store still holds that row there. A person's reset clears the point.
\* LogRule "append":     a pull appends every run line the store holds (TLC finds duplicate runs).
\* LogRule "origin":     a pull appends only the lines whose origin the copy does not hold yet.
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS Copies, Records, MaxWrites, MaxRuns, PointRule, LogRule

VARIABLES log, nextId, point, anchor, pushed, pushedAnchor, base, dirty, runs, hostRuns, ran, restored

vars == <<log, nextId, point, anchor, pushed, pushedAnchor, base, dirty, runs, hostRuns, ran, restored>>

\* The id of the newest row for r in the log, or 0 when the log holds none.
Last(r) == LET is == {i \in 1..Len(log) : log[i][1] = r} IN
           IF is = {} THEN 0 ELSE log[CHOOSE i \in is : \A j \in is : j <= i][2]
LastAt(r) == LET is == {i \in 1..Len(log) : log[i][1] = r} IN
             IF is = {} THEN 0 ELSE CHOOSE i \in is : \A j \in is : j <= i
AnchorAt(n) == IF n = 0 THEN 0 ELSE log[n][2]

\* The store still holds the row the copy's point names, where the point names it, and the last row the copy's own
\* push wrote (a push keeps the point, so its rows sit past the point; a restore that cut them would lose them).
Holds(c) == /\ point[c] <= Len(log)
            /\ PointRule = "counter" \/ (AnchorAt(point[c]) = anchor[c] /\ pushed[c] <= Len(log) /\ AnchorAt(pushed[c]) = pushedAnchor[c])

Init ==
  /\ log = <<>>
  /\ nextId = 1
  /\ point = [c \in Copies |-> 0]
  /\ anchor = [c \in Copies |-> 0]
  /\ pushed = [c \in Copies |-> 0]
  /\ pushedAnchor = [c \in Copies |-> 0]
  /\ base = [c \in Copies |-> [r \in Records |-> 0]]
  /\ dirty = [c \in Copies |-> [r \in Records |-> FALSE]]
  /\ runs = [c \in Copies |-> <<>>]
  /\ hostRuns = {}
  /\ ran = 0
  /\ restored = FALSE

\* A person edits a record offline.
Edit(c, r) ==
  /\ ~dirty[c][r]
  /\ dirty' = [dirty EXCEPT ![c][r] = TRUE]
  /\ UNCHANGED <<log, nextId, point, anchor, pushed, pushedAnchor, base, runs, hostRuns, ran, restored>>

\* A copy finishes a workflow run and appends its line to its own run log.
Run(c) ==
  /\ ran < MaxRuns
  /\ ran' = ran + 1
  /\ runs' = [runs EXCEPT ![c] = Append(@, <<c, ran + 1>>)]
  /\ UNCHANGED <<log, nextId, point, anchor, pushed, pushedAnchor, base, dirty, hostRuns, restored>>

\* naive sync pull: refused unless the store still holds the copy's point. Every record with a row past the point
\* takes the store's version as its base; the point moves to the head with its anchor; the store's run lines are
\* appended to the copy's run log.
Pull(c) ==
  /\ Holds(c)
  /\ base' = [base EXCEPT ![c] = [r \in Records |-> IF LastAt(r) > point[c] THEN Last(r) ELSE base[c][r]]]
  /\ point' = [point EXCEPT ![c] = Len(log)]
  /\ anchor' = [anchor EXCEPT ![c] = AnchorAt(Len(log))]
  /\ LET held == {runs[c][i] : i \in 1..Len(runs[c])}
         new == IF LogRule = "origin" THEN hostRuns \ held ELSE hostRuns
         \* A set appended in a fixed order: TLC needs a sequence, and any order of new lines is a valid append.
         RECURSIVE AppendAll(_, _)
         AppendAll(s, S) == IF S = {} THEN s ELSE LET x == CHOOSE x \in S : TRUE IN AppendAll(Append(s, x), S \ {x})
     IN runs' = [runs EXCEPT ![c] = AppendAll(runs[c], new)]
  /\ UNCHANGED <<log, nextId, pushed, pushedAnchor, dirty, hostRuns, ran, restored>>

\* naive sync push, accepted: every changed record's base still matches the store; the point is kept (SyncFixed).
\* The push carries the copy's position, and the host refuses it (409, diverged) unless it still holds both rows.
\* The copy's run lines go to the store with it. The host answers with the position and anchor of the row it wrote.
Push(c) ==
  LET D == {r \in Records : dirty[c][r]} IN
  /\ D # {}
  /\ Holds(c)
  /\ nextId <= MaxWrites
  /\ \A r \in D : base[c][r] = Last(r)
  /\ LET r0 == CHOOSE r \in D : TRUE IN
     /\ log' = Append(log, <<r0, nextId>>)
     /\ base' = [base EXCEPT ![c][r0] = nextId]
     /\ dirty' = [dirty EXCEPT ![c][r0] = FALSE]
  /\ nextId' = nextId + 1
  /\ pushed' = [pushed EXCEPT ![c] = Len(log) + 1]
  /\ pushedAnchor' = [pushedAnchor EXCEPT ![c] = nextId]
  /\ hostRuns' = hostRuns \cup {runs[c][i] : i \in 1..Len(runs[c])}
  /\ UNCHANGED <<point, anchor, runs, ran, restored>>

\* The store is restored from a backup: its log is cut back to an earlier length. Once, to keep the space small.
Restore ==
  /\ ~restored
  /\ \E k \in 0..(Len(log) - 1) : log' = SubSeq(log, 1, k)
  /\ restored' = TRUE
  /\ UNCHANGED <<nextId, point, anchor, pushed, pushedAnchor, base, dirty, runs, hostRuns, ran>>

\* naive sync reset: a person clears the point and the pushed position, keeping every base.
Reset(c) ==
  /\ ~Holds(c)
  /\ point' = [point EXCEPT ![c] = 0]
  /\ anchor' = [anchor EXCEPT ![c] = 0]
  /\ pushed' = [pushed EXCEPT ![c] = 0]
  /\ pushedAnchor' = [pushedAnchor EXCEPT ![c] = 0]
  /\ UNCHANGED <<log, nextId, base, dirty, runs, hostRuns, ran, restored>>

Next == Restore \/ \E c \in Copies : Pull(c) \/ Push(c) \/ Run(c) \/ Reset(c) \/ \E r \in Records : Edit(c, r)

Spec == Init /\ [][Next]_vars

\* What a point promises, wherever the store still holds it: the copy has seen the newest row at or below its point
\* for every record. A copy whose point the store no longer holds is refused every pull until a person resets it.
SeenUpToPoint == \A c \in Copies : Holds(c) =>
  \A r \in Records : (LastAt(r) # 0 /\ LastAt(r) <= point[c]) => base[c][r] = Last(r)

\* No run line is in a copy's run log twice.
NoDuplicateRun == \A c \in Copies : \A i, j \in 1..Len(runs[c]) : i # j => runs[c][i] # runs[c][j]

TypeOK == nextId \in 1..(MaxWrites + 1) /\ \A c \in Copies : point[c] \in 0..MaxWrites
====
