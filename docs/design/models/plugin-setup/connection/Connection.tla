---- MODULE Connection ----
\* A tool an agent needs (a connection that fills a capability cluster).
\* Only a person connects it; credentials stay in the host's secret store. Revoked never comes back.
VARIABLES st, used
vars == <<st, used>>
Init == st = "declared" /\ used = FALSE
PersonConnects == st = "declared" /\ st' = "connected" /\ UNCHANGED used
WorkerUses == st = "connected" /\ used' = TRUE /\ UNCHANGED st
CallsFail == st = "connected" /\ st' = "failing" /\ UNCHANGED used
Recovers == st = "failing" /\ st' = "connected" /\ UNCHANGED used
PersonRevokes == st \in {"connected", "failing"} /\ st' = "revoked" /\ UNCHANGED used
Done == st = "revoked" /\ UNCHANGED vars
Next == PersonConnects \/ WorkerUses \/ CallsFail \/ Recovers \/ PersonRevokes \/ Done
Spec == Init /\ [][Next]_vars
UsedOnlyWhenConnected == [][WorkerUses => st = "connected"]_vars
====
