---- MODULE Session ----
\* One headless agent session (proposed node kind): an agent works one task over many model calls.
\* The context holds pinned items (role brief, step prompt, the task) and transcript turns. When the context
\* would pass the window, the harness compacts: older turns become one summary turn. A person may send a
\* steering message at any time; it must reach the model at its next call. A person may cancel; a tool
\* call already at the router must have its outcome recorded before the session ends.
\* KeepUnread: compaction keeps unread steering messages verbatim. Drain: cancel waits for the router.
EXTENDS Naturals

CONSTANTS Window, Pinned, KeepUnread, Drain, MaxTurns

VARIABLES phase, turns, summary, steer, toolAt, outcomes, calls

vars == <<phase, turns, summary, steer, toolAt, outcomes, calls>>

Size == Pinned + turns + summary
Ends == {"ended", "cancelled"}

Init == phase = "asking" /\ turns = 0 /\ summary = 0 /\ steer = "none" /\ toolAt = FALSE /\ outcomes = "known" /\ calls = 0

\* The model is called with the whole context; an unread steering message is read now.
TheModelIsAsked == /\ phase = "asking" /\ Size < Window /\ calls < MaxTurns
                   /\ calls' = calls + 1 /\ phase' = "calling" /\ toolAt' = TRUE
                   /\ steer' = IF steer = "unread" THEN "read" ELSE steer
                   /\ UNCHANGED <<turns, summary, outcomes>>
TheRouterAnswers == /\ phase \in {"calling", "draining"} /\ toolAt /\ toolAt' = FALSE /\ turns' = turns + 1
                    /\ phase' = IF phase = "draining" THEN "cancelled" ELSE "asking"
                    /\ UNCHANGED <<summary, steer, outcomes, calls>>
TheModelFinishes == /\ phase = "asking" /\ calls > 0 /\ steer # "unread" /\ phase' = "ended"
                    /\ UNCHANGED <<turns, summary, steer, toolAt, outcomes, calls>>
\* Compaction folds the turns into one summary turn; an unread steering message survives only with KeepUnread.
TheHarnessCompacts == /\ phase = "asking" /\ Size + 1 >= Window /\ turns > 0
                      /\ turns' = 0 /\ summary' = 1
                      /\ steer' = IF steer = "unread" /\ ~KeepUnread THEN "lost" ELSE steer
                      /\ UNCHANGED <<phase, toolAt, outcomes, calls>>
APersonSteers == /\ phase \notin Ends /\ steer \in {"none", "read"} /\ steer' = "unread"
                 /\ UNCHANGED <<phase, turns, summary, toolAt, outcomes, calls>>
APersonCancels == /\ phase \in {"asking", "calling"}
                  /\ IF toolAt /\ Drain THEN phase' = "draining" /\ UNCHANGED outcomes
                     ELSE phase' = "cancelled" /\ outcomes' = IF toolAt THEN "unknown" ELSE outcomes
                  /\ UNCHANGED <<turns, summary, steer, toolAt, calls>>
OutOfCalls == /\ phase = "asking" /\ calls = MaxTurns /\ phase' = "ended"
              /\ UNCHANGED <<turns, summary, steer, toolAt, outcomes, calls>>
Done == phase \in Ends /\ UNCHANGED vars

Next == TheModelIsAsked \/ TheRouterAnswers \/ TheModelFinishes \/ TheHarnessCompacts \/ APersonSteers
        \/ APersonCancels \/ OutOfCalls \/ Done
Spec == Init /\ [][Next]_vars

WithinWindow == Size <= Window
NoSteeringLost == steer # "lost"
EveryToolOutcomeKnown == outcomes = "known"
====
