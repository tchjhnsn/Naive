---- MODULE Record ----
\* One record. An agent's write lands live only when the gate passes it; otherwise it is held for a person.
VARIABLES st, liveBy
vars == <<st, liveBy>>
Init == st = "none" /\ liveBy = "nobody"
AgentWriteHeld == st \in {"none", "live", "stale"} /\ st' = "held" /\ UNCHANGED liveBy
AgentWritePasses == st \in {"none", "live", "stale"} /\ st' = "live" /\ liveBy' = "gate"
PersonWrites == st \in {"none", "live", "stale"} /\ st' = "live" /\ liveBy' = "person"
PersonAccepts == st = "held" /\ st' = "live" /\ liveBy' = "person"
PersonRejects == st = "held" /\ st' = "none" /\ UNCHANGED liveBy
GoesStale == st = "live" /\ st' = "stale" /\ UNCHANGED liveBy
Revalidated == st = "stale" /\ st' = "live" /\ UNCHANGED liveBy
Superseded == st = "live" /\ st' = "superseded" /\ UNCHANGED liveBy
Done == st = "superseded" /\ UNCHANGED vars
Next == AgentWriteHeld \/ AgentWritePasses \/ PersonWrites \/ PersonAccepts \/ PersonRejects \/ GoesStale \/ Revalidated \/ Superseded \/ Done
Spec == Init /\ [][Next]_vars
LiveHasAuthority == st = "live" => liveBy \in {"gate", "person"}
====
