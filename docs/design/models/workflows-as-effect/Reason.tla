---- MODULE Reason ----
\* A minimal reasoning loop (proposed) as one implementation of Naive's agent port, for hosted and headless
\* runs. The model is asked; it answers with a tool call or a final output. A tool call goes through the
\* router, which may write, hold the write as a draft for a person, or refuse it. Every outcome goes back to
\* the model as its next input. A final output counts only if it passes the step's output schema; else the
\* model is told why and asked again. Budget caps the model calls. FeedRefusals says whether a refusal is
\* given back to the model or dropped.
EXTENDS Naturals

CONSTANTS Budget, FeedRefusals

VARIABLES phase, turns, pending, seen, unseen, output

vars == <<phase, turns, pending, seen, unseen, output>>

Init == phase = "asking" /\ turns = 0 /\ pending = "none" /\ seen = 0 /\ unseen = 0 /\ output = "none"

TheModelCallsATool == /\ phase = "asking" /\ turns < Budget /\ turns' = turns + 1
                      /\ phase' = "calling" /\ UNCHANGED <<pending, seen, unseen, output>>
TheRouterAnswers == /\ phase = "calling" /\ \E r \in {"written", "held", "refused"} : pending' = r
                    /\ phase' = "feeding" /\ UNCHANGED <<turns, seen, unseen, output>>
TheResultIsFedBack == /\ phase = "feeding" /\ phase' = "asking" /\ pending' = "none"
                      /\ IF pending = "refused" /\ ~FeedRefusals
                           THEN (unseen' = unseen + 1 /\ seen' = seen)
                           ELSE (seen' = seen + 1 /\ unseen' = unseen)
                      /\ UNCHANGED <<turns, output>>
TheModelAnswers == /\ phase = "asking" /\ turns < Budget /\ turns' = turns + 1
                   /\ \E ok \in BOOLEAN : /\ output' = IF ok THEN "valid" ELSE "invalid"
                                          /\ phase' = IF ok THEN "done" ELSE "asking"
                   /\ UNCHANGED <<pending, seen, unseen>>
TheBudgetRunsOut == /\ phase = "asking" /\ turns = Budget /\ phase' = "out-of-budget"
                    /\ UNCHANGED <<turns, pending, seen, unseen, output>>
APersonStops == /\ phase \in {"asking", "calling", "feeding"} /\ phase' = "stopped"
                /\ UNCHANGED <<turns, pending, seen, unseen, output>>
Done == phase \in {"done", "out-of-budget", "stopped"} /\ UNCHANGED vars

Next == TheModelCallsATool \/ TheRouterAnswers \/ TheResultIsFedBack \/ TheModelAnswers \/ TheBudgetRunsOut \/ APersonStops \/ Done
Spec == Init /\ [][Next]_vars

DoneMeansValid == phase = "done" => output = "valid"
WithinBudget == turns <= Budget
EveryRefusalIsSeen == unseen = 0
NoCallAfterEnd == phase \in {"done", "out-of-budget", "stopped"} => pending = "none" \/ phase = "stopped"
====
