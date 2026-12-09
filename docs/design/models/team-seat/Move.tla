----------------------------- MODULE Move -----------------------------
\* Two moves of one worker at once (EE-235), as `move` in packages/naive/src/engine/agents/workers.ts runs them.
\*   Read   move reads the worker record and its version (the blob sha of its bytes) and movePlan checks the
\*          event against the status it read (the worker kind's table). A move the table refuses stops here.
\*   Write  the record is written with the status the plan computed from what it read. With Base the write holds
\*          the record's lock and goes ahead only while the version on disk is the one it read; otherwise it is
\*          refused (rule worker-moved) and writes nothing.
EXTENDS Naturals, FiniteSets
CONSTANTS Base,   \* FALSE = the code before the fix; TRUE = the write compares the version it read
          Ev1,    \* the event the first move asks for
          Ev2     \* the event the second move asks for

Moves == {1, 2}
Ev == [m \in Moves |-> IF m = 1 THEN Ev1 ELSE Ev2]
Statuses == {"active", "suspended", "ended"}
\* The worker kind's table, the rows these moves use (packages/naive/src/engine/kinds/worker.ts).
Row(s, e) == CASE s = "active" /\ e = "suspend" -> "suspended"
               [] s = "active" /\ e = "end" -> "ended"
               [] s = "active" /\ e = "expire" -> "ended"
               [] s = "suspended" /\ e = "resume" -> "active"
               [] s = "suspended" /\ e = "end" -> "ended"
               [] s = "suspended" /\ e = "expire" -> "ended"
               [] OTHER -> "none"

VARIABLES pc, status, ver, sawStatus, sawVer, applied
vars == <<pc, status, ver, sawStatus, sawVer, applied>>

Init == /\ pc = [m \in Moves |-> "read"]
        /\ status = "active"
        /\ ver = 0                 \* one more for every write of the record
        /\ sawStatus = [m \in Moves |-> "none"]
        /\ sawVer = [m \in Moves |-> 0]
        /\ applied = {}            \* each landed write: who, the status and version it read, and what was on disk

Read(m) == /\ pc[m] = "read"
           /\ sawStatus' = [sawStatus EXCEPT ![m] = status]
           /\ sawVer' = [sawVer EXCEPT ![m] = ver]
           /\ pc' = [pc EXCEPT ![m] = IF Row(status, Ev[m]) = "none" THEN "refused" ELSE "write"]
           /\ UNCHANGED <<status, ver, applied>>

Write(m) == /\ pc[m] = "write"
            /\ IF Base /\ ver # sawVer[m]
                 THEN /\ pc' = [pc EXCEPT ![m] = "moved"]
                      /\ UNCHANGED <<status, ver, applied>>
                 ELSE /\ status' = Row(sawStatus[m], Ev[m])
                      /\ ver' = ver + 1
                      /\ applied' = applied \cup {[m |-> m, saw |-> sawStatus[m], was |-> status, sawVer |-> sawVer[m], wasVer |-> ver]}
                      /\ pc' = [pc EXCEPT ![m] = "done"]
            /\ UNCHANGED <<sawStatus, sawVer>>

Next == \E m \in Moves : Read(m) \/ Write(m)
Spec == Init /\ [][Next]_vars

TypeOK == /\ pc \in [Moves -> {"read", "write", "done", "refused", "moved"}]
          /\ status \in Statuses

\* Rules
\* Every applied move was made from the status it read: the status on disk when it landed.
MadeFromRead == \A a \in applied : a.saw = a.was
\* No move is lost: every landed write saw the write before it, so none overwrote a move it never read.
NoLostMove == \A a \in applied : a.sawVer = a.wasVer
\* Ended is absorbing: once a move has ended the worker, no later write brings it back.
EndedStays == \A a \in applied : a.was = "ended" => status = "ended"
=============================================================================
