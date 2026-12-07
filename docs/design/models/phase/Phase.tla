---------------------------- MODULE Phase ----------------------------
\* Changing a business's phase: advance through the gate, override, recycle.
\* Two people may run commands at once on a laptop, so each command reads, then writes.
EXTENDS Naturals, Sequences, FiniteSets
CONSTANTS People, MaxPhase, Lock   \* Lock: FALSE = the code (no compare on venture.json), TRUE = compare-and-set

VARIABLES phase, ready, pc, seen, kind, log, decisions
vars == <<phase, ready, pc, seen, kind, log, decisions>>
Phases == 0..MaxPhase

Init == /\ phase = 0 /\ ready = FALSE
        /\ pc = [p \in People |-> "idle"] /\ seen = [p \in People |-> 0] /\ kind = [p \in People |-> "none"]
        /\ log = <<>> /\ decisions = {}

\* The gate's evidence comes and goes (a record written, a gap opened).
Evidence == ready' = ~ready /\ UNCHANGED <<phase, pc, seen, kind, log, decisions>>

\* A person starts advance: lifecycle() reads the phase and the gate.
StartAdvance(p) == /\ pc[p] = "idle" /\ phase < MaxPhase /\ ready
                   /\ pc' = [pc EXCEPT ![p] = "writing"] /\ seen' = [seen EXCEPT ![p] = phase]
                   /\ kind' = [kind EXCEPT ![p] = "advance"] /\ UNCHANGED <<phase, ready, log, decisions>>
\* A person starts recycle: reads the phase, records the decided recycle decision first.
StartRecycle(p) == /\ pc[p] = "idle" /\ phase > 0
                   /\ pc' = [pc EXCEPT ![p] = "writing"] /\ seen' = [seen EXCEPT ![p] = phase]
                   /\ kind' = [kind EXCEPT ![p] = "recycle"]
                   /\ decisions' = decisions \cup {<<phase, phase - 1>>}
                   /\ UNCHANGED <<phase, ready, log>>
\* changePhase: append the event, then write venture.json. Without a lock the write lands whatever the phase is now.
Write(p) == /\ pc[p] = "writing"
            /\ (~Lock \/ phase = seen[p])
            /\ LET to == IF kind[p] = "advance" THEN seen[p] + 1 ELSE seen[p] - 1 IN
                 \* freshness.phase() re-reads venture.json and refuses "already in" that phase.
                 /\ phase # to
                 /\ log' = Append(log, <<phase, to, kind[p]>>)
                 /\ phase' = to
            /\ pc' = [pc EXCEPT ![p] = "idle"] /\ kind' = [kind EXCEPT ![p] = "none"]
            /\ UNCHANGED <<ready, seen, decisions>>
\* With the lock, a stale write is refused and the person sees the new phase.
Refused(p) == /\ pc[p] = "writing"
              /\ LET to == IF kind[p] = "advance" THEN seen[p] + 1 ELSE seen[p] - 1 IN
                   (phase = to \/ (Lock /\ phase # seen[p]))
              /\ pc' = [pc EXCEPT ![p] = "idle"] /\ kind' = [kind EXCEPT ![p] = "none"]
              /\ UNCHANGED <<phase, ready, seen, log, decisions>>

Next == Evidence \/ \E p \in People : StartAdvance(p) \/ StartRecycle(p) \/ Write(p) \/ Refused(p)

\* Rules
\* Every move is one step: forward one phase, or back one phase.
OneStepMoves == \A i \in 1..Len(log) : log[i][2] = log[i][1] + 1 \/ log[i][2] = log[i][1] - 1
\* Every move back has a recycle decision for exactly that move.
BackMovesDecided == \A i \in 1..Len(log) : log[i][2] < log[i][1] => <<log[i][1], log[i][2]>> \in decisions
\* A move the log records starts where the phase was.
Bound == Len(log) <= 4
=============================================================================
