---------------------------- MODULE Cache ----------------------------
\* Replay as a left fold over the timeline, and the checkpoint cache that must equal a full replay
\* (EE-300 section 10). A node's state is the fold of its own logged events in sequence order, with the timers
\* the state names fired before each event whose time has come and once more at the read's clock. A checkpoint
\* is the fold of a prefix, so a read from it folds the suffix alone.
\*
\* Three things besides the prefix can change the answer, and each is a key of the checkpoint: the prefix itself
\* (the chain hash), the kind's table (`machine`), and the clock, which is good from `clock` until `next_timer`.
\* `Keys` turns each key off in turn, so TLC shows what a missing key costs.
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS MaxLines,   \* how long the timeline may grow
          Keys,       \* "all", or "no-head", "no-machine", "no-clock": the key left out, to find the bug path
          Stamp       \* "now": a line carries business time as it is written. "ahead": it may carry a later time

VARIABLES timeline,   \* the venture's one timeline: every node's lines in sequence order
          cp,         \* one checkpoint per node, or NONE
          table,      \* the sha of the kind's table. A kind rebuilt changes it
          clock       \* business time at the read

vars == <<timeline, cp, table, clock>>

Nodes == {"x", "y"}
Events == {1, 2}
Tables == {0, 1}
Clocks == 0..MaxLines
NONE == [none |-> TRUE]

\* The fold. A state is a number, and the table takes part, so a table that changed gives another answer.
Apply(s, e, t) == (s + e + t) % 5
Start == 0

\* A state that names a timer: state 3 owes one at time 2, and firing it moves the state to 4.
NoTimer == 99
NextTimer(s) == IF s = 3 THEN 2 ELSE NoTimer
FireTimers(s, clk) == IF clk >= NextTimer(s) THEN 4 ELSE s

MinOf(a, b) == IF a =< b THEN a ELSE b

\* The fold, line by line: the timers due by the earlier of the line's time and the clock fire first, then the
\* event. `good` is how long the answer lasts: the earliest timer any state along the way still owes past the
\* clock. A fold clamps each line's bound to the clock, so a timer the clamp held back fires once the clock
\* reaches it, and a fold at a later clock is then another answer.
RECURSIVE Run(_, _, _, _)
Run(s, lines, clk, t) ==
  LET owed == IF NextTimer(s) > clk THEN NextTimer(s) ELSE NoTimer IN
  IF lines = <<>> THEN [state |-> s, good |-> owed]
  ELSE LET next == Run(Apply(FireTimers(s, MinOf(Head(lines).at, clk)), Head(lines).e, t), Tail(lines), clk, t)
       IN [state |-> next.state, good |-> MinOf(owed, next.good)]

\* The state after a fold, with the read's own timers fired at the end. The final fire is done at read time by
\* every path, so it is not a key: the state a checkpoint keeps is the fold, before it.
FoldFrom(s, lines, clk, t) == Run(s, lines, clk, t).state

\* Every line of one node, in sequence order. The timeline is one sequence, so this is the node's own events.
LinesOf(n, tl) == SelectSeq(tl, LAMBDA l : l.node = n)
\* The prefix a checkpoint was taken over, and the suffix a read from it folds.
Prefix(n, k) == SubSeq(LinesOf(n, timeline), 1, k)
Suffix(n, k) == SubSeq(LinesOf(n, timeline), k + 1, Len(LinesOf(n, timeline)))

\* A full replay: fold every line of the node, then fire the timers the read's clock has reached.
Replay(n, clk, t) == FireTimers(FoldFrom(Start, LinesOf(n, timeline), clk, t), clk)

\* The chain hash of a prefix. The chain makes the prefix's own content its name, so the model uses the content.
Hash(lines) == lines

\* Whether a checkpoint may be read. Each key can be switched off, which is what the bug configurations do.
HeadOk(n) == Keys = "no-head" \/ cp[n].head = Hash(Prefix(n, cp[n].upto))
MachineOk(n, t) == Keys = "no-machine" \/ cp[n].machine = t
ClockOk(n, clk) == Keys = "no-clock" \/ (cp[n].clock =< clk /\ clk < cp[n].next_timer)
Valid(n, clk, t) == cp[n] # NONE /\ HeadOk(n) /\ MachineOk(n, t) /\ ClockOk(n, clk)

\* What a read gives: the suffix folded onto the checkpoint when it may be read, else the whole timeline.
Cached(n, clk, t) ==
  IF Valid(n, clk, t) THEN FireTimers(FoldFrom(cp[n].state, Suffix(n, cp[n].upto), clk, t), clk)
                      ELSE Replay(n, clk, t)

Init == /\ timeline = <<>>
        /\ cp = [n \in Nodes |-> NONE]
        /\ table \in Tables
        /\ clock = 0

\* A write: the line is appended, and the router moves that node's checkpoint forward inside the same lock.
\* A line carries business time as it is written, so its time is the clock. With `Stamp = "ahead"` a line may
\* carry a later time, which a pinned clock (`NAIVE_NOW`) can do, and the checkpoint's clock is then the latest
\* time in the prefix rather than the clock it was folded at.
Write(n, e) ==
  /\ Len(timeline) < MaxLines
  /\ LET line == [node |-> n, e |-> e, at |-> IF Stamp = "ahead" THEN Len(timeline) + 1 ELSE clock]
         lines == Append(LinesOf(n, timeline), line)
         run == Run(Start, lines, clock, table)
     IN /\ timeline' = Append(timeline, line)
        /\ cp' = [cp EXCEPT ![n] = [upto |-> Len(lines), head |-> Hash(lines), machine |-> table,
                                    clock |-> clock, state |-> run.state, next_timer |-> run.good]]
  /\ UNCHANGED <<table, clock>>

\* Sync rechains a suffix: the host orders incoming lines and rewrites them, so a line the cache saw changes.
Rechain(i) ==
  /\ i \in 1..Len(timeline)
  /\ \E e \in Events :
       /\ timeline[i].e # e
       /\ timeline' = [timeline EXCEPT ![i] = [timeline[i] EXCEPT !.e = e]]
  /\ UNCHANGED <<cp, table, clock>>

\* The kind's table is rebuilt: another row, another sha, another answer from the same lines.
Rebuild == /\ \E t \in Tables : t # table /\ table' = t
           /\ UNCHANGED <<timeline, cp, clock>>

\* Business time moves on, so a timer the state names may now be due.
Tick == /\ clock < MaxLines /\ clock' = clock + 1
        /\ UNCHANGED <<timeline, cp, table>>

Next == \/ \E n \in Nodes, e \in Events : Write(n, e)
        \/ \E i \in 1..MaxLines : Rechain(i)
        \/ Rebuild
        \/ Tick
Spec == Init /\ [][Next]_vars

\* Rules
\* A cached read is a full replay, at every clock a read may name, not only at the clock now: a read as of an
\* earlier time is what `{ known, on }` asks for. This is the whole point of the cache.
CacheEqualsReplay == \A n \in Nodes, clk \in Clocks : Cached(n, clk, table) = Replay(n, clk, table)
\* A checkpoint never claims more lines than the node has.
CheckpointInRange == \A n \in Nodes : cp[n] = NONE \/ cp[n].upto =< Len(LinesOf(n, timeline))
=============================================================================
