---- MODULE Loop ----
\* The loop in ask mode (packages/naive/src/engine/loop.ts), for one event workflow.
\* A tick reads what is due, files one question per occurrence ("start it now?"), and acts on a person's answer.
\* An occurrence is named by askId: the time of the run that last settled or failed, cut to a key. Gran is how
\* coarse that key is: 2 stands for the key that keeps the minute and drops the seconds, and 1 for the shipped key,
\* which keeps the whole time. Time only moves forward, and a run ends after it starts.
\*
\* A start is three steps here, because the loop learns the outcome after it asks the harness: the tick writes the
\* occurrence to its journal (.naive/loop-watch.json) and asks the harness to start the workflow; the run ends and
\* records itself; the tick clears its journal entry. A start that did not run (exit 3) is tried again inside the
\* tick, at most Attempts times, and then recorded failed by the tick itself. The process may stop between any two
\* steps, and when it starts again it recovers what its journal holds: an occurrence whose run recorded nothing is
\* recorded failed, and the entry is dropped either way. Nothing in the journal is ever started again.
\*
\* Two constants switch a bug on, each with a configuration of its own, so the path stays checked:
\*   Journal = FALSE          the loop keeps no journal, so a start the process did not live to settle is lost
\*                            (LoopNoJournal.cfg violates NoneLost).
\*   RetryAnyFailure = TRUE   the tick tries again after a run that ran and failed, not only after one that did not
\*                            run (LoopRetryAnyFailure.cfg violates NoDoubleRun).
\* Gran = 2 is the third (Loop.cfg violates EachAnswerActsOnce), the coarse key the shipped askId replaced.
EXTENDS Naturals, FiniteSets

CONSTANTS Gran, T, Attempts, Journal, RetryAnyFailure

VARIABLES t, lastWrite, lastDone, lastRun, lastFailed, decisions, used,
          inflight, startedAt, tries, pending, didNotRun, ran, begun, settled, down

vars == <<t, lastWrite, lastDone, lastRun, lastFailed, decisions, used,
          inflight, startedAt, tries, pending, didNotRun, ran, begun, settled, down>>

None == 99
\* The empty journal, which is not a key: Key(None) is None, the key of the occurrence before any run.
NoEntry == 100
Key(x) == IF x = None THEN None ELSE x \div Gran
\* The occurrence a question is about: the failed run if the last run failed, else the last settled run.
Occ == IF lastFailed THEN lastRun ELSE lastDone
Due == lastWrite # None /\ (lastDone = None \/ lastWrite > lastDone)
Incr(f, k) == [x \in DOMAIN f \cup {k} |-> IF x = k THEN (IF k \in DOMAIN f THEN f[x] ELSE 0) + 1 ELSE f[x]]

Init == /\ t = 0 /\ lastWrite = None /\ lastDone = None /\ lastRun = None /\ lastFailed = FALSE
        /\ decisions = [k \in {} |-> "open"] /\ used = [k \in {} |-> 0]
        /\ inflight = NoEntry /\ startedAt = NoEntry /\ tries = 0 /\ ran = [k \in {} |-> 0]
        /\ pending = FALSE /\ didNotRun = FALSE
        /\ begun = {} /\ settled = {} /\ down = FALSE

Answer(k) == IF k \in DOMAIN decisions THEN decisions[k] ELSE "none"
Use(k) == used' = Incr(used, k)
\* The run of the start the journal holds has a line in the run log already.
Recorded == inflight # NoEntry /\ lastRun # None /\ startedAt # NoEntry /\ lastRun > startedAt
\* The loop is at rest: running, with nothing it has started still unsettled.
Idle == ~down /\ inflight = NoEntry

SomeoneWrites == /\ lastWrite = None \/ t > lastWrite
                 /\ lastWrite' = t
                 /\ UNCHANGED <<t, lastDone, lastRun, lastFailed, decisions, used, inflight, startedAt, tries, pending, didNotRun, ran, begun, settled, down>>

TheLoopAsks == /\ Idle /\ Due /\ Answer(Key(Occ)) = "none"
               /\ decisions' = [x \in DOMAIN decisions \cup {Key(Occ)} |-> IF x = Key(Occ) THEN "open" ELSE decisions[x]]
               /\ UNCHANGED <<t, lastWrite, lastDone, lastRun, lastFailed, used, inflight, startedAt, tries, pending, didNotRun, ran, begun, settled, down>>

APersonAnswers == \E k \in DOMAIN decisions : decisions[k] = "open" /\ \E a \in {"start", "skip"} :
                    /\ decisions' = [decisions EXCEPT ![k] = a]
                    /\ UNCHANGED <<t, lastWrite, lastDone, lastRun, lastFailed, used, inflight, startedAt, tries, pending, didNotRun, ran, begun, settled, down>>

\* The tick writes the occurrence to its journal and asks the harness to start the workflow.
TheLoopStarts == /\ Idle /\ Due /\ Answer(Key(Occ)) = "start" /\ t < T
                 /\ Use(Key(Occ))
                 /\ inflight' = Key(Occ) /\ startedAt' = t /\ tries' = 0
                 /\ pending' = TRUE /\ didNotRun' = FALSE
                 /\ begun' = begun \cup {Key(Occ)}
                 /\ UNCHANGED <<t, lastWrite, lastDone, lastRun, lastFailed, decisions, ran, settled, down>>

\* The attempt ran the workflow, which recorded itself, done or failed. The journal entry is still there.
TheRunEnds == /\ ~down /\ pending /\ t < T
              /\ ran' = Incr(ran, inflight) /\ settled' = settled \cup {inflight}
              /\ pending' = FALSE /\ didNotRun' = FALSE
              /\ t' = t + 1 /\ lastRun' = t + 1
              /\ \E ok \in BOOLEAN : /\ lastFailed' = ~ok
                                     /\ lastDone' = IF ok THEN t + 1 ELSE lastDone
              /\ UNCHANGED <<lastWrite, decisions, used, inflight, startedAt, tries, begun, down>>

\* The harness refused the attempt (exit 3): nothing ran, and nothing was recorded.
TheStartDoesNotRun == /\ ~down /\ pending
                      /\ pending' = FALSE /\ didNotRun' = TRUE
                      /\ UNCHANGED <<t, lastWrite, lastDone, lastRun, lastFailed, decisions, used, inflight, startedAt, tries, ran, begun, settled, down>>

\* The tick sees the run recorded and clears its journal entry.
TheLoopClears == /\ ~down /\ inflight # NoEntry /\ ~pending /\ ~didNotRun
                 /\ inflight' = NoEntry /\ startedAt' = NoEntry /\ tries' = 0
                 /\ UNCHANGED <<t, lastWrite, lastDone, lastRun, lastFailed, decisions, used, pending, didNotRun, ran, begun, settled, down>>

\* An attempt the harness refused is tried again after a wait, at most Attempts times. A run that ran and failed is
\* never tried again: that is what the didNotRun guard says, and RetryAnyFailure drops it.
TheStartIsRetried == /\ ~down /\ inflight # NoEntry /\ ~pending /\ (didNotRun \/ RetryAnyFailure) /\ tries < Attempts /\ t < T
                     /\ tries' = tries + 1 /\ t' = t + 1 /\ pending' = TRUE /\ didNotRun' = FALSE
                     /\ UNCHANGED <<lastWrite, lastDone, lastRun, lastFailed, decisions, used, inflight, startedAt, ran, begun, settled, down>>

\* Every attempt was refused by the harness: the tick records a failed run itself and clears its journal entry.
TheStartGivesUp == /\ ~down /\ inflight # NoEntry /\ ~pending /\ didNotRun /\ tries = Attempts /\ t < T
                   /\ settled' = settled \cup {inflight}
                   /\ lastRun' = t + 1 /\ lastFailed' = TRUE /\ t' = t + 1
                   /\ inflight' = NoEntry /\ startedAt' = NoEntry /\ tries' = 0 /\ didNotRun' = FALSE
                   /\ UNCHANGED <<lastWrite, lastDone, decisions, used, pending, ran, begun, down>>

\* A skip is recorded at the tick's time and settles the occurrence.
TheLoopSkips == /\ Idle /\ Due /\ Answer(Key(Occ)) = "skip" /\ (lastRun = None \/ t > lastRun)
                /\ Use(Key(Occ))
                /\ lastDone' = t /\ lastRun' = t /\ lastFailed' = FALSE
                /\ UNCHANGED <<t, lastWrite, decisions, inflight, startedAt, tries, pending, didNotRun, ran, begun, settled, down>>

\* The watch stops, at any moment.
ItStops == /\ ~down /\ down' = TRUE
           /\ UNCHANGED <<t, lastWrite, lastDone, lastRun, lastFailed, decisions, used, inflight, startedAt, tries, pending, didNotRun, ran, begun, settled>>

\* It runs again and recovers what its journal holds, before it plans anything.
ItRestarts == /\ down /\ down' = FALSE /\ tries' = 0 /\ pending' = FALSE /\ didNotRun' = FALSE
              /\ \/ /\ inflight = NoEntry
                    /\ UNCHANGED <<t, lastDone, lastRun, lastFailed, inflight, startedAt, settled>>
                 \/ /\ Recorded
                    /\ inflight' = NoEntry /\ startedAt' = NoEntry
                    /\ UNCHANGED <<t, lastDone, lastRun, lastFailed, settled>>
                 \/ /\ Journal /\ inflight # NoEntry /\ ~Recorded /\ t < T
                    /\ inflight' = NoEntry /\ startedAt' = NoEntry
                    /\ settled' = settled \cup {inflight}
                    /\ lastRun' = t + 1 /\ lastFailed' = TRUE /\ t' = t + 1
                    /\ UNCHANGED <<lastDone>>
                 \/ /\ ~Journal /\ inflight # NoEntry /\ ~Recorded
                    /\ inflight' = NoEntry /\ startedAt' = NoEntry
                    /\ UNCHANGED <<t, lastDone, lastRun, lastFailed, settled>>
              /\ UNCHANGED <<lastWrite, decisions, used, ran, begun>>

TimePasses == /\ t < T /\ t' = t + 1
              /\ UNCHANGED <<lastWrite, lastDone, lastRun, lastFailed, decisions, used, inflight, startedAt, tries, pending, didNotRun, ran, begun, settled, down>>

Done == t = T /\ UNCHANGED vars

Next == SomeoneWrites \/ TheLoopAsks \/ APersonAnswers \/ TheLoopStarts \/ TheRunEnds \/ TheStartDoesNotRun
          \/ TheLoopClears \/ TheStartIsRetried \/ TheStartGivesUp \/ TheLoopSkips \/ ItStops \/ ItRestarts
          \/ TimePasses \/ Done

Spec == Init /\ [][Next]_vars

\* A person's answer is about one occurrence: the loop acts on each answer once, retries and restarts included.
EachAnswerActsOnce == \A k \in DOMAIN used : used[k] <= 1
\* One occurrence never runs the workflow twice: a retry follows a start that did not run.
NoDoubleRun == \A k \in DOMAIN ran : ran[k] <= 1
\* Nothing the loop began is lost: with its journal empty, every occurrence it started has an outcome in the run log.
NoneLost == inflight = NoEntry => begun \subseteq settled
BoundedTries == tries <= Attempts

TypeOK == t \in 0..T
====
