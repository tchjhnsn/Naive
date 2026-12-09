---- MODULE WorkflowRun ----
\* The observed runner (packages/naive/src/engine/workflow-run.ts) and proof of work
\* (packages/naive/src/engine/run-proof.ts) for one workflow and one subject.
\*
\* A process opens the run (openRun: the id kept in .naive/durable-runs/ until the run is recorded, so a process
\* that died resumes it). For each step it notes when the step began, starts an honest agent that writes one
\* provenance line under the step's session run:<run>/<step>, notes when the step ended, gathers the step's evidence
\* (every line under that session, evidenceFor) and judges it as verifyStep does: proven when there is evidence
\* and every line sits inside [began, ended]. The step's result is then stored as a durable activity, so a
\* resumed run answers it from storage and never runs it again. A process can die after its agent started and
\* before the step's result is stored (crashSeam). When every step is stored the run line is recorded and the open
\* run is closed.
\*
\* Fix = FALSE is the code as it was: the step's start is read from the clock inside the step's activity, so a
\* step run again after a crash gets a new start. Fix = TRUE stores the start as an activity of its own
\* (began/<step>) before the step runs, so a step run again keeps its first start.
\* Durable = FALSE is the memory engine: nothing is stored across processes and nothing resumes.
\*
\* Claim = FALSE is the runner as it was with two processes: nothing keeps a person's naive workflow run and a loop
\* tick on one workflow and subject apart, so both open the same run. Claim = TRUE is the claim the runner takes
\* (.naive/durable-runs/workflows-<key>.lock, lockFile in packages/naive/src/core/provenance.ts): a process takes the
\* run's claim before it opens the run and holds it until it records the run. A process that finds the claim held
\* is refused at once and opens nothing (exit 5, which the loop reports as started-elsewhere). A process that dies
\* lets the claim go, as a dead holder's lock file is stolen by the next process that asks for it.
\*
\* The same claim guards the other durable runs that keep an open run in .naive/durable-runs/: the signal pull
\* (signals-pull.lock) and the recipe search (recipes-<pattern>.lock) take it through claimedRun before they open
\* their run. Their steps are the pull's plan and writes and the search's read and experiment writes, so the shape is
\* this one with Durable = TRUE: ConcurrentDurable.cfg is the two of them without the claim, ConcurrentDurableClaimed.cfg
\* with it.

EXTENDS Naturals, FiniteSets

CONSTANTS Procs, NSteps, MaxCrashes, MaxT, Fix, Durable, Claim

Steps == 1..NSteps
RunIds == 1..3
None == 0

VARIABLES clock, runFile, nextId, pc, run, cur, began, crashes,
          log, stored, beganStore, runLines, holder

vars == <<clock, runFile, nextId, pc, run, cur, began, crashes, log, stored, beganStore, runLines, holder>>

Init ==
  /\ clock = 1
  /\ runFile = None
  /\ nextId = 1
  /\ pc = [p \in Procs |-> "idle"]
  /\ run = [p \in Procs |-> None]
  /\ cur = [p \in Procs |-> 1]
  /\ began = [p \in Procs |-> 0]
  /\ crashes = 0
  /\ log = {}
  /\ stored = [r \in RunIds |-> [s \in Steps |-> "none"]]
  /\ beganStore = [r \in RunIds |-> [s \in Steps |-> 0]]
  /\ runLines = {}
  /\ holder = None

\* openRun: take the id the file holds, else a new one written to the file.
Open(p) ==
  /\ pc[p] = "idle"
  /\ Claim => holder = None
  /\ holder' = IF Claim THEN p ELSE holder
  /\ IF runFile # None
       THEN /\ run' = [run EXCEPT ![p] = runFile]
            /\ UNCHANGED <<runFile, nextId>>
       ELSE /\ nextId \in RunIds
            /\ run' = [run EXCEPT ![p] = nextId]
            /\ runFile' = nextId
            /\ nextId' = nextId + 1
  /\ cur' = [cur EXCEPT ![p] = 1]
  /\ pc' = [pc EXCEPT ![p] = "next"]
  /\ UNCHANGED <<clock, began, crashes, log, stored, beganStore, runLines>>

\* The claim is held by another process: this one is refused before it opens anything, and ends.
Refuse(p) ==
  /\ pc[p] = "idle" /\ Claim /\ holder # None /\ holder # p
  /\ pc' = [pc EXCEPT ![p] = "refused"]
  /\ UNCHANGED <<clock, runFile, nextId, run, cur, began, crashes, log, stored, beganStore, runLines, holder>>

IsStored(p) == Durable /\ stored[run[p]][cur[p]] # "none"

\* A resumed run answers a stored step from storage and moves on, without running it.
Replay(p) ==
  /\ pc[p] = "next" /\ cur[p] <= NSteps
  /\ IsStored(p)
  /\ cur' = [cur EXCEPT ![p] = cur[p] + 1]
  /\ UNCHANGED <<clock, runFile, nextId, pc, run, began, crashes, log, stored, beganStore, runLines, holder>>

\* The step begins. With the fix, a start already stored for this run's step is the one used.
Begin(p) ==
  /\ pc[p] = "next" /\ cur[p] <= NSteps
  /\ ~IsStored(p)
  /\ LET kept == beganStore[run[p]][cur[p]]
         t == IF Fix /\ Durable /\ kept # 0 THEN kept ELSE clock
     IN /\ began' = [began EXCEPT ![p] = t]
        /\ beganStore' = IF Fix /\ Durable /\ kept = 0
                           THEN [beganStore EXCEPT ![run[p]][cur[p]] = clock]
                           ELSE beganStore
  /\ clock' = clock + 1
  /\ pc' = [pc EXCEPT ![p] = "agent"]
  /\ UNCHANGED <<runFile, nextId, run, cur, crashes, log, stored, runLines, holder>>

\* The honest agent writes one line under the step's session.
AgentWrites(p) ==
  /\ pc[p] = "agent"
  /\ log' = log \cup {[run |-> run[p], step |-> cur[p], t |-> clock]}
  /\ clock' = clock + 1
  /\ pc' = [pc EXCEPT ![p] = "wrote"]
  /\ UNCHANGED <<runFile, nextId, run, cur, began, crashes, stored, beganStore, runLines, holder>>

\* The harness returns: the evidence is every line under the session; the verdict is verifyStep's window rule.
Evidence(p) == {l \in log : l.run = run[p] /\ l.step = cur[p]}
Verdict(p) ==
  IF Evidence(p) # {} /\ \A l \in Evidence(p) : began[p] <= l.t /\ l.t <= clock
    THEN "proven" ELSE "unproven"

StoreResult(p) ==
  /\ pc[p] = "wrote"
  /\ stored' = [stored EXCEPT ![run[p]][cur[p]] = Verdict(p)]
  /\ cur' = [cur EXCEPT ![p] = cur[p] + 1]
  /\ clock' = clock + 1
  /\ pc' = [pc EXCEPT ![p] = "next"]
  /\ UNCHANGED <<runFile, nextId, run, began, crashes, log, beganStore, runLines, holder>>

\* Every step stored: record the run line (due.ts recordRun) and close the open run.
Record(p) ==
  /\ pc[p] = "next" /\ cur[p] > NSteps
  /\ runLines' = runLines \cup {[run |-> run[p], proc |-> p,
                    verdict |-> IF \A s \in Steps : stored[run[p]][s] = "proven" THEN "verified" ELSE "unverified"]}
  /\ runFile' = None
  /\ pc' = [pc EXCEPT ![p] = "done"]
  /\ holder' = IF holder = p THEN None ELSE holder
  /\ UNCHANGED <<clock, nextId, run, cur, began, crashes, log, stored, beganStore>>

\* The process dies before the current step's result is stored, and is started again later. Its claim goes with it.
Crash(p) ==
  /\ pc[p] \in {"agent", "wrote"} /\ crashes < MaxCrashes
  /\ crashes' = crashes + 1
  /\ pc' = [pc EXCEPT ![p] = "idle"]
  /\ stored' = IF Durable THEN stored ELSE [r \in RunIds |-> [s \in Steps |-> "none"]]
  /\ holder' = IF holder = p THEN None ELSE holder
  /\ UNCHANGED <<clock, runFile, nextId, run, cur, began, log, beganStore, runLines>>

Done == (\A p \in Procs : pc[p] \in {"done", "refused"}) /\ UNCHANGED vars

Next == (\E p \in Procs : Open(p) \/ Refuse(p) \/ Replay(p) \/ Begin(p) \/ AgentWrites(p) \/ StoreResult(p) \/ Record(p) \/ Crash(p))
        \/ Done

\* Rules the code promises.
\* An honest agent that wrote each step's record under its session gets a run that verifies.
HonestRunVerifies == \A l \in runLines : l.verdict = "verified"
\* A finished step never runs again: a step has at most one line per attempt that ran before its result was stored.
NoRerunOfStored == \A r \in RunIds, s \in Steps : Cardinality({l \in log : l.run = r /\ l.step = s}) <= 1 + MaxCrashes
\* Two processes never share a run: each run id is recorded by one process only.
OneProcessPerRun == \A a, b \in runLines : a.run = b.run => a.proc = b.proc

Bound == clock <= MaxT
====
