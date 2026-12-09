----------------------------- MODULE Seat -----------------------------
\* Two deploys of one role onto one team with one vacant seat (EE-277), as `deploy` in
\* packages/naive/src/engine/agents/workers.ts runs them.
\*   Plan  deployContext reads the workers and the team; deployPlan checks vacantSeat and picks
\*         the worker id with workerId(role, task, taken). A plan with no vacant seat is refused.
\*   Store the worker record is written under that id (a second write of one id overwrites it).
\*   Seat  takeSeat reads the team again and checks vacantSeat (SeatRead), then writes the team
\*         with the seat naming the worker (SeatWrite), or refuses after the record is stored.
EXTENDS Naturals, FiniteSets
CONSTANTS Lock,     \* FALSE = the code before the fix; TRUE = one venture lock around Plan, Store and Seat
          SameTask  \* TRUE = both deploys carry one task, so one `taken` set gives both one id

Deploys == {1, 2}
Ids == {"w1", "w2"}
None == "none"
\* workerId: the first id the plan did not see taken.
FirstFree(taken) == IF "w1" \notin taken THEN "w1" ELSE "w2"
\* Two different tasks give two different slugs, so their ids never meet.
IdFor(d, taken) == IF SameTask THEN FirstFree(taken) ELSE IF d = 1 THEN "w1" ELSE "w2"

VARIABLES pc, lock, id, sawVacant, stored, seat, claimed
vars == <<pc, lock, id, sawVacant, stored, seat, claimed>>

Init == /\ pc = [d \in Deploys |-> "plan"]
        /\ lock = 0
        /\ id = [d \in Deploys |-> None]
        /\ sawVacant = [d \in Deploys |-> FALSE]
        /\ stored = {}          \* the worker ids with a record on disk, each naming the team
        /\ seat = None          \* the worker the team's one seat names
        /\ claimed = {}         \* the deploys whose seat write landed and that returned a seated worker

Plan(d) == /\ pc[d] = "plan"
           /\ (Lock => lock = 0)
           /\ IF seat = None
                THEN /\ id' = [id EXCEPT ![d] = IdFor(d, stored)]
                     /\ pc' = [pc EXCEPT ![d] = "store"]
                     /\ lock' = IF Lock THEN d ELSE lock
                ELSE /\ pc' = [pc EXCEPT ![d] = "refused"]
                     /\ UNCHANGED <<id, lock>>
           /\ UNCHANGED <<sawVacant, stored, seat, claimed>>

Store(d) == /\ pc[d] = "store"
            /\ stored' = stored \cup {id[d]}
            /\ pc' = [pc EXCEPT ![d] = "seatRead"]
            /\ UNCHANGED <<lock, id, sawVacant, seat, claimed>>

SeatRead(d) == /\ pc[d] = "seatRead"
               /\ sawVacant' = [sawVacant EXCEPT ![d] = (seat = None)]
               /\ pc' = [pc EXCEPT ![d] = "seatWrite"]
               /\ UNCHANGED <<lock, id, stored, seat, claimed>>

SeatWrite(d) == /\ pc[d] = "seatWrite"
                /\ IF sawVacant[d]
                     THEN /\ seat' = id[d]
                          /\ claimed' = claimed \cup {d}
                          /\ pc' = [pc EXCEPT ![d] = "seated"]
                     ELSE /\ pc' = [pc EXCEPT ![d] = "refused"]
                          /\ UNCHANGED <<seat, claimed>>
                /\ lock' = IF Lock THEN 0 ELSE lock
                /\ UNCHANGED <<id, sawVacant, stored>>

Next == \E d \in Deploys : Plan(d) \/ Store(d) \/ SeatRead(d) \/ SeatWrite(d)
Spec == Init /\ [][Next]_vars

TypeOK == /\ pc \in [Deploys -> {"plan", "store", "seatRead", "seatWrite", "seated", "refused"}]
          /\ lock \in {0} \cup Deploys
          /\ stored \subseteq Ids
          /\ seat \in Ids \cup {None}

\* Rules
\* Every stored worker that names the team holds a seat of it: a refused seat stored nothing.
StoredHoldsSeat == \A w \in stored : pc \in [Deploys -> {"seated", "refused"}] => seat = w
\* No two deploys hold one seat: at most one returns a seated worker.
OneHolderPerSeat == Cardinality(claimed) <= 1
\* Worker ids are unique: two deploys that stored a record stored two records.
UniqueIds == \A d1, d2 \in Deploys : d1 # d2 /\ id[d1] # None /\ id[d2] # None => id[d1] # id[d2]
=============================================================================
