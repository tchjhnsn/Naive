---- MODULE Workflow ----
\* One function workflow. It starts only with its prerequisites met and an active worker.
\* A failed run is asked about before it starts again.
VARIABLES st, prereqs, worker, verified
vars == <<st, prereqs, worker, verified>>
Init == st = "idle" /\ prereqs \in BOOLEAN /\ worker \in BOOLEAN /\ verified = FALSE
TriggerFires == st = "idle" /\ st' = (IF prereqs THEN "due" ELSE "blocked") /\ UNCHANGED <<prereqs, worker, verified>>
PrereqsMet == st = "blocked" /\ prereqs' = TRUE /\ st' = "due" /\ UNCHANGED <<worker, verified>>
Start == st = "due" /\ prereqs /\ worker /\ st' = "running" /\ UNCHANGED <<prereqs, worker, verified>>
PersonActivatesWorker == ~worker /\ worker' = TRUE /\ UNCHANGED <<st, prereqs, verified>>
RunVerified == st = "running" /\ st' = "idle" /\ verified' = TRUE /\ UNCHANGED <<prereqs, worker>>
RunFails == st = "running" /\ st' = "failed" /\ UNCHANGED <<prereqs, worker, verified>>
PersonSaysRetry == st = "failed" /\ st' = "due" /\ UNCHANGED <<prereqs, worker, verified>>
Next == TriggerFires \/ PrereqsMet \/ Start \/ PersonActivatesWorker \/ RunVerified \/ RunFails \/ PersonSaysRetry
Spec == Init /\ [][Next]_vars
RunsOnlyWhenAllowed == st = "running" => prereqs /\ worker
====
