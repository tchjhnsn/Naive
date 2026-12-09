---- MODULE Start ----
\* Starting a business without the plugin: naive new (create-venture) runs init-venture.ts on a folder.
\* Two runs may name the same folder. Each checks the folder, writes files, and either finishes or fails.
\* Fix = FALSE is the code as it was: check "absent or empty", then write, and on a failure exit leaving
\* what was written. Fix = TRUE: check, then claim the folder with a lock only one process can make (a separate
\* step, as in the code, so another run can move in between), and on a failure remove what this run wrote, only
\* when this run holds the claim. Recheck = TRUE also reads the folder again once the claim is taken and refuses a
\* folder that filled since the check (start-claim.ts); Recheck = FALSE is the first fix, which did not.
\*
\* Kill = TRUE lets one writing run die by a signal: it runs no exit handler, so its lock and whatever it wrote stay.
\* Takeover says what a later run does with a lock it finds:
\*   "none"      the code before the stale claim: every lock is a live claim, so every later run is refused.
\*   "live"      a takeover that never asks whether the claimant lives (a lock judged by its age): it steals.
\*   "blind"     a takeover that judges the claimant dead and then removes whatever lock is there, without checking
\*               it is still the lock it judged, so it can remove the lock another taker has just made.
\*   "norecheck" a takeover that never reads the folder, so it takes over a folder a dead run half wrote.
\*   "fixed"     start-claim.ts: the lock names its claimant's pid and host; a run takes it over only when that pid is
\*               gone on this host, the lock it removes is still the one it judged (takeStaleLockEffect), and the
\*               folder holds nothing but the lock; a dead run's partial folder is refused ("stale") and never touched.
EXTENDS Naturals, FiniteSets

CONSTANTS Fix, Recheck, Runs, Kill, Takeover

VARIABLES folder, writers, pc, claim, someoneElse, judged, deadWriters

vars == <<folder, writers, pc, claim, someoneElse, judged, deadWriters>>

\* folder: "absent", "empty", "partial" (files a run wrote, no finished business), "ready", "theirs" (a folder
\* with someone's own files in it before any run began).
\* judged: the claim each run judged stale and is about to take over. deadWriters: a killed run that had written.
Init == /\ folder \in {"absent", "empty", "theirs"}
        /\ writers = {} /\ pc = [r \in Runs |-> "idle"] /\ claim = "none"
        /\ someoneElse = (folder = "theirs")
        /\ judged = [r \in Runs |-> "none"] /\ deadWriters = {}

\* The claimant of the lock is dead: it was killed and no exit handler ran.
Dead == claim # "none" /\ pc[claim] = "dead"
\* A lock a later run may take over.
Stealable == claim # "none" /\ (Takeover = "live" \/ (Takeover \in {"blind", "norecheck", "fixed"} /\ Dead))
\* The folder holds nothing but the lock, as the takeover reads it.
FolderOk == folder \in {"absent", "empty"} \/ Takeover = "norecheck"

Check(r) == /\ pc[r] = "idle"
            /\ IF folder \in {"absent", "empty"} /\ (~Fix \/ claim = "none")
                 THEN pc' = [pc EXCEPT ![r] = IF Fix THEN "checked" ELSE "writing"]
               \* A stale claim on a folder that holds nothing else reaches the claim (start-claim.ts checkFolder).
               ELSE IF Fix /\ Stealable /\ FolderOk
                 THEN pc' = [pc EXCEPT ![r] = "checked"]
                 ELSE pc' = [pc EXCEPT ![r] = "refused"]
            /\ UNCHANGED <<folder, writers, claim, someoneElse, judged, deadWriters>>

\* Only with Fix: take the lock. Taken, and with Recheck the folder read again; a folder that filled is refused and
\* the lock dropped, so claim stays "none". A lock already there is judged: a stale one moves the run to "judged",
\* naming the claim it judged, and Take takes it over.
Claim(r) == /\ pc[r] = "checked"
            /\ IF claim = "none" /\ (~Recheck \/ folder \in {"absent", "empty"})
                 THEN /\ pc' = [pc EXCEPT ![r] = "writing"] /\ claim' = r /\ UNCHANGED judged
               ELSE IF Stealable /\ FolderOk
                 THEN /\ pc' = [pc EXCEPT ![r] = "judged"] /\ judged' = [judged EXCEPT ![r] = claim]
                      /\ UNCHANGED claim
                 ELSE /\ pc' = [pc EXCEPT ![r] = "refused"] /\ UNCHANGED <<claim, judged>>
            /\ UNCHANGED <<folder, writers, someoneElse, deadWriters>>

\* The takeover: remove the judged lock, make this run's own and read the folder again. It removes the lock only
\* while it is still the one judged (blind removes whatever lock is there).
Take(r) == /\ pc[r] = "judged"
           /\ IF (Takeover = "blind" \/ claim = judged[r]) /\ FolderOk
                THEN /\ pc' = [pc EXCEPT ![r] = "writing"] /\ claim' = r
                ELSE /\ pc' = [pc EXCEPT ![r] = "refused"] /\ UNCHANGED claim
           /\ judged' = [judged EXCEPT ![r] = "none"]
           /\ UNCHANGED <<folder, writers, someoneElse, deadWriters>>

Write(r) == /\ pc[r] = "writing"
            /\ folder' = IF folder = "ready" THEN "ready" ELSE "partial"
            /\ writers' = writers \cup {r}
            /\ UNCHANGED <<pc, claim, someoneElse, judged, deadWriters>>

Finish(r) == /\ pc[r] = "writing" /\ r \in writers
             /\ folder' = "ready" /\ pc' = [pc EXCEPT ![r] = "done"]
             /\ claim' = IF claim = r THEN "none" ELSE claim
             /\ UNCHANGED <<writers, someoneElse, judged, deadWriters>>

Fail(r) == /\ pc[r] = "writing"
           /\ pc' = [pc EXCEPT ![r] = "failed"]
           /\ IF Fix /\ claim = r
                THEN /\ folder' = "absent" /\ writers' = writers \ {r} /\ claim' = "none"
                ELSE UNCHANGED <<folder, writers, claim>>
           /\ UNCHANGED <<someoneElse, judged, deadWriters>>

\* A signal kills a writing run. No exit handler runs: its lock and its writes stay. At most one run dies, which is
\* enough to show the stuck folder and each takeover race.
KillRun(r) == /\ Kill /\ pc[r] = "writing" /\ \A q \in Runs : pc[q] # "dead"
              /\ pc' = [pc EXCEPT ![r] = "dead"]
              /\ deadWriters' = IF r \in writers THEN {r} ELSE {}
              /\ UNCHANGED <<folder, writers, claim, someoneElse, judged>>

\* A person runs naive new again on the folder after a run ended.
RunAgain(r) == pc[r] \in {"failed", "refused"} /\ \A q \in Runs : pc[q] \notin {"writing", "checked", "judged"}
               /\ pc' = [pc EXCEPT ![r] = "idle"] /\ UNCHANGED <<folder, writers, claim, someoneElse, judged, deadWriters>>

Done == \A r \in Runs : pc[r] \in {"done", "failed", "refused", "dead"} /\ UNCHANGED vars

Next == \E r \in Runs : Check(r) \/ Claim(r) \/ Take(r) \/ Write(r) \/ Finish(r) \/ Fail(r) \/ KillRun(r) \/ RunAgain(r)
        \/ Done

Spec == Init /\ [][Next]_vars
\* For NeverStuck: a run that may try again eventually does, and a run part way through its claim goes on.
FairSpec == Spec /\ \A r \in Runs : WF_vars(Check(r) \/ Claim(r) \/ Take(r) \/ RunAgain(r))

\* Someone's own folder is never written into.
NeverWritesTheirs == someoneElse => writers = {}
\* Two runs never write into one folder.
OneRunPerFolder == Cardinality(writers) <= 1 \/ ~(\E r, q \in Runs : r # q /\ pc[r] = "writing" /\ pc[q] = "writing")
\* When no run is writing, the folder is never half a business: a failed run leaves nothing a rerun refuses. A killed
\* run that had written is the one exception, and NeverTouchesStale says what becomes of its folder.
NoHalfBusiness == ((\A r \in Runs : pc[r] # "writing") /\ deadWriters = {}) => folder # "partial"
\* No run ever writes into a business another run is writing or has finished (a failed run's writes are removed).
OnlyOneWriterEver == Cardinality(writers) <= 1
\* A partial folder a dead run left is never written into or removed: it stays as the dead run left it.
NeverTouchesStale == deadWriters # {} => (folder = "partial" /\ writers = deadWriters)
\* A folder whose claimant is dead and that holds nothing but the lock is never stuck: a later run takes it over.
DeadEmpty == Dead /\ folder \in {"absent", "empty"}
NeverStuck == DeadEmpty ~> ~DeadEmpty
====
