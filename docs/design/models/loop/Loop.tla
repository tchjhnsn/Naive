---- MODULE Loop ----
\* The loop in ask mode (packages/naive/src/engine/loop.ts), for one event workflow.
\* A tick reads what is due, files one question per occurrence ("start it now?"), and acts on a person's answer.
\* An occurrence is named by askId: the time of the run that last settled or failed, cut to a key. Gran is how
\* coarse that key is: 2 stands for the shipped key, which keeps the minute and drops the seconds, and 1 for a key
\* that keeps the whole time. Time only moves forward, and a run ends after it starts.
EXTENDS Naturals, FiniteSets

CONSTANTS Gran, T

VARIABLES t, lastWrite, lastDone, lastRun, lastFailed, decisions, used

vars == <<t, lastWrite, lastDone, lastRun, lastFailed, decisions, used>>

None == 99
Key(x) == IF x = None THEN None ELSE x \div Gran
\* The occurrence a question is about: the failed run if the last run failed, else the last settled run.
Occ == IF lastFailed THEN lastRun ELSE lastDone
Due == lastWrite # None /\ (lastDone = None \/ lastWrite > lastDone)

Init == /\ t = 0 /\ lastWrite = None /\ lastDone = None /\ lastRun = None /\ lastFailed = FALSE
        /\ decisions = [k \in {} |-> "open"] /\ used = [k \in {} |-> 0]

Answer(k) == IF k \in DOMAIN decisions THEN decisions[k] ELSE "none"
Use(k) == used' = [x \in DOMAIN used \cup {k} |-> IF x = k THEN (IF k \in DOMAIN used THEN used[k] ELSE 0) + 1 ELSE used[x]]

SomeoneWrites == /\ lastWrite = None \/ t > lastWrite
                 /\ lastWrite' = t
                 /\ UNCHANGED <<t, lastDone, lastRun, lastFailed, decisions, used>>

TheLoopAsks == /\ Due /\ Answer(Key(Occ)) = "none"
               /\ decisions' = [x \in DOMAIN decisions \cup {Key(Occ)} |-> IF x = Key(Occ) THEN "open" ELSE decisions[x]]
               /\ UNCHANGED <<t, lastWrite, lastDone, lastRun, lastFailed, used>>

APersonAnswers == \E k \in DOMAIN decisions : decisions[k] = "open" /\ \E a \in {"start", "skip"} :
                    /\ decisions' = [decisions EXCEPT ![k] = a]
                    /\ UNCHANGED <<t, lastWrite, lastDone, lastRun, lastFailed, used>>

\* A start runs the workflow; the run is recorded when it ends, one moment later.
TheLoopStarts == /\ Due /\ Answer(Key(Occ)) = "start" /\ t < T
                 /\ Use(Key(Occ))
                 /\ t' = t + 1 /\ lastRun' = t + 1
                 /\ \E ok \in BOOLEAN : /\ lastFailed' = ~ok
                                        /\ lastDone' = IF ok THEN t + 1 ELSE lastDone
                 /\ UNCHANGED <<lastWrite, decisions>>

\* A skip is recorded at the tick's time and settles the occurrence.
TheLoopSkips == /\ Due /\ Answer(Key(Occ)) = "skip" /\ (lastRun = None \/ t > lastRun)
                /\ Use(Key(Occ))
                /\ lastDone' = t /\ lastRun' = t /\ lastFailed' = FALSE
                /\ UNCHANGED <<t, lastWrite, decisions>>

TimePasses == t < T /\ t' = t + 1 /\ UNCHANGED <<lastWrite, lastDone, lastRun, lastFailed, decisions, used>>

Done == t = T /\ UNCHANGED vars

Next == SomeoneWrites \/ TheLoopAsks \/ APersonAnswers \/ TheLoopStarts \/ TheLoopSkips \/ TimePasses \/ Done

Spec == Init /\ [][Next]_vars

\* A person's answer is about one occurrence: the loop acts on each answer once.
EachAnswerActsOnce == \A k \in DOMAIN used : used[k] <= 1

TypeOK == t \in 0..T
====
