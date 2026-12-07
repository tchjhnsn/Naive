---- MODULE Decision ----
\* One decision node. Only a person decides, withdraws or reopens.
\* Reopening past Validation needs an override with a reason.
VARIABLES st, decidedBy, late, override
vars == <<st, decidedBy, late, override>>

Init == st = "open" /\ decidedBy = "nobody" /\ late \in BOOLEAN /\ override = FALSE

AgentAddsCandidate == st = "open" /\ UNCHANGED vars
PersonDecides == st = "open" /\ st' = "decided" /\ decidedBy' = "person" /\ UNCHANGED <<late, override>>
PersonWithdraws == st = "open" /\ st' = "withdrawn" /\ UNCHANGED <<decidedBy, late, override>>
PersonReopens == st = "decided" /\ ~late /\ st' = "open" /\ decidedBy' = "nobody" /\ UNCHANGED <<late, override>>
PersonReopensWithOverride == st = "decided" /\ late /\ st' = "open" /\ decidedBy' = "nobody" /\ override' = TRUE /\ UNCHANGED late
Done == st = "withdrawn" /\ UNCHANGED vars

Next == AgentAddsCandidate \/ PersonDecides \/ PersonWithdraws \/ PersonReopens \/ PersonReopensWithOverride \/ Done
Spec == Init /\ [][Next]_vars

OnlyPersonDecides == st = "decided" => decidedBy = "person"
====
