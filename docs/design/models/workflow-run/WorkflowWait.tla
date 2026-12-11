---- MODULE WorkflowWait ----
\* A person's step in the observed runner (packages/naive/src/engine/workflow-run.ts and
\* packages/naive/src/engine/workflow-wait.ts), and how the run waits for that person and carries on.
\*
\* The runner walks the workflow's steps. A step whose engine is not person is run by the agent and its
\* result is stored. At the step whose engine is person the runner files one decision for the step, keyed
\* by the run and the step, and then waits on a DurableDeferred of the same key (effect/workflow).
\* Only a person answers the decision, and the deferred is completed only from an answered decision
\* (naive workflow resume), never by an agent.
\*
\* Wait = FALSE is the shipped behaviour: a person's step is skipped for a person, so the run steps over
\* them and the step lands on the skipped ledger. It breaks PersonSettlesTheirStep.
\* AnswerFirst = TRUE is the rule the runner follows: before it waits, and on every replay, it reads the
\* decision record, so a person who answered while the process was down is seen without the deferred.
\* With AnswerFirst = FALSE and a deferred that did not survive the process (DeferredDurable = FALSE, the
\* memory engine), a run whose person has answered waits again: NeverWaitsOnAnAnsweredPerson breaks.
\* DeferredDurable = TRUE is the sqlite and postgres engines, where a completed deferred outlives a crash.
\*
\* A step's stored result survives a crash here, because the evidence-first rule of WorkflowRun.tla
\* already models how it is kept and found again. The step's start is kept beside the open run as well
\* (stepBegan in packages/naive/src/core/effect/durable.ts), which is a matter of the step's window and
\* not of the wait, so it is outside this model too.
\*
\* Checked with TLC 1.7.4 on 2026-12-08:
\*   java -cp <tla2tools.jar> tlc2.TLC -config WorkflowWait.cfg WorkflowWait.tla
\* WorkflowWait.cfg passes (9119 states, 2866 distinct) and WorkflowWaitDurable.cfg passes (8579 states,
\* 2686 distinct). WorkflowWaitNoAnswerFirst.cfg breaks NeverWaitsOnAnAnsweredPerson in 40 states and
\* WorkflowWaitSkip.cfg breaks PersonSettlesTheirStep in 9, which is what each was written to show.
\*
\* openRun is what .naive/durable-runs/ holds: the run is opened before the first step and the file is
\* removed when the run line is written. WaitingRunIsFindable is why a waiting run is read from there
\* rather than from a line of its own: while a run waits it has no line (HonestRunRecorded forbids one
\* until every step has a result), and the open run is the only thing that says it exists.

EXTENDS Naturals

CONSTANTS NSteps, PersonStep, MaxCrashes, MaxT, Wait, AnswerFirst, DeferredDurable

Steps == 1..NSteps

VARIABLES clock, pc, cur, settled, filed, decision, deferred, agentStarts,
          settles, refused, waitedAfterAnswer, crashes, runLine, openRun

vars == <<clock, pc, cur, settled, filed, decision, deferred, agentStarts,
          settles, refused, waitedAfterAnswer, crashes, runLine, openRun>>

Init ==
  /\ clock = 1
  /\ pc = "idle"
  /\ cur = 1
  /\ settled = [s \in Steps |-> "none"]
  /\ filed = 0
  /\ decision = "none"
  /\ deferred = "pending"
  /\ agentStarts = [s \in Steps |-> 0]
  /\ settles = 0
  /\ refused = 0
  /\ waitedAfterAnswer = 0
  /\ crashes = 0
  /\ runLine = FALSE
  /\ openRun = FALSE

\* openRun: the run id is kept in .naive/durable-runs/ until the run is recorded, so the process that
\* starts next takes the same run and walks the same steps.
Open ==
  /\ pc = "idle"
  /\ pc' = "next"
  /\ cur' = 1
  /\ openRun' = TRUE
  /\ UNCHANGED <<clock, settled, filed, decision, deferred, agentStarts, settles, refused, waitedAfterAnswer, crashes, runLine>>

\* A step already settled is answered from its stored result, and nothing runs again.
Replay ==
  /\ pc = "next" /\ cur <= NSteps
  /\ settled[cur] # "none"
  /\ cur' = cur + 1
  /\ UNCHANGED <<clock, pc, settled, filed, decision, deferred, agentStarts, settles, refused, waitedAfterAnswer, crashes, runLine, openRun>>

\* An agent's step: the agent is started once and the step's result is stored.
RunStep ==
  /\ pc = "next" /\ cur <= NSteps
  /\ settled[cur] = "none"
  /\ cur # PersonStep
  /\ agentStarts' = [agentStarts EXCEPT ![cur] = agentStarts[cur] + 1]
  /\ settled' = [settled EXCEPT ![cur] = "proven"]
  /\ cur' = cur + 1
  /\ clock' = clock + 1
  /\ UNCHANGED <<pc, filed, decision, deferred, settles, refused, waitedAfterAnswer, crashes, runLine, openRun>>

\* The shipped behaviour with Wait = FALSE: a person's step is skipped for a person and the run goes on.
SkipPerson ==
  /\ pc = "next" /\ cur <= NSteps
  /\ settled[cur] = "none"
  /\ cur = PersonStep
  /\ ~Wait
  /\ settled' = [settled EXCEPT ![cur] = "skipped"]
  /\ settles' = settles + 1
  /\ cur' = cur + 1
  /\ clock' = clock + 1
  /\ UNCHANGED <<pc, filed, decision, deferred, agentStarts, refused, waitedAfterAnswer, crashes, runLine, openRun>>

\* The person's step: one decision for this run and step, filed once and reused after that.
File ==
  /\ pc = "next" /\ cur <= NSteps
  /\ settled[cur] = "none"
  /\ cur = PersonStep
  /\ Wait
  /\ IF decision = "none"
       THEN /\ decision' = "open"
            /\ filed' = filed + 1
       ELSE /\ UNCHANGED <<decision, filed>>
  /\ pc' = "wait"
  /\ clock' = clock + 1
  /\ UNCHANGED <<cur, settled, deferred, agentStarts, settles, refused, waitedAfterAnswer, crashes, runLine, openRun>>

\* Answer first: the decision record is read before the wait and on every replay.
ReadAnswer ==
  /\ pc = "wait"
  /\ AnswerFirst
  /\ decision = "decided"
  /\ settled' = [settled EXCEPT ![PersonStep] = "done"]
  /\ settles' = settles + 1
  /\ cur' = cur + 1
  /\ pc' = "next"
  /\ clock' = clock + 1
  /\ UNCHANGED <<filed, decision, deferred, agentStarts, refused, waitedAfterAnswer, crashes, runLine, openRun>>

\* The deferred was completed: the wait returns the answer and the step is settled from it.
TakeDeferred ==
  /\ pc = "wait"
  /\ deferred = "complete"
  /\ settled' = [settled EXCEPT ![PersonStep] = "done"]
  /\ settles' = settles + 1
  /\ cur' = cur + 1
  /\ pc' = "next"
  /\ clock' = clock + 1
  /\ UNCHANGED <<filed, decision, deferred, agentStarts, refused, waitedAfterAnswer, crashes, runLine, openRun>>

\* Nothing to take: the workflow suspends on the deferred and the process ends with the run still open.
Suspend ==
  /\ pc = "wait"
  /\ deferred = "pending"
  /\ (AnswerFirst => decision # "decided")
  /\ waitedAfterAnswer' = IF decision = "decided" THEN waitedAfterAnswer + 1 ELSE waitedAfterAnswer
  /\ pc' = "suspended"
  /\ clock' = clock + 1
  /\ UNCHANGED <<cur, settled, filed, decision, deferred, agentStarts, settles, refused, crashes, runLine, openRun>>

\* The person answers the decision, in their own time, whether a process is running or not.
PersonAnswers ==
  /\ decision = "open"
  /\ decision' = "decided"
  /\ clock' = clock + 1
  /\ UNCHANGED <<pc, cur, settled, filed, deferred, agentStarts, settles, refused, waitedAfterAnswer, crashes, runLine, openRun>>

\* naive workflow resume: a person's answered decision completes the deferred. Completing it again
\* changes nothing, as the engine keeps the first result.
CompleteByPerson ==
  /\ decision = "decided"
  /\ deferred' = "complete"
  /\ clock' = clock + 1
  /\ UNCHANGED <<pc, cur, settled, filed, decision, agentStarts, settles, refused, waitedAfterAnswer, crashes, runLine, openRun>>

\* An agent tries to complete the wait. It is refused, and nothing moves.
CompleteByAgent ==
  /\ refused' = refused + 1
  /\ clock' = clock + 1
  /\ UNCHANGED <<pc, cur, settled, filed, decision, deferred, agentStarts, settles, waitedAfterAnswer, crashes, runLine, openRun>>

\* A suspended run is picked up again: naive workflow resume, or the next naive workflow run.
Resume ==
  /\ pc = "suspended"
  /\ pc' = "idle"
  /\ UNCHANGED <<clock, cur, settled, filed, decision, deferred, agentStarts, settles, refused, waitedAfterAnswer, crashes, runLine, openRun>>

\* The process dies: before the wait was reached, while it waited, or between steps. A completed deferred
\* is kept only by a durable engine.
Crash ==
  /\ pc \in {"next", "wait"} /\ crashes < MaxCrashes
  /\ crashes' = crashes + 1
  /\ pc' = "idle"
  /\ deferred' = IF DeferredDurable THEN deferred ELSE "pending"
  /\ UNCHANGED <<clock, cur, settled, filed, decision, agentStarts, settles, refused, waitedAfterAnswer, runLine, openRun>>

\* Every step settled: the run line goes into .naive/workflow-runs.jsonl and the open run is closed.
Record ==
  /\ pc = "next" /\ cur > NSteps
  /\ runLine' = TRUE
  /\ openRun' = FALSE
  /\ pc' = "done"
  /\ UNCHANGED <<clock, cur, settled, filed, decision, deferred, agentStarts, settles, refused, waitedAfterAnswer, crashes>>

Done == pc = "done" /\ UNCHANGED vars

Next == Open \/ Replay \/ RunStep \/ SkipPerson \/ File \/ ReadAnswer \/ TakeDeferred \/ Suspend
        \/ PersonAnswers \/ CompleteByPerson \/ CompleteByAgent \/ Resume \/ Crash \/ Record \/ Done

\* Rules the code promises.
\* A run line is recorded only when every step has a result.
HonestRunRecorded == runLine => \A s \in Steps : settled[s] # "none"
\* One decision per run and step: a run that waits again reuses the decision it filed.
OneDecisionPerStep == filed <= 1
\* No agent is ever started on a person's step.
NoAgentOnPersonStep == agentStarts[PersonStep] = 0
\* A person's step is settled only once a person has answered its decision.
PersonSettlesTheirStep == settled[PersonStep] # "none" => decision = "decided"
\* The step is settled once, however often the person answers or the deferred is completed.
SettledOnce == settles <= 1
\* The wait is completed only from an answered decision, so an agent's attempt never completes it.
DeferredOnlyByPerson == deferred = "complete" => decision = "decided"
\* A run never waits on a person who has already answered.
NeverWaitsOnAnAnsweredPerson == waitedAfterAnswer = 0
\* A run that waits is findable: it has no run line, and the open run in .naive/durable-runs/ is still there.
WaitingRunIsFindable == pc = "suspended" => (openRun /\ ~runLine)

Bound == clock <= MaxT
====
