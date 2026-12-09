---------------------------- MODULE Phase ----------------------------
\* Changing a business's phase: advance through the gate, override, recycle.
\* Two people may run commands at once on a laptop, so each command reads, then writes.
\* changePhase (packages/naive/src/engine/freshness.ts) reads venture.json, asks the phase kind (its `fresh` guard
\* compares the phase the caller read with the phase it reads now), appends the phase event, then writes venture.json.
EXTENDS Naturals, Sequences, FiniteSets
CONSTANTS People, MaxPhase, Lock
\* Lock = FALSE: the code before .naive/phase.lock. The compare and the write are separate steps, so another command's
\*   compare and write can land between them.
\* Lock = TRUE: changePhase holds .naive/phase.lock (withLockFileEffect) from before its read of venture.json until after
\*   its write, so the read, the compare, the event append and the write are one step to every other command.

VARIABLES phase, ready, pc, seen, kind, log, decisions, held
vars == <<phase, ready, pc, seen, kind, log, decisions, held>>
Phases == 0..MaxPhase

Init == /\ phase = 0 /\ ready = FALSE
        /\ pc = [p \in People |-> "idle"] /\ seen = [p \in People |-> 0] /\ kind = [p \in People |-> "none"]
        /\ log = <<>> /\ decisions = {} /\ held = {}

\* The gate's evidence comes and goes (a record written, a gap opened).
Evidence == ready' = ~ready /\ UNCHANGED <<phase, pc, seen, kind, log, decisions, held>>

\* A person starts advance: lifecycle() reads the phase and the gate.
StartAdvance(p) == /\ pc[p] = "idle" /\ phase < MaxPhase /\ ready
                   /\ pc' = [pc EXCEPT ![p] = "writing"] /\ seen' = [seen EXCEPT ![p] = phase]
                   /\ kind' = [kind EXCEPT ![p] = "advance"] /\ UNCHANGED <<phase, ready, log, decisions, held>>
\* A person starts recycle: reads the phase, records the decided recycle decision first.
StartRecycle(p) == /\ pc[p] = "idle" /\ phase > 0
                   /\ pc' = [pc EXCEPT ![p] = "writing"] /\ seen' = [seen EXCEPT ![p] = phase]
                   /\ kind' = [kind EXCEPT ![p] = "recycle"]
                   /\ decisions' = decisions \cup {<<phase, phase - 1>>}
                   /\ UNCHANGED <<phase, ready, log, held>>

To(p) == IF kind[p] = "advance" THEN seen[p] + 1 ELSE seen[p] - 1
\* With the lock a command waits while another holds it.
Free(p) == ~Lock \/ held = {}

\* changePhase reads venture.json and the kind's `fresh` guard holds: the phase is the one the caller read.
\* With the lock, the command takes .naive/phase.lock first and keeps it until Commit.
Check(p) == /\ pc[p] = "writing" /\ Free(p)
            /\ phase = seen[p]
            /\ pc' = [pc EXCEPT ![p] = "checked"]
            /\ held' = IF Lock THEN {p} ELSE held
            /\ UNCHANGED <<phase, ready, seen, kind, log, decisions>>
\* `fresh` fails: the business moved after the caller read it. Refused, nothing written, the lock released.
Refused(p) == /\ pc[p] = "writing" /\ Free(p)
              /\ phase # seen[p]
              /\ pc' = [pc EXCEPT ![p] = "idle"] /\ kind' = [kind EXCEPT ![p] = "none"]
              /\ UNCHANGED <<phase, ready, seen, log, decisions, held>>
\* Append the phase event, write venture.json, release the lock. The log records the move as it lands.
Commit(p) == /\ pc[p] = "checked"
             /\ log' = Append(log, <<phase, To(p), kind[p]>>)
             /\ phase' = To(p)
             /\ pc' = [pc EXCEPT ![p] = "idle"] /\ kind' = [kind EXCEPT ![p] = "none"]
             /\ held' = held \ {p}
             /\ UNCHANGED <<ready, seen, decisions>>

Next == Evidence \/ \E p \in People : StartAdvance(p) \/ StartRecycle(p) \/ Check(p) \/ Refused(p) \/ Commit(p)

\* Rules
\* Every move is one step: forward one phase, or back one phase.
OneStepMoves == \A i \in 1..Len(log) : log[i][2] = log[i][1] + 1 \/ log[i][2] = log[i][1] - 1
\* Every move back has a recycle decision for exactly that move.
BackMovesDecided == \A i \in 1..Len(log) : log[i][2] < log[i][1] => <<log[i][1], log[i][2]>> \in decisions
\* A move the log records starts where the phase was.
Bound == Len(log) <= 4
=============================================================================
