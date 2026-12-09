------------------------- MODULE DecisionRaceShared -------------------------
\* Two decisions whose merges write one shared target record, as packages/naive/src/engine/decisions.ts merge
\* does when two decisions' applies_to (or two candidates' patches) name fields of the same file. Each merge reads
\* the target as it stands, sets its own field on that copy and writes the whole record back, then sets merged on
\* its decision. DecisionRace.tla has one decision; this module has one per field of the target and leaves out
\* revising, which that module already covers: each decision is decided once and only its merge moves.
\* The target's bytes are tw, bumped on every write.
\*
\* TargetCas = FALSE models merge before this change: the target is a companion written under the decision's own
\* lock, which the other decision's merge does not hold, with no compare, so the later merge writes back the copy
\* it read and the earlier merge's field is lost. TargetCas = TRUE models the fix: a companion carries the base its
\* merge read (the target's blob sha when the merge loaded it, null when it was missing), and writeRecordEffect takes
\* the companion's own record lock and compares it after the decision's, failing with VersionConflict and writing
\* nothing when the target moved. A crash drops every lock the merge held, because a dead holder's lock is stolen.
EXTENDS Naturals

CONSTANTS Decs, MaxCrash, TargetCas

None == "none"

VARIABLES tgt,      \* the shared target: each decision's field, set or None
          tw,       \* the target's bytes (its blob sha) as a counter
          merged,   \* whether each decision says merged
          mpc,      \* each decision's merge: "idle", "read", "target" (compared, may write) or "flag" (target written)
          mloc,     \* the target as the merge read it: [vals, w]
          tlock,    \* who holds the target's record lock: a decision or None
          crashes

vars == <<tgt, tw, merged, mpc, mloc, tlock, crashes>>

Init == /\ tgt = [d \in Decs |-> None] /\ tw = 0 /\ merged = [d \in Decs |-> FALSE]
        /\ mpc = [d \in Decs |-> "idle"] /\ mloc = [d \in Decs |-> [vals |-> [e \in Decs |-> None], w |-> 0]]
        /\ tlock = None /\ crashes = 0

\* merge, its read: load the decision (decided, not merged) and the target it writes into.
MRead(d) == /\ mpc[d] = "idle" /\ ~merged[d]
            /\ mloc' = [mloc EXCEPT ![d] = [vals |-> tgt, w |-> tw]] /\ mpc' = [mpc EXCEPT ![d] = "read"]
            /\ UNCHANGED <<tgt, tw, merged, tlock, crashes>>

\* merge takes the decision's lock (only its own merge wants it) and, under TargetCas, the target's lock and
\* compares the target's bytes with the bytes it read. A stale merge writes nothing and is run again.
MLock(d) == /\ mpc[d] = "read"
            /\ IF ~TargetCas
               THEN mpc' = [mpc EXCEPT ![d] = "target"] /\ UNCHANGED tlock
               ELSE /\ tlock = None
                    /\ IF mloc[d].w = tw
                       THEN tlock' = d /\ mpc' = [mpc EXCEPT ![d] = "target"]
                       ELSE UNCHANGED tlock /\ mpc' = [mpc EXCEPT ![d] = "idle"]
            /\ UNCHANGED <<tgt, tw, merged, mloc, crashes>>

\* merge writes the target: the copy it read with its own field set.
MTarget(d) == /\ mpc[d] = "target"
              /\ tgt' = [mloc[d].vals EXCEPT ![d] = "set"] /\ tw' = tw + 1 /\ mpc' = [mpc EXCEPT ![d] = "flag"]
              /\ UNCHANGED <<merged, mloc, tlock, crashes>>

\* merge sets merged on its decision and lets every lock go.
MFlag(d) == /\ mpc[d] = "flag"
            /\ merged' = [merged EXCEPT ![d] = TRUE] /\ mpc' = [mpc EXCEPT ![d] = "idle"]
            /\ tlock' = IF tlock = d THEN None ELSE tlock
            /\ UNCHANGED <<tgt, tw, mloc, crashes>>

\* The process dies after its compare, before or after its target write and before its flag write.
MCrash(d) == /\ mpc[d] \in {"target", "flag"} /\ crashes < MaxCrash
             /\ mpc' = [mpc EXCEPT ![d] = "idle"] /\ tlock' = IF tlock = d THEN None ELSE tlock
             /\ crashes' = crashes + 1
             /\ UNCHANGED <<tgt, tw, merged, mloc>>

Next == \E d \in Decs : MRead(d) \/ MLock(d) \/ MTarget(d) \/ MFlag(d) \/ MCrash(d)

Spec == Init /\ [][Next]_vars

\* Someone runs each merge again until it says merged.
LiveSpec == Spec /\ \A d \in Decs : (WF_vars(MRead(d)) /\ WF_vars(MLock(d)) /\ WF_vars(MTarget(d)) /\ WF_vars(MFlag(d)))

\* A decision that says merged has its field in the target: no other merge wrote it away.
MergedMeansWritten == \A d \in Decs : merged[d] => tgt[d] = "set"
\* Every decision ends merged, and the target holds every decision's field.
Converges == <>[](\A d \in Decs : merged[d] /\ tgt[d] = "set")
=============================================================================
