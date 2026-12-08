---- MODULE RunPlus ----
\* Follow-on features of the workflow-run kind. Step "a" runs first; "p" and "q" are a parallel group joined
\* before "c"; "c" calls a child workflow, which is its own run node. The process can crash and resume.
\* ChildKey says whether the child's id is derived from the parent run and the step (so a resumed step finds
\* the child it already started) or freshly made on each attempt. After a failed run a person may rerun it
\* from step "c": a new run node that carries the steps proven before "c".
EXTENDS Naturals

CONSTANTS ChildKey

Steps == {"a", "p", "q", "c"}
Ends == {"finished", "failed", "abandoned"}
VARIABLES run, up, st, children, child, journalC, rerun, carried

vars == <<run, up, st, children, child, journalC, rerun, carried>>

Init == /\ run = "running" /\ up = TRUE /\ st = [s \in Steps |-> "todo"]
        /\ children = 0 /\ child = "none" /\ journalC = "none"
        /\ rerun = "none" /\ carried = {}

Proven(s) == st[s] = "proven"
Keep == UNCHANGED <<rerun, carried>>

StepARuns == /\ up /\ run = "running" /\ st["a"] = "todo" /\ st' = [st EXCEPT !["a"] = "proven"]
             /\ UNCHANGED <<run, up, children, child, journalC>> /\ Keep
\* p and q run side by side once a is proven, in either order.
AGroupStepRuns(s) == /\ up /\ run = "running" /\ s \in {"p", "q"} /\ Proven("a") /\ st[s] = "todo"
                     /\ \E r \in {"proven", "failed"} : st' = [st EXCEPT ![s] = r]
                     /\ UNCHANGED <<run, up, children, child, journalC>> /\ Keep
AGroupStepFails == /\ up /\ run = "running" /\ \E s \in {"p", "q"} : st[s] = "failed"
                   /\ run' = "failed" /\ UNCHANGED <<up, st, children, child, journalC>> /\ Keep
\* The join: c starts its child only when every region of the group is proven.
TheChildStarts == /\ up /\ run = "running" /\ Proven("p") /\ Proven("q") /\ st["c"] = "todo"
                  /\ ~(ChildKey /\ child # "none")
                  /\ children' = children + 1 /\ child' = "running"
                  /\ st' = [st EXCEPT !["c"] = "waiting"]
                  /\ UNCHANGED <<run, up, journalC>> /\ Keep
TheChildEnds == /\ child = "running" /\ \E r \in {"finished", "failed"} : child' = r
                /\ UNCHANGED <<run, up, st, children, journalC>> /\ Keep
TheParentReadsTheChild == /\ up /\ run = "running" /\ st["c"] \in {"waiting", "todo"} /\ child \in {"finished", "failed"}
                          /\ ChildKey \/ st["c"] = "waiting"
                          /\ st' = [st EXCEPT !["c"] = IF child = "finished" THEN "proven" ELSE "failed"]
                          /\ journalC' = st'["c"]
                          /\ run' = IF child = "failed" THEN "failed" ELSE run
                          /\ UNCHANGED <<up, children, child>> /\ Keep
ThePlanFinishes == /\ up /\ run = "running" /\ \A s \in Steps : Proven(s) /\ run' = "finished"
                   /\ UNCHANGED <<up, st, children, child, journalC>> /\ Keep
\* Abandoning the parent abandons a running child with it.
APersonAbandons == /\ run = "running" /\ run' = "abandoned"
                   /\ child' = IF child = "running" THEN "abandoned" ELSE child
                   /\ UNCHANGED <<up, st, children, journalC>> /\ Keep
Crash == /\ up /\ run = "running" /\ up' = FALSE /\ UNCHANGED <<run, st, children, child, journalC>> /\ Keep
\* Resume reloads from the journal: steps a, p, q are journaled when proven; c only once it read its child.
Resume == /\ ~up /\ up' = TRUE
          /\ st' = [s \in Steps |-> IF s = "c" THEN (IF journalC = "none" THEN "todo" ELSE journalC) ELSE st[s]]
          /\ UNCHANGED <<run, children, child, journalC>> /\ Keep
\* A person reruns a failed run from step c: the new node carries only the steps proven before it.
APersonRerunsFromC == /\ run = "failed" /\ rerun = "none"
                      /\ rerun' = "running" /\ carried' = {s \in {"a", "p", "q"} : Proven(s)}
                      /\ UNCHANGED <<run, up, st, children, child, journalC>>
Done == run \in Ends /\ (rerun # "none" \/ run # "failed") /\ UNCHANGED vars

Next == StepARuns \/ (\E s \in {"p", "q"} : AGroupStepRuns(s)) \/ AGroupStepFails \/ TheChildStarts \/ TheChildEnds
        \/ TheParentReadsTheChild \/ ThePlanFinishes \/ APersonAbandons \/ Crash \/ Resume \/ APersonRerunsFromC \/ Done

Spec == Init /\ [][Next]_vars

JoinHolds == st["c"] # "todo" => (Proven("p") /\ Proven("q"))
OneChildPerStep == children <= 1
NoOrphanChild == (run \in Ends) => child # "running"
FinishedMeansChildFinished == run = "finished" => child = "finished"
RerunCarriesOnlyProven == \A s \in carried : Proven(s)
====
