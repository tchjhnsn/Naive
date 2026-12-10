---- MODULE Commitment ----
\* The commitment lifecycle shape for Naive record types. One record, three kinds of actor.
EXTENDS Naturals, Sequences
Actors == {"person", "agent", "system"}
States == {"disputed", "draft", "issued", "settled", "void"}
Absorbing == {"settled", "void"}
Rows == <<
    [e |-> "issue", from |-> "draft", to |-> "issued", who |-> "person"],
    [e |-> "settle", from |-> "issued", to |-> "settled", who |-> "system"],
    [e |-> "dispute", from |-> "issued", to |-> "disputed", who |-> "anyone"],
    [e |-> "settle", from |-> "disputed", to |-> "settled", who |-> "system"],
    [e |-> "void", from |-> "issued", to |-> "void", who |-> "person"],
    [e |-> "void", from |-> "disputed", to |-> "void", who |-> "person"],
    [e |-> "void", from |-> "draft", to |-> "void", who |-> "anyone"]
  >>
Allowed(r, a) == r.who = "anyone" \/ r.who = a
VARIABLES status, by, held
vars == <<status, by, held>>
Init == status = "draft" /\ by = "none" /\ held = 0
\* An actor fires a row's event from the current state: the door admits it when the actor may fire it.
Fire(i, a) == LET r == Rows[i] IN
  /\ status = r.from /\ Allowed(r, a)
  /\ status' = r.to /\ by' = a /\ UNCHANGED held
\* An agent asks for a person's event: held as a draft, the status does not move.
Hold(i) == LET r == Rows[i] IN
  /\ status = r.from /\ r.who = "person" /\ held < 2
  /\ held' = held + 1 /\ UNCHANGED <<status, by>>
\* Anyone else asks for an event they may not fire: refused, nothing changes.
Done == status \in Absorbing /\ UNCHANGED vars
Next == (\E i \in 1..Len(Rows), a \in Actors : Fire(i, a)) \/ (\E i \in 1..Len(Rows) : Hold(i)) \/ Done
Spec == Init /\ [][Next]_vars
TypeOK == status \in States /\ by \in Actors \cup {"none"}
\* Only a person moves a record into a state only a person's event reaches.
PersonOnly == status \in {"issued"} => by = "person"
\* A state only the system reaches is reached by the system.
SystemOnly == status \in {"settled"} => by = "system"
\* Nothing leaves an absorbing state.
AbsorbingStays == [][(status \in Absorbing) => (status' = status)]_vars
\* Every state is reachable and every non-absorbing state has a way on (checked as no deadlock).
====
