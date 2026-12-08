---- MODULE Run ----
\* One workflow run as a node kind of the venture graph (proposed). The workflow is an Effect program; each
\* step is one durable activity. Steps run in order. Step 1 is a generate step (required), step 2 a person's
\* step (consider), step 3 a code step (required). The process can crash at any moment and resume later.
\* An activity's agent writes records first (their provenance lines are the evidence) and the durable journal
\* records the result after, so a crash can fall between the two. CheckEvidence says whether a resumed
\* activity first looks for its own evidence (provenance under run:<run>/<step>) before starting the agent.
EXTENDS Naturals

CONSTANTS CheckEvidence

Steps == 1..3
Kind == <<"generate", "person", "code">>
Required == {1, 3}
None == "none"

VARIABLES run, up, st, journal, wrote, starts, waitLeftBy

vars == <<run, up, st, journal, wrote, starts, waitLeftBy>>

Ends == {"finished", "failed", "abandoned"}
Settled(x) == x \in {"proven", "considered", "reasoned"}
Ready(s) == \A p \in 1..(s - 1) : Settled(st[p])

Init == /\ run = "absent" /\ up = TRUE
        /\ st = [s \in Steps |-> "todo"] /\ journal = [s \in Steps |-> None]
        /\ wrote = [s \in Steps |-> FALSE] /\ starts = [s \in Steps |-> 0]
        /\ waitLeftBy = None

AProgramStarts == /\ up /\ run = "absent" /\ run' = "running"
                  /\ UNCHANGED <<up, st, journal, wrote, starts, waitLeftBy>>

\* The agent runs the step and writes its records. With CheckEvidence, an activity whose evidence is already
\* in the log journals that evidence instead of starting the agent again.
TheAgentWrites(s) == /\ up /\ run = "running" /\ Kind[s] # "person" /\ st[s] = "todo" /\ Ready(s)
                     /\ ~(CheckEvidence /\ wrote[s])
                     /\ starts' = [starts EXCEPT ![s] = @ + 1]
                     /\ wrote' = [wrote EXCEPT ![s] = TRUE]
                     /\ st' = [st EXCEPT ![s] = "written"]
                     /\ UNCHANGED <<run, up, journal, waitLeftBy>>

TheJournalRecords(s) == /\ up /\ run = "running" /\ Kind[s] # "person" /\ Ready(s)
                        /\ \/ st[s] = "written"
                           \/ (CheckEvidence /\ st[s] = "todo" /\ wrote[s])
                        /\ journal' = [journal EXCEPT ![s] = "proven"]
                        /\ st' = [st EXCEPT ![s] = "proven"]
                        /\ UNCHANGED <<run, up, wrote, starts, waitLeftBy>>

\* The agent fails, or a code check refuses what it wrote: a required step fails the run.
TheStepFails(s) == /\ up /\ run = "running" /\ Kind[s] # "person" /\ st[s] = "todo" /\ Ready(s)
                   /\ s \in Required
                   /\ journal' = [journal EXCEPT ![s] = "failed"]
                   /\ st' = [st EXCEPT ![s] = "failed"] /\ run' = "failed"
                   /\ UNCHANGED <<up, wrote, starts, waitLeftBy>>

TheProgramWaits(s) == /\ up /\ run = "running" /\ Kind[s] = "person" /\ st[s] = "todo" /\ Ready(s)
                      /\ run' = "waiting"
                      /\ UNCHANGED <<up, st, journal, wrote, starts, waitLeftBy>>

APersonAnswers(s) == /\ run = "waiting" /\ Kind[s] = "person" /\ st[s] = "todo"
                     /\ \E a \in {"proven", "considered"} :
                          /\ journal' = [journal EXCEPT ![s] = a] /\ st' = [st EXCEPT ![s] = a]
                     /\ run' = "running" /\ waitLeftBy' = "person"
                     /\ UNCHANGED <<up, wrote, starts>>

APersonAbandons == /\ run \in {"running", "waiting"} /\ run' = "abandoned"
                   /\ waitLeftBy' = IF run = "waiting" THEN "person" ELSE waitLeftBy
                   /\ UNCHANGED <<up, st, journal, wrote, starts>>

TheProgramFinishes == /\ up /\ run = "running" /\ \A s \in Steps : Settled(st[s])
                      /\ run' = "finished"
                      /\ UNCHANGED <<up, st, journal, wrote, starts, waitLeftBy>>

\* A crash loses what is in memory; a resume reloads each step from the journal.
TheProcessCrashes == /\ up /\ run \in {"running", "waiting"} /\ up' = FALSE
                     /\ UNCHANGED <<run, st, journal, wrote, starts, waitLeftBy>>

TheProcessResumes == /\ ~up /\ up' = TRUE
                     /\ st' = [s \in Steps |-> IF journal[s] = None THEN "todo" ELSE journal[s]]
                     /\ UNCHANGED <<run, journal, wrote, starts, waitLeftBy>>

Done == run \in Ends /\ UNCHANGED vars

Next == \/ AProgramStarts
        \/ \E s \in Steps : TheAgentWrites(s) \/ TheJournalRecords(s) \/ TheStepFails(s)
                            \/ TheProgramWaits(s) \/ APersonAnswers(s)
        \/ APersonAbandons \/ TheProgramFinishes \/ TheProcessCrashes \/ TheProcessResumes \/ Done

Spec == Init /\ [][Next]_vars

\* Rules
FinishedMeansProven == run = "finished" => \A s \in Steps : Settled(st[s]) /\ (s \in Required => st[s] = "proven")
AgentStartsOnce == \A s \in Steps : starts[s] <= 1
OnlyAPersonLeavesWaiting == waitLeftBy \in {None, "person"}
EndsStay == [][(run \in Ends) => (run' = run)]_vars
====
