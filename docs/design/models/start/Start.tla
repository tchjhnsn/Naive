---- MODULE Start ----
\* Starting a business without the plugin: naive new (create-venture) runs init-venture.ts on a folder.
\* Two runs may name the same folder. Each checks the folder, writes files, and either finishes or fails.
\* Fix = FALSE is the code as it was: check "absent or empty", then write, and on a failure exit leaving
\* what was written. Fix = TRUE: check, then claim the folder with a lock only one process can make (a separate
\* step, as in the code, so another run can move in between), and on a failure remove what this run wrote, only
\* when this run holds the claim. Recheck = TRUE also reads the folder again once the claim is taken and refuses a
\* folder that filled since the check (start-claim.ts); Recheck = FALSE is the first fix, which did not.
EXTENDS Naturals, FiniteSets

CONSTANTS Fix, Recheck, Runs

VARIABLES folder, writers, pc, claim, someoneElse

vars == <<folder, writers, pc, claim, someoneElse>>

\* folder: "absent", "empty", "partial" (files a run wrote, no finished business), "ready", "theirs" (a folder
\* with someone's own files in it before any run began).
Init == /\ folder \in {"absent", "empty", "theirs"}
        /\ writers = {} /\ pc = [r \in Runs |-> "idle"] /\ claim = "none"
        /\ someoneElse = (folder = "theirs")

Check(r) == /\ pc[r] = "idle"
            /\ IF folder \in {"absent", "empty"} /\ (~Fix \/ claim = "none")
                 THEN pc' = [pc EXCEPT ![r] = IF Fix THEN "checked" ELSE "writing"]
                 ELSE pc' = [pc EXCEPT ![r] = "refused"]
            /\ UNCHANGED <<folder, writers, claim, someoneElse>>

\* Only with Fix: take the lock. Taken, and with Recheck the folder read again; a folder that filled is refused and
\* the lock dropped, so claim stays "none".
Claim(r) == /\ pc[r] = "checked"
            /\ IF claim = "none" /\ (~Recheck \/ folder \in {"absent", "empty"})
                 THEN /\ pc' = [pc EXCEPT ![r] = "writing"] /\ claim' = r
                 ELSE /\ pc' = [pc EXCEPT ![r] = "refused"] /\ UNCHANGED claim
            /\ UNCHANGED <<folder, writers, someoneElse>>

Write(r) == /\ pc[r] = "writing"
            /\ folder' = IF folder = "ready" THEN "ready" ELSE "partial"
            /\ writers' = writers \cup {r}
            /\ UNCHANGED <<pc, claim, someoneElse>>

Finish(r) == /\ pc[r] = "writing" /\ r \in writers
             /\ folder' = "ready" /\ pc' = [pc EXCEPT ![r] = "done"]
             /\ claim' = IF claim = r THEN "none" ELSE claim
             /\ UNCHANGED <<writers, someoneElse>>

Fail(r) == /\ pc[r] = "writing"
           /\ pc' = [pc EXCEPT ![r] = "failed"]
           /\ IF Fix /\ claim = r
                THEN /\ folder' = "absent" /\ writers' = writers \ {r} /\ claim' = "none"
                ELSE UNCHANGED <<folder, writers, claim>>
           /\ UNCHANGED someoneElse

\* A person runs naive new again on the folder after a run ended.
RunAgain(r) == pc[r] \in {"failed", "refused"} /\ \A q \in Runs : pc[q] \notin {"writing", "checked"}
               /\ pc' = [pc EXCEPT ![r] = "idle"] /\ UNCHANGED <<folder, writers, claim, someoneElse>>

Done == \A r \in Runs : pc[r] \in {"done", "failed", "refused"} /\ UNCHANGED vars

Next == \E r \in Runs : Check(r) \/ Claim(r) \/ Write(r) \/ Finish(r) \/ Fail(r) \/ RunAgain(r)
        \/ Done

Spec == Init /\ [][Next]_vars

\* Someone's own folder is never written into.
NeverWritesTheirs == someoneElse => writers = {}
\* Two runs never write into one folder.
OneRunPerFolder == Cardinality(writers) <= 1 \/ ~(\E r, q \in Runs : r # q /\ pc[r] = "writing" /\ pc[q] = "writing")
\* When no run is writing, the folder is never half a business: a failed run leaves nothing a rerun refuses.
NoHalfBusiness == (\A r \in Runs : pc[r] # "writing") => folder # "partial"
\* No run ever writes into a business another run is writing or has finished (a failed run's writes are removed).
OnlyOneWriterEver == Cardinality(writers) <= 1
====
