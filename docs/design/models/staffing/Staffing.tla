---------------------------- MODULE Staffing ----------------------------
\* The staffing gate (EE-236) and the digital worker lifecycle around it (EE-235).
\* A lead has filed the staffing plan: one decision, staffing-plan, with two candidates,
\* A and B, each proposing one worker. A person decides the plan, may decide it again
\* with another answer (a new version), or reopen it; the specs may drop below 1B and
\* come back; a person runs `naive staffing apply`. Around it each worker is suspended,
\* resumed, ended or expires, and a person may issue it a worker token. A third worker,
\* S, is spawned outside the plan by a person (active at once) or by an agent (proposed
\* until a person activates it). One worker per candidate is enough: apply treats every
\* worker of a candidate alike.
\*
\* Fix = FALSE is staffing.ts as it was: apply activates the chosen candidate's proposed
\* workers, ends the other candidates' proposed workers and leaves every other worker as
\* it is, and the stage is "deployed" once no chosen worker is still proposed.
\* Fix = TRUE is the fix: apply also ends the other candidates' live workers and
\* deploys the chosen candidate afresh when every worker it had has ended, and the stage
\* is "deployed" only when a chosen worker is live and no other candidate's is.
EXTENDS Naturals

CONSTANTS Fix, MaxGen

Cands == {"A", "B"}
W == Cands \cup {"S"}
Live == {"active", "suspended"}

VARIABLES
  reached,      \* the specs reach 1B
  dstatus,      \* staffing-plan: "open" or "decided"
  answer,       \* the candidate decided, or "none"
  ws,           \* each worker's status: absent, proposed, active, suspended, ended
  gen,          \* how many times apply deployed a candidate afresh (Fix only)
  token,        \* a worker token issued and not revoked
  endedOnce,    \* this worker has ended (a fresh deployment is a new worker)
  activatedBy,  \* who last moved the worker into active: "none", "person" or "agent"
  justApplied   \* the last step was a successful apply

vars == <<reached, dstatus, answer, ws, gen, token, endedOnce, activatedBy, justApplied>>

Init == /\ reached = TRUE /\ dstatus = "open" /\ answer = "none"
        /\ ws = [w \in W |-> IF w = "S" THEN "absent" ELSE "proposed"]
        /\ gen = [c \in Cands |-> 0] /\ token = [w \in W |-> FALSE]
        /\ endedOnce = [w \in W |-> FALSE] /\ activatedBy = [w \in W |-> "none"]
        /\ justApplied = FALSE

Other == UNCHANGED <<gen>> /\ justApplied' = FALSE

\* The specs.
SpecsDrop   == reached /\ reached' = FALSE /\ Other /\ UNCHANGED <<dstatus, answer, ws, token, endedOnce, activatedBy>>
SpecsRegain == ~reached /\ reached' = TRUE /\ Other /\ UNCHANGED <<dstatus, answer, ws, token, endedOnce, activatedBy>>

\* A person decides, or decides again with another answer (approve makes a new version).
Decide(c) == /\ \/ dstatus = "open"
                \/ dstatus = "decided" /\ answer # c
             /\ dstatus' = "decided" /\ answer' = c
             /\ Other /\ UNCHANGED <<reached, ws, token, endedOnce, activatedBy>>
Reopen == dstatus = "decided" /\ dstatus' = "open" /\ answer' = "none"
          /\ Other /\ UNCHANGED <<reached, ws, token, endedOnce, activatedBy>>

\* naive staffing apply --by <person>. Refused (no step) while the specs miss 1B or no candidate is decided.
ApplyStatus(c) ==
  IF ~Fix THEN
    IF ws[c] = "proposed" THEN (IF c = answer THEN "active" ELSE "ended") ELSE ws[c]
  ELSE IF c = answer THEN
    (IF ws[c] \in {"proposed", "ended"} THEN "active" ELSE ws[c])
  ELSE (IF ws[c] \in {"proposed"} \cup Live THEN "ended" ELSE ws[c])
Fresh(c) == Fix /\ c = answer /\ ws[c] = "ended"
Apply == /\ reached /\ dstatus = "decided" /\ answer \in Cands
         /\ ws' = [w \in W |-> IF w \in Cands THEN ApplyStatus(w) ELSE ws[w]]
         /\ gen' = [c \in Cands |-> IF Fresh(c) THEN gen[c] + 1 ELSE gen[c]]
         /\ endedOnce' = [w \in W |-> IF w \in Cands /\ Fresh(w) THEN FALSE
                                      ELSE endedOnce[w] \/ (w \in Cands /\ ApplyStatus(w) = "ended")]
         /\ token' = [w \in W |-> IF w \in Cands /\ (ApplyStatus(w) = "ended" \/ Fresh(w)) THEN FALSE ELSE token[w]]
         /\ activatedBy' = [w \in W |-> IF w \in Cands /\ ws[w] # "active" /\ ApplyStatus(w) = "active" THEN "person" ELSE activatedBy[w]]
         /\ justApplied' = TRUE
         /\ UNCHANGED <<reached, dstatus, answer>>

\* The worker kind's table (kinds/worker.ts). An agent's activate or resume is refused, so it never steps.
WorkerStep(w, to) == ws' = [ws EXCEPT ![w] = to] /\ Other /\ UNCHANGED <<reached, dstatus, answer>>
ActivateBy(w, actor) == ws[w] = "proposed" /\ actor = "person" /\ WorkerStep(w, "active")
                        /\ activatedBy' = [activatedBy EXCEPT ![w] = actor] /\ UNCHANGED <<token, endedOnce>>
Suspend(w) == ws[w] = "active" /\ WorkerStep(w, "suspended") /\ UNCHANGED <<token, endedOnce, activatedBy>>
ResumeBy(w, actor) == ws[w] = "suspended" /\ actor = "person" /\ WorkerStep(w, "active")
                      /\ activatedBy' = [activatedBy EXCEPT ![w] = actor] /\ UNCHANGED <<token, endedOnce>>
\* End, or the clock's expiry: both move to ended and revoke the worker's tokens (move in workers.ts).
End(w) == ws[w] \in {"proposed"} \cup Live /\ WorkerStep(w, "ended")
          /\ token' = [token EXCEPT ![w] = FALSE] /\ endedOnce' = [endedOnce EXCEPT ![w] = TRUE] /\ UNCHANGED activatedBy
\* naive workers token <id> --by <person>: only to an active worker.
IssueToken(w) == ws[w] = "active" /\ ~token[w] /\ token' = [token EXCEPT ![w] = TRUE]
                 /\ Other /\ UNCHANGED <<reached, dstatus, answer, ws, endedOnce, activatedBy>>
\* naive agent spawn: a person's spawn is active at once, an agent's waits proposed.
SpawnByPerson == ws["S"] = "absent" /\ WorkerStep("S", "active")
                 /\ activatedBy' = [activatedBy EXCEPT !["S"] = "person"] /\ UNCHANGED <<token, endedOnce>>
SpawnByAgent  == ws["S"] = "absent" /\ WorkerStep("S", "proposed") /\ UNCHANGED <<token, endedOnce, activatedBy>>

Next == \/ SpecsDrop \/ SpecsRegain \/ Reopen \/ Apply \/ SpawnByPerson \/ SpawnByAgent
        \/ \E c \in Cands : Decide(c)
        \/ \E w \in W : \/ Suspend(w) \/ End(w) \/ IssueToken(w)
                        \/ \E a \in {"person", "agent"} : ActivateBy(w, a) \/ ResumeBy(w, a)

Bound == \A c \in Cands : gen[c] <= MaxGen

\* The stage naive staffing status prints (staffingState).
Deployed == /\ reached /\ dstatus = "decided" /\ answer \in Cands
            /\ IF ~Fix THEN ws[answer] # "proposed"
               ELSE ws[answer] \in Live /\ \A c \in Cands \ {answer} : ws[c] \notin Live

\* The rules.
AppliedMatchesChoice == justApplied => (ws[answer] \in Live /\ \A c \in Cands \ {answer} : ws[c] \notin Live)
DeployedIsTrue == Deployed => (ws[answer] \in Live /\ \A c \in Cands \ {answer} : ws[c] \notin Live)
EndedStaysEnded == \A w \in W : endedOnce[w] => ws[w] = "ended"
OnlyAPersonActivates == \A w \in W : activatedBy[w] # "agent"
TokenOnlyWhileLive == \A w \in W : token[w] => ws[w] \in Live
=============================================================================
