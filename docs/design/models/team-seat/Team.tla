----------------------------- MODULE Team -----------------------------
\* A seat take racing a router write of the same team record (EE-277).
\*   Seat    takeSeat (packages/naive/src/engine/agents/workers.ts) reads the team, finds the vacant seat and writes
\*           the team back with the seat naming the worker. With SeatBase it compares the version it read.
\*   Router  a person or an agent writes operations/teams/<id> through the router with a record built from a read
\*           of the team (renaming it, say). With RouterBase that write carries the version its caller read.
\* A write that compares and finds the record moved is refused and writes nothing.
EXTENDS Naturals
CONSTANTS SeatBase, RouterBase

Writers == {"seat", "router"}
VARIABLES pc, seat, renamed, ver, sawSeat, sawRenamed, sawVer, claimed, routed
vars == <<pc, seat, renamed, ver, sawSeat, sawRenamed, sawVer, claimed, routed>>

Init == /\ pc = [w \in Writers |-> "read"]
        /\ seat = "none"            \* the worker the one seat names
        /\ renamed = FALSE          \* the router's change
        /\ ver = 0
        /\ sawSeat = [w \in Writers |-> "none"]
        /\ sawRenamed = [w \in Writers |-> FALSE]
        /\ sawVer = [w \in Writers |-> 0]
        /\ claimed = FALSE          \* takeSeat returned with the worker seated
        /\ routed = FALSE           \* the router's write landed

Compares(w) == IF w = "seat" THEN SeatBase ELSE RouterBase

Read(w) == /\ pc[w] = "read"
           /\ sawSeat' = [sawSeat EXCEPT ![w] = seat]
           /\ sawRenamed' = [sawRenamed EXCEPT ![w] = renamed]
           /\ sawVer' = [sawVer EXCEPT ![w] = ver]
           /\ pc' = [pc EXCEPT ![w] = IF w = "seat" /\ seat # "none" THEN "refused" ELSE "write"]
           /\ UNCHANGED <<seat, renamed, ver, claimed, routed>>

Write(w) == /\ pc[w] = "write"
            /\ IF Compares(w) /\ ver # sawVer[w]
                 THEN /\ pc' = [pc EXCEPT ![w] = "moved"]
                      /\ UNCHANGED <<seat, renamed, ver, claimed, routed>>
                 ELSE /\ ver' = ver + 1
                      /\ pc' = [pc EXCEPT ![w] = "done"]
                      /\ IF w = "seat"
                           THEN /\ seat' = "w1" /\ renamed' = sawRenamed[w] /\ claimed' = TRUE /\ UNCHANGED routed
                           ELSE /\ seat' = sawSeat[w] /\ renamed' = TRUE /\ routed' = TRUE /\ UNCHANGED claimed
            /\ UNCHANGED <<sawSeat, sawRenamed, sawVer>>

Next == \E w \in Writers : Read(w) \/ Write(w)
Spec == Init /\ [][Next]_vars

\* Each writer writes the whole team back as it read it, with its own change.
\* A seat take that returned keeps its seat: no later write of the team drops it.
SeatKept == claimed => seat = "w1"
\* The router's change is kept: no seat take writes the team back over it.
RenameKept == routed => renamed
=============================================================================
